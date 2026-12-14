// Map Viewer client script (runs in the browser).
// Kept as a raw string so the viewer works from `node` (type stripping) and from the esbuild bundle.
// Rules for this file: no backticks and no dollar-brace sequences inside the string, and never the
// closing script tag sequence.
export const VIEWER_JS = String.raw`
(function () {
  'use strict';

  /* ---------- data ---------- */
  var dataEl = document.getElementById('mme-data');
  var pack = {};
  try { pack = JSON.parse((dataEl && dataEl.textContent) || '{}') || {}; }
  catch (err) { return fatal('This map file is damaged: its data could not be read (' + err.message + '). Export it again with: mapmyenterprise export --format html'); }

  var model = pack.model || {};
  var org = model.organisation || {};
  var elements = Array.isArray(pack.elements) ? pack.elements.filter(function (e) { return e && e.id; }) : [];
  var relations = Array.isArray(pack.relations) ? pack.relations : [];
  var gaps = Array.isArray(pack.gaps) ? pack.gaps : [];
  var coverage = pack.coverage || null;

  var byId = Object.create(null);
  elements.forEach(function (e) { byId[e.id] = e; });
  var outRel = Object.create(null), inRel = Object.create(null), kids = Object.create(null), gapsBy = Object.create(null);
  relations.forEach(function (r) {
    if (!r || !byId[r.source] || !byId[r.target]) return;
    push(outRel, r.source, r); push(inRel, r.target, r);
  });
  elements.forEach(function (e) { if (e.parent && byId[e.parent]) push(kids, e.parent, e); });
  gaps.forEach(function (g) { if (g && g.element) push(gapsBy, g.element, g); });

  function push(m, k, v) { (m[k] || (m[k] = [])).push(v); }
  function ofType(t) { return elements.filter(function (e) { return e.type === t; }); }
  function outs(id, type) { return (outRel[id] || []).filter(function (r) { return !type || r.type === type; }); }
  function ins(id, type) { return (inRel[id] || []).filter(function (r) { return !type || r.type === type; }); }
  function field(e, k) { var f = e.fields || {}; return f[k] !== undefined && f[k] !== null ? f[k] : e[k]; }
  function assess(e) { return e.assessment || field(e, 'assessment') || {}; }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function childrenOf(id) { return kids[id] || []; }

  /* ---------- vocabulary ---------- */
  var TYPE = {
    goal: ['Goal', 'identity'], capability: ['Capability', 'capabilities'], value_stream: ['Value stream', 'value-streams'],
    process: ['Process', 'value-streams'], customer_segment: ['Customer segment', 'experience'], product: ['Product', 'experience'],
    channel: ['Channel', 'experience'], org_unit: ['Org unit', 'organisation'], role: ['Role', 'organisation'],
    partner: ['Partner', 'organisation'], information_object: ['Information object', 'information'],
    application: ['Application', 'applications'], technology: ['Technology', 'applications'], initiative: ['Initiative', 'change']
  };
  function typeLabel(t) { return TYPE[t] ? TYPE[t][0] : humanize(t); }
  function facetOf(t) { return TYPE[t] ? TYPE[t][1] : 'change'; }
  var FACETS = [['identity', 'Identity'], ['experience', 'Experience'], ['capabilities', 'Capabilities'], ['organisation', 'Organisation'],
    ['applications', 'Applications'], ['information', 'Information'], ['value-streams', 'Value streams'], ['change', 'Change']];
  var OCCASION = { baseline: 'Baseline map', 'nis2-dora': 'NIS2 / DORA', 'ai-adoption': 'AI adoption', 'erp-replacement': 'ERP replacement',
    'm-and-a': 'M&A', reorganisation: 'Reorganisation' };
  var OUT_LABEL = { responsible_for: 'Responsible for', supports: 'Supports', uses: 'Uses', accesses: 'Information', contributes_to: 'Contributes to',
    enables: 'Enables', runs_on: 'Runs on', changes: 'Changes', part_of: 'Part of' };
  var IN_LABEL = { responsible_for: 'Responsible', supports: 'Supported by', uses: 'Used by', accesses: 'Accessed by', contributes_to: 'Contributions from',
    enables: 'Enabled by', runs_on: 'Hosts', changes: 'Changed by', part_of: 'Contains' };
  var REL_ORDER = ['supports', 'responsible_for', 'accesses', 'uses', 'contributes_to', 'enables', 'runs_on', 'part_of', 'changes'];
  var GAP_TEXT = {
    G01: 'Leaf capability without supporting application', G02: 'Application without owner', G03: 'Information object without master system',
    G04: 'Level-1 capability without responsible unit', G05: 'Capability not assessed', G06: 'Goal without contributors',
    G07: 'Value stream without stages or capabilities', G08: 'Still proposed, not confirmed', G09: 'Application without lifecycle or disposition',
    G10: 'Product without enabling capability', G11: 'Orphan element without relations', G12: 'Proposed with low confidence',
    G13: 'Critical capability with a high gap'
  };
  var FIELD_LABEL = { kind: 'Kind', kpi: 'KPI', horizon: 'Horizon', vendor: 'Vendor', product_name: 'Product', hosting: 'Hosting',
    disposition: 'Disposition', users: 'Users', annual_cost: 'Annual cost', classification: 'Classification', personal_data: 'Personal data',
    headcount: 'Headcount', version: 'Version', state: 'State', start: 'Start', end: 'End', trigger: 'Trigger', value: 'Value',
    catalog_ref: 'From catalog' };
  var SPECIAL = { saas: 'SaaS', on_premise: 'On-premise', b2b: 'B2B', b2c: 'B2C', erp: 'ERP' };
  function humanize(v) {
    if (v === null || v === undefined || v === '') return '';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    var s = String(v);
    if (SPECIAL[s]) return SPECIAL[s];
    s = s.replace(/[_-]+/g, ' ');
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  /* ---------- capability tree and grid references ---------- */
  var caps = ofType('capability');
  var capRoots = caps.filter(function (c) { var p = c.parent && byId[c.parent]; return !p || p.type !== 'capability'; });
  var gridRef = Object.create(null);
  function letters(i) { var s = ''; i = i + 1; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function assignRefs(list, prefix, depth) {
    list.forEach(function (c, i) {
      var r = depth === 0 ? letters(i) : depth === 1 ? prefix + (i + 1) : prefix + '.' + (i + 1);
      gridRef[c.id] = r;
      assignRefs(childrenOf(c.id).filter(function (k) { return k.type === 'capability'; }), r, depth + 1);
    });
  }
  assignRefs(capRoots, '', 0);
  function supporters(id) { return ins(id, 'supports').map(function (r) { return r.source; }); }
  function subtreeSupport(id) {
    var seen = Object.create(null), n = 0;
    (function walk(x) {
      supporters(x).forEach(function (s) { if (!seen[s]) { seen[s] = 1; n++; } });
      childrenOf(x).forEach(function (k) { walk(k.id); });
    })(id);
    return n;
  }

  /* ---------- heatmaps (colour-blind-safe: single-hue ramps, one blue/orange diverging scale) ---------- */
  function steps(keys, colors, labels) { return keys.map(function (k, i) { return { key: k, color: colors[i], label: labels[i] }; }); }
  var HEATS = {
    none: { label: 'None' },
    maturity: {
      label: 'Maturity', na: 'Not assessed',
      get: function (e) { var v = num(assess(e).maturity); return v > 0 ? Math.min(5, Math.round(v)) : null; },
      steps: steps([1, 2, 3, 4, 5], ['#E3EEF7', '#B9D3E9', '#7FAED5', '#3F80B8', '#1C568C'], ['1 Initial', '2 Repeatable', '3 Defined', '4 Managed', '5 Optimised'])
    },
    importance: {
      label: 'Strategic importance', na: 'Not assessed',
      get: function (e) { var v = num(assess(e).importance); return v > 0 ? Math.min(5, Math.round(v)) : null; },
      steps: steps([1, 2, 3, 4, 5], ['#EEEAF5', '#D3C8E6', '#AE9CD0', '#8467B4', '#593E8E'], ['1 Commodity', '2 Low', '3 Medium', '4 High', '5 Differentiating'])
    },
    criticality: {
      label: 'Criticality', na: 'Not rated',
      get: function (e) { var v = assess(e).criticality; return v ? String(v) : null; },
      steps: steps(['none', 'low', 'medium', 'high'], ['#EEF1F2', '#F8E5B9', '#EFB46A', '#C9622A'], ['None', 'Low', 'Medium', 'High']),
      fmt: function (v) { return humanize(v); }
    },
    gap: {
      label: 'Gap (importance minus maturity)', na: 'Not assessed',
      note: 'Orange: the capability lags behind its importance. Blue: more mature than it needs to be.',
      get: function (e) { var a = assess(e), i = num(a.importance), m = num(a.maturity); return i > 0 && m > 0 ? Math.max(-3, Math.min(3, i - m)) : null; },
      raw: function (e) { var a = assess(e); return num(a.importance) - num(a.maturity); },
      steps: steps([-3, -2, -1, 0, 1, 2, 3], ['#2B5F91', '#6F9CC6', '#BBD2E6', '#ECEDE8', '#F5CFA0', '#E8954B', '#B85A1E'],
        ['\u22123 or less', '\u22122', '\u22121', '0 balanced', '+1', '+2', '+3 or more']),
      fmt: function (v, e) { var r = HEATS.gap.raw(e); return r > 0 ? '+' + r : r < 0 ? '\u2212' + Math.abs(r) : '0'; }
    },
    apps: {
      label: 'Application support', na: '',
      note: 'Applications and technologies that support the capability or one of its sub-capabilities.',
      get: function (e) { return Math.min(4, subtreeSupport(e.id)); },
      steps: [{ key: 0, cls: 'zero', label: 'None' }].concat(steps([1, 2, 3, 4], ['#D5ECE6', '#93CDBE', '#4FA592', '#1F6F61'], ['1', '2', '3', '4 or more'])),
      fmt: function (v, e) { var n = subtreeSupport(e.id); return n === 1 ? '1 app' : n + ' apps'; }
    },
    status: {
      label: 'Status', na: '',
      get: function (e) { return e.status || 'proposed'; },
      steps: steps(['proposed', 'confirmed', 'approved'], ['#FFF4D6', '#D7E7F3', '#2E6A9E'], ['Proposed', 'Confirmed', 'Approved']),
      fmt: function () { return ''; }
    }
  };
  var HEAT_ORDER = ['none', 'maturity', 'importance', 'criticality', 'gap', 'apps', 'status'];
  function inkFor(hex) {
    var c = hex.replace('#', ''); var r = parseInt(c.substr(0, 2), 16) / 255, g = parseInt(c.substr(2, 2), 16) / 255, b = parseInt(c.substr(4, 2), 16) / 255;
    function lin(x) { return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }
    var L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return L > 0.36 ? '#162330' : '#FFFFFF';
  }
  function applyHeat(node, e) {
    node.classList.remove('na', 'zero');
    node.style.removeProperty('--heat'); node.style.removeProperty('--heat-ink');
    var H = HEATS[state.heat];
    if (!H || !H.get) return '';
    var v = H.get(e);
    if (v === null || v === undefined) { node.classList.add('na'); return ''; }
    var st = null;
    for (var i = 0; i < H.steps.length; i++) if (H.steps[i].key === v) st = H.steps[i];
    if (!st) { node.classList.add('na'); return ''; }
    if (st.cls) node.classList.add(st.cls);
    else { node.style.setProperty('--heat', st.color); node.style.setProperty('--heat-ink', inkFor(st.color)); }
    return H.fmt ? H.fmt(v, e) : String(v);
  }

  /* ---------- state and URL hash ---------- */
  var TABS = [
    ['map', 'Capability map'], ['apps', 'Applications'], ['info', 'Information'], ['streams', 'Value streams'],
    ['org', 'Organisation'], ['goals', 'Goals & customers'], ['gaps', 'Gaps'], ['all', 'All elements']
  ];
  var TAB_IDS = TABS.map(function (t) { return t[0]; });
  var anyMaturity = caps.some(function (c) { return num(assess(c).maturity) > 0; });
  var state = { tab: 'map', heat: anyMaturity ? 'maturity' : 'status', sel: null, q: '' };
  function readHash() {
    var p = new URLSearchParams(location.hash.replace(/^#/, ''));
    var t = p.get('tab'), hm = p.get('heat'), s = p.get('sel');
    state.tab = TAB_IDS.indexOf(t) >= 0 ? t : 'map';
    if (hm && HEATS[hm]) state.heat = hm;
    state.sel = s && byId[s] ? s : null;
    state.q = p.get('q') || '';
  }
  function writeHash() {
    var p = new URLSearchParams();
    p.set('tab', state.tab); p.set('heat', state.heat);
    if (state.sel) p.set('sel', state.sel);
    if (state.q) p.set('q', state.q);
    var h = '#' + p.toString();
    try { history.replaceState(null, '', h); } catch (err) { /* file:// in some browsers */ }
  }

  /* ---------- DOM helpers ---------- */
  function h(tag, attrs, children) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : String(v));
    });
    add(n, children);
    return n;
  }
  function add(n, c) {
    if (c === null || c === undefined || c === false || c === '') return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(n, x); }); return; }
    n.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function tdot(type) { return h('span', { class: 'tdot t-' + facetOf(type), 'aria-hidden': 'true' }); }
  function ref(id, suffix) {
    var e = byId[id];
    if (!e) return h('span', { class: 'muted', text: id });
    return h('button', { type: 'button', class: 'ref', 'data-id': id, title: typeLabel(e.type) + ': ' + (e.name || id) },
      [tdot(e.type), e.name || id, suffix ? h('span', { class: 'ref-suffix', text: suffix }) : null]);
  }
  function refList(items) {
    if (!items.length) return h('span', { class: 'muted', text: 'None' });
    return h('ul', { class: 'refs' }, items.map(function (it) { return h('li', null, typeof it === 'string' ? ref(it) : ref(it.id, it.suffix)); }));
  }
  function statusBadge(e) { var s = e.status || 'proposed'; return h('span', { class: 'badge st-' + s, text: humanize(s) }); }
  function matches(e) {
    var q = state.q.trim().toLowerCase();
    if (!q) return true;
    var s = [e.name, e.id, e.description, e.owner, e.source].join(' ').toLowerCase();
    return s.indexOf(q) >= 0;
  }
  function fmtDate(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function ownerNode(e) {
    if (!e.owner) return null;
    return byId[e.owner] ? ref(e.owner) : document.createTextNode(String(e.owner));
  }

  /* ---------- masthead ---------- */
  function renderMasthead() {
    var title = org.name || model.name || 'Enterprise map';
    document.title = title + ' \u2013 enterprise map';
    var mh = document.getElementById('masthead');
    var facts = [];
    if (model.occasion) facts.push(['Occasion', OCCASION[model.occasion] || humanize(model.occasion)]);
    if (org.industry) facts.push(['Industry', humanize(org.industry)]);
    if (org.size) facts.push(['Size', org.size]);
    if (org.country) facts.push(['Country', org.country]);
    facts.push(['Elements', String(elements.length)]);
    if (pack.generated_at) facts.push(['Generated', fmtDate(pack.generated_at)]);
    var left = h('div', null, [
      h('h1', { text: title }),
      model.name && model.name !== title ? h('p', { class: 'mapname', text: model.name }) : null,
      model.description ? h('p', { class: 'mapname', text: model.description }) : null,
      h('dl', { class: 'facts' }, facts.map(function (f) { return h('div', null, [h('dt', { text: f[0] }), h('dd', { text: f[1] })]); }))
    ]);
    var right = null;
    if (coverage && coverage.facets) {
      var rows = FACETS.filter(function (f) { return coverage.facets[f[0]]; }).map(function (f) {
        var sc = Math.max(0, Math.min(100, num(coverage.facets[f[0]].score)));
        return h('li', { title: f[1] + ': ' + sc + ' of 100' }, [h('span', { text: f[1] }), h('span', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: 'width:' + sc + '%' })), h('b', { text: String(sc) })]);
      });
      right = h('section', { class: 'coverage', 'aria-label': 'Coverage' }, [
        h('div', { class: 'coverage-head' }, [h('strong', { text: String(num(coverage.overall)) }), h('span', { text: 'of 100 coverage across facets' })]),
        h('ul', { class: 'facet-bars' }, rows)
      ]);
    }
    mh.textContent = '';
    add(mh, [left, right]);
  }
  function posterTitle() {
    var title = org.name || model.name || 'Enterprise map';
    var H = HEATS[state.heat];
    var sub = [model.name && model.name !== title ? model.name : '', H && H.steps ? 'Heatmap: ' + H.label : '',
      pack.generated_at ? 'Generated ' + fmtDate(pack.generated_at) : '', 'mapmyenterprise.com'].filter(Boolean);
    return h('div', { class: 'poster-title' }, [h('h1', { text: title + ': capability map' }), h('span', { text: sub.join('   |   ') })]);
  }

  /* ---------- tabs ---------- */
  function tabCount(id) {
    if (id === 'map') return caps.length;
    if (id === 'apps') return ofType('application').length + ofType('technology').length;
    if (id === 'info') return ofType('information_object').length;
    if (id === 'streams') return ofType('value_stream').length;
    if (id === 'org') return ofType('org_unit').length + ofType('role').length + ofType('partner').length;
    if (id === 'goals') return ofType('goal').length + ofType('customer_segment').length + ofType('product').length + ofType('channel').length;
    if (id === 'gaps') return gaps.length;
    return elements.length;
  }
  function renderTabs() {
    var tl = document.getElementById('tabs');
    tl.textContent = '';
    TABS.forEach(function (t) {
      var sel = state.tab === t[0];
      tl.appendChild(h('button', {
        type: 'button', role: 'tab', id: 'tab-' + t[0], class: 'tab', 'aria-selected': sel ? 'true' : 'false',
        'aria-controls': 'view', tabindex: sel ? '0' : '-1',
        onclick: function () { setTab(t[0]); }
      }, [t[1], h('span', { class: 'count', text: String(tabCount(t[0])) })]));
    });
  }
  function setTab(id, focus) {
    state.tab = id; writeHash(); renderTabs(); renderView();
    if (focus) { var b = document.getElementById('tab-' + id); if (b) b.focus(); }
  }

  /* ---------- legend ---------- */
  function legend(hits) {
    var H = HEATS[state.heat];
    var items = [];
    if (H && H.steps) {
      items.push(h('span', { class: 'lg-title', text: H.label }));
      H.steps.forEach(function (s) {
        var sw = h('span', { class: 'sw' + (s.cls ? ' cap ' + s.cls : ''), 'aria-hidden': 'true' });
        if (s.color) sw.style.background = s.color;
        items.push(h('span', { class: 'lg-item' }, [sw, s.label]));
      });
      if (H.na) items.push(h('span', { class: 'lg-item' }, [h('span', { class: 'sw cap na', 'aria-hidden': 'true' }), H.na]));
    } else {
      items.push(h('span', { class: 'lg-title', text: 'No heatmap' }));
    }
    items.push(h('span', { class: 'lg-item' }, [h('span', { class: 'sw dashed', 'aria-hidden': 'true' }), 'Dashed: proposed, not yet confirmed']));
    if (state.q) items.push(h('span', { class: 'hits', text: hits === 1 ? '1 match' : hits + ' matches' }));
    if (H && H.note) items.push(h('span', { class: 'lg-note', text: H.note }));
    return h('div', { class: 'legend', role: 'note', 'aria-label': 'Legend' }, items);
  }

  /* ---------- views ---------- */
  var view = document.getElementById('view');
  function renderView() {
    view.textContent = '';
    var hs = document.getElementById('heat');
    hs.disabled = !(state.tab === 'map' || state.tab === 'streams');
    var fn = { map: viewMap, apps: viewApps, info: viewInfo, streams: viewStreams, org: viewOrg, goals: viewGoals, gaps: viewGaps, all: viewAll }[state.tab];
    add(view, fn());
    view.setAttribute('aria-labelledby', 'tab-' + state.tab);
    markSelected();
  }

  function capButton(c, cls) {
    var b = h('button', { type: 'button', class: 'cap ' + cls + (c.status === 'proposed' || !c.status ? ' is-proposed' : ''), 'data-id': c.id,
      title: (gridRef[c.id] ? gridRef[c.id] + ' ' : '') + c.name });
    var hv = applyHeat(b, c);
    if (state.q) b.classList.add(matches(c) ? 'hit' : 'dim');
    return { node: b, hv: hv };
  }
  function subtreeMatches(c) { if (matches(c)) return true; return childrenOf(c.id).some(subtreeMatches); }

  function viewMap() {
    if (!caps.length) return h('p', { class: 'empty', text: 'This map has no capabilities yet. Run the capabilities phase (/mapmyenterprise capabilities) to start from a catalog.' });
    var hits = state.q ? caps.filter(matches).length : 0;
    var blocks = capRoots.map(function (c1) {
      var head = capButton(c1, 'l1-name');
      add(head.node, [h('span', { text: c1.name }), head.hv ? h('span', { class: 'hv', text: head.hv }) : null]);
      var l2 = childrenOf(c1.id).filter(function (k) { return k.type === 'capability'; }).map(function (c2) {
        var t = capButton(c2, 'tile');
        add(t.node, [h('span', { class: 'gridref', text: gridRef[c2.id] }), h('span', { text: c2.name }), h('span', { class: 'hv', text: t.hv })]);
        var l3 = childrenOf(c2.id).filter(function (k) { return k.type === 'capability'; }).map(function (c3) {
          var x = capButton(c3, 'chip');
          add(x.node, [h('span', { class: 'gridref', text: gridRef[c3.id] }), h('span', { text: c3.name }), x.hv ? h('span', { class: 'hv', text: x.hv }) : null]);
          return x.node;
        });
        return h('div', { class: 'l2' }, [t.node, l3.length ? h('div', { class: 'l3s' }, l3) : null]);
      });
      var cls = 'l1' + (c1.status === 'proposed' || !c1.status ? ' is-proposed' : '') + (state.q && !subtreeMatches(c1) ? ' dim' : '');
      return h('section', { class: cls, 'aria-label': gridRef[c1.id] + ' ' + c1.name }, [
        h('div', { class: 'l1-head' }, [h('span', { class: 'sheet', 'aria-hidden': 'true', text: gridRef[c1.id] }), head.node]),
        l2.length ? h('div', { class: 'l2s' }, l2) : null
      ]);
    });
    return h('div', { id: 'poster' }, [
      posterTitle(),
      legend(hits),
      h('div', { class: 'map-sheet' }, h('div', { class: 'map' }, blocks))
    ]);
  }

  var sortState = Object.create(null);
  function table(id, cols, rows, caption) {
    var st = sortState[id] || { col: 0, dir: 1 };
    var sorted = rows.slice().sort(function (a, b) {
      var va = cols[st.col].sort(a), vb = cols[st.col].sort(b);
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * st.dir;
      return String(va || '').localeCompare(String(vb || ''), 'en', { numeric: true }) * st.dir;
    });
    var thead = h('thead', null, h('tr', null, cols.map(function (c, i) {
      return h('th', { scope: 'col', 'aria-sort': st.col === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none' },
        h('button', { type: 'button', onclick: function () { sortState[id] = { col: i, dir: st.col === i ? -st.dir : 1 }; renderView(); } }, c.label));
    })));
    var tbody = h('tbody', null, sorted.length ? sorted.map(function (r) {
      return h('tr', null, cols.map(function (c) { return h('td', null, c.cell(r)); }));
    }) : h('tr', null, h('td', { colspan: String(cols.length), class: 'muted', text: state.q ? 'Nothing matches "' + state.q + '".' : 'Nothing recorded yet.' })));
    return h('div', { class: 'table-wrap' }, h('table', null, [caption ? h('caption', { class: 'sr-only', text: caption }) : null, thead, tbody]));
  }
  function nameCol() { return { label: 'Name', sort: function (e) { return e.name; }, cell: function (e) { return ref(e.id); } }; }
  function statusCol() { return { label: 'Status', sort: function (e) { return e.status; }, cell: statusBadge }; }
  function textCol(label, get) { return { label: label, sort: get, cell: function (e) { var v = get(e); return v === '' || v === null || v === undefined ? h('span', { class: 'muted', text: '\u2013' }) : String(v); } }; }

  function viewApps() {
    var apps = ofType('application').filter(matches), tech = ofType('technology').filter(matches);
    var appCols = [nameCol(),
      textCol('Vendor', function (e) { return [field(e, 'vendor'), field(e, 'product_name')].filter(Boolean).join(' '); }),
      textCol('Hosting', function (e) { return humanize(field(e, 'hosting')); }),
      textCol('Lifecycle', function (e) { return humanize(e.lifecycle); }),
      { label: 'Disposition', sort: function (e) { return field(e, 'disposition') || ''; }, cell: function (e) { var d = field(e, 'disposition'); return d ? h('span', { class: 'badge d-' + d, text: humanize(d) }) : h('span', { class: 'muted', text: '\u2013' }); } },
      { label: 'Supports', sort: function (e) { return outs(e.id, 'supports').length; }, cell: function (e) { return refList(outs(e.id, 'supports').map(function (r) { return r.target; })); } },
      { label: 'Owner', sort: function (e) { return e.owner || ''; }, cell: function (e) { return ownerNode(e) || h('span', { class: 'muted', text: '\u2013' }); } },
      statusCol()];
    var techCols = [nameCol(),
      textCol('Kind', function (e) { return humanize(field(e, 'kind')); }),
      textCol('Vendor', function (e) { return [field(e, 'vendor'), field(e, 'version')].filter(Boolean).join(' '); }),
      { label: 'Hosts', sort: function (e) { return ins(e.id, 'runs_on').length; }, cell: function (e) { return refList(ins(e.id, 'runs_on').map(function (r) { return r.source; })); } },
      statusCol()];
    return [h('h2', { class: 'section', text: 'Applications' }), table('apps', appCols, apps, 'Applications'),
      h('h2', { class: 'section', text: 'Technology' }), table('tech', techCols, tech, 'Technology')];
  }

  function viewInfo() {
    var objs = ofType('information_object').filter(matches);
    function accessors(e, master) {
      return ins(e.id, 'accesses').filter(function (r) { return master ? r.mode === 'master' : r.mode !== 'master'; })
        .map(function (r) { return { id: r.source, suffix: master ? '' : (r.mode || 'read') }; });
    }
    var cols = [nameCol(),
      textCol('Classification', function (e) { return humanize(field(e, 'classification')); }),
      textCol('Personal data', function (e) { var p = field(e, 'personal_data'); return p === undefined || p === null ? '' : humanize(!!p); }),
      { label: 'Master system', sort: function (e) { return accessors(e, true).length; }, cell: function (e) { var m = accessors(e, true); return m.length ? refList(m) : h('span', { class: 'badge sev-warning', text: 'None' }); } },
      { label: 'Accessed by', sort: function (e) { return accessors(e, false).length; }, cell: function (e) { return refList(accessors(e, false)); } },
      statusCol()];
    return [h('p', { class: 'view-intro', text: 'Core business data, the system that is master for it, and who else creates, reads or updates it.' }), table('info', cols, objs, 'Information objects')];
  }

  function capChips(ids) {
    if (!ids.length) return h('span', { class: 'muted', text: 'None' });
    return h('div', { class: 'chips' }, ids.map(function (id) {
      var e = byId[id];
      if (e.type !== 'capability') return ref(id);
      var b = capButton(e, 'chip');
      add(b.node, [h('span', { class: 'gridref', text: gridRef[id] || '' }), h('span', { text: e.name }), b.hv ? h('span', { class: 'hv', text: b.hv }) : null]);
      return b.node;
    }));
  }

  function viewStreams() {
    var vs = ofType('value_stream').filter(function (v) { return matches(v) || ins(v.id, 'part_of').some(function (r) { return matches(byId[r.source]); }); });
    if (!vs.length) return h('p', { class: 'empty', text: state.q ? 'No value stream matches "' + state.q + '".' : 'No value streams yet. Phase 8 (value streams) captures the 3 to 7 that matter most.' });
    var cards = vs.map(function (v) {
      var stages = field(v, 'stages') || [];
      var trig = field(v, 'trigger'), val = field(v, 'value');
      return h('article', { class: 'card' + (v.status === 'proposed' ? ' is-proposed' : '') }, [
        h('h3', null, ref(v.id)),
        v.description ? h('p', { class: 'desc', text: v.description }) : null,
        stages.length ? h('ol', { class: 'chevrons', 'aria-label': 'Stages' }, stages.map(function (s) {
          var nm = typeof s === 'string' ? s : s.name;
          return h('li', null, [nm, s && s.description ? h('small', { text: s.description }) : null]);
        })) : h('p', { class: 'muted', text: 'No stages recorded.' }),
        h('div', { class: 'row' }, [
          trig ? h('div', null, [h('span', { class: 'lbl', text: 'Trigger' }), trig]) : null,
          val ? h('div', null, [h('span', { class: 'lbl', text: 'Value delivered' }), val]) : null
        ]),
        h('div', { class: 'row' }, [
          h('div', { style: 'flex:2 1 360px' }, [h('span', { class: 'lbl', text: 'Uses capabilities' }), capChips(outs(v.id, 'uses').map(function (r) { return r.target; }))]),
          h('div', null, [h('span', { class: 'lbl', text: 'Processes' }), refList(ins(v.id, 'part_of').map(function (r) { return r.source; }))]),
          h('div', null, [h('span', { class: 'lbl', text: 'Contributes to' }), refList(outs(v.id, 'contributes_to').map(function (r) { return r.target; }))])
        ])
      ]);
    });
    var hasHeat = HEATS[state.heat] && HEATS[state.heat].steps;
    return [hasHeat ? legend(0) : null, h('div', { class: 'stack' }, cards)];
  }

  function respChips(e) { return refList(outs(e.id, 'responsible_for').map(function (r) { return r.target; })); }
  function viewOrg() {
    var units = ofType('org_unit');
    var roots = units.filter(function (u) { var p = u.parent && byId[u.parent]; return !p || p.type !== 'org_unit'; });
    function unitNode(u) {
      var roles = ins(u.id, 'part_of').map(function (r) { return byId[r.source]; }).filter(function (r) { return r.type === 'role'; });
      var sub = childrenOf(u.id).filter(function (k) { return k.type === 'org_unit'; });
      var visible = matches(u) || roles.some(matches);
      var facts = [humanize(field(u, 'kind')), field(u, 'headcount') ? field(u, 'headcount') + ' people' : ''].filter(Boolean).join(', ');
      return h('li', null, [
        visible ? h('article', { class: 'card' + (u.status === 'proposed' ? ' is-proposed' : '') }, [
          h('h3', null, ref(u.id)), facts ? h('p', { class: 'desc', text: facts }) : null,
          h('div', { class: 'row' }, [
            h('div', null, [h('span', { class: 'lbl', text: 'Responsible for' }), respChips(u)]),
            h('div', null, [h('span', { class: 'lbl', text: 'Roles' }), roles.length ? h('ul', { class: 'refs' }, roles.map(function (r) {
              var n = outs(r.id, 'responsible_for').length;
              return h('li', null, ref(r.id, n ? 'responsible for ' + n : ''));
            })) : h('span', { class: 'muted', text: 'None' })])
          ])
        ]) : null,
        sub.length ? h('ul', { class: 'org-sub' }, sub.map(unitNode)) : null
      ]);
    }
    var looseRoles = ofType('role').filter(function (r) { return !outs(r.id, 'part_of').length && matches(r); });
    var partners = ofType('partner').filter(matches);
    var out = [h('h2', { class: 'section', text: 'Organisation units and roles' })];
    out.push(units.length ? h('ul', { class: 'org-tree' }, roots.map(unitNode)) : h('p', { class: 'empty', text: 'No organisation units yet. Phase 5 (organisation) adds them with ownership per capability.' }));
    if (looseRoles.length) {
      out.push(h('h2', { class: 'section', text: 'Roles without a unit' }));
      out.push(table('roles', [nameCol(), { label: 'Responsible for', sort: function (e) { return outs(e.id, 'responsible_for').length; }, cell: respChips }, statusCol()], looseRoles, 'Roles'));
    }
    out.push(h('h2', { class: 'section', text: 'Partners' }));
    out.push(table('partners', [nameCol(), textCol('Kind', function (e) { return humanize(field(e, 'kind')); }),
      { label: 'Responsible for', sort: function (e) { return outs(e.id, 'responsible_for').length; }, cell: respChips }, statusCol()], partners, 'Partners'));
    return out;
  }

  function viewGoals() {
    var goals = ofType('goal');
    var purpose = goals.filter(function (g) { return field(g, 'kind') === 'purpose'; });
    var rest = goals.filter(function (g) { return field(g, 'kind') !== 'purpose' && matches(g); });
    var out = [];
    purpose.forEach(function (p) {
      out.push(h('blockquote', { class: 'purpose' }, [h('span', { class: 'lbl', text: 'Purpose' }), h('button', { type: 'button', class: 'ref', 'data-id': p.id, style: 'color:inherit;font-weight:500' }, p.description || p.name)]));
    });
    var goalCards = rest.map(function (g) {
      var kpi = field(g, 'kpi'), hz = field(g, 'horizon');
      return h('article', { class: 'card' + (g.status === 'proposed' ? ' is-proposed' : '') }, [
        h('h3', null, ref(g.id, humanize(field(g, 'kind') || 'goal'))),
        g.description ? h('p', { class: 'desc', text: g.description }) : null,
        kpi || hz ? h('span', { class: 'kpi', text: [kpi, hz ? 'by ' + hz : ''].filter(Boolean).join(', ') }) : null,
        h('div', { class: 'row' }, h('div', null, [h('span', { class: 'lbl', text: 'Contributions from' }), refList(ins(g.id, 'contributes_to').map(function (r) { return r.source; }))]))
      ]);
    });
    out.push(h('h2', { class: 'section', text: 'Goals and outcomes' }));
    out.push(goalCards.length ? h('div', { class: 'cols' }, goalCards) : h('p', { class: 'empty', text: 'No goals yet. Phase 3 (identity) asks for purpose, goals and outcomes.' }));
    var segs = ofType('customer_segment').filter(matches), prods = ofType('product').filter(matches), chans = ofType('channel').filter(matches);
    out.push(h('h2', { class: 'section', text: 'Customers, products and channels' }));
    out.push(h('div', { class: 'cols' }, [
      h('div', null, [h('h3', { class: 'col-title', text: 'Customer segments' }), table('segs', [nameCol(), textCol('Kind', function (e) { return humanize(field(e, 'kind')); }),
        { label: 'Uses', sort: function (e) { return outs(e.id, 'uses').length; }, cell: function (e) { return refList(outs(e.id, 'uses').map(function (r) { return r.target; })); } }], segs, 'Customer segments')]),
      h('div', null, [h('h3', { class: 'col-title', text: 'Products and services' }), table('prods', [nameCol(), textCol('Kind', function (e) { return humanize(field(e, 'kind')); }),
        { label: 'Enabled by', sort: function (e) { return ins(e.id, 'enables').length; }, cell: function (e) { return refList(ins(e.id, 'enables').map(function (r) { return r.source; })); } }], prods, 'Products')]),
      h('div', null, [h('h3', { class: 'col-title', text: 'Channels' }), table('chans', [nameCol(), textCol('Kind', function (e) { return humanize(field(e, 'kind')); }),
        { label: 'Used by', sort: function (e) { return ins(e.id, 'uses').length; }, cell: function (e) { return refList(ins(e.id, 'uses').map(function (r) { return r.source; })); } }], chans, 'Channels')])
    ]));
    return out;
  }

  function viewGaps() {
    if (!gaps.length) return h('p', { class: 'empty', text: 'No gaps reported. Run the review phase or mapmyenterprise gaps to check the map.' });
    var q = state.q.trim().toLowerCase();
    var list = gaps.filter(function (g) {
      if (!q) return true;
      var e = byId[g.element];
      return [g.code, g.message, g.element, e ? e.name : ''].join(' ').toLowerCase().indexOf(q) >= 0;
    });
    var nWarn = list.filter(function (g) { return g.severity === 'warning'; }).length;
    var groups = Object.create(null), codes = [];
    list.forEach(function (g) { if (!groups[g.code]) { groups[g.code] = []; codes.push(g.code); } groups[g.code].push(g); });
    codes.sort();
    var sev = { error: 0, warning: 1, info: 2 };
    return [
      h('div', { class: 'gap-summary' }, [
        h('span', { class: 'badge sev-warning', text: nWarn + (nWarn === 1 ? ' warning' : ' warnings') }),
        h('span', { class: 'badge sev-info', text: (list.length - nWarn) + ' info' }),
        h('span', { class: 'muted', text: 'Warnings point at missing links that weaken decisions. Info items are to-dos for the next interview.' })
      ]),
      h('div', { class: 'stack' }, codes.map(function (code) {
        var items = groups[code].slice().sort(function (a, b) { return (sev[a.severity] || 3) - (sev[b.severity] || 3); });
        return h('section', { class: 'card gap-group' }, [
          h('h3', null, [h('span', { class: 'code', text: code }), GAP_TEXT[code] || 'Gap', h('span', { class: 'muted', text: String(items.length) })]),
          h('ul', null, items.map(function (g) {
            return h('li', null, [h('span', null, h('span', { class: 'badge sev-' + g.severity, text: humanize(g.severity) })), h('span', null, ref(g.element)), h('span', { class: 'muted', text: g.message || '' })]);
          }))
        ]);
      }))
    ];
  }

  var allType = '';
  function viewAll() {
    var types = Object.keys(TYPE).filter(function (t) { return ofType(t).length; });
    var sel = h('select', { id: 'type-filter', onchange: function (ev) { allType = ev.target.value; renderView(); } },
      [h('option', { value: '', text: 'All types' })].concat(types.map(function (t) { return h('option', { value: t, text: typeLabel(t) + ' (' + ofType(t).length + ')' }); })));
    sel.value = allType;
    var rows = elements.filter(function (e) { return (!allType || e.type === allType) && matches(e); });
    var cols = [
      { label: 'Type', sort: function (e) { return typeLabel(e.type); }, cell: function (e) { return h('span', { class: 'detail-type' }, [tdot(e.type), typeLabel(e.type)]); } },
      nameCol(), textCol('Id', function (e) { return e.id; }), statusCol(),
      textCol('Confidence', function (e) { return humanize(e.confidence); }), textCol('Source', function (e) { return e.source; })
    ];
    return [h('div', { class: 'filter-row' }, [h('label', { for: 'type-filter', text: 'Show' }), sel, h('span', { class: 'muted', text: rows.length + ' of ' + elements.length + ' elements' })]), table('all', cols, rows, 'All elements')];
  }

  /* ---------- detail panel ---------- */
  var detail = document.getElementById('detail');
  var layout = document.getElementById('layout');
  function meter(v) { var m = h('span', { class: 'meter', 'aria-hidden': 'true' }); for (var i = 1; i <= 5; i++) m.appendChild(h('i', { class: i <= v ? 'on' : '' })); return m; }
  function renderDetail() {
    var e = state.sel && byId[state.sel];
    if (!e) { detail.hidden = true; layout.classList.remove('has-detail'); return; }
    detail.hidden = false; layout.classList.add('has-detail');
    detail.textContent = '';
    var facts = [];
    function fact(label, value) { if (value === null || value === undefined || value === '') return; facts.push(h('dt', { text: label }), h('dd', null, value)); }
    if (e.type === 'capability') {
      fact('Grid reference', gridRef[e.id]);
      fact('Level', e.level || field(e, 'level'));
      var a = assess(e);
      if (num(a.maturity) > 0) fact('Maturity', [meter(num(a.maturity)), num(a.maturity) + ' of 5']);
      else fact('Maturity', h('span', { class: 'muted', text: 'Not assessed' }));
      if (num(a.importance) > 0) fact('Importance', [meter(num(a.importance)), num(a.importance) + ' of 5']);
      else fact('Importance', h('span', { class: 'muted', text: 'Not assessed' }));
      if (a.criticality) fact('Criticality', humanize(a.criticality));
      if (num(a.importance) > 0 && num(a.maturity) > 0) { var gp = num(a.importance) - num(a.maturity); fact('Gap', (gp > 0 ? '+' : '') + gp); }
      if (a.note) fact('Assessment note', a.note);
    }
    fact('Owner', ownerNode(e));
    if (e.lifecycle) fact('Lifecycle', humanize(e.lifecycle));
    var f = e.fields || {};
    Object.keys(f).forEach(function (k) {
      if (k === 'stages' || k === 'assessment' || k === 'level') return;
      var v = f[k];
      if (v === null || v === undefined || typeof v === 'object') return;
      if (k === 'annual_cost' && isFinite(Number(v))) v = Number(v).toLocaleString('en-GB') + ' EUR';
      else if (k === 'kind' || k === 'hosting' || k === 'disposition' || k === 'classification' || k === 'state' || typeof v === 'boolean') v = humanize(v);
      fact(FIELD_LABEL[k] || humanize(k), String(v));
    });
    if (e.tags && e.tags.length) fact('Tags', e.tags.join(', '));
    fact('Id', e.id);

    var groups = [];
    if (e.parent && byId[e.parent]) groups.push(['Parent', refList([e.parent])]);
    var ch = childrenOf(e.id);
    if (ch.length) groups.push([ch.length === 1 ? 'Child' : 'Children', refList(ch.map(function (c) { return c.id; }))]);
    REL_ORDER.forEach(function (t) {
      var o = outs(e.id, t);
      if (o.length) groups.push([OUT_LABEL[t], refList(o.map(function (r) { return { id: r.target, suffix: t === 'accesses' ? (r.mode || 'read') : '' }; }))]);
    });
    REL_ORDER.forEach(function (t) {
      var i = ins(e.id, t);
      if (i.length) groups.push([IN_LABEL[t], refList(i.map(function (r) { return { id: r.source, suffix: t === 'accesses' ? (r.mode || 'read') : '' }; }))]);
    });
    var stages = f.stages || e.stages;
    var eg = gapsBy[e.id] || [];

    add(detail, [
      h('div', { class: 'detail-head' }, [
        h('div', null, [h('div', { class: 'detail-type' }, [tdot(e.type), typeLabel(e.type)]), h('h2', { id: 'detail-title', text: e.name || e.id })]),
        h('button', { type: 'button', class: 'close', 'aria-label': 'Close details', onclick: function () { select(null); } }, '\u00d7')
      ]),
      e.description ? h('p', { class: 'desc', text: e.description }) : null,
      h('div', { class: 'prov' }, [statusBadge(e), e.confidence ? h('span', { text: humanize(e.confidence) + ' confidence' }) : null,
        e.source ? h('span', { class: 'source', text: 'Source: ' + e.source }) : null]),
      h('dl', null, facts),
      Array.isArray(stages) && stages.length ? [h('h3', { text: 'Stages' }), h('ol', { class: 'stages' }, stages.map(function (s) { return h('li', { text: typeof s === 'string' ? s : s.name }); }))] : null,
      groups.map(function (g) { return [h('h3', { text: g[0] }), g[1]]; }),
      eg.length ? [h('h3', { text: 'Gaps' }), h('ul', { class: 'refs' }, eg.map(function (g) {
        return h('li', null, [h('span', { class: 'badge sev-' + g.severity, text: g.code }), ' ', g.message || GAP_TEXT[g.code] || '']);
      }))] : null
    ]);
    detail.setAttribute('aria-labelledby', 'detail-title');
  }
  function markSelected() {
    Array.prototype.forEach.call(document.querySelectorAll('.cap.selected'), function (n) { n.classList.remove('selected'); });
    if (!state.sel) return;
    Array.prototype.forEach.call(document.querySelectorAll('.cap[data-id="' + cssEscape(state.sel) + '"]'), function (n) { n.classList.add('selected'); });
  }
  function cssEscape(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }
  function select(id, opts) {
    state.sel = id && byId[id] ? id : null;
    writeHash(); renderDetail(); markSelected();
    if (state.sel && opts && opts.reveal) {
      var n = document.querySelector('.cap[data-id="' + cssEscape(state.sel) + '"]');
      if (n) { n.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); n.classList.add('flash'); setTimeout(function () { n.classList.remove('flash'); }, 1300); }
    }
    if (!state.sel && lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  }
  var lastFocus = null;

  /* ---------- poster printing ---------- */
  var PAGE_W = 1527, PAGE_H = 1040; /* A3 landscape at 96 dpi, minus margins and title */
  function fitPoster() {
    var poster = document.getElementById('poster');
    if (!poster) return;
    var best = null;
    [1500, 1900, 2300, 2800, 3400].forEach(function (w) {
      poster.style.width = w + 'px'; poster.style.zoom = '';
      var hgt = poster.scrollHeight;
      var s = Math.min(2, PAGE_W / w, PAGE_H / hgt);
      if (!best || s > best.s + 0.001) best = { w: w, s: s };
    });
    poster.style.width = best.w + 'px';
    poster.style.zoom = String(best.s);
  }
  function unfitPoster() { var p = document.getElementById('poster'); if (p) { p.style.width = ''; p.style.zoom = ''; } }
  window.addEventListener('beforeprint', function () { if (state.tab === 'map') fitPoster(); });
  window.addEventListener('afterprint', unfitPoster);

  /* ---------- controls ---------- */
  function initControls() {
    var hs = document.getElementById('heat');
    HEAT_ORDER.forEach(function (k) { hs.appendChild(h('option', { value: k, text: HEATS[k].label })); });
    hs.value = state.heat;
    hs.addEventListener('change', function () { state.heat = hs.value; writeHash(); renderView(); });
    var q = document.getElementById('q');
    q.value = state.q;
    var t = null;
    q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { state.q = q.value; writeHash(); renderView(); }, 120); });
    document.getElementById('print').addEventListener('click', function () {
      if (state.tab !== 'map') setTab('map');
      setTimeout(function () { window.print(); }, 50);
    });
    var themeBtn = document.getElementById('theme');
    function setTheme(th) {
      document.documentElement.setAttribute('data-theme', th);
      themeBtn.setAttribute('aria-pressed', th === 'dark' ? 'true' : 'false');
      themeBtn.textContent = th === 'dark' ? 'Light theme' : 'Dark theme';
      try { localStorage.setItem('mme-viewer-theme', th); } catch (err) { /* storage unavailable */ }
    }
    var saved = null;
    try { saved = localStorage.getItem('mme-viewer-theme'); } catch (err) { saved = null; }
    setTheme(saved || 'light');
    themeBtn.addEventListener('click', function () { setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'); });

    document.addEventListener('click', function (ev) {
      var b = ev.target.closest ? ev.target.closest('[data-id]') : null;
      if (!b || !byId[b.getAttribute('data-id')]) return;
      lastFocus = b;
      select(b.getAttribute('data-id'));
    });
    document.getElementById('tabs').addEventListener('keydown', function (ev) {
      var i = TAB_IDS.indexOf(state.tab);
      if (ev.key === 'ArrowRight') { ev.preventDefault(); setTab(TAB_IDS[(i + 1) % TAB_IDS.length], true); }
      else if (ev.key === 'ArrowLeft') { ev.preventDefault(); setTab(TAB_IDS[(i - 1 + TAB_IDS.length) % TAB_IDS.length], true); }
      else if (ev.key === 'Home') { ev.preventDefault(); setTab(TAB_IDS[0], true); }
      else if (ev.key === 'End') { ev.preventDefault(); setTab(TAB_IDS[TAB_IDS.length - 1], true); }
    });
    document.addEventListener('keydown', function (ev) {
      var tag = (ev.target && ev.target.tagName) || '';
      if (ev.key === 'Escape' && state.sel) { select(null); }
      else if (ev.key === '/' && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') { ev.preventDefault(); q.focus(); q.select(); }
    });
    window.addEventListener('hashchange', function () { readHash(); hs.value = state.heat; q.value = state.q; renderTabs(); renderView(); renderDetail(); });
  }

  function fatal(msg) {
    var m = document.getElementById('view') || document.body;
    m.textContent = '';
    m.appendChild(Object.assign(document.createElement('p'), { className: 'fatal', textContent: msg }));
  }

  /* ---------- footer ---------- */
  function renderFooter() {
    var gen = document.getElementById('generator');
    gen.textContent = [pack.generator, pack.mme ? 'mme-core ' + pack.mme : ''].filter(Boolean).join(', ');
  }

  readHash();
  initControls();
  renderMasthead();
  renderTabs();
  renderView();
  renderDetail();
  renderFooter();
  if (state.sel) select(state.sel, { reveal: true });
})();
`;
