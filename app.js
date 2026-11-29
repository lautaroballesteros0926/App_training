/* Entreno — app web para ver y registrar el entrenamiento del día desde Google Sheets. */
(function () {
  'use strict';

  /* ================= Storage ================= */
  const K = { config: 'ta.config', cache: 'ta.cache', queue: 'ta.queue', done: 'ta.done', log: 'ta.setlog', active: 'ta.active', demo: 'ta.demo' };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* lleno */ } },
  };

  /* ================= State ================= */
  const S = {
    config: store.get(K.config, null),      // { url, token }
    data: null,
    weekIdx: 0, dayIdx: 0, exIdx: 0,
    view: 'loading',                        // loading | today | exercise | done | settings | error
    sync: 'ok',                             // ok | saving | pending | error | demo
    syncMsg: '',
    queue: store.get(K.queue, []),          // [{sheet,row,col,value}]
    doneMarks: store.get(K.done, {}),       // "S1|DIA 1|id" -> true
    setLog: store.get(K.log, {}),           // "S1|DIA 1|row" -> [{start, end, work, rest}]
    active: store.get(K.active, null),      // { phase:'work'|'rest', key, si, since, name, label }
    manualSel: false,
    renderPending: false,
  };
  const isDemo = () => !S.config;

  /* ================= Utils ================= */
  const $app = document.getElementById('app');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toNum = (s) => { const n = parseFloat(String(s).replace(',', '.').replace(/[^\d.\-]/g, '')); return isNaN(n) ? null : n; };
  const fmtNum = (n) => (Math.round(n * 100) / 100).toString().replace('.', ',');
  const hasVal = (f) => !!(f && String(f.value).trim() !== '' && !f.error);
  const week = () => S.data && S.data.weeks[S.weekIdx];
  const day = () => week() && week().days[S.dayIdx];
  const keyEx = (ex) => week().name + '|' + day().name + '|' + ex.id;
  const keySet = (line) => week().name + '|' + day().name + '|' + line.row;

  const I = {
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>',
    timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M9 2h6"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
    flex: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };

  function toast(msg, ms) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, ms || 2400);
  }

  /* ================= Iconos pixel art ================= */
  const PAL = { a: '#ececf1', b: '#a3a3ad', c: '#5a5a63', r: '#b8544b', R: '#e0796d', w: '#5ea9db', W: '#bfe2f6' };
  const PIX = {
    barbell: ['...aa..........aa...', '..abba........abba..', '..abba........abba..', 'ccabbaccccccccabbacc', 'ccabbaccccccccabbacc', '..abba........abba..', '..abba........abba..', '...aa..........aa...'],
    dumbbell: ['..............', '.aa........aa.', 'abba......abba', 'abbaccccccabba', 'abbaccccccabba', 'abba......abba', '.aa........aa.', '..............'],
    bench: ['...........RR...', '.........RRrr...', '.......RRrrr....', '.....RRrrr......', '...RRrrr........', '.RRrrr..........', 'cccc......c.....', '.c........c.....', '.c........c.....', 'ccc......ccc....'],
    kettlebell: ['...bbbbbb...', '..b......b..', '..b......b..', '.bbbbbbbbbb.', 'cbbbbbbbbbbc', 'cbaabbbbbbbc', 'cbaabbbbbbbc', 'cbbbbbbbbbbc', 'cbbbbbbbbbbc', '.cbbbbbbbbc.', '..cccccccc..'],
    bottle: ['...rr...', '..rRRr..', '..aaaa..', '.wwwwww.', 'wWwwwwww', 'wWwwwwww', 'wWwwwwww', 'wwwwwwww', 'wWwwwwww', 'wWwwwwww', 'wwwwwwww', '.wwwwww.'],
  };
  function pix(name, cls) {
    const g = PIX[name]; const h = g.length; const w = g[0].length; let rects = '';
    g.forEach((row, y) => {
      let x = 0;
      while (x < w) {
        const ch = row[x]; let x2 = x;
        while (x2 < w && row[x2] === ch) x2++;
        if (PAL[ch]) rects += `<rect x="${x}" y="${y}" width="${x2 - x}" height="1" fill="${PAL[ch]}"/>`;
        x = x2;
      }
    });
    return `<svg class="${cls || 'pix'}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
  }
  function exIcon(ex) {
    const n = normalize(ex.name);
    if (/\b(SQ|DL)\b|SUMO|CONV|SENTADILLA|MUERTO/.test(n)) return 'barbell';
    if (/\bBP\b|BANCA|PRESS BANCA|DIPS|PUSH|PECTORAL|PULLOVER|INCLINADO/.test(n)) return 'bench';
    if (/BICEP|\b21\b|CURL|ELEVACION|ROW|MILITAR|TRICEP/.test(n)) return 'dumbbell';
    return ex.kind === 'main' ? 'barbell' : 'kettlebell';
  }
  function normalize(s) { return String(s).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* ================= Data helpers ================= */
  const setCount = (l) => Math.max(0, Math.min(12, parseInt(l.sets, 10) || 0));
  const fmtDur = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function lineLabel(ex, line) {
    if (ex.kind === 'acc') return 'Series';
    if (line.targetType === 'pct') return 'Back-off';
    return ex.lines.length > 1 ? 'Top set' : 'Series';
  }
  function targetText(line) {
    if (!line.target) return '';
    if (line.targetType === 'rir') return 'RIR ' + line.target;
    if (line.targetType === 'pct') return '@ ' + line.target;
    return '@ RPE ' + line.target;
  }
  function schemeShort(ex) {
    return ex.lines.map((l) => `${l.sets}×${l.reps}${l.target ? (l.targetType === 'rir' ? ' RIR ' + l.target : ' @' + l.target) : ''}`).join(' · ');
  }
  function exDone(ex) {
    // Solo cuenta como completado cuando pulsas "Completar" (nunca por navegar o escribir datos).
    return !!S.doneMarks[keyEx(ex)];
  }
  /** Día ya entrenado en otra sesión: todas las cargas de los principales están escritas en la hoja. */
  function dayLoggedInSheet(d) {
    const loads = [];
    d.items.forEach((ex) => { if (ex.kind === 'main') ex.lines.forEach((l) => { if (l.load && l.load.editable) loads.push(l.load); }); });
    return loads.length > 0 && loads.every(hasVal);
  }
  function exValue(ex) {
    const l = ex.lines[0];
    if (!hasVal(l.load)) return '';
    return l.amrap ? l.load.value + ' reps' : l.load.value + (/[a-z]/i.test(l.load.value) ? '' : ' kg');
  }
  function dayProgress(d, wk) {
    const saveW = S.weekIdx, saveD = S.dayIdx;
    S.weekIdx = wk; S.dayIdx = S.data.weeks[wk].days.indexOf(d);
    const n = d.items.filter(exDone).length;
    S.weekIdx = saveW; S.dayIdx = saveD;
    return { done: n, total: d.items.length };
  }
  function firstPending() {
    const d = day(); if (!d) return 0;
    const i = d.items.findIndex((ex) => !exDone(ex));
    return i < 0 ? 0 : i;
  }
  function pickDefaultSelection() {
    if (!S.data || !S.data.weeks.length) return;
    S.weekIdx = S.data.weeks.length - 1;
    const days = S.data.weeks[S.weekIdx].days;
    let idx = days.findIndex((d) => { const p = dayProgress(d, S.weekIdx); return p.done < p.total && !dayLoggedInSheet(d); });
    S.dayIdx = idx < 0 ? 0 : idx;
  }
  function eachField(data, fn) {
    data.weeks.forEach((w) => w.days.forEach((d) => d.items.forEach((ex) => ex.lines.forEach((l) => {
      ['load', 'rpe'].forEach((which) => { const f = l[which]; if (f) fn(w, d, ex, l, f, which); });
    }))));
  }
  function applyQueue(data) {
    if (!data || !S.queue.length) return;
    const map = {};
    S.queue.forEach((q) => { map[q.id] = q.value; });
    eachField(data, (w, d, ex, l, f, which) => {
      const k = writeId(w.name, d.name, ex.name, ex.lines.indexOf(l), which);
      if (k in map) f.value = map[k];
    });
  }

  /* ================= Network ================= */
  async function apiGet() {
    const u = S.config.url + (S.config.url.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(S.config.token);
    const r = await fetch(u, { method: 'GET', redirect: 'follow' });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Error');
    return j;
  }
  async function apiSave(sheet, writes) {
    const r = await fetch(S.config.url, {
      method: 'POST', redirect: 'follow',
      body: JSON.stringify({ token: S.config.token, action: 'save', sheet, writes }),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'Error');
    return j;
  }

  async function load(opts) {
    opts = opts || {};
    if (isDemo()) {
      // La versión publicada no incluye datos demo: pide conectar la hoja.
      if (!window.DEMO_DATA) { S.view = 'settings'; render(); return; }
      S.data = store.get(K.demo, null) || JSON.parse(JSON.stringify(window.DEMO_DATA));
      S.sync = 'demo'; S.syncMsg = 'Modo demo';
      finishLoad(opts);
      return;
    }
    const cached = store.get(K.cache, null);
    if (cached && !S.data) { S.data = cached; applyQueue(S.data); finishLoad(opts); }
    try {
      if (S.queue.length) await flush(true);
      const j = await apiGet();
      S.data = j; applyQueue(S.data);
      store.set(K.cache, j);
      S.sync = S.queue.length ? 'pending' : 'ok'; S.syncMsg = '';
      finishLoad(opts);
      if (opts.toast) toast('Actualizado desde tu hoja');
    } catch (e) {
      S.sync = 'error'; S.syncMsg = navigator.onLine ? e.message : 'Sin conexión';
      if (!S.data) { S.view = 'error'; S.error = e.message; render(); }
      else { render(); if (opts.toast) toast(S.syncMsg); }
    }
  }
  function finishLoad(opts) {
    if (!S.manualSel || opts.reset) pickDefaultSelection();
    if (S.view === 'loading' || S.view === 'error') S.view = 'today';
    // asegúrate de que los índices siguen siendo válidos
    if (!week()) S.weekIdx = 0;
    if (!day()) S.dayIdx = 0;
    render();
  }

  let flushTimer = null;
  // Identidad de un dato: semana + día + ejercicio + línea (top set / back-off) + campo.
  function writeId(sheet, dayName, exName, line, field) { return [sheet, dayName, exName, line, field].join('|'); }
  function queueWrite(w) {
    w.id = writeId(w.sheet, w.day, w.name, w.line, w.field);
    S.queue = S.queue.filter((q) => q.id !== w.id);
    S.queue.push(w);
    store.set(K.queue, S.queue);
    if (isDemo()) { store.set(K.demo, S.data); S.queue = []; store.set(K.queue, []); return; }
    S.sync = 'pending'; updateSyncPill();
    clearTimeout(flushTimer);
    flushTimer = setTimeout(() => flush(), 900);
  }
  let flushing = null;
  async function flush(silent) {
    if (isDemo() || !S.queue.length) return;
    if (flushing) return flushing;
    flushing = (async () => {
      S.sync = 'saving'; updateSyncPill();
      try {
        const batch = S.queue.slice();
        const sheets = [...new Set(batch.map((q) => q.sheet))];
        let payload = null; const rejected = [];
        for (const sh of sheets) {
          const writes = batch.filter((q) => q.sheet === sh)
            .map((q) => ({ id: q.id, day: q.day, name: q.name, line: q.line, field: q.field, row: q.row, value: q.value }));
          payload = await apiSave(sh, writes);
          (payload.rejected || []).forEach((x) => rejected.push(x));
        }
        // quita lo enviado (si no cambió mientras tanto)
        S.queue = S.queue.filter((q) => !batch.some((b) => b.id === q.id && b.value === q.value));
        store.set(K.queue, S.queue);
        if (payload) {
          S.data = payload; applyQueue(S.data); store.set(K.cache, payload);
        }
        S.sync = S.queue.length ? 'pending' : 'ok'; S.syncMsg = '';
        if (rejected.length) {
          // la hoja cambió: no se escribió nada en un lugar dudoso
          toast('No se guardó: ' + rejected[0].reason + (rejected.length > 1 ? ' (+' + (rejected.length - 1) + ')' : '') + '. Revisa la hoja.', 6000);
        }
        safeRender();
      } catch (e) {
        S.sync = navigator.onLine ? 'error' : 'pending';
        S.syncMsg = navigator.onLine ? e.message : 'Sin conexión · se guardará luego';
        updateSyncPill();
        if (!silent && navigator.onLine) toast('No se pudo guardar, reintentando… (' + e.message + ')', 4000);
        clearTimeout(flushTimer); flushTimer = setTimeout(() => flush(true), 10000);
      } finally {
        flushing = null;
      }
      if (S.queue.length && S.sync !== 'error' && navigator.onLine) { clearTimeout(flushTimer); flushTimer = setTimeout(() => flush(true), 1500); }
    })();
    return flushing;
  }
  window.addEventListener('online', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { flush(true); updateTimer(); } });

  /* ================= Rendering ================= */
  function safeRender() {
    const a = document.activeElement;
    if (a && a.tagName === 'INPUT' && $app.contains(a)) { S.renderPending = true; updateSyncPill(); return; }
    render();
  }
  document.addEventListener('focusout', () => { if (S.renderPending) setTimeout(() => { if (!(document.activeElement && document.activeElement.tagName === 'INPUT')) { S.renderPending = false; render(); } }, 50); });

  function syncPill() {
    const map = { ok: 'Sincronizado', saving: 'Guardando…', pending: 'Pendiente', error: 'Error', demo: 'Modo demo' };
    const label = S.syncMsg && S.sync !== 'ok' ? S.syncMsg : map[S.sync];
    return `<span class="sync ${S.sync}" id="sync"><i></i>${esc(label)}</span>`;
  }
  function updateSyncPill() { const el = document.getElementById('sync'); if (el) el.outerHTML = syncPill(); }

  function render() {
    S.renderPending = false;
    const v = S.view;
    if (v === 'loading') $app.innerHTML = `<div class="empty"><div class="spinner"></div>Cargando tu entrenamiento…</div>`;
    else if (v === 'error') $app.innerHTML = viewError();
    else if (v === 'settings') $app.innerHTML = viewSettings();
    else if (v === 'exercise') $app.innerHTML = viewExercise();
    else if (v === 'done') $app.innerHTML = viewDone();
    else $app.innerHTML = viewToday();
    updateTimer();
  }

  function viewToday() {
    const w = week(), d = day();
    if (!w || !d) return `<div class="topbar"><span></span><button class="icon-btn" data-act="settings" aria-label="Ajustes">${I.gear}</button></div><div class="empty">No encontré semanas (S1, S2…) en tu hoja.</div>`;
    const p = dayProgress(d, S.weekIdx);
    const cur = firstPending();
    const started = p.done > 0;
    const allDone = p.done === p.total;
    const main = d.items.map((ex, i) => [ex, i]).filter(([ex]) => ex.kind === 'main');
    const acc = d.items.map((ex, i) => [ex, i]).filter(([ex]) => ex.kind === 'acc');
    const item = ([ex, i]) => {
      const done = exDone(ex);
      const val = exValue(ex);
      return `<button class="item ${done ? 'done' : ''} ${!done && i === cur ? 'current' : ''}" data-act="open" data-i="${i}">
        <span class="pico">${pix(exIcon(ex))}${done ? `<i class="badge">${I.check}</i>` : ''}</span>
        <span class="body"><span class="name">${esc(ex.name)}</span><span class="meta num">${esc(schemeShort(ex))}</span></span>
        ${val ? `<span class="val num ${done ? '' : 'muted'}">${esc(val)}</span>` : ''}
      </button>`;
    };
    return `
      <div class="topbar"><div class="brand"><img src="icons/logo.png" alt="" class="brand-logo">${syncPill()}</div>
        <div style="display:flex;gap:8px">
          <button class="icon-btn" data-act="refresh" aria-label="Actualizar">${I.refresh}</button>
          <button class="icon-btn" data-act="settings" aria-label="Ajustes">${I.gear}</button>
        </div>
      </div>
      <div class="hero"><img src="icons/logo.png" alt="" class="hero-bear">
        <div class="eyebrow">Semana ${esc(w.name.replace(/^S\s*/i, ''))} · ${allDone ? 'Completado' : 'Hoy te toca'}</div>
        <h1 class="hero-title">${esc(titleCase(d.name))}</h1>
        <div class="subtitle">${main.length} principales · ${acc.length} accesorios</div>
      </div>
      <div class="row-gap">
        ${S.data.weeks.length > 1 ? `<div class="chips">${S.data.weeks.map((wk, i) => `<button class="chip" data-act="week" data-i="${i}" aria-pressed="${i === S.weekIdx}">Semana ${esc(wk.name.replace(/^S\s*/i, ''))}</button>`).join('')}</div>` : ''}
        <div class="chips">${w.days.map((dd, i) => { const pp = dayProgress(dd, S.weekIdx); return `<button class="chip" data-act="day" data-i="${i}" aria-pressed="${i === S.dayIdx}">${esc(titleCase(dd.name))}${pp.done === pp.total ? ' <span class="tick">✓</span>' : ''}</button>`; }).join('')}</div>
      </div>
      <div class="progress">
        <div class="progress-top"><span>Progreso</span><span><b class="num">${p.done}</b> / ${p.total}</span></div>
        <div class="bar"><i style="width:${p.total ? (p.done / p.total) * 100 : 0}%"></i></div>
      </div>
      <button class="cta" data-act="start">
        <span><small>${allDone ? 'Día completado' : started ? 'Continuar con' : 'Empezar con'}</small>${esc(allDone ? 'Revisar entrenamiento' : d.items[cur].name)}</span>${I.next}
      </button>
      ${main.length ? `<div class="section-title"><span>Principales</span></div><div class="card list">${main.map(item).join('')}</div>` : ''}
      ${acc.length ? `<div class="section-title"><span>Accesorios</span></div><div class="card list">${acc.map(item).join('')}</div>` : ''}
      <p class="help" style="text-align:center;margin-top:26px;font-size:12px;color:var(--dim)">${esc(S.data.title || '')}</p>
    `;
  }

  function viewExercise() {
    const d = day(); const ex = d.items[S.exIdx];
    if (!ex) { S.view = 'today'; return viewToday(); }
    const isLast = S.exIdx >= d.items.length - 1;
    const done = exDone(ex);
    const lines = ex.lines.map((l, li) => lineCard(ex, l, li)).join('');
    const nextName = !isLast ? d.items[S.exIdx + 1].name : '';
    return `
      <div class="topbar">
        <button class="back" data-act="today">${I.back}Hoy</button>
        <span class="counter num">${S.exIdx + 1} / ${d.items.length}</span>
        <span style="width:42px"></span>
      </div>
      <div class="ex-head">
        <div class="ex-row">
          <div class="ex-icon">${pix(exIcon(ex), 'pix')}</div>
          <div class="tags">
            <span class="tag ${ex.kind === 'main' ? 'accent' : ''}">${ex.kind === 'main' ? 'Principal' : 'Accesorio'}</span>
            ${ex.approaches ? '<span class="tag">Aproximaciones sugeridas</span>' : ''}
            ${done ? '<button class="tag ok" data-act="uncomplete" aria-label="Quitar completado">Completado ✕</button>' : ''}
          </div>
        </div>
        <h1 class="ex-title">${esc(ex.name)}</h1>
        ${ex.notes.map((n) => `<div class="note">${I.note}<span>${esc(n)}</span></div>`).join('')}
      </div>
      ${lines}
      <div style="margin-top:14px">${syncPill()}</div>
      <div class="bottombar"><div class="inner">
        <button class="icon-btn" data-act="prev" aria-label="Anterior" ${S.exIdx === 0 ? 'disabled style="opacity:.35"' : ''}>${I.prev}</button>
        ${done
          ? `<button class="cta ghost" data-act="${isLast ? 'finish' : 'next'}">
              <span><small>Ya completado</small>${isLast ? 'Ver resumen' : 'Ir a ' + esc(nextName)}</span>${I.next}</button>`
          : `<button class="cta" data-act="complete">
              <span><small>${isLast ? 'Último ejercicio' : 'Siguiente: ' + esc(nextName)}</small>${isLast ? 'Completar y terminar' : 'Completar ejercicio'}</span>${I.check}</button>`}
      </div></div>
    `;
  }

  function lineCard(ex, l, li) {
    const label = lineLabel(ex, l);
    const reps = String(l.reps);
    const scheme = `<span class="num">${esc(l.sets || '–')}</span><span class="x">×</span><span class="num">${esc(reps)}</span>`;

    // carga sugerida
    let suggest = '';
    if (l.load && l.load.formula) {
      suggest = l.load.error
        ? `<div class="suggest">Carga: <b>—</b><span class="calc">se calcula al cargar el top set</span></div>`
        : `<div class="suggest">Carga: <b class="num">${esc(l.load.value)} kg</b><span class="calc">calculada por tu hoja</span></div>`;
    } else if (l.chooseLoad) {
      suggest = `<div class="suggest">Carga sugerida: <b>tú eliges</b></div>`;
    } else if (l.suggested) {
      suggest = `<div class="suggest">Carga sugerida: <b class="num">${esc(l.suggested)}${/[a-z%]/i.test(l.suggested) ? '' : ' kg'}</b></div>`;
    }

    const setBtns = setList(l, li);

    let fields = '';
    if (l.load && l.load.editable) {
      const isReps = l.amrap;
      const step = isReps ? 1 : ex.kind === 'acc' ? 1 : 2.5;
      fields += `<div class="field">
        <label for="f-${li}-load">${isReps ? 'Repes hechas' : 'Carga realizada'}</label>
        <div class="stepper">
          <button data-act="step" data-li="${li}" data-d="-${step}" aria-label="Menos">−</button>
          <div class="input-wrap"><input id="f-${li}-load" data-li="${li}" data-f="load" inputmode="decimal" autocomplete="off" placeholder="${isReps ? '0' : '0'}" value="${esc(l.load.value)}"><span class="unit">${isReps ? 'reps' : 'kg'}</span></div>
          <button data-act="step" data-li="${li}" data-d="${step}" aria-label="Más">+</button>
        </div>
      </div>`;
    }
    if (l.rpe && l.rpe.editable && l.targetType === 'rpe' && !l.amrap) {
      const cur = toNum(l.rpe.value);
      // 10 opciones centradas en el rango del objetivo
      const t = toNum(l.target) || 7;
      const opts = t <= 6
        ? ['3', '4', '4.5', '5', '5.5', '6', '6.5', '7', '7.5', '8']
        : ['5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10'];
      fields += `<div class="field">
        <label>RPE realizado <span style="color:var(--dim);font-weight:600">· objetivo ${esc(l.target)}</span></label>
        <div class="rpe-chips">${opts.map((o) => `<button data-act="rpe" data-li="${li}" data-v="${o}" aria-pressed="${cur !== null && Number(o) === cur}">${o.replace('.', ',')}</button>`).join('')}</div>
      </div>`;
    }
    if (!fields && l.load && l.load.formula) fields = `<p class="readonly-note">Esta carga la calcula tu hoja a partir del top set. Solo marca tus series.</p>`;

    return `<section class="card line">
      <div class="line-label"><span class="eyebrow">${esc(label)}</span></div>
      <div class="big"><span class="scheme">${scheme}</span><span class="target num">${esc(targetText(l))}</span></div>
      ${suggest}
      ${setBtns}
      ${fields}
    </section>`;
  }

  /** Lista de series con botón Iniciar / Terminar y tiempos de trabajo y descanso. */
  function setList(l, li) {
    const n = setCount(l); if (!n) return '';
    const k = keySet(l); const log = S.setLog[k] || []; const a = S.active;
    let nextMarked = false;
    const rows = Array.from({ length: n }, (_, i) => {
      const e = log[i];
      const running = a && a.phase === 'work' && a.key === k && a.si === i;
      const resting = a && a.phase === 'rest' && a.key === k && a.si === i;
      if (running) {
        return `<div class="setrow running"><span class="sn">${i + 1}</span>
          <span class="st">En curso<br><b data-since="${e.start}">${fmtDur(Date.now() - e.start)}</b></span>
          <button class="sa stop" data-act="endset">${I.stop}Terminar</button></div>`;
      }
      if (e && e.end) {
        const rest = resting
          ? `<span class="rest">descansando <b data-since="${e.end}">${fmtDur(Date.now() - e.end)}</b></span>`
          : e.rest != null ? `<span class="rest">descanso <b>${fmtDur(e.rest)}</b></span>` : '';
        return `<div class="setrow done"><button class="sn" data-act="undoset" data-li="${li}" data-s="${i}" aria-label="Deshacer serie ${i + 1}">${I.check}</button>
          <span class="st">serie <b>${fmtDur(e.work)}</b>${rest ? '<br>' + rest : ''}</span></div>`;
      }
      const isNext = !nextMarked; nextMarked = true;
      return `<div class="setrow"><span class="sn">${i + 1}</span>
        <span class="st">Serie ${i + 1}</span>
        <button class="sa ${isNext ? 'go' : ''}" data-act="startset" data-li="${li}" data-s="${i}">${I.play}Iniciar</button></div>`;
    }).join('');
    return `<div class="setlist">${rows}</div>`;
  }

  function nextPendingSet() {
    if (S.view !== 'exercise') return null;
    const ex = day() && day().items[S.exIdx]; if (!ex) return null;
    for (let li = 0; li < ex.lines.length; li++) {
      const l = ex.lines[li]; const log = S.setLog[keySet(l)] || [];
      for (let i = 0; i < setCount(l); i++) if (!log[i] || !log[i].end) return { li, si: i };
    }
    return null;
  }

  function saveTracker() { store.set(K.log, S.setLog); store.set(K.active, S.active); }

  function closeRest(now) {
    const a = S.active;
    if (a && a.phase === 'rest') { const p = (S.setLog[a.key] || [])[a.si]; if (p) p.rest = now - p.end; }
  }
  function startSet(li, si) {
    const now = Date.now();
    if (S.active && S.active.phase === 'work') endSet(now);
    closeRest(now);
    const ex = day().items[S.exIdx]; const l = ex.lines[li]; const k = keySet(l);
    const log = S.setLog[k] || (S.setLog[k] = []);
    log[si] = { start: now };
    S.active = { phase: 'work', icon: exIcon(ex), key: k, si, since: now, label: `${ex.name} · ${ex.lines.length > 1 ? lineLabel(ex, l) + ' ' : 'Serie '}${si + 1}` };
    saveTracker(); render();
  }
  function endSet(now) {
    const a = S.active; if (!a || a.phase !== 'work') return;
    const e = (S.setLog[a.key] || [])[a.si]; if (!e) { S.active = null; return; }
    e.end = now; e.work = now - e.start;
    S.active = { phase: 'rest', key: a.key, si: a.si, since: now, label: 'Descansando' };
  }

  function viewDone() {
    const d = day();
    const rows = d.items.map((ex) => `<div class="item ${exDone(ex) ? 'done' : ''}"><span class="idx">${exDone(ex) ? I.check.replace('<svg', '<svg width="16" height="16"') : '–'}</span><span class="body"><span class="name">${esc(ex.name)}</span><span class="meta num">${esc(schemeShort(ex))}</span></span><span class="val num">${esc(exValue(ex))}</span></div>`).join('');
    return `
      <div class="topbar"><button class="back" data-act="today">${I.back}Hoy</button>${syncPill()}</div>
      <div class="done-hero"><div class="badge">${I.check}</div>
        <div class="eyebrow">Semana ${esc(week().name.replace(/^S\s*/i, ''))}</div>
        <h1 class="hero-title">${esc(titleCase(d.name))} listo</h1>
        <p class="subtitle">Buen trabajo. Todo quedó registrado en tu hoja.</p>
      </div>
      <div class="section-title">Resumen</div>
      <div class="card list">${rows}</div>
      <button class="cta ghost" data-act="today"><span>Volver al inicio</span>${I.next}</button>
    `;
  }

  function viewSettings() {
    const c = S.config || { url: '', token: '' };
    return `
      <div class="topbar">${S.data ? `<button class="back" data-act="today">${I.back}Volver</button>` : '<img src="icons/logo.png" alt="" class="brand-logo">'}<span></span></div>
      <h1 class="ex-title" style="margin-top:18px">Conexión</h1>
      <p class="help">Pega la URL de tu Apps Script y tu clave para conectar la app con tu hoja de entrenamiento.${window.DEMO_DATA ? ' Hasta entonces la app funciona en <b>modo demo</b>.' : ''}</p>
      <form class="card form" id="cfg">
        <label>URL del Apps Script<input name="url" type="url" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(c.url)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <label>Clave (token)<input name="token" type="password" placeholder="Tu clave privada" value="${esc(c.token)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <button class="btn primary" type="submit">Guardar y conectar</button>
        ${S.config ? `<button class="btn danger" type="button" data-act="disconnect">Desconectar (volver a demo)</button>` : ''}
      </form>
      <div class="section-title">Datos locales</div>
      <div class="card form">
        <p class="help" style="margin:0">Cambios pendientes de subir: <b>${S.queue.length}</b></p>
        ${S.queue.length && S.config ? `<button class="btn" data-act="flush">Reintentar subida</button>` : ''}
        <button class="btn" data-act="clearmarks">Borrar marcas de series y completados</button>
        ${isDemo() && window.DEMO_DATA ? `<button class="btn" data-act="resetdemo">Reiniciar datos demo</button>` : ''}
      </div>
    `;
  }

  function viewError() {
    return `<div class="topbar"><span></span><button class="icon-btn" data-act="settings" aria-label="Ajustes">${I.gear}</button></div>
      <div class="empty"><p><b>No pude cargar tu hoja</b></p><p class="help">${esc(S.error || '')}</p>
      <button class="btn primary" style="padding:0 22px;margin-top:10px" data-act="refresh">Reintentar</button></div>`;
  }

  function titleCase(s) { return String(s).toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase()).replace('Dia', 'Día'); }

  /* ================= Actions ================= */
  function go(view) { S.view = view; render(); window.scrollTo(0, 0); }

  function setField(li, which, value) {
    const ex = day().items[S.exIdx]; const l = ex.lines[li]; const f = l[which];
    if (!f || !f.editable) return;
    f.value = value;
    queueWrite({ sheet: week().name, day: day().name, name: ex.name, line: li, field: which, row: l.row, value });
  }

  $app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    switch (act) {
      case 'settings': return go('settings');
      case 'today': return go('today');
      case 'refresh': return load({ toast: true });
      case 'week': S.weekIdx = +b.dataset.i; S.dayIdx = 0; S.manualSel = true; return render();
      case 'day': S.dayIdx = +b.dataset.i; S.manualSel = true; return render();
      case 'start': S.exIdx = firstPending(); return go('exercise');
      case 'open': S.exIdx = +b.dataset.i; return go('exercise');
      case 'prev': if (S.exIdx > 0) { S.exIdx--; go('exercise'); } return;
      case 'uncomplete': { delete S.doneMarks[keyEx(day().items[S.exIdx])]; store.set(K.done, S.doneMarks); return render(); }
      case 'next': S.exIdx++; return go('exercise');
      case 'finish': return go('done');
      case 'complete': {
        const d = day(); const ex = d.items[S.exIdx];
        S.doneMarks[keyEx(ex)] = true; store.set(K.done, S.doneMarks);
        flush(true);
        if (S.exIdx >= d.items.length - 1) return go('done');
        S.exIdx++; return go('exercise');
      }
      case 'startset': return startSet(+b.dataset.li, +b.dataset.s);
      case 'endset': endSet(Date.now()); saveTracker(); return render();
      case 'undoset': {
        const l = day().items[S.exIdx].lines[+b.dataset.li]; const k = keySet(l); const i = +b.dataset.s;
        if (S.setLog[k]) delete S.setLog[k][i];
        if (S.active && S.active.key === k && S.active.si === i) S.active = null;
        saveTracker(); return render();
      }
      case 'step': {
        const li = +b.dataset.li; const input = document.getElementById(`f-${li}-load`);
        const cur = toNum(input.value) || 0; const nv = Math.max(0, cur + Number(b.dataset.d));
        input.value = fmtNum(nv); setField(li, 'load', input.value);
        return;
      }
      case 'rpe': {
        const li = +b.dataset.li; const l = day().items[S.exIdx].lines[li];
        const v = b.dataset.v; const already = toNum(l.rpe.value) === Number(v);
        setField(li, 'rpe', already ? '' : v.replace('.', ','));
        b.parentElement.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(!already && x === b)));
        return;
      }
      case 'disconnect': S.config = null; store.set(K.config, null); store.set(K.cache, null); S.data = null; S.manualSel = false; go('loading'); return load({ reset: true });
      case 'flush': return flush();
      case 'clearmarks': S.doneMarks = {}; S.setLog = {}; S.active = null; store.set(K.done, {}); saveTracker(); toast('Marcas borradas'); return render();
      case 'resetdemo': store.set(K.demo, null); S.data = null; toast('Demo reiniciado'); return load({ reset: true });
    }
  });

  $app.addEventListener('input', (e) => {
    const t = e.target;
    if (t.dataset && t.dataset.f === 'load') setField(+t.dataset.li, 'load', t.value.trim());
  });

  $app.addEventListener('submit', async (e) => {
    if (e.target.id !== 'cfg') return;
    e.preventDefault();
    const fd = new FormData(e.target);
    const url = String(fd.get('url') || '').trim(); const token = String(fd.get('token') || '').trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) return toast('La URL debe ser la de tu Apps Script (script.google.com)', 3500);
    if (!token) return toast('Falta la clave');
    S.config = { url, token }; store.set(K.config, S.config);
    S.data = null; store.set(K.cache, null); S.manualSel = false;
    go('loading');
    await load({ reset: true });
    if (S.view === 'today') toast('Conectado a tu hoja ✓');
  });

  /* ================= Barra flotante: serie en curso / descanso ================= */
  const $timer = document.getElementById('timer');
  function updateTimer() {
    const a = S.active;
    if (!a || !['exercise', 'today', 'done'].includes(S.view)) { $timer.hidden = true; return; }
    $timer.hidden = false;
    $timer.className = 'timer ' + a.phase + (S.view === 'exercise' ? '' : ' low');
    let actions = '';
    if (a.phase === 'work') {
      actions = `<button class="go" data-t="end">Terminar</button>`;
    } else {
      const nx = nextPendingSet();
      if (nx) actions += `<button class="go" data-t="next" data-li="${nx.li}" data-s="${nx.si}">Iniciar serie ${nx.si + 1}</button>`;
      actions += `<button data-t="x" aria-label="Cerrar descanso">✕</button>`;
    }
    $timer.innerHTML = `<span class="t-icon">${pix(a.phase === 'work' ? (a.icon || 'barbell') : 'bottle')}</span><div style="min-width:0"><div class="t-label">${esc(a.label)}</div><div class="t-time" data-since="${a.since}">${fmtDur(Date.now() - a.since)}</div></div>
      <div class="t-actions">${actions}</div>`;
  }
  $timer.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const now = Date.now();
    if (b.dataset.t === 'end') { endSet(now); saveTracker(); return render(); }
    if (b.dataset.t === 'next') return startSet(+b.dataset.li, +b.dataset.s);
    if (b.dataset.t === 'x') { closeRest(now); S.active = null; saveTracker(); return render(); }
  });
  // reloj: actualiza todos los contadores en vivo
  setInterval(() => {
    const now = Date.now();
    document.querySelectorAll('[data-since]').forEach((el) => { el.textContent = fmtDur(now - Number(el.dataset.since)); });
  }, 500);
  /* ================= Boot ================= */
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  render();
  load();
})();
