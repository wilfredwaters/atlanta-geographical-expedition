# Atlanta Geographical Expedition

Leaflet map of social vulnerability using CDC/ATSDR SVI 2022: DeKalb
County, GA (201 tracts with scores, 203 total), Fulton (325/327) and
Clayton (69/70), GA, and Metro Detroit's Wayne (582/625; Detroit, site of
Bunge's 1968 expedition), Oakland (343/350) and Macomb (236/243), MI. Served by GitHub Pages from `main`: https://wilfredwaters.github.io/atlanta-geographical-expedition/

## Files

- `ui.css`, `ui.js` — layout (shared look with regime-change), controls,
  legend, details panel (hover previews, click pins), phone drag bar.
  One tract color layer shows at a time (`COLORS`).
  "Show data for" keeps one county on (`only()`): other counties' shapes
  carry a `c-<FIPS>` class and are hidden; the 1930s and streetcar panes are
  clipped to the county. `UI.shown(id)` tells 3D which tracts to draw.
- `terrain.js` — 3D view (deck.gl, loaded on first use): tracts raised by
  the variable that colors them. `MAX_M` sets the exaggeration.
- `locate.js` — GPS button, the same file in every GIS for Equity app.
- The legend is a layer list (`legend()` in `ui.js`): a checkbox per
  layer, its categories below. Categories are switches: shapes carry a `k-…` class (`UI.cls`),
  off ones are hidden by CSS; 3D reads `UI.off`.
- `index.html` — page, data and popup text (~1.5MB). Too big to read in one go: use
  grep, or read by line range.
- `SUMMARY.md` — method and findings, in plain language.
- `README.md` — project and Meetup context.
- `counties.js` — generated non-DeKalb data (`EXTRA_GEO`,
  `EXTRA_DATA`). Don't edit; rerun `tools/build_counties.py` (usage in
  its docstring). `--check` compares its output with DeKalb's `DATA`:
  199/201 match; 2 differ only in the order of exactly tied measures.
- `holc.js` — generated 1930s redlining data (`HOLC_AREAS`, `HOLC_TRACT`,
  `HOLC_STATS`). Don't edit; rerun `tools/build_holc.py` (needs the
  duckdb CLI; overlap SQL in `tools/holc_overlap.sql`).
- `redlining.js` — the "Compare with 1930s redlining" panel: Swipe,
  Side by side (second map `#map2`, synced, linked cursor ring),
  Overlay (opacity slider). 1930s layer: original scans (Mapping
  Inequality S3 tiles), HOLC grade polygons with area-description
  popups, or tract redlining score. Fills the About chart
  (`#holc-chart`, `#holc-rho`).
- `trams.js` — generated streetcar lines (`TRAMS`). Don't edit; rerun
  `tools/build_trams.py` (usage in its docstring). Atlanta 1928 and
  1871-1920: OpenHistoricalMap (CC0). Never publish GDOT's
  HISTORIC_TROLLEY.gdb or the Clearinghouse ATLANTA_STREETCAR_1928 layer
  derived from it: GDOT forbids altering or transforming them without
  written consent (requested; see Wil's notes). `data/` is git-ignored. Detroit Dec 1941: no
  vector source exists; `tools/dsr_1941.csv` lists each track street and
  its cross-street termini, read by eye from the 1941 DSR map, traced
  along that street's own OSM ways. Edit the CSV to fix a line.
  Drawn by `redlining.js` in pane `trams` (z 445, never clipped), mirrored
  on the side-by-side map; overlay "Historic streetcar lines".

No build step, no package manager. Libraries load from CDNs.

## How index.html is built

Folium generated the base page; the generator script is not in the repo.
Folium variable names are hashed and must be used exactly:

| Name | What it is |
|---|---|
| `map_81f614882c315cc8a20dc059629ce4e3` | the Leaflet map |
| `geo_json_bf9a23d19065cc6d2d806ecafd7be546` | SVI GeoJSON; per-tract properties live here |
| `choropleth_16a573e410c3036aa9f5ae79511ce959` | "Overall SVI" overlay |
| `geo_json_cbd8c3b3a785c6e242ed10f7b457e624` | "#1 structural driver" overlay |
| `geo_json_61cc50ef9183145099fdb1e3ebcef135` | invisible tracts, used when no tract layer is on |

Hand-written code sits in the last `<script>` blocks:

- `var DATA={...}` — per-tract popup data keyed by 11-digit GEOID:
  `n` name, `r` score, `t` top 5 `[code, share%]`, `s` top 3 structural,
  `s3`, `ss` structural share, `q` measures reaching 25%, rates
  `[value, moe]` for MINRTY, POV150, UNINSUR, HBURD.
- GeoJSON properties hold `RPL_THEMES`, `share_<MEASURE>` (fractions),
  `struct1..3`, `top1..5`, `half` (north/south), `pop`.
- `popupHtml`, `explainText`, `aiUrl` build the details text (`AI` lists
  the ChatGPT, Claude and Grok links).
- The About panel is static HTML in `<div id="about">`.
- Non-DeKalb features are added to every overlay except
  `noHsGroup` in the block just above `NOHS_PRI`; `DATA` is extended with
  `EXTRA_DATA`. `CTY` maps the 5-digit county FIPS to name, state and
  mean structural share (DeKalb 70.5, Fulton 71.1, Wayne 66.5, Oakland
  62.6, Macomb 64.6, Clayton 74.7) for
  popups, explanations and the AI question. `CITY` groups the county
  buttons (top) by city; each fits that county's bounds.
- `countyLayer` ("County boundaries" overlay, on by default):
  `COUNTY_LINES` outlines (black, weight 3.5) and names (`.cty-lbl`,
  white halo) in panes `ctyLines`/`ctyLabels`, which ignore the mouse.

## No-diploma layer (`noHsGroup`)

DeKalb only. On by default. Outlines only,
weight 4.

- Magenta `#e6007e`: `NOHS_PRI`, 11 tracts meeting all three tests —
  NOHSDP in top 3 structural drivers; `share_NOHSDP` ≥ county 75th
  percentile (0.073); `RPL_THEMES` above county median (0.582).
- Blue `#08519c`: `NOHS_CLU`, tracts holding Dunwoody cluster schools —
  212.10, 212.24, 212.29.

Both lists are hard-coded. Recompute them if the data changes.

Overall SVI ramp: `#ffffcc`, `#c2e699`, `#78c679`, `#238443`.

## Redlining (HOLC)

Source: Mapping Inequality (University of Richmond DSL); rasters and
spatial data CC BY-NC, so keep the map non-commercial and cited.
Cities: Atlanta 1938, Detroit 1939, Pontiac 1937. Tract score = area-
weighted grade (A=1..D=4) of the graded part; tracts under 20% graded
are excluded (`MIN_COVER`/`HOLC_MIN`). `holcLine` in `index.html` adds
the grades to every SVI popup and to the AI question. Swipe clips
`overlayPane` (left) and pane `past` (right) with CSS `clip`, redone on
every map move.

## Data limits

- The repo has no diploma rate; the share of the score is a proxy.
- Seat figures (673 unused, four of five cluster elementary schools) come
  from an undated DeKalb planning table.
- Assigning children to seats by tract could sort them partly by race,
  since the score includes minority status. Flag this; don't build it.

## Working rules

- Run a local server to test; 3D needs WebGL.
- Work on a branch. Send the changed `index.html` for review. Merge to
  `main` only on approval; merging publishes the site.
- After editing a script block, extract it and run `node --check`.
- Fewest words in replies, comments and commits. No praise.
- Don't touch code unrelated to the change. Minimize changed lines.
- Commits: subject ≤50 chars, capitalized, imperative, no period; blank
  line; body wrapped at 72, says what and why.
