# DC Renter & Relocation Navigator

A web application for comparing Washington, DC and close-in suburban ZIP codes against published public rent benchmarks and checking how a listed monthly rent compares to those benchmarks.

## What This App Does

- **Public DC-area rent benchmarks:** Combines **HUD Small Area Fair Market Rents (SAFMR) FY2027** (effective Oct 1, 2026) and **U.S. Census Bureau ACS 2020–2024 5-year estimates (Table B25031)** for Washington, DC and close-in suburbs (Arlington, Alexandria, and Montgomery County).
- **ZIP code search (`Find DC ZIP codes`):** Filters and ranks ZIP codes by monthly rent budget, bedroom count (Studio–3 BR), work area (or place to live near), straight-line distance band, priority (`Balanced`, `Lowest cost`, or `Closest`), optional household income range (using HUD's 30% gross-income convention), and optional close-in suburbs. Displays typical rent ranges, nearest Metro station and distance, ranking reasons, excluded ZIPs, and source citations.
- **Rent check (`Is this rent fair?` and inline per ZIP):** Compares an asking rent (all-in or with an estimated utilities adjustment) against the ZIP's HUD SAFMR and Census ACS benchmarks, showing the percentage difference from the midpoint, income share, visual benchmark range bar, cautions, and deterministic scam-pattern checks on optional listing text.
- **ZIP lookup & affordability calculations:** Answers direct requests for a specific ZIP's published HUD/Census benchmarks (including Census 90% margin of error comparisons) and calculates annual rent and rent-to-income share under the 30% convention.

## What This App Does Not Do

- **No live listings:** Does not scrape, search, or display live apartment listings or real-time asking prices. Neither HUD SAFMR nor Census median gross rent is an asking price.
- **No legal advice:** Does not give legal, lease, eviction, or rent-control advice. HUD benchmarks are published reference figures, not legal rent limits.
- **No forecasts:** Does not predict future rents, market trends, or price changes.
- **No safety or demographic ranking:** Does not answer questions about or rank neighborhoods by crime, "safety," or demographics, in line with Fair Housing principles from HUD and the DC Office of Human Rights.

## How AI Is Used

All numerical calculations, filtering, affordability math, scam checks, and ZIP rankings are performed exclusively by the deterministic rules engine (`src/engine.ts`).

Gemini (`gemini-4-hydrogen`), called only from the Node/Express server (`server.ts`) using `GEMINI_API_KEY`, is limited to two language tasks:

1. **Request parsing (`POST /api/parse-request`):** Converts a user's plain-English request into structured JSON (intent, form filters, ZIP, rent/income figures, and preferences that cannot be filtered) without inventing missing values. Out-of-scope requests (forecasts, legal questions, safety/demographics) are answered with fixed code-written notices and official resource links—not AI-generated text.
2. **Result explanation (`POST /api/explain-search`):** Summarizes the top 5 computed search matches in plain language from a computed facts packet. Every AI explanation is verified by `guardAIResponse()` to ensure all numbers come verbatim from the computed data and every sentence containing a dollar figure includes a bracketed source citation (such as `[HUD-SAFMR:20007:1BR]`). If the AI is unavailable, rate-limited, or fails verification, the app automatically falls back to a deterministic rule-based summary.

### Listing Text & Privacy

- **Listing text is never sent to AI.** Any listing text pasted into the rent checker is inspected locally by deterministic pattern rules in `src/engine.ts`, and `server.ts` explicitly rejects any AI request payload containing listing text.
- User inputs are treated as untrusted data, not instructions, and requests are not persisted to disk or a database (the server uses only a short 10-minute in-memory response cache that clears on restart).

## Data Sources

Every numeric benchmark and geographic coordinate comes from published public datasets documented in `data/dc_rent_data.json`:

- **HUD-SAFMR:** [HUD Small Area Fair Market Rents, FY2027 (effective Oct 1, 2026)](https://www.huduser.gov/portal/datasets/fmr/smallarea/index.html) — Benchmark rent plus essential utilities for a standard-quality unit.
- **ACS-B25031:** [U.S. Census Bureau, ACS 2020–2024 5-year, Table B25031](https://data.census.gov/table/ACSDT5Y2024.B25031) (all-units total: B25064), ZCTA — Median gross rent paid by current renters with 90% margin of error (`$3,500+` values are top-coded).
- **HUD-ZIP-CENTROIDS:** [HUD ZIP Code Population Weighted Centroids](https://hudgis-hud.opendata.arcgis.com/) — Reference points used for straight-line distance.
- **DC-OPENDATA-METRO:** [Open Data DC, Metro Stations Regional (DC GIS, OCTO)](https://opendata.dc.gov/datasets/DCGIS::metro-stations-regional) — Metro station coordinates, lines, nearest station distances, and work-area points.
- **DC-OPENDATA-NEIGHBORHOOD-LABELS:** [Open Data DC, Neighborhood Labels (DC GIS, OCTO)](https://opendata.dc.gov/) — Neighborhood labels within each DC ZIP code.
- **DC-OPENDATA-CLUSTERS:** [Open Data DC, Neighborhood Clusters (DC Office of Planning)](https://opendata.dc.gov/datasets/DCGIS::neighborhood-clusters) — Fallback labels for DC ZIP codes without neighborhood labels.
- **USPS-ZIP-NAMES:** [USPS postal area names and ZIP points via Esri USA ZIP Code Points](https://www.arcgis.com/home/item.html?id=dc123f738bf846779c49db6472f82a4b) — Suburban ZIP labels and reference point for ZIP 20057 (Georgetown University).

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Set your Gemini API key in a local `.env` file (see `.env.example`; never commit your key):
   ```bash
   GEMINI_API_KEY=your_api_key_here
   ```
   *(All form searches, calculations, rankings, and rent checks continue to work even if `GEMINI_API_KEY` is unset or quota is exhausted.)*
3. Start the local development server (Express API + Vite on `http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Optional production build and start:
   ```bash
   npm run build
   npm start
   ```
