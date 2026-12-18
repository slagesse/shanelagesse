# Data center story

Served at `/datacenters/`, behind a password (see `story-auth.js` in the repo root).

## Setup on Heroku

The password is a config var, not part of the code:

```
heroku config:set STORY_PASSWORD=your-password
```

Until it is set, the story is locked for everyone. Changing it signs every reader out.
Readers stay signed in for 30 days. `/datacenters/logout` signs a browser out.

## Files

| Path | What it is |
| --- | --- |
| `index.html` | The article. The "Simulate news site" switch shows or hides the Ledgerline page around it. |
| `spend/embed.html` | Monthly construction spending chart |
| `states/embed.html` | Data center buildings by state |
| `map/embed.html` | Local restrictions map and timeline |
| `chart/embed.html` | Loudoun County buildings by year |
| `vamap/embed.html` | Virginia data center projects map |
| `data/` | Every dataset the graphics read, fetched from the server when the page loads |

## Data

| File | Used by | Source |
| --- | --- | --- |
| `data-center-construction-spending.csv` | spend | U.S. Census Bureau (Dec. 1, 2026 release), adjusted with BLS producer price indexes |
| `us-data-center-construction-spending.xlsx` | (calculations) | The workbook with the formulas behind the CSV above |
| `cleanview-states.csv` | states | Cleanview state pages, Dec. 17–18, 2026 |
| `local-restrictions.csv` | map | FracTracker Alliance policy sheet, with the reviewed Census location for each row (`census_*` columns) |
| `loudoun-buildings-by-year.csv` | chart | Loudoun County Data Center Dashboard, as of Sept. 1, 2026 (no header row: year, buildings) |
| `virginia-projects.csv` | vamap | Cleanview's Virginia sheet (Dec. 17, 2026), with each project's first date on record |
| `counties-albers-10m.json` | states, map, vamap | Map shapes (us-atlas 3.0.1, Census boundaries). Geometry, so it stays JSON. |

In the CSVs a blank cell means "not listed," never zero.
