# EcoGuard — Phase 2 (Web GIS Dashboard)

EcoGuard monitors **deforestation** and **water-body change** using satellite imagery
(Sentinel-2 via Google Earth Engine), correlates habitat loss with **IUCN species risk**, and
produces **conservation priority zones** with restoration recommendations.

This is the phase-2 web app (Node/Express + Bootstrap 5 SPA). The original Python/Streamlit
pipeline remains the data source; this app reads the computed results in `data/regions.json`.

## Features (6 modules)
1. **Change Detection** — forest/water toggle, animated year slider (2019 ↔ 2024), before/after swipe, satellite change maps, risk legend.
2. **Species Conservation** — species list with IUCN threat, composite risk score gauge, priority zone, recommended action, and a **live GBIF** species check.
3. **AI Assistant** — auto insight card + chat, powered by **Google Gemini** (rule-based fallback if no key).
4. **Analytics** — linked charts: area change %, species risk score, area before vs after.
5. **Alerts & Hotspots** — ranked priority list + risk hotspot map.
6. **Reports & Export** — per-region JSON/CSV download and print/PDF.

Plus Home dashboard (KPIs + overview map) and About.

## Run
```bash
npm install
npm start
# open http://localhost:3000
```
(Optional) copy `.env.example` to `.env` and set `GEMINI_API_KEY` to enable AI features.

## Data
- `data/regions.json` — 5 regions (forest: Talabira, Hasdeo Arand, Buxwaha; water: Sambhar, Kolleru) with area change 2019→2024, species, risk score, zone.
- Change-map images in `public/assets/`.

## Hero image credits
- Light theme forest path: Unsplash image `photo-1441974231531-c6227db76b6e`, used under the [Unsplash License](https://unsplash.com/license).
- Dark theme satellite: NASA STS-56 SPARTAN-201 image, [NASA image source](https://images-assets.nasa.gov/image/sts056-92-0028/).

## API
- `GET /api/regions[?module=forest|water]` — regions dataset.
- `GET /api/gbif/species?lat=&lng=&radius=` — GBIF occurrence proxy (free, no key).
- `POST /api/ai/insight` `{area, stats}` — Gemini insight.
- `POST /api/ai/chat` `{question, summary}` — Gemini Q&A.

## Stack
Bootstrap 5 · Leaflet · Chart.js · vanilla JS (hash-routed SPA) · Express.
No Python needed at runtime. Species via the free GBIF API; AI via Gemini (optional).