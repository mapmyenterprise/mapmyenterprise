// Survey page client script (runs in the browser).
// Kept as a raw string like the Map Viewer script: no backticks and no dollar-brace sequences inside
// the string, and never the closing script tag sequence.
export const SURVEY_JS = String.raw`
(function () {
  'use strict';

  /* ---------- text (one place, so the page can be translated) ---------- */
  var T = {
    agree: 'Agree', own: 'Own answer', unknown: 'Don\'t know', later: 'Later',
    proposal: 'Suggested answer', why: 'Why we ask: ', known: 'In the map so far: ', to: 'For: ', options: 'Pick what fits',
    write: 'Your answer, or a note', note: 'Note (optional)',
    importance: 'Importance', maturity: 'Maturity', criticality: 'Criticality',
    ratings: 'Rate the capabilities', saving: 'Saving …', saved: 'Saved ', savedLocal: 'Kept in this browser ', loaded: 'Last change ',
    offline: 'Not saved: the survey is no longer running. Your answers stay in this browser.',
    offlineNoStore: 'Not saved: the survey is no longer running. Copy your answers as text before you close this page.',
    noStore: 'This browser does not keep answers. Download them before you close the page.',
    refused: 'Not saved: ', nothing: 'There is nothing to ask: all questions are answered and all capabilities are rated.',
    copied: 'Copied.', downloaded: 'Downloaded. Send the file back to the person who sent you this page.', noAnswers: 'No answers yet.'
  };
  var IMPORTANCE = ['commodity: must work, no advantage', 'necessary', 'relevant', 'important for the strategy', 'differentiating: customers choose us because of it'];
  var MATURITY = ['initial: ad hoc, depends on individuals', 'repeatable: works, but informal', 'defined: documented and consistent', 'managed: measured and steered', 'optimised: continuously improved'];
  var CRITICALITY = [['none', ''], ['low', ''], ['medium', ''], ['high', 'an outage stops revenue or breaks a legal duty within a day']];

  var data = JSON.parse(document.getElementById('survey-data').textContent);
  var pack = data.pack, server = data.mode === 'server';
  var storeKey = 'mme-survey:' + pack.key;
  var state = { survey: 1, key: pack.key, questions: {}, ratings: {} };
  var questions = pack.questions, ratings = pack.ratings;
  var views = {}, timer = null, storeWorks = true;

  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'on') Object.keys(v).forEach(function (e) { n.addEventListener(e, v[e]); });
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function time(d) { return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }

  /* ---------- state ---------- */
  function later(x, y) {
    var out = {};
    Object.keys(x || {}).forEach(function (id) { out[id] = x[id]; });
    Object.keys(y || {}).forEach(function (id) { if (!out[id] || y[id].at >= out[id].at) out[id] = y[id]; });
    return out;
  }
  function merge(other) {
    if (!other || other.key !== pack.key) return;
    state.questions = later(state.questions, other.questions);
    state.ratings = later(state.ratings, other.ratings);
    if ((other.by_at || '') >= (state.by_at || '') && other.by) { state.by = other.by; state.by_at = other.by_at; }
  }
  function q(id) { return state.questions[id] || {}; }
  function set(kind, id, change) {
    var next = {}, old = state[kind][id] || {};
    Object.keys(old).forEach(function (k) { next[k] = old[k]; });
    Object.keys(change).forEach(function (k) { next[k] = change[k]; });
    next.at = new Date().toISOString();
    if (state.by) next.by = state.by; else delete next.by;
    state[kind][id] = next;
    changed();
  }
  function store() {
    try { localStorage.setItem(storeKey, JSON.stringify(state)); storeWorks = true; } catch (e) { storeWorks = false; }
  }
  function changed() {
    store();
    progress();
    if (!server) return say(storeWorks ? T.savedLocal + time(new Date()) : T.noStore, !storeWorks);
    say(T.saving);
    clearTimeout(timer);
    timer = setTimeout(save, 300);
  }
  function say(text, warn) { var s = $('saved'); s.textContent = text; s.classList.toggle('warn', !!warn); }
  function save() {
    return fetch('answers', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(state) }).then(function (r) {
      if (r.ok) return say(T.saved + time(new Date()));
      return r.json().catch(function () { return {}; }).then(function (e) { say(T.refused + (e.error || r.status), true); });
    }, function () { say(storeWorks ? T.offline : T.offlineNoStore, true); });
  }

  /* ---------- questions ---------- */
  function hasContent(a) { return !!(a.text && a.text.trim()) || !!(a.options && a.options.length); }
  function setStatus(item, status) {
    var a = q(item.id);
    var next = a.status === status ? undefined : status;
    if (!next && hasContent(a)) next = 'own';
    set('questions', item.id, { status: next, proposal: next === 'agree' ? item.proposal : undefined });
    paintQuestion(item);
    if (status === 'own' && next === 'own') views[item.id].text.focus();
  }
  function content(item, change) {
    var a = q(item.id), merged = { text: 'text' in change ? change.text : a.text, options: 'options' in change ? change.options : a.options };
    change.status = a.status === 'agree' ? 'agree' : hasContent(merged) ? 'own' : undefined;
    set('questions', item.id, change);
    paintQuestion(item);
  }
  function questionCard(item) {
    var v = views[item.id] = { status: {}, options: [] };
    var status = [item.proposal ? 'agree' : null, 'own', 'unknown', 'later'].filter(Boolean).map(function (s) {
      return (v.status[s] = h('button', { type: 'button', 'class': 'st st-' + s, text: T[s], on: { click: function () { setStatus(item, s); } } }));
    });
    var options = (item.options || []).map(function (o) {
      var b = h('button', { type: 'button', 'class': 'opt', text: o, on: { click: function () {
        var cur = (q(item.id).options || []).slice(), i = cur.indexOf(o);
        if (i < 0) cur.push(o); else cur.splice(i, 1);
        content(item, { options: (item.options || []).filter(function (x) { return cur.indexOf(x) >= 0; }) });
      } } });
      v.options.push([o, b]);
      return b;
    });
    v.text = h('textarea', { rows: 1, 'aria-label': T.write, placeholder: T.write, maxlength: 10000, on: { input: function () { grow(v.text); content(item, { text: v.text.value }); } } });
    v.card = h('article', { 'class': 'card', id: 'q-' + item.id, 'aria-labelledby': 't-' + item.id }, [
      h('div', { 'class': 'meta' }, [h('span', { 'class': 'id', text: item.id }), item.to ? h('span', { text: T.to + item.to }) : null]),
      h('h3', { id: 't-' + item.id, text: item.text }),
      item.why ? h('p', { 'class': 'why', text: T.why + item.why }) : null,
      item.known && item.known.length ? h('p', { 'class': 'why', text: T.known + item.known.join(', ') }) : null,
      item.proposal ? h('div', { 'class': 'proposal' }, [h('span', { 'class': 'label', text: T.proposal }), h('p', { text: item.proposal })]) : null,
      options.length ? h('div', { 'class': 'opts', role: 'group', 'aria-label': T.options }, options) : null,
      h('div', { 'class': 'status', role: 'group', 'aria-label': item.id }, status),
      v.text
    ]);
    return v.card;
  }
  function grow(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 420) + 'px'; }
  function paintQuestion(item) {
    var v = views[item.id], a = q(item.id);
    Object.keys(v.status).forEach(function (s) { v.status[s].setAttribute('aria-pressed', String(a.status === s)); });
    v.options.forEach(function (o) { o[1].setAttribute('aria-pressed', String((a.options || []).indexOf(o[0]) >= 0)); });
    v.card.classList.toggle('done', !!a.status);
    if (document.activeElement !== v.text) { v.text.value = a.text || ''; grow(v.text); }
  }

  /* ---------- ratings ---------- */
  function value(item, k) { var a = state.ratings[item.id] || {}; return a[k] !== undefined && a[k] !== null ? a[k] : item.current[k]; }
  function rated(item) { var i = value(item, 'importance'); return !!i && (i < 3 || !!value(item, 'maturity')); }
  function scale(item, k, entries) {
    return h('div', { 'class': 'scale', role: 'group', 'aria-label': T[k] + ': ' + item.name }, [h('span', { 'class': 'label', text: T[k] })].concat(entries.map(function (e) {
      var b = h('button', { type: 'button', text: String(e[0]), title: e.filter(Boolean).join(' – '), 'aria-label': T[k] + ' ' + e.filter(Boolean).join(', '), on: { click: function () {
        var change = {};
        change[k] = (state.ratings[item.id] || {})[k] === e[0] ? undefined : e[0];
        set('ratings', item.id, change);
        paintRating(item);
      } } });
      views[item.id].scales.push([k, e[0], b]);
      return b;
    })));
  }
  function numbered(list) { return list.map(function (t, i) { return [i + 1, t]; }); }
  function ratingRow(item) {
    var v = views[item.id] = { scales: [] };
    v.note = h('input', { type: 'text', 'aria-label': T.note + ': ' + item.name, placeholder: T.note, maxlength: 2000, on: { input: function () { set('ratings', item.id, { note: v.note.value.trim() ? v.note.value : undefined }); } } });
    v.row = h('div', { 'class': 'rate', id: 'r-' + item.id }, [
      h('div', { 'class': 'what' }, [h('strong', { text: item.name }), item.description ? h('p', { text: item.description }) : null]),
      scale(item, 'importance', numbered(IMPORTANCE)),
      scale(item, 'maturity', numbered(MATURITY)),
      scale(item, 'criticality', CRITICALITY),
      v.note
    ]);
    return v.row;
  }
  function paintRating(item) {
    var v = views[item.id];
    v.scales.forEach(function (s) { s[2].setAttribute('aria-pressed', String(value(item, s[0]) === s[1])); });
    v.row.classList.toggle('done', rated(item));
    if (document.activeElement !== v.note) v.note.value = value(item, 'note') || '';
  }

  /* ---------- page ---------- */
  var sections = [];
  function render() {
    var main = $('main');
    if (!questions.length && !ratings.length) { main.appendChild(h('p', { 'class': 'empty', text: T.nothing })); document.body.classList.add('nothing'); return; }
    pack.phases.forEach(function (p) {
      var items = questions.filter(function (x) { return x.phase === p.id; });
      section('s-' + p.id, p.title, items, function (x) { return !!q(x.id).status; }, items.map(questionCard));
    });
    if (ratings.length) {
      var kids = [legend()], group = null;
      ratings.forEach(function (r) {
        if (r.group !== group) { group = r.group; kids.push(h('h3', { 'class': 'group', text: group })); }
        kids.push(ratingRow(r));
      });
      section('s-ratings', T.ratings, ratings, rated, kids);
    }
    function section(id, title, items, done, children) {
      var count = h('span', { 'class': 'count' });
      var link = h('a', { href: '#' + id }, [title + ' ', h('span', {})]);
      $('nav').appendChild(link);
      main.appendChild(h('section', { id: id, 'aria-labelledby': id + '-t' }, [h('h2', { id: id + '-t' }, [title, count])].concat(children)));
      sections.push({ items: items, done: done, count: count, link: link });
    }
  }
  function legend() {
    function list(name, entries) { return h('div', {}, [h('strong', { text: name }), h('ul', {}, entries.map(function (e) { return h('li', {}, [h('b', { text: e[0] + ' ' }), e[1]]); }))]); }
    return h('details', { 'class': 'legend', open: true }, [h('summary', { text: 'What the numbers mean' }), h('div', { 'class': 'cols' }, [
      list(T.importance, numbered(IMPORTANCE)), list(T.maturity + ' (today)', numbered(MATURITY)), list(T.criticality + ' (if it stops)', CRITICALITY)])]);
  }
  function paint() { questions.forEach(paintQuestion); ratings.forEach(paintRating); progress(); }
  function progress() {
    var done = 0, total = 0;
    sections.forEach(function (s) {
      var n = s.items.filter(s.done).length;
      done += n; total += s.items.length;
      s.count.textContent = n + ' of ' + s.items.length;
      s.link.lastChild.textContent = n + '/' + s.items.length;
      s.link.classList.toggle('done', n === s.items.length);
    });
    $('progress').textContent = done + ' of ' + total + ' answered';
    $('bar').style.width = (total ? Math.round(100 * done / total) : 0) + '%';
  }
  function asText() {
    var lines = [];
    questions.forEach(function (x) {
      var a = q(x.id); if (!a.status) return;
      var parts = [a.status === 'agree' ? a.proposal : null, (a.options || []).join('; '), a.text].filter(Boolean);
      lines.push(x.id + ' ' + x.text + '\n  ' + T[a.status] + (parts.length ? ': ' + parts.join(' – ') : ''));
    });
    ratings.forEach(function (r) {
      var a = state.ratings[r.id]; if (!a) return;
      var parts = ['importance', 'maturity', 'criticality', 'note'].filter(function (k) { return a[k]; }).map(function (k) { return (T[k] || T.note) + ' ' + a[k]; });
      if (parts.length) lines.push(r.group + ' / ' + r.name + '\n  ' + parts.join(', '));
    });
    return lines.length ? pack.name + (state.by ? ' – ' + state.by : '') + '\n\n' + lines.join('\n') + '\n' : '';
  }
  function copy() {
    var t = asText();
    if (!t) return hint(T.noAnswers);
    function old() { var a = h('textarea', {}); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); hint(T.copied); }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(function () { hint(T.copied); }, old); else old();
  }
  function download() {
    var url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
    var a = h('a', { href: url, download: 'survey-answers-' + pack.key + '.json' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    hint(T.downloaded);
  }
  function hint(t) { $('hint').textContent = t; }

  render();
  var by = $('by');
  by.addEventListener('input', function () { state.by = by.value.trim() || undefined; state.by_at = new Date().toISOString(); changed(); });
  $('open').addEventListener('change', function (e) { document.body.classList.toggle('only-open', e.target.checked); });
  $('copy').addEventListener('click', copy);
  if ($('download')) $('download').addEventListener('click', download);

  var saved = server ? fetch('answers').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null);
  saved.then(function (remote) {
    merge(remote);
    var before = JSON.stringify([state.questions, state.ratings, state.by]);
    // Answers given while the survey was not running are only in this browser: take them along.
    try { merge(JSON.parse(localStorage.getItem(storeKey) || 'null')); } catch (e) { storeWorks = false; }
    by.value = state.by || '';
    paint();
    var times = Object.keys(state.questions).map(function (k) { return state.questions[k].at; }).concat(Object.keys(state.ratings).map(function (k) { return state.ratings[k].at; })).sort();
    if (times.length) say(T.loaded + new Date(times[times.length - 1]).toLocaleString());
    if (server && JSON.stringify([state.questions, state.ratings, state.by]) !== before) save();
    document.body.setAttribute('data-ready', '');
  });
})();
`;
