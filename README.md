# Kenitra Wiring – Operational excellence dashboard

A web version of the monthly **Operational Excellence Tracking Dashboard** workbook
for Lear Kenitra (Wiring). It covers every sheet of the workbook: scorecard, the
department matrix, CI savings, 5S audits, lean training, suggestions, LIPT, best
practices (full register and volunteered practices), waste walks, Six Sigma,
VSM & Kaizen, and capex with purchase requisitions. It also has a data entry
page for weekly updates.

No build step and no server code. It is plain HTML, CSS and JavaScript.

## Run it

Open `index.html` in a browser. To serve it on the local network instead:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Where the numbers come from

`js/data.js` is generated from the workbook by `scripts/extract_seed.py`:

```bash
pip install openpyxl
python3 scripts/extract_seed.py path/to/Operational_Excellence_Tracking_Dashboard_December_2026.xlsx
```

Run it again on each new month's workbook to refresh the baseline. The script
reads the program sheets (Lean Training, Suggestion Program, Lipt, Best Practice,
Waste Walk, Six Sigma, VSM & Kaizen, CI saving, 5S Program, PAR & EXPENSE,
Volunteered Practices). Those sheets are the source of truth: the workbook's
*data collection* and *Executive dashboard* sheets only link to them. Rows are
found by department name. If a sheet is renamed or a table moves to other
columns, the script needs a matching change.

### Editing figures

- **On a department's page.** Pick a department in the header (or use the
  **Edit** link in the Departments matrix) and press **Edit figures**. Actual and target become fields, the wires preview the
  change as you type, and nothing is stored until you press Save. On the
  whole-plant page the same button edits plant targets (leave one empty to use
  the department total) and Effectiveness.
- **On Data entry** (the green **+ Enter data** button). 5S scores, monthly savings, waste walks, best practices,
  suggestions, purchase requisition lines, and backups.

Edits are saved in the browser
(`localStorage`), so they stay on that computer and in that browser only.
Use **Export backup** and **Import backup** to move them. To share one live set
of figures between several people, the next step is a small backend
(for example SharePoint lists or a database).

## Calculation rules

| Rule | Where | Detail |
|---|---|---|
| Status bands | `js/model.js` `THRESHOLDS` | On target at 100 % of target or more, at risk from 50 %, off target below. Target 0 shows "No target". |
| 5S bands | `FIVE_S_RISK_BAND` | On target at the bronze level (75 %) or more, at risk within 10 points below. |
| Like-for-like YTD savings | `savings()` | YTD forecast counts only the months that have an actual, the same as the workbook's `SUMPRODUCT((actual<>"")*forecast)`. An actual of 0 counts as reported. Leave a month blank while it is open. |
| Plant totals | `pair()` | Plant actuals are the sum of departments. The plant target is the sum too, unless a plant target is typed in (the workbook types LIPT = 49). |
| Best practice plant % | `meanDeptAchievement()` | The workbook's plant % for best practices is the average of department achievements. The app shows both that and plant actual over target. |
| 5S summary week | `fiveS()` | The summary uses the latest week where every zone is audited. A week still being entered shows only in the table. |

## Things found in the workbook

These are worth fixing in the source file:

- **December CI savings and Projects savings actuals are typed as 0, not left blank.**
  That counts December as reported, so YTD reads +5.0 %. With December left
  blank, CI savings YTD is +13.2 % over 11 months. The "Months reported" cell
  is typed as 11.
- The *data collection* sheet's department targets disagree with the program
  sheets in places: LIPT CI 5 against 4, Six Sigma projects CI 0 against 1,
  IT waste-walk opportunities 6 against 12, and best practice targets per
  department. The plant totals already use the program sheets, so the app
  does too.
- The LIPT plant target is typed as 49, but department targets add up to 52.
- Several status cells hold stale values that disagree with their own
  formulas. For example, Lean Training shows EHS at 209 of 50 hours as
  "OFF TARGET", and the LIPT ranking lists Maintenance (75 %) at 0 %.
- `data collection!C4` (CI documented savings, actual) is `#REF!`.
- Six Sigma and VSM sheets show `#DIV/0!` for departments without a target.

## Project layout

```
index.html               shell: sheet list, title block, view
css/styles.css           all styling
fonts/                   Archivo variable font (SIL OFL), bundled for offline use
js/data.js               generated seed data, do not edit by hand
js/model.js              state, persistence and every calculation
js/ui.js                 formatting, status tags, the wire progress bar
js/views.js              one function per sheet
js/entry.js              Update data page
js/app.js                hash router (#/savings, #/scorecard?dept=Quality, ...)
scripts/extract_seed.py  workbook to js/data.js
```

## Design notes

One colour scheme, modelled on the first HTML prototype: a dark slate header
with LEAR red, tabs for each workbook sheet, white cards on a light slate page.
Status is coloured everywhere (green on target, amber at risk, rose off
target) on card edges, badges, progress bars and table cells, and always comes
with a label and a shape so it never relies on colour alone. The savings chart
shows forecast in grey and actual in red, as in the prototype.

The data includes internal figures, staff names and purchase details, so keep
the repository private.
