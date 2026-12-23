/* V116.3 — Target per toko per brand + upload langsung dari sheet "Target 2027" + ganti nama toko.
   1) Upload Data → kartu Target menerima file dengan tata letak "Store | Brand | Uraian | Jan … Des" (sheet Target 2027):
        baris "Total 2027"            → targets.target_total per toko-bulan
        baris brand (Tigalapankaos, MAMU, MYNO, DTF, Sublim & Jersey) → target brand per toko (app_settings)
        blok "TOTAL SEMUA STORE"       → brand_targets (target brand perusahaan)
      Tahun diambil dari nama sheet/file (mis. "Target 2027") atau isian Tahun target.
   2) Filter brand di dashboard memakai target brand per toko bila ada (termasuk MYNO & TIGALAPAN GRAFIKA).
   3) storeBrandTargetsV116(store_id, year, month) → {TIGALAPAN, MAMU, MYNO, ...} untuk menu lain. */
(function () {
  'use strict';
  if (typeof scopedRowTargets !== 'function' || typeof targetWorkbookPlan !== 'function') return;

  const KEY = (sid, y) => 'store_brand_targets_v116_' + sid + '_' + y;
  const MON = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
  const SKIP_BRAND = /^(ACT\b|ACTUAL|TOTAL\s*GWT|GROWTH|%)/i;
  const GRAFIKA_PARTS = /^(DTF|SUBLIM|JERSEY|GRAFIKA)/i;

  function settingsObj(raw) { try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; } }
  function allSettings() { try { return (typeof opsSettings === 'function' ? opsSettings() : S.settings) || {}; } catch { return S.settings || {}; } }

  /* ---------- baca target brand per toko ---------- */
  function storeBrandTargets(sid, year, month) {
    const o = settingsObj(allSettings()[KEY(sid, year)]);
    const row = o && o[String(Number(month))];
    return row && typeof row === 'object' ? row : null;
  }
  window.storeBrandTargetsV116 = storeBrandTargets;

  const oldScoped = scopedRowTargets;
  scopedRowTargets = function (r, brands = activeProductBrands()) {
    if (brands && brands.length) {
      const row = storeBrandTargets(r.store_id, r.year, r.month);
      if (row) {
        let total = 0;
        for (const b of brands) for (const [k, v] of Object.entries(row)) if (k[0] !== '_' && canonicalProductBrand(k) === b) total += Number(v) || 0;
        return { kom: null, user: null, total };
      }
    }
    return oldScoped(r, brands);
  };

  /* V116.2: toko baru (belum punya riwayat Item Sales) tetap ikut saat filter brand aktif
     bila punya target brand tsb pada tahun yang dipilih. */
  if (typeof storeHasProductBrand === 'function') {
    const oldHas = storeHasProductBrand;
    storeHasProductBrand = function (sid, brands) {
      if (oldHas(sid, brands)) return true;
      const o = settingsObj(allSettings()[KEY(sid, (typeof S !== 'undefined' && S.year) || new Date().getFullYear())]);
      if (!o || !brands || !brands.length) return false;
      return Object.values(o).some(row => row && typeof row === 'object' &&
        Object.entries(row).some(([k, v]) => k[0] !== '_' && brands.includes(canonicalProductBrand(k)) && Number(v) > 0));
    };
  }

  /* V116.2: target yang sengaja diisi Total saja (Komersial & User kosong/0) bukan selisih data. */
  if (typeof salesIntegrityV23 === 'function') {
    const oldIntegrity = salesIntegrityV23;
    salesIntegrityV23 = function () {
      return oldIntegrity.apply(this, arguments).filter(i => !(i && i.kind === 'Target total vs rincian' && i.r &&
        !Number(i.r.target_komersial) && !Number(i.r.target_user)));
    };
  }

  /* V116.3: GRAFIKA sebagai brand.
     - "TIGALAPAN GRAFIKA", "GRAFIKA", "DTF", "SUBLIM…" → brand GRAFIKA (target toko & target perusahaan ikut terbaca).
     - Seluruh penjualan toko Grafika (outlet Moka TIGALAPAN GRAFIKA) dihitung sebagai brand GRAFIKA pada filter brand.
     - Pilihan GRAFIKA muncul di filter Brand dashboard. */
  if (typeof canonicalProductBrand === 'function') {
    const oldCanon = canonicalProductBrand;
    canonicalProductBrand = function (value) {
      const key = String(value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (key === 'GRAFIKA' || key === 'TIGALAPANGRAFIKA' || key === 'DTF' || key.startsWith('SUBLIM')) return 'GRAFIKA';
      return oldCanon(value);
    };
  }
  function grafikaStoreIds() {
    return ((typeof S !== 'undefined' && S.stores) || [])
      .filter(st => /GRAFIKA/i.test(String(st.name || '')) || canonicalProductBrand(st.brand) === 'GRAFIKA')
      .map(st => Number(st.id));
  }
  function addGrafikaScope() {
    if (typeof S === 'undefined') return;
    S.brandStores = S.brandStores || [];
    for (const id of grafikaStoreIds())
      if (!S.brandStores.some(r => Number(r.store_id) === id && canonicalProductBrand(r.brand) === 'GRAFIKA'))
        S.brandStores.push({ store_id: id, brand: 'GRAFIKA' });
  }
  if (window.V38) {
    let facts = window.V38.brandFacts;
    Object.defineProperty(window.V38, 'brandFacts', {
      configurable: true,
      get() { return facts; },
      set(rows) {
        if (Array.isArray(rows)) {
          const ids = grafikaStoreIds();
          if (ids.length) rows = rows.map(r => ids.includes(Number(r.store_id)) ? Object.assign({}, r, { brand: 'GRAFIKA' }) : r);
        }
        facts = rows;
      }
    });
  }
  if (typeof loadAll === 'function') {
    const oldLoadAll = loadAll;
    loadAll = async function () {
      const result = await oldLoadAll.apply(this, arguments);
      addGrafikaScope();
      try { if (typeof fillFilters === 'function' && S.ready) fillFilters(); } catch (e) { /* abaikan */ }
      return result;
    };
  }
  addGrafikaScope();

  /* ---------- parser tata letak "Store | Brand | Uraian | bulan" ---------- */
  function cell(v) { return String(v ?? '').trim(); }
  function money(v) {
    if (typeof v === 'number') return v;
    const t = cell(v);
    if (!t || /^[—–-]+$/.test(t)) return 0;
    if (!/^(?:Rp\.?\s*)?-?[\d\s.,]+$/i.test(t)) return NaN;
    return num(t);
  }
  function headerOf(aoa) {
    for (let i = 0; i < Math.min(aoa.length, 40); i++) {
      const r = aoa[i] || [];
      if (/^store|^toko/i.test(cell(r[0])) && /^brand/i.test(cell(r[1])) && /^uraian|^keterangan/i.test(cell(r[2]))) {
        const cols = [];
        for (let c = 3; c < r.length && cols.length < 12; c++) {
          const k = cell(r[c]).toLowerCase().replace(/[^a-z]/g, '').slice(0, 3);
          const m = MON.indexOf(k) + 1 || (typeof monthFromWord === 'function' ? monthFromWord(cell(r[c])) : 0);
          if (m) cols.push({ col: c, m });
        }
        if (cols.length === 12) return { index: i, cols };
        /* V116.1: ekspor CSV Google (gviz) mengosongkan teks header pada kolom angka → pakai 12 kolom setelah Uraian
           bila baris-baris di bawahnya memang berisi angka pada kolom tsb. */
        if (cols.length === 0) {
          const below = aoa.slice(i + 1, i + 30).filter(x => /^total\s*20\d\d$/i.test(cell(x[1])));
          const numeric = below.length && below.every(x => [3, 8, 14].every(c => Number.isFinite(money(x[c]))));
          if (numeric) return { index: i, cols: Array.from({ length: 12 }, (_, k) => ({ col: 3 + k, m: k + 1 })) };
        }
      }
    }
    return null;
  }
  function storeIdOf(label) {
    const base = cell(label).replace(/\(.*?\)/g, ' ').replace(/\s+/g, ' ').trim();
    const tries = [cell(label), base, base.replace(/^TK\s+/i, 'TIGALAPANKAOS '), base.replace(/^TK\s+/i, 'TIGALAPAN KAOS ')];
    for (const t of tries) { const id = findStore(t); if (id) return id; }
    return null;
  }
  function brandKey(label) {
    const t = cell(label).toUpperCase();
    if (GRAFIKA_PARTS.test(t)) return 'TIGALAPAN GRAFIKA';
    const c = canonicalProductBrand(t);
    return c === 'TIGALAPAN' ? 'TIGALAPAN' : c;
  }
  function yearOf(context, aoa) {
    const found = new Set([...targetYearsIn(context.sheetName), ...targetYearsIn(context.fileName)]);
    if (!found.size) for (const r of aoa.slice(0, 4)) for (const v of r) if (/TARGET/i.test(cell(v))) targetYearsIn(v).forEach(y => found.add(y));
    if (context.year != null) {
      if (found.size && !found.has(Number(context.year))) throw Error('Tahun target bertentangan: file/sheet ' + [...found].join(', ') + ' vs isian ' + context.year + '. Tidak ada data yang disimpan.');
      return Number(context.year);
    }
    const ys = [...found].filter(y => y >= 2000 && y <= 2100);
    if (ys.length === 1) return ys[0];
    throw Error('Tahun target tidak jelas pada sheet ' + context.sheetName + ' (ditemukan: ' + (ys.join(', ') || '—') + '). Isi Tahun target pada kartu upload.');
  }
  function parseLayout(aoa, context) {
    const h = headerOf(aoa);
    if (!h) return null;
    const year = yearOf(context, aoa);
    const T = new Map(), SB = new Map(), BT = new Map(), unknown = new Set();
    let store = null, sid = null, company = false;
    for (let ri = h.index + 1; ri < aoa.length; ri++) {
      const r = aoa[ri] || [];
      const a = cell(r[0]), b = cell(r[1]), u = cell(r[2]);
      if (a) {
        if (/^(TABEL|CEK|CATATAN|NOTE)/i.test(a)) { if (store) break; else continue; }
        store = a; company = /^TOTAL\s+SEMUA/i.test(a);
        sid = company ? null : storeIdOf(a);
        if (!company && !sid) unknown.add(a);
      }
      if (!store || !b || SKIP_BRAND.test(b) || SKIP_BRAND.test(u)) continue;
      const isTotal = /^TOTAL\s*20\d{2}$|^TOTAL$/i.test(b) || /^TARGET TOTAL/i.test(u);
      const values = h.cols.map(({ col, m }) => {
        const v = money(r[col]);
        if (!Number.isFinite(v) || v < 0) throw Error('Nilai target tidak valid: ' + store + ' · ' + b + ' kolom ' + (col + 1) + ' (baris ' + (ri + 1) + ')');
        return { m, v };
      });
      if (company) {
        if (isTotal) continue;
        const brand = brandKey(b);
        for (const { m, v } of values) {
          const k = brand + '|' + m, o = BT.get(k) || { brand, year, month: m, target: 0 };
          o.target += v; BT.set(k, o);
        }
        continue;
      }
      if (!sid) continue;
      if (isTotal) { for (const { m, v } of values) T.set(sid + '|' + year + '|' + m, { store_id: sid, year, month: m, target_total: v }); continue; }
      const brand = brandKey(b), detail = brand === 'TIGALAPAN GRAFIKA' ? b.toUpperCase() : null;
      for (const { m, v } of values) {
        const k = sid + '|' + year, o = SB.get(k) || {}, mo = o[m] || (o[m] = {});
        mo[brand] = (Number(mo[brand]) || 0) + v;
        if (detail) (mo._detail || (mo._detail = {}))[detail] = v;
        SB.set(k, o);
      }
    }
    if (unknown.size) {
      const err = Error('Toko belum ada di aplikasi: ' + [...unknown].join(', ') + '. Petakan ke toko yang ada atau buat toko baru pada panel di kartu Target, lalu ulangi. Tidak ada data yang disimpan.');
      err.unknownStores = [...unknown];
      if (typeof showMapPanel === 'function') showMapPanel(err.unknownStores);
      throw err;
    }
    /* cek: jumlah brand per toko = Total 2027 */
    for (const [k, o] of SB) {
      const [sid2, y] = k.split('|');
      for (const [m, mo] of Object.entries(o)) {
        const sum = Object.entries(mo).filter(([b]) => b[0] !== '_').reduce((n, [, v]) => n + Number(v || 0), 0);
        const t = T.get(sid2 + '|' + y + '|' + m);
        if (t && Math.abs(t.target_total - sum) > 2) throw Error('Total 2027 ≠ jumlah brand untuk ' + (S.stores.find(s => Number(s.id) === Number(sid2))?.name || sid2) + ' ' + MONTHS[m - 1] + ' (' + Math.round(t.target_total).toLocaleString('id-ID') + ' vs ' + Math.round(sum).toLocaleString('id-ID') + '). Tidak ada data yang disimpan.');
      }
    }
    return { T, SB, BT: [...BT.values()], year };
  }

  const oldPlan = targetWorkbookPlan;
  targetWorkbookPlan = function (wb, fileName, year = null) {
    const layout = [];
    for (const sheetName of wb.SheetNames) {
      const aoa = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '', raw: true });
      const p = parseLayout(aoa, { fileName, sheetName, year });
      if (p) layout.push([sheetName, p]);
    }
    if (!layout.length) return oldPlan(wb, fileName, year);
    const T = new Map(), SB = new Map(), BT = new Map();
    for (const [, p] of layout) {
      for (const [k, v] of p.T) { if (T.has(k) && T.get(k).target_total !== v.target_total) throw Error('Beberapa sheet mengisi target toko-bulan yang sama dengan nilai berbeda.'); T.set(k, v); }
      for (const [k, v] of p.SB) SB.set(k, v);
      for (const v of p.BT) BT.set(v.brand + '|' + v.year + '|' + v.month, v);
    }
    const sheets = layout.map(([n]) => n), skipped = wb.SheetNames.filter(n => !sheets.includes(n));
    return { T, BT: [...BT.values()], SB, sheets, skipped, layoutV116: true, years: [...new Set(layout.map(([, p]) => p.year))].sort() };
  };

  const oldSave = targetSavePlan;
  targetSavePlan = async function (plan, fileName) {
    if (!plan.layoutV116) return oldSave(plan, fileName);
    logLine('  ▸ ' + fileName + ' · sheet ' + plan.sheets.join(', ') + (plan.skipped.length ? ' (sheet lain dilewati: ' + plan.skipped.join(', ') + ')' : '') +
      ' · TAHUN TARGET ' + plan.years.join(', ') + ' · ' + plan.T.size + ' toko-bulan, ' + plan.SB.size + ' toko dengan target brand, ' + plan.BT.length + ' baris brand perusahaan');
    if (plan.T.size) await DB.write('targets', [...plan.T.values()], 'store_id,year,month');
    if (plan.BT.length) await DB.write('brand_targets', plan.BT, 'brand,year,month');
    if (plan.SB.size) {
      const rows = [...plan.SB.entries()].map(([k, o]) => { const [sid, y] = k.split('|'); return { key: KEY(sid, y), value: JSON.stringify(o) }; });
      await DB.write('app_settings', rows, 'key');
      for (const r of rows) S.settings[r.key] = r.value;
    }
    for (const sid of [...new Set([...plan.T.values()].map(r => r.store_id))]) {
      const name = S.stores.find(s => Number(s.id) === Number(sid))?.name || sid;
      const tot = [...plan.T.values()].filter(r => r.store_id === sid).reduce((n, r) => n + r.target_total, 0);
      logLine('    · ' + name + ': ' + Math.round(tot).toLocaleString('id-ID'));
    }
    return plan;
  };


  /* ---------- panel pemetaan toko yang belum ada di aplikasi ---------- */
  let pendingUnknown = null;
  function suggestName(label) {
    let t = cell(label).replace(/\(.*?\)/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
    t = t.replace(/^TK\s+/i, 'TIGALAPANKAOS ');
    return t.toUpperCase().replace(/\s+/g, ' ').trim();
  }
  function guessBrand(label) { return /MAMU|KAORI/i.test(label) ? 'MAMU' : 'TIGALAPAN'; }
  function showMapPanel(unknown) {
    pendingUnknown = unknown;
    const host = document.getElementById('v116-map-panel');
    if (!host) return;
    host.innerHTML = '';
    const rows = unknown.map(label => {
      const sug = suggestName(label);
      const sel = el('select', { 'data-label': label, style: 'min-width:260px' },
        el('option', { value: 'new' }, '➕ Buat toko baru: ' + sug + ' (' + guessBrand(label) + ')'),
        (S.stores || []).map(x => el('option', { value: String(x.id) }, '→ ' + x.name)));
      return { label, sug, sel };
    });
    const go = el('button', { class: 'btn pri', type: 'button', onclick: async () => {
      if (typeof guard === 'function' && guard()) return;
      go.disabled = true;
      try {
        for (const r of rows) {
          const alias = cell(r.label).toUpperCase().replace(/\s+/g, ' ');
          let sid;
          if (r.sel.value === 'new') {
            if (findStore(r.sug)) sid = findStore(r.sug);
            else {
              await DB.write('stores', [{ name: r.sug, brand: guessBrand(r.label), spv: null, is_active: true, sort_order: (S.stores || []).length + 1, opr_mgr: 'Yudhi Sulistyo' }]);
              sid = (await DB.sel('stores?select=id&name=eq.' + encodeURIComponent(r.sug)))[0].id;
              S.stores.push({ id: sid, name: r.sug, brand: guessBrand(r.label), is_active: true });
              logLine('  ＋ toko baru: ' + r.sug);
            }
            const al = [{ alias: r.sug, store_id: sid, source: 'toko baru', confirmed: true }];
            if (alias !== r.sug) al.push({ alias, store_id: sid, source: 'nama di sheet target', confirmed: true });
            await DB.write('store_aliases', al, 'alias');
          } else {
            sid = Number(r.sel.value);
            await DB.write('store_aliases', [{ alias, store_id: sid, source: 'nama di sheet target', confirmed: true }], 'alias');
            logLine('  ↔ ' + alias + ' → ' + (S.stores.find(x => Number(x.id) === sid)?.name || sid));
          }
        }
        pendingUnknown = null;
        await loadAll();
        toast('Pemetaan toko tersimpan.' + (lastPull ? ' Menarik ulang target…' : ' Upload ulang file target.'));
        if (lastPull) {
          await new Promise(r => setTimeout(r, 400));
          const btn = document.getElementById('v116-pull-btn');
          if (btn) pullFromSheet(lastPull.url, lastPull.tab, btn);
        }
      } catch (e) { logLine('  ✗ ' + e.message); toast('Gagal: ' + e.message); go.disabled = false; }
    } }, 'Simpan pemetaan & lanjutkan');
    host.append(el('div', { style: 'margin-top:12px;padding:10px;border:1px solid var(--warn,#d97706);border-radius:10px' },
      el('strong', {}, 'Toko di sheet yang belum ada di aplikasi (' + unknown.length + ')'),
      el('p', { class: 'sub', style: 'margin:4px 0 8px' }, 'Pilih toko yang sudah ada, atau biarkan “Buat toko baru”. Nama toko baru bisa diganti nanti di Pengaturan; nama di sheet disimpan sebagai alias.'),
      ...rows.map(r => el('div', { style: 'display:flex;gap:8px;align-items:center;margin:4px 0;flex-wrap:wrap' }, el('span', { style: 'min-width:190px;font-weight:600' }, r.label), r.sel)),
      el('div', { style: 'margin-top:8px' }, go)));
  }

  /* ---------- tarik langsung dari Google Sheet (format Target 2027) ---------- */
  const URL_KEY = 'target_sheet_url_v116';
  const DEFAULT_URL = 'https://docs.google.com/spreadsheets/d/1Bck9BCu_g1KrOYDmKYtSzk3YR02EGBoEo0fnxjWO2-0/edit';
  let lastPull = null;
  function sheetId(url) { const m = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(url || ''); return m ? m[1] : (/^[a-zA-Z0-9_-]{20,}$/.test(url || '') ? url : null); }
  async function pullFromSheet(url, tab, btn) {
    if (typeof guard === 'function' && guard()) return;
    const id = sheetId(url);
    if (!id) { toast('Tempel link Google Sheet yang benar.'); return; }
    lastPull = { url, tab };
    const old = btn.textContent; btn.disabled = true; btn.textContent = 'Menarik…';
    try {
      logLine('\n=== tarik target dari Google Sheet · ' + tab + ' ===');
      const r = await fetch('https://docs.google.com/spreadsheets/d/' + id + '/gviz/tq?tqx=out:csv&headers=0&sheet=' + encodeURIComponent(tab) + '&_=' + Date.now());
      if (!r.ok) throw Error('HTTP ' + r.status + ' dari Google Sheet');
      const txt = await r.text();
      if (/^\s*<(!doctype|html)/i.test(txt)) throw Error('sheet tidak bisa dibaca — bagikan “siapa saja yang punya link (Viewer)” atau unduh .xlsx lalu upload manual');
      const raw = XLSX.read(txt, { type: 'string', raw: true }), wb = { SheetNames: [tab], Sheets: { [tab]: raw.Sheets[raw.SheetNames[0]] } };
      const aoaPrev = XLSX.utils.sheet_to_json(wb.Sheets[tab], { header: 1, defval: '', raw: true });
      if (!headerOf(aoaPrev)) {
        logLine('  ⚠ format tidak dikenali; 6 baris pertama yang diterima:');
        aoaPrev.slice(0, 6).forEach(r => logLine('    ' + r.slice(0, 8).map(cell).join(' | ')));
        throw Error('Tab "' + tab + '" tidak berformat Store | Brand | Uraian | Jan … Des.');
      }
      const plan = targetWorkbookPlan(wb, tab + '.gsheet', targetRequestedYear());
      if (!plan.layoutV116) throw Error('Tab "' + tab + '" tidak berformat Store | Brand | Uraian | Jan … Des.');
      await targetSavePlan(plan, tab);
      try { await DB.write('app_settings', [{ key: URL_KEY, value: url }], 'key'); S.settings[URL_KEY] = url; } catch {}
      if (plan.years.length === 1) { S.year = plan.years[0]; S.years = [S.year]; }
      S.rollCache && S.rollCache.clear && S.rollCache.clear();
      await loadAll(); toast('Target ' + plan.years.join(', ') + ' tersimpan dari Google Sheet.');
    } catch (e) { logLine('  ✗ ' + e.message); toast('Gagal: ' + e.message); }
    btn.disabled = false; btn.textContent = old;
  }
  function mountSheetPull() {
    const yr = document.getElementById('target-upload-year');
    if (!yr || document.getElementById('v116-target-sheet')) return;
    const card = yr.closest('.card') || yr.parentElement;
    const u = el('input', { type: 'url', placeholder: 'https://docs.google.com/spreadsheets/d/…', value: (S.settings || {})[URL_KEY] || DEFAULT_URL, style: 'min-width:280px;flex:1' });
    const t = el('input', { type: 'text', value: 'Target ' + (new Date().getFullYear() + 1), style: 'max-width:160px' });
    const b = el('button', { class: 'btn pri', type: 'button', id: 'v116-pull-btn', onclick: () => pullFromSheet(u.value.trim(), t.value.trim() || 'Target 2027', b) }, 'Tarik target dari Google Sheet');
    card.append(el('div', { id: 'v116-target-sheet', style: 'margin-top:12px;padding-top:10px;border-top:1px dashed var(--line,#ddd)' },
      el('p', { class: 'sub', style: 'margin:0 0 6px' }, 'Atau tarik langsung dari Google Sheet berformat “Store | Brand | Uraian | Jan … Des” (Total per toko, target brand per toko, dan target brand perusahaan). Sheet harus dibagikan “siapa saja yang punya link”.'),
      el('div', { class: 'rowline', style: 'display:flex;gap:8px;flex-wrap:wrap;align-items:center' }, u, t, b),
      el('div', { id: 'v116-map-panel' })));
    if (pendingUnknown) showMapPanel(pendingUnknown);
  }
  try { new MutationObserver(mountSheetPull).observe(document.body, { childList: true, subtree: true }); } catch {}
  mountSheetPull();

  /* ---------- Pengaturan: tambah alias nama toko (mis. nama di sheet target ≠ nama toko di aplikasi) ---------- */
  function mountAliasAdd() {
    if (document.getElementById('v116-alias-add')) return;
    const h = [...document.querySelectorAll('h2')].find(x => /^Alias nama toko/i.test(x.textContent.trim()));
    if (!h) return;
    const card = h.closest('.card') || h.parentElement?.parentElement;
    if (!card) return;
    const a = el('input', { type: 'text', placeholder: 'mis. MAMU MAKASSAR BARU 1', style: 'min-width:230px' });
    const sel = el('select', {}, el('option', { value: '' }, '— toko tujuan —'), (S.stores || []).map(x => el('option', { value: x.id }, x.name)));
    const b = el('button', { class: 'btn pri', type: 'button', onclick: async () => {
      if (typeof guard === 'function' && guard()) return;
      const alias = a.value.trim().toUpperCase().replace(/\s+/g, ' ');
      if (!alias || !sel.value) { toast('Isi alias dan pilih toko tujuan.'); return; }
      const clash = findStore(alias);
      if (clash && Number(clash) !== Number(sel.value)) { toast('"' + alias + '" sudah dipakai toko lain.'); return; }
      try { await DB.write('store_aliases', [{ alias, store_id: Number(sel.value), source: 'ditambahkan manual', confirmed: true }], 'alias'); a.value = ''; toast('Alias ditambahkan.'); await loadAll(); }
      catch (e) { toast('Gagal: ' + e.message); }
    } }, 'Tambah alias');
    card.append(el('div', { id: 'v116-alias-add', class: 'rowline', style: 'margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end' },
      el('div', { class: 'fld' }, el('label', {}, 'Alias baru (nama di file/sheet)'), a), el('div', { class: 'fld' }, el('label', {}, 'Toko tujuan'), sel), b));
  }
  try { new MutationObserver(mountAliasAdd).observe(document.body, { childList: true, subtree: true }); } catch {}
})();
