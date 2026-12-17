// Survey page stylesheet, in the look of the Map Viewer. Plain CSS in a raw string: no backticks, no "${" inside.
export const SURVEY_CSS = String.raw`
:root {
  --paper: #F2F5F4; --surface: #FFFFFF; --ink: #162330; --ink-2: #44535F; --ink-3: #5B6B75; --rule: #C6D0D5; --rule-2: #E0E6E8;
  --accent: #1D5C8F; --accent-ink: #FFFFFF; --accent-soft: #E1EBF3; --warn: #A84A16; --ok: #2E7D5B;
  --font: "Avenir Next", "Segoe UI Variable Text", "Segoe UI", "Ubuntu", "Cantarell", "Noto Sans", "Helvetica Neue", system-ui, sans-serif;
  color-scheme: light;
}
@media (prefers-color-scheme: dark) {
  :root {
    --paper: #0E1820; --surface: #15222C; --ink: #E3EBEF; --ink-2: #B4C3CC; --ink-3: #94A5B0; --rule: #2E404C; --rule-2: #22323D;
    --accent: #79AEDB; --accent-ink: #0E1820; --accent-soft: #1C3142; --warn: #F0A06E; --ok: #6CC49A;
    color-scheme: dark;
  }
}
*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
html { -webkit-text-size-adjust: 100%; scroll-padding-top: 130px; }
body { margin: 0; background: var(--paper); color: var(--ink); font-family: var(--font); font-size: 16px; line-height: 1.5; }
button, input, textarea { font: inherit; color: inherit; }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
header, main, footer { max-width: 900px; margin: 0 auto; padding: 0 20px; }
header { padding-top: 32px; padding-bottom: 20px; }
h1 { margin: 0 0 8px; font-size: 28px; line-height: 1.15; letter-spacing: -0.015em; }
header p { margin: 0 0 12px; color: var(--ink-2); max-width: 68ch; }
.role { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; margin-top: 16px; }
.role input { flex: 1 1 260px; max-width: 360px; }
.role small { flex-basis: 100%; color: var(--ink-3); }
input[type="text"], textarea { width: 100%; padding: 8px 10px; border: 1px solid var(--rule); border-radius: 6px; background: var(--surface); }
textarea { display: block; resize: vertical; min-height: 42px; }

.bar { position: sticky; top: 0; z-index: 5; background: var(--surface); border-bottom: 1px solid var(--rule); }
.bar .in { max-width: 900px; margin: 0 auto; padding: 10px 20px 8px; }
.bar .row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 18px; font-size: 14px; }
#progress { font-weight: 650; font-variant-numeric: tabular-nums; }
#saved { color: var(--ink-3); }
#saved.warn { color: var(--warn); font-weight: 600; }
.bar label { margin-left: auto; display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }
.track { height: 4px; margin: 8px 0 6px; border-radius: 2px; background: var(--rule-2); overflow: hidden; }
#bar { height: 100%; width: 0; background: var(--accent); transition: width 0.2s; }
#nav { display: flex; gap: 4px 16px; overflow-x: auto; font-size: 13px; white-space: nowrap; padding-bottom: 2px; }
#nav a { text-decoration: none; color: var(--ink-2); }
#nav a:hover { color: var(--accent); }
#nav a span { color: var(--ink-3); font-variant-numeric: tabular-nums; }
#nav a.done span { color: var(--ok); font-weight: 600; }

section { padding-top: 28px; }
h2 { margin: 0 0 12px; font-size: 20px; display: flex; align-items: baseline; gap: 12px; }
h2 .count { font-size: 14px; font-weight: 400; color: var(--ink-3); }
.card, .rate, .legend { background: var(--surface); border: 1px solid var(--rule-2); border-left: 3px solid var(--rule); border-radius: 8px; padding: 16px 18px; margin-bottom: 12px; }
.card.done, .rate.done { border-left-color: var(--ok); }
.only-open .card.done:not(:focus-within), .only-open .rate.done:not(:focus-within) { display: none; }
.meta { display: flex; gap: 14px; font-size: 13px; color: var(--ink-3); }
.meta .id { font-variant-numeric: tabular-nums; }
.card h3 { margin: 4px 0 6px; font-size: 17px; line-height: 1.4; font-weight: 600; overflow-wrap: anywhere; }
.why { margin: 0 0 8px; font-size: 14px; color: var(--ink-2); }
.proposal { margin: 10px 0; padding: 10px 14px; border-radius: 6px; background: var(--accent-soft); }
.proposal p { margin: 2px 0 0; overflow-wrap: anywhere; }
.label { font-size: 13px; color: var(--ink-2); }
.opts, .status { display: flex; flex-wrap: wrap; gap: 8px; margin: 12px 0; }
button { padding: 7px 14px; min-height: 36px; border: 1px solid var(--rule); border-radius: 6px; background: var(--surface); cursor: pointer; text-align: left; }
button:hover { border-color: var(--accent); }
button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.opt { border-radius: 18px; }

.legend { border-left-width: 1px; font-size: 14px; }
.legend summary { cursor: pointer; font-weight: 600; }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px 24px; margin-top: 10px; }
.cols ul { margin: 4px 0 0; padding: 0; list-style: none; color: var(--ink-2); }
.group { margin: 22px 0 10px; font-size: 16px; }
.rate { display: grid; grid-template-columns: 216px 216px minmax(0, 1fr); gap: 10px 24px; }
.rate .what, .rate input { grid-column: 1 / -1; }
.what p { margin: 2px 0 0; font-size: 14px; color: var(--ink-2); }
.scale { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.scale .label { flex-basis: 100%; }
.scale button { min-width: 36px; padding: 5px 9px; text-align: center; font-variant-numeric: tabular-nums; }

footer { padding-top: 28px; padding-bottom: 60px; }
footer .actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 12px 0; }
.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 600; }
.small { font-size: 13px; color: var(--ink-3); }
.empty { padding: 40px; text-align: center; border: 1px dashed var(--rule); border-radius: 8px; background: var(--surface); }
.nothing .bar, .nothing .role, .nothing .actions, .nothing #end { display: none; }
code { font-size: 0.92em; }
@media (max-width: 700px) { .rate { grid-template-columns: 1fr; } .bar label { margin-left: 0; } html { scroll-padding-top: 170px; } }
@media (prefers-reduced-motion: reduce) { #bar { transition: none; } }
@media print { .bar, .role, footer { display: none; } .card, .rate { break-inside: avoid; } }
`;
