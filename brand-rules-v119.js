/* V119 — Pemetaan brand item secara mandiri (seperti pemetaan Sales Type).
   Kategori yang namanya tidak menyebut brand (COMBED 24S, BOWLING SHIRT, HOODIE ZIPPER, TOTEBAG, DTF, dst.)
   dianggap AMBIGU. Kategori ini muncul sebagai notifikasi "belum dipetakan" di Dashboard dan Pengaturan,
   lalu brand-nya dipilih sendiri di layar Pemetaan Brand Item.
   - Aturan disimpan di app_settings key item_brand_rules_v119 (JSON {rules:[{type,match,brand}],updated_at}).
       type "category" : seluruh item pada kategori tsb.
       type "item"     : item yang namanya MENGANDUNG teks tsb. (pengecualian; menang atas aturan kategori).
   - moka_sync.py (V119) membaca aturan ini saat Sinkron Item Library dan menulis
     item_brand_rules_applied_v119 sebagai tanda aturan sudah diterapkan ke data. */
(function () {
  'use strict';
  if (typeof el !== 'function' || typeof S !== 'object') return;

  const KEY = 'item_brand_rules_v119';
  const APPLIED = 'item_brand_rules_applied_v119';
  const BRANDS = ['TIGALAPAN', 'MAMU', 'MYNO', 'GRAFIKA', 'LAINNYA'];
  const R = { year: null, cands: null, autoCount: 0, loading: false, error: null, waiters: [] };
  const U = s => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase();

  function parse(raw, fallback) { try { const v = JSON.parse(raw || ''); return v && typeof v === 'object' ? v : fallback; } catch (e) { return fallback; } }
  function rules() { const v = parse(S.settings && S.settings[KEY], {}); return { ...v, rules: Array.isArray(v.rules) ? v.rules : [] }; }
  function applied() { return parse(S.settings && S.settings[APPLIED], null); }
  function wordBrand(cat) { const u = U(cat); return /MYNO/.test(u) ? 'MYNO' : /MAMU/.test(u) ? 'MAMU' : /TIGALAPAN/.test(u) ? 'TIGALAPAN' : null; }
  function catRule(cat, list) { return (list || rules().rules).find(r => r.type === 'category' && U(r.match) === U(cat)) || null; }
  function suggest(cat, mamuShare) {
    if (/DTF|SUBLIM|GRAFIKA/.test(U(cat))) return 'GRAFIKA';
    return mamuShare >= 0.7 ? 'MAMU' : 'TIGALAPAN';
  }
  function canWrite() { return !S.demo && !!S.ready && !(window.V28 && typeof V28.viewOnly === 'function' && V28.viewOnly()); }
  function notApplied() {
    const r = rules(), a = applied();
    if (!r.rules.length || !r.updated_at) return false;
    return !a || !a.applied_at || String(a.applied_at) < String(r.updated_at);
  }
  function pendingList() { return (R.cands || []).filter(c => !catRule(c.k)); }

  /* ---------- data kategori (Item Sales setahun, semua toko vs toko MAMU) ---------- */
  async function loadCands(year, force) {
    if (!force && R.year === year && (R.cands || R.loading)) return R.loading ? new Promise(res => R.waiters.push(res)) : R.cands;
    R.year = year; R.loading = true; R.error = null;
    try {
      const stores = (S.stores || []);
      const ids = stores.map(s => Number(s.id)).filter(Number.isFinite);
      const mamuIds = stores.filter(s => /MAMU/i.test(s.name || '') || U(s.brand) === 'MAMU').map(s => Number(s.id));
      const roll = st => productRollup('category', year, 1, 12, { brand: [], category: [], stores: st, limit: 5000 });
      const [all, mm] = await Promise.all([roll(ids), mamuIds.length ? roll(mamuIds) : Promise.resolve([])]);
      const mmap = new Map((mm || []).map(r => [U(r.k), Number(r.sales) || 0]));
      const out = []; let auto = 0;
      for (const r of all || []) {
        const k = String(r.k || '').trim(), sales = Number(r.sales) || 0;
        if (!k || sales <= 0) continue;
        if (wordBrand(k)) { auto++; continue; }
        const share = sales > 0 ? Math.max(0, Math.min(1, (mmap.get(U(k)) || 0) / sales)) : 0;
        out.push({ k, sales, qty: Number(r.qty) || 0, mamuShare: share, suggestion: suggest(k, share) });
      }
      out.sort((a, b) => b.sales - a.sales);
      R.cands = out; R.autoCount = auto;
    } catch (e) {
      R.error = e && e.message || String(e); R.cands = null;
    } finally {
      R.loading = false;
      const w = R.waiters.splice(0); w.forEach(f => f(R.cands));
    }
    return R.cands;
  }

  async function saveRules(list) {
    if (typeof guard === 'function' && guard()) return false;
    const next = { version: 1, rules: list, updated_at: new Date().toISOString() };
    const raw = JSON.stringify(next);
    await DB.write('app_settings', [{ key: KEY, value: raw }], 'key');
    S.settings[KEY] = raw;
    return true;
  }
  function runLibrarySync() {
    if (window.V28 && typeof V28.openSync === 'function') return V28.openSync({ priceOnly: true });
    toast('Buka Sinkron Moka lalu centang "Item Library / Price List".');
  }

  /* ---------- gaya ---------- */
  (function css() {
    if (document.getElementById('brand-rules-v119-css')) return;
    const s = document.createElement('style');
    s.id = 'brand-rules-v119-css';
    s.textContent = `
.v119-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:0 0 14px}
.v119-banner .v119-msg{flex:1 1 320px;min-width:0}
.v119-banner b{font-weight:700}
.modal .box.v119-box{max-width:1040px;width:min(1040px,96vw)}
.v119-box .v119-sum{display:flex;gap:10px;flex-wrap:wrap;margin:8px 0 12px}
.v119-box .v119-chip{border:1px solid var(--line);border-radius:999px;padding:4px 10px;font-size:12px;background:var(--surface-2);color:var(--ink)}
.v119-box .v119-chip.warn{border-color:color-mix(in srgb,var(--warn) 65%,var(--line));background:color-mix(in srgb,var(--warn) 16%,var(--surface));color:var(--ink)}
.v119-box .v119-chip.ok{border-color:color-mix(in srgb,var(--good) 65%,var(--line));background:color-mix(in srgb,var(--good) 16%,var(--surface));color:var(--ink)}
.v119-box .v119-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:6px 0 10px}
.v119-box table td.num,.v119-box table th.num{text-align:right;white-space:nowrap}
.v119-box tr.v119-pending td:first-child{box-shadow:inset 3px 0 0 #f59e0b}
.v119-box tr.v119-dirty td:first-child{box-shadow:inset 3px 0 0 #6366f1}
.v119-box .v119-bar{display:inline-block;width:56px;height:6px;border-radius:4px;background:var(--line);vertical-align:middle;margin-right:6px;overflow:hidden}
.v119-box .v119-bar i{display:block;height:100%;background:#d6409f}
.v119-box select.v119-sel{min-width:130px}
.v119-box .v119-sug{font-size:11px;color:var(--muted)}
.v119-box h3{margin:16px 0 6px;font-size:14px}
.v119-box .v119-foot{display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;margin-top:12px;position:sticky;bottom:0;background:var(--surface);padding-top:10px}
`;
    document.head.append(s);
  })();

  /* ---------- notifikasi ---------- */
  function bannerContent(host) {
    host.replaceChildren();
    if (!S.ready || S.demo) { host.hidden = true; return; }
    const pend = pendingList(), stale = notApplied();
    if (R.loading && !R.cands) { host.hidden = true; return; }
    if (!pend.length && !stale) { host.hidden = true; return; }
    host.hidden = false;
    const pendSales = pend.reduce((s, c) => s + c.sales, 0);
    const msg = el('div', { class: 'v119-msg' });
    if (pend.length) msg.append('⚠ ', el('b', {}, pend.length + ' kategori item'), ' brand-nya ambigu dan belum dipetakan (sales ' + R.year + ' ', rp(pendSales), '). Filter dan scorecard brand belum lengkap sampai dipetakan. ');
    if (stale) msg.append(pend.length ? 'Ada juga ' : '⏳ ', el('b', {}, (pend.length ? 'p' : 'P') + 'emetaan brand yang belum diterapkan'), ' ke data — jalankan Sinkron Item Library.');
    host.append(msg);
    if (pend.length) host.append(el('button', { class: 'btn sm pri', type: 'button', onclick: openModal }, 'Petakan brand'));
    if (stale && canWrite()) host.append(el('button', { class: 'btn sm', type: 'button', onclick: runLibrarySync }, 'Sinkron Item Library'));
  }
  function banner() {
    const host = el('div', { class: 'note warn v119-banner', id: 'v119-brand-banner', hidden: '' });
    const year = Number(S.year) || new Date().getFullYear();
    loadCands(year).then(() => { if (host.isConnected) bannerContent(host); });
    bannerContent(host);
    return host;
  }
  function refreshBanners() { document.querySelectorAll('#v119-brand-banner,.v119-set-card').forEach(n => n._v119 ? n._v119() : bannerContent(n)); }

  /* ---------- layar pemetaan ---------- */
  async function openModal() {
    const { box, modal } = opsModal('Pemetaan Brand Item');
    box.classList.add('v119-box');
    const year = Number(S.year) || new Date().getFullYear();
    const body = el('div', {}, el('p', { class: 'muted' }, 'Memuat kategori item ' + year + '…'));
    box.append(
      el('p', { class: 'muted', style: 'margin:4px 0 0' },
        'Kategori yang namanya sudah menyebut MAMU / MYNO otomatis ikut brand tsb. Kategori di bawah tidak menyebut brand, ',
        'jadi pilih brand-nya di sini — sama seperti memetakan Sales Type. Aturan berlaku untuk semua toko, lalu diterapkan ke data saat Sinkron Item Library.'),
      body);
    const cands = await loadCands(year);
    if (!modal.isConnected) return;
    if (!cands) { body.replaceChildren(el('p', { class: 'note warn' }, 'Daftar kategori tidak bisa dimuat: ' + (R.error || 'tidak ada data') + '. Aturan item tetap bisa diisi di bawah.')); }
    const list = rules().rules.map(r => ({ ...r }));
    const choice = new Map();          // kategori -> brand dipilih (belum disimpan)
    let onlyPending = pendingList().length > 0;
    const sumBox = el('div', { class: 'v119-sum' });
    const tbody = el('tbody', {});
    const itemBox = el('div', {});
    const footMsg = el('span', { class: 'muted', style: 'margin-right:auto;font-size:12px' });

    function current(cat) { return choice.has(U(cat)) ? choice.get(U(cat)) : (catRule(cat, list) || {}).brand || ''; }
    function dirty() { return choice.size > 0 || JSON.stringify(list) !== JSON.stringify(rules().rules); }
    function paintSum() {
      const rows = cands || [], mapped = rows.filter(c => current(c.k)).length, pend = rows.length - mapped;
      sumBox.replaceChildren(
        el('span', { class: 'v119-chip' }, R.autoCount + ' kategori otomatis (nama memuat brand)'),
        el('span', { class: 'v119-chip' }, rows.length + ' kategori ambigu'),
        el('span', { class: 'v119-chip ' + (pend ? 'warn' : 'ok') }, pend ? pend + ' belum dipetakan' : 'Semua sudah dipetakan'),
        el('span', { class: 'v119-chip ' + (notApplied() ? 'warn' : 'ok') }, notApplied() ? 'Aturan tersimpan belum diterapkan ke data' : (applied() ? 'Diterapkan ' + new Date(applied().applied_at).toLocaleString('id-ID') : 'Belum pernah diterapkan')));
      footMsg.textContent = dirty() ? 'Ada perubahan yang belum disimpan.' : '';
    }
    function paintRows() {
      tbody.replaceChildren();
      const rows = (cands || []).filter(c => !onlyPending || !catRule(c.k, list) || choice.has(U(c.k)));
      if (!rows.length) tbody.append(el('tr', {}, el('td', { colspan: '5', class: 'muted' }, onlyPending ? 'Tidak ada kategori yang belum dipetakan. 🎉' : 'Tidak ada kategori ambigu.')));
      for (const c of rows) {
        const sel = el('select', { class: 'v119-sel', 'aria-label': 'Brand untuk ' + c.k },
          el('option', { value: '' }, '— pilih brand —'), ...BRANDS.map(b => el('option', { value: b }, b)));
        sel.value = current(c.k);
        const tr = el('tr', { class: (!sel.value ? 'v119-pending' : '') + (choice.has(U(c.k)) ? ' v119-dirty' : '') },
          el('td', {}, el('b', {}, c.k)),
          el('td', { class: 'num' }, rp(c.sales)),
          el('td', { class: 'num' }, el('span', { class: 'v119-bar' }, el('i', { style: 'width:' + Math.round(c.mamuShare * 100) + '%' })), Math.round(c.mamuShare * 100) + '%'),
          el('td', {}, el('span', { class: 'v119-sug' }, c.suggestion)),
          el('td', {}, sel));
        sel.onchange = () => {
          const saved = (catRule(c.k, list) || {}).brand || '';
          if (sel.value === saved) choice.delete(U(c.k)); else choice.set(U(c.k), sel.value);
          tr.className = (!sel.value ? 'v119-pending' : '') + (choice.has(U(c.k)) ? ' v119-dirty' : '');
          paintSum();
        };
        tbody.append(tr);
      }
      paintSum();
    }
    function paintItems() {
      const its = list.filter(r => r.type === 'item');
      const kw = el('input', { type: 'text', placeholder: 'mis. BOWLING SHIRT KHAKI', style: 'min-width:240px' });
      const br = el('select', {}, ...BRANDS.map(b => el('option', { value: b }, b)));
      const add = el('button', { class: 'btn sm', type: 'button', onclick: () => {
        const m = U(kw.value);
        if (m.length < 3) { toast('Isi minimal 3 huruf dari nama item.'); return; }
        const old = list.find(r => r.type === 'item' && U(r.match) === m);
        if (old) old.brand = br.value; else list.push({ type: 'item', match: m, brand: br.value });
        paintItems(); paintSum();
      } }, '+ Tambah pengecualian');
      const tb = el('tbody', {});
      if (!its.length) tb.append(el('tr', {}, el('td', { colspan: '3', class: 'muted' }, 'Belum ada pengecualian item.')));
      its.forEach(r => tb.append(el('tr', {},
        el('td', {}, el('code', {}, r.match)), el('td', {}, r.brand),
        el('td', { class: 'num' }, el('button', { class: 'btn sm', type: 'button', onclick: () => { list.splice(list.indexOf(r), 1); paintItems(); paintSum(); } }, 'Hapus')))));
      itemBox.replaceChildren(
        el('h3', {}, 'Pengecualian per item'),
        el('p', { class: 'muted', style: 'margin:0 0 6px;font-size:12px' }, 'Untuk kategori campuran: item yang namanya MENGANDUNG teks ini memakai brand yang dipilih, mengalahkan aturan kategorinya.'),
        el('div', { class: 'v119-tools' }, kw, br, add),
        el('div', { class: 'tw' }, el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'NAMA ITEM MENGANDUNG'), el('th', {}, 'BRAND'), el('th', {}, ''))), tb)));
    }

    const pendToggle = el('input', { type: 'checkbox' }); pendToggle.checked = onlyPending;
    pendToggle.onchange = () => { onlyPending = pendToggle.checked; paintRows(); };
    const fillBtn = el('button', { class: 'btn sm', type: 'button', onclick: () => {
      let n = 0;
      for (const c of cands || []) if (!current(c.k)) { choice.set(U(c.k), c.suggestion); n++; }
      paintRows(); toast(n ? n + ' kategori diisi dengan saran — periksa lalu Simpan.' : 'Tidak ada pilihan kosong.');
    } }, 'Isi yang kosong dengan saran');

    const saveBtn = el('button', { class: 'btn pri', type: 'button' }, 'Simpan pemetaan');
    const syncBtn = el('button', { class: 'btn', type: 'button', onclick: () => { modal.remove(); runLibrarySync(); } }, 'Terapkan ke data (Sinkron Item Library)');
    saveBtn.onclick = async () => {
      if (!canWrite()) { toast('Akun ini hanya bisa melihat.'); return; }
      const next = list.filter(r => r.type !== 'category' || !choice.has(U(r.match)));
      for (const [cat, b] of choice) {
        if (!b) continue;
        const name = ((cands || []).find(c => U(c.k) === cat) || {}).k || cat;
        next.push({ type: 'category', match: name, brand: b });
      }
      saveBtn.disabled = true; saveBtn.textContent = 'Menyimpan…';
      try {
        if (await saveRules(next)) {
          list.splice(0, list.length, ...next.map(r => ({ ...r }))); choice.clear();
          paintRows(); paintItems(); refreshBanners();
          toast('Pemetaan brand tersimpan. Jalankan Sinkron Item Library agar data ikut berubah.');
        }
      } catch (e) { toast('Gagal menyimpan: ' + (e.message || e)); }
      finally { saveBtn.disabled = false; saveBtn.textContent = 'Simpan pemetaan'; }
    };

    const parts = [sumBox];
    if (cands) parts.push(
      el('div', { class: 'v119-tools' }, el('label', { class: 'rowline' }, pendToggle, ' Hanya yang belum dipetakan'), fillBtn,
        el('span', { class: 'muted', style: 'font-size:12px' }, 'Saran: ≥70% terjual di toko MAMU → MAMU; DTF/Sublim → GRAFIKA; selain itu TIGALAPAN.')),
      el('div', { class: 'tw', style: 'max-height:46vh;overflow:auto' },
        el('table', {}, el('thead', {}, el('tr', {},
          el('th', { class: 'sticky1' }, 'KATEGORI'), el('th', { class: 'num' }, 'SALES ' + year), el('th', { class: 'num' }, 'TERJUAL DI TOKO MAMU'),
          el('th', {}, 'SARAN'), el('th', {}, 'BRAND'))), tbody)));
    parts.push(itemBox, el('div', { class: 'v119-foot' }, footMsg, syncBtn, saveBtn));
    body.replaceChildren(...parts);
    paintRows(); paintItems();
  }

  /* ---------- kartu Pengaturan ---------- */
  function setCard() {
    const card = el('div', { class: 'card v119-set-card' });
    const paint = () => {
      const pend = pendingList(), r = rules(), a = applied();
      card.replaceChildren(...[
        el('h2', {}, 'Pemetaan Brand Item'),
        el('p', { class: 'muted' }, 'Kategori yang namanya tidak menyebut brand dipetakan sendiri di sini (seperti Sales Type). ',
          r.rules.length + ' aturan tersimpan' + (a && a.applied_at ? ' · terakhir diterapkan ' + new Date(a.applied_at).toLocaleString('id-ID') : ' · belum pernah diterapkan') + '.'),
        R.cands && pend.length ? el('p', { class: 'note warn' }, '⚠ ' + pend.length + ' kategori belum dipetakan.') : null,
        notApplied() ? el('p', { class: 'note warn' }, '⏳ Aturan terbaru belum diterapkan — jalankan Sinkron Item Library.') : null,
        el('div', { class: 'rowline', style: 'gap:8px' },
          el('button', { class: 'btn pri', type: 'button', onclick: openModal }, 'Buka pemetaan brand'),
          canWrite() ? el('button', { class: 'btn', type: 'button', onclick: runLibrarySync }, 'Sinkron Item Library') : null)
      ].filter(Boolean));
    };
    card._v119 = paint;
    paint();
    loadCands(Number(S.year) || new Date().getFullYear()).then(() => card.isConnected && paint());
    return card;
  }

  /* ---------- pasang ke Dashboard & Pengaturan ---------- */
  if (typeof renderDash === 'function') {
    const oldDash = renderDash;
    renderDash = function () {
      const out = oldDash.apply(this, arguments);
      try {
        const p = document.getElementById('p-dash');
        if (p && !p.querySelector('#v119-brand-banner') && S.ready && !S.demo) {
          const b = banner();
          const head = p.querySelector(':scope > .phead');
          if (head) head.after(b); else p.prepend(b);
        }
      } catch (e) { console.warn('brand rules v119', e); }
      return out;
    };
  }
  if (typeof renderSetReal === 'function') {
    const oldSet = renderSetReal;
    renderSetReal = function () {
      const out = oldSet.apply(this, arguments);
      try { const p = document.getElementById('p-set'); if (p && S.ready && !S.demo && !p.querySelector('.v119-set-card')) p.append(setCard()); }
      catch (e) { console.warn('brand rules v119 set', e); }
      return out;
    };
  }
  if (typeof loadAll === 'function') {
    const oldLoadAll = loadAll;
    loadAll = async function () { R.cands = null; R.year = null; return oldLoadAll.apply(this, arguments); };
  }
  window.brandRulesV119 = { open: openModal, reload: () => loadCands(Number(S.year), true).then(refreshBanners) };
})();
