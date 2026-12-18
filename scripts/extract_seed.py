#!/usr/bin/env python3
"""Build js/data.js from the monthly Operational Excellence workbook.

Usage:
    python3 scripts/extract_seed.py path/to/Operational_Excellence_Tracking_Dashboard.xlsx

The program sheets (Lean Training, Suggestion Program, Lipt, Best Practice,
Waste Walk, Six Sigma, VSM & Kaizen) are the source of truth: the workbook's
"data collection" and "Executive dashboard" sheets only link to them.
Rows are found by department name, so inserting a row above a table is fine,
but renaming a sheet or moving a table to other columns needs a change here.
"""
import datetime as dt
import json
import re
import sys
import warnings
from pathlib import Path

import openpyxl

warnings.filterwarnings("ignore")

DEPTS = [
    "CI", "Engineering", "Operation-Assembly K1", "Operation-Assembly K2",
    "Operation-Cutting & LP", "Logistics", "Maintenance", "Quality", "EHS", "IT",
]
MONTHS = 12


def clean(value):
    """Strip zero-width spaces, bullets and repeated whitespace from a cell."""
    if value is None:
        return ""
    if isinstance(value, (dt.datetime, dt.date)):
        return value.strftime("%Y-%m-%d")
    text = str(value).replace("\u200b", "").replace("\xa0", " ")
    text = re.sub(r"\s+", " ", text).strip()
    return text.lstrip("•").strip()


def num(value):
    if value is None or value == "":
        return None
    if isinstance(value, (int, float)):
        return round(float(value), 4) if isinstance(value, float) else value
    try:
        return float(str(value).replace(",", "."))
    except ValueError:
        return None


def dept_key(label):
    """Map a sheet label such as 'Operation- Cutting & LP' to a canonical id."""
    flat = re.sub(r"[\s\-]", "", clean(label)).lower()
    for d in DEPTS:
        if re.sub(r"[\s\-]", "", d).lower() == flat:
            return d
    return None


def dept_rows(ws, name_col):
    """Yield (dept, row) for each department row in a program sheet."""
    seen = set()
    for row in range(1, ws.max_row + 1):
        d = dept_key(ws[f"{name_col}{row}"].value)
        if d and d not in seen:
            seen.add(d)
            yield d, row


def pairs(ws, name_col, target_col, actual_col):
    out = {}
    for d, r in dept_rows(ws, name_col):
        out[d] = [num(ws[f"{actual_col}{r}"].value) or 0, num(ws[f"{target_col}{r}"].value) or 0]
    return out


def total_row(ws, name_col):
    for row in range(1, ws.max_row + 1):
        if clean(ws[f"{name_col}{row}"].value).lower().startswith("total plant"):
            return row
    return None


def link_of(cell):
    target = cell.hyperlink.target if cell.hyperlink else None
    return target if target and target.startswith("http") else ""


def main(src):
    wb = openpyxl.load_workbook(src, data_only=True)
    sh = {ws.title.strip(): ws for ws in wb.worksheets}

    kpis = {}
    lean = sh["Lean Training  Completed"] if "Lean Training  Completed" in sh else sh["Lean Training Completed"]
    kpis["leanHrs"] = pairs(lean, "B", "C", "D")

    sug = sh["Suggestion Program"]
    kpis["sugSub"] = pairs(sug, "B", "C", "D")
    kpis["sugAppr"] = pairs(sug, "B", "F", "G")
    kpis["sugImpl"] = pairs(sug, "B", "I", "J")

    six = sh["Six Sigma"]
    kpis["sixSigmaProj"] = pairs(six, "B", "C", "D")
    kpis["sixSigmaStaff"] = pairs(six, "I", "J", "K")

    vsm = sh["VSM& Kaizen"]
    kpis["vsmKaizen"] = pairs(vsm, "B", "C", "D")

    bp = sh["Best Practice"]
    kpis["bpPub"] = pairs(bp, "B", "C", "D")
    kpis["bpSub"] = pairs(bp, "B", "F", "G")
    kpis["bpImpl"] = pairs(bp, "B", "I", "J")

    lipt = sh["Lipt"]
    kpis["lipt"] = pairs(lipt, "B", "C", "D")

    ww = sh["Waste Walk"]
    kpis["wasteWalk"] = pairs(ww, "B", "C", "D")
    kpis["wasteOpp"] = pairs(ww, "I", "J", "K")

    # Plant-level targets that are typed in the workbook instead of summed.
    plant_targets = {}
    tr = total_row(lipt, "B")
    if tr:
        typed = num(lipt[f"C{tr}"].value)
        dept_sum = sum(v[1] for v in kpis["lipt"].values())
        if typed is not None and typed != dept_sum:
            plant_targets["lipt"] = typed

    dc = sh["data collection"]
    effectiveness = None
    for row in range(1, dc.max_row + 1):
        if clean(dc[f"A{row}"].value).lower().startswith("effectiveness"):
            a, t = num(dc[f"C{row}"].value), num(dc[f"B{row}"].value)
            effectiveness = [round((a or 0) * 100, 1), round((t or 0) * 100, 1)]

    # Savings: forecast/actual pairs. A blank actual means "not reported yet".
    cs = sh["CI saving"]
    cols = [openpyxl.utils.get_column_letter(c) for c in range(5, 5 + MONTHS)]  # E..P
    savings = {}
    for label, frow, arow in [("CI SAVINGS", 21, 22), ("IDEA", 25, 26), ("PSAVES", 29, 30)]:
        savings[label] = {
            "forecast": [num(cs[f"{c}{frow}"].value) or 0 for c in cols],
            "actual": [num(cs[f"{c}{arow}"].value) for c in cols],
        }
    for row in range(1, cs.max_row + 1):
        if clean(cs[f"L{row}"].value).lower() == "projects savings":
            pcols = [openpyxl.utils.get_column_letter(c) for c in range(14, 14 + MONTHS)]  # N..Y
            savings["Projects Savings"] = {
                "forecast": [num(cs[f"{c}{row}"].value) or 0 for c in pcols],
                "actual": [num(cs[f"{c}{row + 1}"].value) for c in pcols],
            }

    # 5S
    fs = sh["5S Program"]
    zones, plant_score, target_5s = [], [None] * 4, 75
    for row in range(21, fs.max_row + 1):
        zone = clean(fs[f"C{row}"].value)
        if not zone:
            continue
        scores = []
        for c in "FGHI":
            v = num(fs[f"{c}{row}"].value)
            scores.append(round(v * 100) if v else None)
        if zone.lower().startswith("plant score"):
            plant_score = scores
            continue
        target_5s = round((num(fs[f"E{row}"].value) or 0.75) * 100)
        raw = str(fs[f"J{row}"].value or "").replace("\u200b", "")
        issues = [clean(p) for p in re.split(r"[\n•]", raw)]
        issues = [i[0].upper() + i[1:] for i in issues if i and i != "."]
        zones.append({
            "zone": zone,
            "owner": clean(fs[f"D{row}"].value),
            "scores": scores,
            "issues": [i.rstrip(".").strip() for i in issues][:3],
        })

    # Pending suggestions
    pending = []
    for row in range(1, sug.max_row + 1):
        if clean(sug[f"B{row}"].value).lower() == "departement" and clean(sug[f"C{row}"].value).lower().startswith("suggestion"):
            r = row + 1
            while clean(sug[f"C{r}"].value):
                dept = clean(sug[f"B{r}"].value)
                dept = "Assembly" if dept.lower().startswith("ass") else dept
                pending.append({
                    "dept": dept,
                    "title": clean(sug[f"C{r}"].value),
                    "problem": clean(sug[f"D{r}"].value),
                    "proposal": clean(sug[f"E{r}"].value),
                })
                r += 1

    # Best practice register
    register = []
    start = None
    for row in range(1, bp.max_row + 1):
        if clean(bp[f"A{row}"].value).lower() == "practice title":
            start = row + 1
            break
    dept_fix = {"logistics": "Logistics", "ather": "Other"}
    if start:
        for row in range(start, bp.max_row + 1):
            title = clean(bp[f"A{row}"].value)
            if not title:
                continue
            e = bp[f"E{row}"]
            published = e.value.strftime("%Y-%m-%d") if isinstance(e.value, (dt.datetime, dt.date)) else ""
            dept = clean(bp[f"F{row}"].value)
            register.append({
                "title": title,
                "type": clean(bp[f"B{row}"].value),
                "author": clean(bp[f"C{row}"].value),
                "submitted": clean(bp[f"D{row}"].value),
                "published": published,
                "link": link_of(e) or link_of(bp[f"A{row}"]),
                "dept": dept_fix.get(dept.lower(), dept[:1].upper() + dept[1:]),
                "stage": clean(bp[f"G{row}"].value),
            })

    # Volunteered practices adopted from other Lear plants
    vp = sh["Volunteered Practices"]
    volunteered = []
    for row in range(8, vp.max_row + 1):
        raw = clean(vp[f"B{row}"].value)
        if not raw:
            continue
        link = link_of(vp[f"B{row}"])
        title = raw
        if raw.startswith("http"):
            link = link or raw
            m = re.search(r"Lear%20Practices/([^/]+)/", raw)
            title = m.group(1).replace("%20", " ") if m else "Untitled practice"
        status = clean(vp[f"G{row}"].value).lower()
        volunteered.append({
            "title": title,
            "country": clean(vp[f"C{row}"].value).title(),
            "plant": clean(vp[f"D{row}"].value),
            "link": link,
            "status": "Done" if status == "done" else "Open",
        })

    # Capex programme and purchase requisitions
    pe = sh["PAR & EXPENSE"]
    capex, prs = [], []
    for row in range(2, 13):
        name = clean(pe[f"B{row}"].value)
        if name:
            capex.append({
                "owner": clean(pe[f"A{row}"].value),
                "name": name,
                "parStatus": clean(pe[f"C{row}"].value),
                "approval": clean(pe[f"D{row}"].value),
                "capex": num(pe[f"E{row}"].value) or 0,
                "comment": clean(pe[f"G{row}"].value),
            })
    for row in range(1, pe.max_row + 1):
        if clean(pe[f"A{row}"].value).lower().startswith("req"):
            r = row + 1
            while pe[f"A{r}"].value:
                prs.append({
                    "req": clean(pe[f"A{r}"].value),
                    "item": clean(pe[f"B{r}"].value),
                    "supplier": clean(pe[f"C{r}"].value),
                    "par": clean(pe[f"D{r}"].value),
                    "amount": num(pe[f"E{r}"].value),
                    "currency": clean(pe[f"F{r}"].value),
                    "approval": clean(pe[f"G{r}"].value),
                    "po": clean(pe[f"H{r}"].value),
                    "status": clean(pe[f"I{r}"].value),
                    "comment": clean(pe[f"J{r}"].value),
                })
                r += 1
            break

    seed = {
        "meta": {
            "plant": "Kenitra (Wiring)",
            "period": "December 2026",
            "week": 51,
            "source": Path(src).name,
            "extracted": dt.date.today().isoformat(),
        },
        "departments": DEPTS,
        "kpis": kpis,
        "plantTargets": plant_targets,
        "effectiveness": effectiveness,
        "savings": savings,
        "fiveS": {"target": target_5s, "weeks": ["W49", "W50", "W51", "W52"], "plantScore": plant_score, "zones": zones},
        # The workbook only holds walk counts, so the walk log starts empty.
        "wasteWalkLog": [],
        "pendingSuggestions": pending,
        "bpRegister": register,
        "volunteered": volunteered,
        "capex": capex,
        "purchaseReqs": prs,
    }

    out = Path(__file__).resolve().parent.parent / "js" / "data.js"
    body = json.dumps(seed, ensure_ascii=False, indent=1)
    out.write_text(
        "// Generated by scripts/extract_seed.py from " + Path(src).name + ". Do not edit by hand.\n"
        "window.OPEX_SEED = " + body + ";\n",
        encoding="utf-8",
    )
    print(f"wrote {out} - {len(register)} BP entries, {len(volunteered)} volunteered, {len(zones)} 5S zones, {len(prs)} PR lines")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
