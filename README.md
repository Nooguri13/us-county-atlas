# US County Atlas

**An interactive public-data atlas of every US county, city and state. Built by Sai Rithwik Nooguri.**

US County Atlas brings together official federal data on all 3,144 counties and county-equivalents and 10,216 cities and towns. You can explore it in 2D and 3D maps, charts, rankings and head-to-head comparisons. The long-run histories go back as far as the official records do, as early as 1969.

## Features

- **Explore:** switch between 120+ factors on an interactive county map, including population, income, jobs, crashes, fire and disaster risk, pollution and health. Each factor has pie, bar, treemap, radar and heatmap charts.
- **3D view:** counties rise as columns and cities appear as spikes. It includes day and night themes and a guided 3D fly-through tour.
- **Trends:** line graphs from the first year each series was collected, plus a time-lapse map and a bar chart race:
  - population from 1970
  - income and jobs from 1969
  - unemployment from 1990
  - traffic deaths from 1975
- **Compare:** head-to-head scorecards for any two cities, counties or states, with winners per factor, a radar chart and history lines.
- **Rankings and State grades:** sortable leaderboards at city, county and state level, plus an A+ to F report card for every state.
- **Find your place:** a matchmaker that ranks every city or county against the priorities you choose.
- **Disaster explorer:** risk maps and expected annual losses for FEMA National Risk Index hazards.
- **Jacksonville property explorer:** all 409,154 Duval County parcels, summarized by all 141 Property Use codes, ZIP code, neighborhood hexagon, zoning, flood zone and sale month. It also has a live lookup on the City's official parcel service, a budget finder and ZIP-vs-ZIP comparisons. Owner names are never stored or shown.
- **Also included:** presentation mode, downloadable infographic cards, a "Higher or Lower" game, a moving calculator, a Ctrl+K command palette, dark mode, favorites and an open-data download center.

## Deploy

The repo includes ready-made configs for three hosts. Each one builds `web/` and serves the result as a single-page app, so deep links such as `/jacksonville` work.

| Host | How |
|---|---|
| **Vercel** | [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Nooguri13/us-county-atlas). Settings come from `vercel.json`; leave the Root Directory as the repo root. |
| **Netlify** | [![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/Nooguri13/us-county-atlas). Settings come from `netlify.toml`. |
| **GitHub Pages** | In the repo, open Settings → Pages and set Source to **GitHub Actions**. Every push to `master` then publishes to `https://nooguri13.github.io/us-county-atlas/` (workflow: `.github/workflows/deploy-pages.yml`). |

Use Node 22 or newer (see `.nvmrc`). To build for a sub-path yourself, set `BASE_PATH`, for example `BASE_PATH=/us-county-atlas/ npm run build`.

## Data sources

US Census Bureau (ACS, population estimates), BEA, BLS LAUS, CDC PLACES, FEMA National Risk Index, NHTSA FARS, EPA, and the City of Jacksonville JaxGIS and Duval County Property Appraiser.

## Tech stack

React 19, TypeScript, Vite, React Router, ECharts, D3-geo, TopoJSON, Three.js. The data pipelines are written in Python.

## Run locally

```bash
cd web
npm install
npm run dev
```

The processed datasets are included in `web/public/data`. To rebuild them from the official sources, run the scripts in `scripts/` (for example `python3 scripts/build_jax.py`). The original raw downloads (about 1.6 GB) are archived in [us-county-atlas-raw-data](https://github.com/Nooguri13/us-county-atlas-raw-data).

---

© Sai Rithwik Nooguri
