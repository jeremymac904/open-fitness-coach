# Google Sheets / Excel layout

Import the CSVs (File > Import > Upload > "Replace spreadsheet" or "Insert new sheet"). Suggested workbook:

| Sheet | Source | Purpose |
|---|---|---|
| `Log` | `workout-tracker.csv` | One row per set. The only sheet you type into. |
| `Program` | `weekly-program-template.csv` | Planned work |
| `Body` | `nutrition-bodyweight-tracker.csv` | Daily weight and intake |
| `CheckIn` | `checkin-wellbeing-tracker.csv` | Ratings |
| `Summary` | formulas below | Auto-calculated |

## Formulas for the Summary sheet (assume `Log` data in A1:N, header in row 1)

**Estimated 1RM per set (Epley)**, in a helper column O (row 2):
```
=IF(AND(I2<>"",G2<>""), G2*(1+I2/30), "")
```
(An estimate only. Not reliable above about 10 reps.)

**Volume load (load x reps) per set**, column P:
```
=IF(AND(I2<>"",G2<>""), G2*I2, "")
```

**Best estimated 1RM per exercise** (Sheets):
```
=MAXIFS(Log!O:O, Log!C:C, "Leg press", Log!F:F, "working")
```

**Working sets per exercise this week** (Sheets):
```
=COUNTIFS(Log!C:C, "Leg press", Log!F:F, "working", Log!A:A, ">="&TODAY()-7)
```

**7-day average bodyweight** (`Body` sheet, weight in column B, row 8 down):
```
=AVERAGE(B2:B8)
```

**Weekly average of a rating** (`CheckIn`, energy in column B):
```
=AVERAGEIFS(CheckIn!B:B, CheckIn!A:A, ">="&TODAY()-7)
```

## Tips

- Dates: use `YYYY-MM-DD` so sorting works.
- Always fill `unit` (lb or kg). For dumbbells, write "per hand" in `variation_note`.
- `set_type`: `warmup` or `working`. Only working sets count toward volume.
- All sample rows are labeled EXAMPLE. Delete them before you start.
