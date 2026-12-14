// Map Viewer stylesheet. Plain CSS in a raw string: no backticks, no "${" inside.
export const VIEWER_CSS = String.raw`
:root {
  --paper: #F2F5F4;
  --surface: #FFFFFF;
  --ink: #162330;
  --ink-2: #44535F;
  --ink-3: #66767F;
  --rule: #C6D0D5;
  --rule-2: #E0E6E8;
  --grid: rgba(29, 92, 143, 0.07);
  --accent: #1D5C8F;
  --accent-ink: #FFFFFF;
  --accent-soft: #E1EBF3;
  --mark: #F2C230;
  --warn: #A84A16;
  --warn-soft: #FBEADF;
  --info: #2F6489;
  --info-soft: #E3EDF4;
  --shadow: 0 1px 2px rgba(22, 35, 48, 0.08), 0 4px 16px rgba(22, 35, 48, 0.06);
  --font: "Avenir Next", "Segoe UI Variable Text", "Segoe UI", "Ubuntu", "Cantarell", "Noto Sans", "Helvetica Neue", system-ui, sans-serif;
  --t-identity: #7A4FA0;
  --t-experience: #B0572B;
  --t-capabilities: #1D5C8F;
  --t-organisation: #2E7D5B;
  --t-applications: #4A5A70;
  --t-information: #8A6D1F;
  --t-value-streams: #A23B5A;
  --t-change: #5F6B2E;
  color-scheme: light;
}
[data-theme="dark"] {
  --paper: #0E1820;
  --surface: #15222C;
  --ink: #E3EBEF;
  --ink-2: #B4C3CC;
  --ink-3: #8C9DA8;
  --rule: #2E404C;
  --rule-2: #22323D;
  --grid: rgba(111, 168, 216, 0.07);
  --accent: #79AEDB;
  --accent-ink: #0E1820;
  --accent-soft: #1C3142;
  --mark: #E2B53A;
  --warn: #F0A06E;
  --warn-soft: #3A2519;
  --info: #8DBBDD;
  --info-soft: #1A2E3C;
  --shadow: 0 1px 2px rgba(0, 0, 0, 0.3), 0 4px 16px rgba(0, 0, 0, 0.25);
  color-scheme: dark;
}
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font);
  font-size: 15px;
  line-height: 1.45;
  font-variant-numeric: tabular-nums;
}
button, input, select { font: inherit; color: inherit; }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* Masthead */
.masthead {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 24px 40px;
  align-items: end;
  padding: 28px 32px 20px;
  border-bottom: 1px solid var(--rule);
  background: var(--surface);
}
.masthead h1 {
  margin: 0;
  font-size: 30px;
  line-height: 1.1;
  font-weight: 650;
  letter-spacing: -0.015em;
}
.masthead .mapname { margin: 6px 0 0; font-size: 17px; color: var(--ink-2); }
.facts { display: flex; flex-wrap: wrap; gap: 4px 22px; margin: 12px 0 0; padding: 0; font-size: 13px; }
.facts div { display: flex; gap: 6px; }
.facts dt { color: var(--ink-3); }
.facts dd { margin: 0; font-weight: 550; }
.coverage { width: 470px; max-width: 100%; }
.coverage-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 8px; }
.coverage-head strong { font-size: 26px; line-height: 1; font-weight: 650; }
.coverage-head span { font-size: 13px; color: var(--ink-3); }
.facet-bars { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 5px 18px; margin: 0; padding: 0; list-style: none; }
.facet-bars li { display: grid; grid-template-columns: 96px minmax(40px, 1fr) 26px; align-items: center; gap: 8px; font-size: 12px; color: var(--ink-2); }
.facet-bars .bar { height: 6px; background: var(--rule-2); border-radius: 3px; overflow: hidden; }
.facet-bars .bar i { display: block; height: 100%; background: var(--accent); border-radius: 3px; }
.facet-bars b { font-weight: 600; text-align: right; color: var(--ink); }

/* Toolbar */
.toolbar {
  position: sticky; top: 0; z-index: 20;
  display: flex; flex-wrap: wrap; align-items: center; gap: 10px 20px;
  padding: 0 32px;
  background: var(--surface);
  border-bottom: 1px solid var(--rule);
}
.tabs { display: flex; flex-wrap: wrap; gap: 2px; margin-right: auto; }
.tab {
  appearance: none; border: 0; background: none; cursor: pointer;
  padding: 13px 12px 11px;
  border-bottom: 3px solid transparent;
  color: var(--ink-2); font-size: 14px; font-weight: 550;
}
.tab:hover { color: var(--ink); }
.tab[aria-selected="true"] { color: var(--ink); border-bottom-color: var(--accent); }
.tab .count { margin-left: 6px; font-size: 12px; font-weight: 600; color: var(--ink-3); }
.controls { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 0; }
.search { position: relative; }
.search input {
  width: 220px; padding: 7px 10px 7px 30px;
  border: 1px solid var(--rule); border-radius: 6px; background: var(--paper);
}
.search::before {
  content: ""; position: absolute; left: 10px; top: 50%; width: 10px; height: 10px; margin-top: -7px;
  border: 2px solid var(--ink-3); border-radius: 50%;
}
.search::after {
  content: ""; position: absolute; left: 20px; top: 50%; width: 6px; height: 2px; margin-top: 3px;
  background: var(--ink-3); transform: rotate(45deg);
}
.control-label { font-size: 13px; color: var(--ink-3); }
select, .btn {
  padding: 7px 10px; border: 1px solid var(--rule); border-radius: 6px;
  background: var(--surface); cursor: pointer; font-size: 14px;
}
.btn:hover, select:hover { border-color: var(--ink-3); }
.btn-primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); font-weight: 600; }
.btn-primary:hover { filter: brightness(1.08); border-color: var(--accent); }

/* Layout */
.layout { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
.layout.has-detail { grid-template-columns: minmax(0, 1fr) 380px; }
main { padding: 20px 32px 40px; min-width: 0; }
.view-intro { margin: 0 0 16px; color: var(--ink-2); max-width: 75ch; }
.empty { padding: 40px; text-align: center; color: var(--ink-2); border: 1px dashed var(--rule); border-radius: 8px; background: var(--surface); }

/* Legend */
.legend { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; margin: 0 0 14px; font-size: 13px; color: var(--ink-2); }
.legend .lg-title { font-weight: 650; color: var(--ink); }
.legend .lg-item { display: inline-flex; align-items: center; gap: 6px; }
.legend .sw { width: 22px; height: 14px; border-radius: 3px; border: 1px solid rgba(22, 35, 48, 0.18); }
.legend .sw.dashed { background: var(--surface); border: 1.5px dashed var(--ink-3); }
.legend .lg-note { flex-basis: 100%; font-size: 12px; color: var(--ink-3); }
.legend .hits { margin-left: auto; font-weight: 600; color: var(--ink); }

/* Capability map on survey paper */
.map-sheet {
  padding: 16px;
  border: 1px solid var(--rule);
  border-radius: 8px;
  background-color: var(--paper);
  background-image:
    linear-gradient(var(--grid) 1px, transparent 1px),
    linear-gradient(90deg, var(--grid) 1px, transparent 1px);
  background-size: 24px 24px;
  background-position: -1px -1px;
}
.map {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
  gap: 16px;
  align-items: start;
}
.l1 {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: 6px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.l1-head { display: flex; align-items: stretch; border-bottom: 1px solid var(--rule); }
.sheet {
  flex: 0 0 34px;
  display: flex; align-items: center; justify-content: center;
  background: var(--ink); color: var(--paper);
  font-weight: 700; font-size: 15px;
}
.cap {
  appearance: none; cursor: pointer; text-align: left;
  background: var(--heat, var(--surface));
  color: var(--heat-ink, var(--ink));
  border: 1px solid transparent;
}
.l1-name {
  flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 10px 12px;
  border: 0;
  font-weight: 650; font-size: 15px; line-height: 1.25;
}
.l2s { display: flex; flex-direction: column; gap: 8px; padding: 10px; }
.l2 { display: flex; flex-direction: column; gap: 6px; }
.l2 > .cap {
  display: grid; grid-template-columns: auto 1fr auto; align-items: baseline; gap: 8px;
  padding: 9px 10px;
  border: 1px solid var(--rule);
  border-radius: 5px;
  font-weight: 550; font-size: 14px; line-height: 1.25;
}
.l3s { display: flex; flex-wrap: wrap; gap: 5px; padding-left: 14px; }
.l3s .cap {
  display: inline-flex; align-items: baseline; gap: 6px;
  padding: 4px 8px;
  border: 1px solid var(--rule);
  border-radius: 4px;
  font-size: 12.5px; line-height: 1.25;
}
.gridref { font-size: 11px; font-weight: 600; opacity: 0.66; }
.hv { font-size: 12px; font-weight: 700; white-space: nowrap; }
.cap.na { background: repeating-linear-gradient(135deg, var(--surface) 0 5px, var(--rule-2) 5px 7px); color: var(--ink); }
.cap.zero { background: repeating-linear-gradient(135deg, #FCEFE7 0 5px, #EDC3AC 5px 7px); color: #3A2417; }
.cap.is-proposed { border-style: dashed; border-color: var(--ink-3); }
.l1-name.is-proposed { border: 0; box-shadow: inset 0 0 0 1.5px transparent; }
.l1.is-proposed { border-style: dashed; border-color: var(--ink-3); }
.cap:hover { box-shadow: 0 0 0 2px var(--accent); }
.cap.selected { box-shadow: 0 0 0 3px var(--accent); position: relative; z-index: 1; }
.cap.hit { box-shadow: 0 0 0 3px var(--mark); }
.cap.dim, .l1.dim { opacity: 0.35; }
.l1.dim .cap.dim { opacity: 1; }
.flash { animation: flash 1.2s ease-out 1; }
@keyframes flash { 0% { box-shadow: 0 0 0 6px var(--mark); } 100% { box-shadow: 0 0 0 3px var(--accent); } }

/* Tables */
.table-wrap { overflow-x: auto; background: var(--surface); border: 1px solid var(--rule); border-radius: 8px; }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th, td { padding: 9px 12px; text-align: left; vertical-align: top; border-bottom: 1px solid var(--rule-2); }
th { position: sticky; top: 0; background: var(--surface); font-size: 13px; font-weight: 650; color: var(--ink-2); white-space: nowrap; }
th button { appearance: none; border: 0; background: none; padding: 0; cursor: pointer; font-weight: inherit; color: inherit; }
th button::after { content: ""; display: inline-block; width: 0; height: 0; margin-left: 6px; vertical-align: middle; border: 4px solid transparent; opacity: 0.35; border-top-color: currentColor; transform: translateY(2px); }
th[aria-sort="ascending"] button::after { opacity: 1; border-top-color: transparent; border-bottom-color: currentColor; transform: translateY(-2px); }
th[aria-sort="descending"] button::after { opacity: 1; }
tr:last-child td { border-bottom: 0; }
tbody tr:hover { background: var(--accent-soft); }
td.muted, .muted { color: var(--ink-3); }
h2.section { margin: 28px 0 10px; font-size: 18px; font-weight: 650; }
h2.section:first-child { margin-top: 0; }

/* References and badges */
.ref {
  appearance: none; border: 0; background: none; padding: 0; cursor: pointer;
  display: inline-flex; align-items: baseline; gap: 6px;
  color: var(--accent); font-weight: 550; text-align: left;
}
.ref:hover { text-decoration: underline; }
.ref-suffix { color: var(--ink-3); font-weight: 400; }
.tdot { display: inline-block; width: 8px; height: 8px; border-radius: 2px; flex: 0 0 8px; transform: translateY(-1px); }
.t-identity { background: var(--t-identity); }
.t-experience { background: var(--t-experience); }
.t-capabilities { background: var(--t-capabilities); }
.t-organisation { background: var(--t-organisation); }
.t-applications { background: var(--t-applications); }
.t-information { background: var(--t-information); }
.t-value-streams { background: var(--t-value-streams); }
.t-change { background: var(--t-change); }
.refs { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0; padding: 0; list-style: none; }
.badge {
  display: inline-block; padding: 1px 8px; border-radius: 10px;
  font-size: 12px; font-weight: 600; white-space: nowrap;
  border: 1px solid var(--rule); background: var(--paper); color: var(--ink-2);
}
.badge.st-proposed { border-style: dashed; border-color: var(--ink-3); background: transparent; }
.badge.st-confirmed { background: var(--info-soft); border-color: transparent; color: var(--info); }
.badge.st-approved { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.badge.sev-warning { background: var(--warn-soft); border-color: transparent; color: var(--warn); }
.badge.sev-info { background: var(--info-soft); border-color: transparent; color: var(--info); }
.badge.d-invest { background: #DCEFE6; color: #1F5B40; border-color: transparent; }
.badge.d-tolerate { background: #ECEEF0; color: #3E4A54; border-color: transparent; }
.badge.d-migrate { background: #FBEBCF; color: #77500E; border-color: transparent; }
.badge.d-eliminate { background: #F7DED8; color: #8A2E1C; border-color: transparent; }

/* Cards for streams, org, goals, gaps */
.stack { display: flex; flex-direction: column; gap: 16px; }
.card { background: var(--surface); border: 1px solid var(--rule); border-radius: 8px; padding: 16px 18px; }
.card.is-proposed { border-style: dashed; border-color: var(--ink-3); }
.card h3 { margin: 0; font-size: 17px; font-weight: 650; }
.card h3 .ref { color: var(--ink); }
.card .desc { margin: 6px 0 0; color: var(--ink-2); max-width: 80ch; }
.card .row { display: flex; flex-wrap: wrap; gap: 6px 20px; margin-top: 12px; font-size: 14px; }
.card .row > div { min-width: 200px; }
.card .lbl { display: block; margin-bottom: 4px; font-size: 12.5px; color: var(--ink-3); }
.chevrons { display: flex; flex-wrap: wrap; gap: 4px; margin: 14px 0 4px; padding: 0; list-style: none; counter-reset: stage; }
.chevrons li {
  counter-increment: stage;
  position: relative; flex: 1 1 120px; min-width: 120px;
  padding: 10px 22px 10px 24px;
  background: var(--accent-soft); color: var(--ink);
  clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%, 14px 50%);
  font-size: 13.5px; font-weight: 600; line-height: 1.25;
}
.chevrons li:first-child { clip-path: polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%); padding-left: 14px; }
.chevrons li::before { content: counter(stage); display: block; font-size: 11px; font-weight: 700; color: var(--accent); }
.chevrons li small { display: block; margin-top: 2px; font-weight: 400; color: var(--ink-2); }
.chips { display: flex; flex-wrap: wrap; gap: 5px; }
.chips .cap { display: inline-flex; align-items: baseline; gap: 6px; padding: 4px 8px; border: 1px solid var(--rule); border-radius: 4px; font-size: 12.5px; }
.org-tree, .org-sub { list-style: none; margin: 0; padding: 0; }
.org-sub { margin-left: 22px; padding-left: 14px; border-left: 1px solid var(--rule); }
.org-tree li, .org-sub > li { margin: 10px 0; }
.org-tree .refs li { margin: 0; }
.purpose { margin: 0 0 18px; padding: 18px 20px; border-left: 4px solid var(--t-identity); background: var(--surface); border-radius: 0 8px 8px 0; font-size: 19px; line-height: 1.4; max-width: 70ch; }
.purpose .lbl { display: block; margin-bottom: 4px; font-size: 13px; color: var(--ink-3); }
.col-title { margin: 0 0 8px; font-size: 15px; font-weight: 650; color: var(--ink-2); }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px; align-items: start; }
.kpi { display: inline-block; margin-top: 8px; padding: 3px 8px; border-radius: 4px; background: var(--paper); font-size: 13px; font-weight: 600; }
.gap-summary { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
.gap-group h3 { display: flex; gap: 10px; align-items: baseline; }
.gap-group h3 .code { color: var(--ink-3); font-weight: 700; }
.gap-group ul { margin: 10px 0 0; padding: 0; list-style: none; }
.gap-group li { display: grid; grid-template-columns: 80px minmax(160px, 260px) 1fr; gap: 10px; padding: 6px 0; border-top: 1px solid var(--rule-2); font-size: 14px; }
.filter-row { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-size: 14px; }

/* Detail panel */
.detail {
  position: sticky; top: 49px;
  max-height: calc(100vh - 49px); overflow-y: auto;
  padding: 20px 22px 32px;
  background: var(--surface);
  border-left: 1px solid var(--rule);
}
.detail[hidden] { display: none; }
.detail-head { display: flex; align-items: flex-start; gap: 10px; }
.detail-type { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--ink-3); }
.detail h2 { margin: 4px 0 0; font-size: 21px; line-height: 1.2; font-weight: 650; }
.detail .close { margin-left: auto; flex: 0 0 auto; width: 32px; height: 32px; padding: 0; border: 1px solid var(--rule); border-radius: 6px; background: var(--surface); cursor: pointer; font-size: 18px; line-height: 1; }
.detail .desc { margin: 12px 0 0; color: var(--ink-2); }
.detail .prov { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin-top: 14px; font-size: 13px; }
.detail .source { flex-basis: 100%; color: var(--ink-3); overflow-wrap: anywhere; }
.detail dl { display: grid; grid-template-columns: 128px 1fr; gap: 6px 12px; margin: 18px 0 0; font-size: 14px; }
.detail dt { color: var(--ink-3); }
.detail dd { margin: 0; overflow-wrap: anywhere; }
.detail h3 { margin: 20px 0 6px; font-size: 13.5px; font-weight: 650; color: var(--ink-2); }
.detail .refs { flex-direction: column; gap: 4px; }
.meter { display: inline-flex; gap: 2px; vertical-align: middle; margin-right: 6px; }
.meter i { width: 10px; height: 10px; border-radius: 2px; background: var(--rule-2); }
.meter i.on { background: var(--accent); }
.detail .stages { margin: 0; padding-left: 20px; font-size: 14px; }

/* Footer */
footer { padding: 18px 32px 28px; border-top: 1px solid var(--rule); font-size: 13px; color: var(--ink-3); display: flex; flex-wrap: wrap; gap: 6px 24px; }
footer a { color: var(--ink-2); }
.poster-title { display: none; }
.fatal { margin: 40px auto; max-width: 640px; padding: 20px; border: 1px solid var(--warn); border-radius: 8px; background: var(--warn-soft); color: var(--ink); }

@media (max-width: 900px) {
  .masthead { grid-template-columns: 1fr; padding: 20px 16px 16px; }
  .coverage { width: auto; }
  .facet-bars { grid-template-columns: 1fr; }
  .toolbar { padding: 0 16px; position: static; }
  main { padding: 16px; }
  .layout.has-detail { grid-template-columns: minmax(0, 1fr); }
  .detail { position: fixed; left: 0; right: 0; bottom: 0; top: auto; max-height: 72vh; border-left: 0; border-top: 1px solid var(--rule); box-shadow: 0 -8px 30px rgba(0,0,0,0.18); z-index: 40; }
  .search input { width: 160px; }
  .tabs { flex-wrap: nowrap; overflow-x: auto; margin-right: 0; width: 100%; scrollbar-width: thin; }
  .tab { white-space: nowrap; }
  .gap-group li { grid-template-columns: 1fr; gap: 2px; }
}
@media (prefers-reduced-motion: reduce) { .flash { animation: none; } }

/* Print: the poster */
@page { size: A3 landscape; margin: 8mm; }
@media print {
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { background: #FFFFFF; font-size: 13px; }
  .masthead, .toolbar, .detail, footer, .no-print { display: none !important; }
  .layout, .layout.has-detail { display: block; }
  main { padding: 0; }
  .poster-title { display: flex; align-items: baseline; justify-content: space-between; gap: 20px; margin: 0 0 8px; }
  .poster-title h1 { margin: 0; font-size: 22px; font-weight: 650; }
  .poster-title span { font-size: 12px; color: #44535F; }
  .map-sheet { border: 0; padding: 0; background: none; }
  .l1 { box-shadow: none; break-inside: avoid; }
  .cap.dim, .l1.dim { opacity: 1; }
  .cap.hit, .cap.selected { box-shadow: none; }
  .table-wrap { overflow: visible; border: 0; }
  .card { break-inside: avoid; }
}
`;
