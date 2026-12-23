/* V117.1 — Scorecard brand di Dashboard depan.
   Satu kartu per brand (TIGALAPAN, MAMU, MYNO, GRAFIKA) mengikuti filter Tahun/Bulan/SPV/Toko aktif:
   Sales · Target · Achievement · GAP · Growth vs tahun lalu · Kontribusi · jumlah toko.
   - Sales brand  : Item Sales × brand Item Library (sumber yang sama dengan filter Brand). Toko Grafika = brand GRAFIKA.
   - Target brand : target brand per toko (sheet Target, V116); tahun lama memakai target segmen bila ada.
   - Klik kartu   : menerapkan filter Brand tsb. di dashboard. */
(function () {
  'use strict';
  if (typeof renderDash !== 'function' || typeof masterRpc !== 'function') return;

  const BRANDS = [
    { key: 'TIGALAPAN', label: 'Tigalapankaos', color: '#3b82f6' },
    { key: 'MAMU', label: 'MAMU', color: '#d6409f' },
    { key: 'MYNO', label: 'MYNO', color: '#14a89a' },
    { key: 'GRAFIKA', label: 'Grafika', color: '#f08a24' }
  ];
  const C = { facts: null, loading: false, error: null, byKey: null };

  /* ---------- gaya (mengikuti token tema aplikasi) ---------- */
  (function css() {
    if (document.getElementById('brand-scorecard-v117-css')) return;
    const s = document.createElement('style');
    s.id = 'brand-scorecard-v117-css';
    s.textContent = `
.brand-scorecards{display:grid;gap:14px}
.brand-scorecards .bs-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap}
.brand-scorecards .bs-head h2{margin:0;font-size:17px}
.brand-scorecards .bs-head p{margin:4px 0 0;font-size:11.5px;color:var(--muted)}
.brand-scorecards .bs-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;align-items:stretch}
.brand-scorecards .bs-grid[data-n="1"]{grid-template-columns:minmax(0,1fr)}
.brand-scorecards .bs-grid[data-n="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.brand-scorecards .bs-grid[data-n="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
@media(max-width:1180px){.brand-scorecards .bs-grid{grid-template-columns:repeat(2,minmax(0,1fr))!important}}
@media(max-width:620px){.brand-scorecards .bs-grid{grid-template-columns:minmax(0,1fr)!important}}
.brand-scorecards .tile{cursor:pointer;transition:transform .15s ease,box-shadow .15s ease;height:100%;box-sizing:border-box}
.brand-scorecards .tile[data-bs-brand]{--v61-tone:var(--bs-c)!important}
html .brand-scorecards .tile[data-bs-brand] .v{color:var(--ink)!important}
.brand-scorecards .tile:hover{transform:translateY(-2px);box-shadow:0 10px 24px color-mix(in srgb,var(--bs-c) 18%,transparent)}
.brand-scorecards .tile:focus-visible{outline:2px solid var(--bs-c);outline-offset:2px}
.brand-scorecards .bs-name{display:inline-flex;align-items:center;gap:7px;font-weight:700}
.brand-scorecards .bs-dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto;background:var(--bs-c);box-shadow:0 0 0 3px color-mix(in srgb,var(--bs-c) 22%,transparent)}
.brand-scorecards .bs-stats{display:grid;gap:5px;margin-top:4px;padding-top:10px;border-top:1px dashed color-mix(in srgb,currentColor 18%,transparent)}
.brand-scorecards .bs-stat{display:flex;align-items:baseline;justify-content:space-between;gap:10px;min-width:0;font-size:11.5px}
.brand-scorecards .bs-stat span{opacity:.72;white-space:nowrap}
.brand-scorecards .bs-stat b{font-weight:700;font-variant-numeric:tabular-nums;text-align:right;overflow-wrap:anywhere}
.brand-scorecards .bs-stat b.up{color:var(--ui59-up,var(--good-ink,var(--good)))}
.brand-scorecards .bs-stat b.down{color:var(--ui59-down,var(--crit))}
.brand-scorecards .bs-foot{font-size:10.5px;opacity:.7;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:2px}
.brand-scorecards .bs-note{font-size:11px;color:var(--muted);margin:0}
.brand-scorecards .bs-skel{min-height:210px;border-radius:13px;background:linear-gradient(90deg,var(--surface-2) 0%,var(--surface) 50%,var(--surface-2) 100%);background-size:200% 100%;animation:bsShimmer 1.2s linear infinite}
@keyframes bsShimmer{to{background-position:-200% 0}}`;
    document.head.appendChild(s);
  })();

  /* ---------- data ---------- */
  const canon = b => (typeof canonicalProductBrand === 'function' ? canonicalProductBrand(b) : String(b || '').toUpperCase());
  function grafikaIds() {
    return (S.stores || []).filter(st => /GRAFIKA/i.test(String(st.name || '')) || canon(st.brand) === 'GRAFIKA').map(st => Number(st.id));
  }
  function index(rows) {
    const map = new Map(), gIds = grafikaIds();
    for (const r of rows || []) {
      const sid = Number(r.store_id), brand = gIds.includes(sid) ? 'GRAFIKA' : (r.brand ? canon(r.brand) : null);
      if (!brand) continue;
      const k = sid + '|' + Number(r.year) + '|' + Number(r.month) + '|' + brand;
      map.set(k, (map.get(k) || 0) + (Number(r.sales) || 0));
    }
    return map;
  }
  async function load() {
    if (C.loading) return;
    C.loading = true; C.error = null;
    try {
      const rows = await masterRpc('commercial_brand_monthly_v38', { p_menu: 'dash', p_stores: null });
      C.facts = Array.isArray(rows) ? rows : [];
      C.byKey = index(C.facts);
    } catch (e) {
      C.error = (e && e.message) || String(e); C.facts = []; C.byKey = new Map();
    } finally {
      C.loading = false;
      if (S.page === 'dash') { try { render(); } catch (e) { /* abaikan */ } }
    }
  }
  if (typeof loadAll === 'function') {
    const oldLoadAll = loadAll;
    loadAll = async function () { C.facts = null; C.byKey = null; return oldLoadAll.apply(this, arguments); };
  }
  const salesOf = (sid, y, m, b) => (C.byKey && C.byKey.get(Number(sid) + '|' + Number(y) + '|' + Number(m) + '|' + b)) || 0;

  /* Target brand perusahaan (tabel brand_targets) dipakai bila target brand per toko belum ada,
     hanya saat semua toko termasuk filter (tanpa filter SPV/Toko), agar tidak salah lingkup. */
  function allStoresSelected() {
    try { return (S.stores || []).filter(s => s.is_active !== false).every(s => storeOk(s.id)); } catch (e) { return false; }
  }
  function companyTarget(rows, brand) {
    if (!allStoresSelected()) return null;
    const periods = [...new Set(rows.map(r => Number(r.year) + '|' + Number(r.month)))];
    let total = 0, found = false;
    for (const key of periods) {
      const [y, m] = key.split('|').map(Number);
      const all = (S.brandTargets || []).filter(r => Number(r.year) === y && Number(r.month) === m && canon(r.brand) === brand);
      const exact = all.filter(r => String(r.brand).trim().toUpperCase() === brand), pref = exact.length ? exact : all;
      if (!pref.length) continue;
      const vals = [...new Set(pref.map(r => Number(r.target)).filter(Number.isFinite))];
      total += vals.length === 1 ? vals[0] : vals.reduce((a, b) => a + b, 0);
      found = true;
    }
    return found && total > 0 ? total : null;
  }

  function summarize(rows, brand) {
    let sales = 0, target = 0, hasTarget = false, cy = 0, py = 0;
    const stores = new Set();
    for (const r of rows) {
      const s = salesOf(r.store_id, r.year, r.month, brand);
      sales += s;
      let t = null;
      try { t = scopedRowTargets(r, [brand]).total; } catch (e) { t = null; }
      if (t != null && Number.isFinite(Number(t))) { target += Number(t); if (Number(t) > 0) hasTarget = true; }
      if (s > 0 || Number(t) > 0) stores.add(Number(r.store_id));
      const p = salesOf(r.store_id, Number(r.year) - 1, r.month, brand);
      if (s > 0 && p > 0) { cy += s; py += p; }
    }
    let tgt = hasTarget ? target : null;
    if (tgt == null) tgt = companyTarget(rows, brand);
    return {
      sales, target: tgt,
      ach: tgt ? sales / tgt : null,
      gap: tgt != null ? sales - tgt : null,
      growth: py > 0 ? (cy - py) / py : null,
      stores: stores.size
    };
  }

  /* ---------- tampilan ---------- */
  function txt(v) { return v && v.nodeType ? v.textContent : String(v ?? '—'); }
  function stat(label, value, cls) {
    return el('div', { class: 'bs-stat' }, el('span', {}, label), el('b', cls ? { class: cls } : {}, value));
  }
  function applyBrand(key) {
    const cur = (S.brand || '').split(',').filter(Boolean);
    S.brand = cur.length === 1 && cur[0] === key ? '' : key;
    try { if (typeof syncStoreOptions === 'function') syncStoreOptions(); } catch (e) { /* abaikan */ }
    S.itemScope = '';
    render();
    try { window.scrollTo({ top: 0, behavior: 'smooth' }); } catch (e) { /* abaikan */ }
  }
  function card(b, a, totalBrandSales, year) {
    const badge = a.ach == null ? el('span', { class: 'pill neu' }, 'Belum ada target') : pillCell(a.ach);
    const t = tile(b.label, compact(a.sales), a.target == null ? 'target brand belum diisi' : 'dari target ' + txt(compact(a.target)), a.ach, badge);
    const k = t.querySelector('.k');
    if (k) k.replaceChildren(el('span', { class: 'bs-name' }, el('i', { class: 'bs-dot' }), b.label));
    const share = totalBrandSales > 0 ? a.sales / totalBrandSales : null;
    const stats = el('div', { class: 'bs-stats' },
      stat('GAP', a.gap == null ? '—' : txt(compact(a.gap)), a.gap == null ? '' : a.gap >= 0 ? 'up' : 'down'),
      stat('Growth vs ' + (year - 1), a.growth == null ? '—' : (a.growth >= 0 ? '▲ ' : '▼ ') + txt(pct(Math.abs(a.growth), 1)), a.growth == null ? '' : a.growth >= 0 ? 'up' : 'down'),
      stat('Kontribusi sales brand', share == null ? '—' : txt(pct(share, 1))));
    const foot = el('div', { class: 'bs-foot' }, el('span', {}, a.stores + ' toko'), el('span', {}, 'Klik untuk filter ↗'));
    t.append(stats, foot);
    t.tabIndex = 0;
    t.setAttribute('role', 'button');
    t.setAttribute('aria-label', 'Filter dashboard ke brand ' + b.label);
    t.dataset.brandScorecard = b.key;
    t.dataset.bsBrand = b.key;
    t.style.setProperty('--bs-c', b.color);
    t.addEventListener('click', () => applyBrand(b.key));
    t.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); applyBrand(b.key); } });
    return t;
  }

  function section() {
    const active = typeof activeProductBrands === 'function' ? activeProductBrands() : [];
    const list = active.length ? BRANDS.filter(b => active.includes(b.key)) : BRANDS;
    if (!list.length) return null;
    const host = el('section', { class: 'brand-scorecards', 'aria-label': 'Scorecard brand' });
    const head = el('div', { class: 'bs-head' },
      el('div', {}, el('h2', {}, 'Scorecard brand'),
        el('p', { class: 'sub' }, (typeof periodLabel === 'function' ? txt(periodLabel()) + ' · ' : '') + 'sales per brand dari Item Sales · target dari target brand per toko, atau target brand perusahaan bila semua toko dipilih')));
    if (active.length) head.append(el('button', { class: 'btn sm', onclick: () => { S.brand = ''; try { syncStoreOptions(); } catch (e) {} render(); } }, 'Tampilkan semua brand'));
    host.append(head);
    const grid = el('div', { class: 'grid g4 bs-grid', 'data-n': String(Math.min(list.length, 4)) });
    host.append(grid);

    if (C.facts === null) {
      list.forEach(() => grid.append(el('div', { class: 'bs-skel', 'aria-hidden': 'true' })));
      host.append(el('p', { class: 'bs-note' }, 'Memuat penjualan per brand…'));
      load();
      return host;
    }
    if (C.error) host.append(el('p', { class: 'bs-note' }, 'Penjualan per brand belum bisa dimuat: ' + C.error));

    const rows = scope(S.dash || []);
    const year = Number(S.year) || new Date().getFullYear();
    const all = new Map(BRANDS.map(b => [b.key, summarize(rows, b.key)]));
    const allBrandSales = [...all.values()].reduce((s, a) => s + a.sales, 0);
    list.forEach(b => grid.append(card(b, all.get(b.key), allBrandSales, year)));
    return host;
  }

  const oldDash = renderDash;
  renderDash = function () {
    const out = oldDash.apply(this, arguments);
    try {
      const p = document.getElementById('p-dash');
      if (!p || p.querySelector('.brand-scorecards')) return out;
      const sec = section();
      if (!sec) return out;
      const anchor = p.querySelector('[aria-label="Akses cepat menu"]') || p.querySelector('.dashboard-segments');
      if (anchor) anchor.before(sec);
      else {
        const grids = p.querySelectorAll(':scope > .grid.g4');
        const last = grids[grids.length - 1];
        if (last) last.after(sec); else p.append(sec);
      }
    } catch (e) { console.warn('brand scorecard v117', e); }
    return out;
  };
  window.brandScorecardV117 = { reload: () => { C.facts = null; C.byKey = null; render(); } };
})();
