/* V124 — KPI Operation: 6 KPI turunan Manager → SPV area → Toko.
   - Struktur (bobot, target, baseline, area, alias toko, sumber) disimpan di app_settings
     key ops_v1_kpi_opr_cfg_<tahun>. Angka target TIDAK ditulis di berkas ini.
   - Realisasi per toko-bulan disimpan di ops_v1_kpi_opr_<tahun>_<unit>_<bulan>:
     {auto:{stock,opex,emp}, man:{<kpi>:{v,mode,note,at}}}. Input manual selalu menang atas otomatis
     dan bisa dikembalikan ke otomatis kapan saja.
   - AoV & Transaction Count dibaca dari transaksi Moka yang sudah ada di aplikasi, CSL dari menu CSL.
   Bagian ENGINE tidak menyentuh layar sehingga dapat diuji terpisah. */
(function (root) {
  'use strict';

  /* =============================== ENGINE =============================== */
  const KPIS = [
    { k: 'csl', name: 'Customer Satisfaction Level', short: 'CSL', unit: 'skor', dir: 'higher', formula: 'Rata-rata skor layanan, skala 1–5', src: 'Survei CSL' },
    { k: 'aov', name: 'AoV toko lama', short: 'AoV', unit: 'rp', dir: 'higher', formula: 'Net revenue ÷ transaksi valid', src: 'Moka' },
    { k: 'tc', name: 'Transaction Count', short: 'Transaksi', unit: 'n', dir: 'higher', formula: 'Jumlah transaksi valid', src: 'Moka' },
    { k: 'opex', name: 'Listrik, air & kemasan', short: 'Listrik, air, kemasan', unit: 'pct', dir: 'lower', formula: 'Tiga biaya ÷ net revenue', src: 'Sheet Opex' },
    { k: 'emp', name: 'Employee cost ratio', short: 'Employee cost', unit: 'pct', dir: 'lower', formula: 'Biaya staff toko ÷ net revenue', src: 'File biaya karyawan' },
    { k: 'stock', name: 'Akurasi stok toko', short: 'Akurasi stok', unit: 'pct', dir: 'higher', formula: 'Stok sesuai sistem ÷ stok diperiksa', src: 'SO System' }
  ];
  const BY = Object.fromEntries(KPIS.map(k => [k.k, k]));
  const BULAN = ['JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
  const has = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  const norm = s => String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');

  /* Angka gaya Indonesia maupun Inggris: "Rp 53.500", "Rp 50.000,00", "1,250.5", "97,5%". */
  function money(v) {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    let s = String(v == null ? '' : v).replace(/rp\.?/i, '').replace(/[\s%\u00a0]/g, '');
    if (!s || s === '-') return null;
    const neg = /^\(.*\)$/.test(s) || /^-/.test(s); s = s.replace(/[()\-]/g, '');
    if (!/^[\d.,]+$/.test(s)) return null;
    const d = s.lastIndexOf('.'), c = s.lastIndexOf(',');
    if (d >= 0 && c >= 0) s = d > c ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
    else if (c >= 0) s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    else if (d >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s); return Number.isFinite(n) ? (neg ? -n : n) : null;
  }
  function monthNo(v) {
    const t = norm(v); if (!t) return null;
    if (/^\d{1,2}$/.test(t)) return +t >= 1 && +t <= 12 ? +t : null;
    const alias = { AGS: 8, AGT: 8, AGU: 8, AUG: 8, MAY: 5, OCT: 10, DEC: 12, NOP: 11, PEB: 2 };
    const i = BULAN.findIndex(b => t.startsWith(b)); if (i >= 0) return i + 1;
    if (alias[t.slice(0, 3)] && t.length <= 5) return alias[t.slice(0, 3)];
    const j = BULAN.findIndex(b => t.replace(/\d+$/, '') === b.slice(0, 3)); return j >= 0 ? j + 1 : null;
  }
  function yearOf(v) {
    const s = String(v == null ? '' : v).trim(); let m = /(20\d{2})/.exec(s); if (m) return +m[1];
    m = /[-/\s](\d{2})$/.exec(s); return m ? 2000 + +m[1] : null;
  }

  const startIdx = u => u.start_year ? u.start_year * 12 + (u.start || 1) : null;
  const endIdx = u => u.end_year ? u.end_year * 12 + (u.end || 12) : null;
  function unitActive(u, y, m) {
    const i = y * 12 + m, a = startIdx(u), b = endIdx(u);
    return (a == null || i >= a) && (b == null || i <= b);
  }
  /* Alias yang dipakai dua toko (mis. "MAMU PALU" sebelum toko baru buka) → toko aktif yang paling baru buka. */
  function matchUnit(units, label, y, m) {
    const t = norm(label); if (!t) return null;
    const c = units.filter(u => [u.name, ...(u.alias || [])].some(a => norm(a) === t));
    const act = c.filter(u => unitActive(u, y, m)).sort((p, q) => (startIdx(q) || 0) - (startIdx(p) || 0));
    return act[0] || null;
  }

  /* Sel realisasi: {num, den, v, src}. Rasio digabung Σnum÷Σden; bila ada sel tanpa penyebut → rata-rata sederhana. */
  function mix(cells) {
    const c = cells.filter(x => x && has(x.v)); if (!c.length) return null;
    if (c.every(x => x.den > 0)) { const n = c.reduce((a, x) => a + x.num, 0), d = c.reduce((a, x) => a + x.den, 0); return { v: n / d, num: n, den: d, n: c.length }; }
    return { v: c.reduce((a, x) => a + x.v, 0) / c.length, num: null, den: 0, n: c.length };
  }
  function sum(cells) { const c = cells.filter(x => x && has(x.v)); return c.length ? { v: c.reduce((a, x) => a + x.v, 0), n: c.length } : null; }

  /* raw = {rev, trx, val, csl:{sum,n}}, rec = catatan tersimpan */
  function cell(k, raw, rec, basis) {
    raw = raw || {}; rec = rec || {};
    const man = rec.man && rec.man[k], auto = rec.auto || {}, M = src => ({ src, note: man && man.note, at: man && man.at });
    const trx = rec.man && rec.man.tc && has(rec.man.tc.v) ? Number(rec.man.tc.v) : raw.trx;
    if (man && has(man.v)) {
      const v = Number(man.v);
      if (k === 'tc') return { v, ...M('manual') };
      if (k === 'aov') return { v, num: trx > 0 ? v * trx : null, den: trx > 0 ? trx : 0, ...M('manual') };
      if (k === 'csl') { const n = raw.csl && raw.csl.n || 0; return { v, num: v * n, den: n, ...M('manual') }; }
      if (k === 'stock') { const d = stockAuto(auto.stock, basis); const w = d ? d.den : 0; return { v: v / 100, num: v / 100 * w, den: w, ...M('manual') }; }
      if (man.mode === 'rp') return raw.rev > 0 ? { v: v / raw.rev, num: v, den: raw.rev, cost: v, ...M('manual') } : { v: null, cost: v, pending: 'Net revenue belum ada', ...M('manual') };
      return { v: v / 100, num: raw.rev > 0 ? v / 100 * raw.rev : null, den: raw.rev > 0 ? raw.rev : 0, ...M('manual') };
    }
    if (k === 'tc') return raw.trx > 0 ? { v: raw.trx, src: 'auto' } : null;
    if (k === 'aov') return raw.trx > 0 && raw.val > 0 ? { v: raw.val / raw.trx, num: raw.val / raw.trx * trx, den: trx, src: 'auto' } : null;
    if (k === 'csl') return raw.csl && raw.csl.n > 0 ? { v: raw.csl.sum / raw.csl.n, num: raw.csl.sum, den: raw.csl.n, src: 'auto' } : null;
    if (k === 'stock') { const d = stockAuto(auto.stock, basis); return d ? { v: d.num / d.den, ...d, src: 'auto', at: auto.stock.at } : null; }
    const cost = k === 'opex' ? (auto.opex ? ['listrik', 'air', 'kemasan'].reduce((a, x) => a + (Number(auto.opex[x]) || 0), 0) : null) : (auto.emp ? Number(auto.emp.cost) : null);
    if (!has(cost)) return null;
    const at = (auto[k] || {}).at;
    return raw.rev > 0 ? { v: cost / raw.rev, num: cost, den: raw.rev, cost, src: 'auto', at } : { v: null, cost, src: 'auto', at, pending: 'Net revenue belum ada' };
  }
  /* files: {<SO_NO>:{qo,q,h,n}} — qo/q = pcs sesuai/diperiksa, h/n = SKU sesuai/diperiksa; sheet: {h,n} rekap SKU */
  function stockAuto(st, basis) {
    if (!st) return null; const f = Object.values(st.files || {}), add = k => f.reduce((a, x) => a + (Number(x[k]) || 0), 0);
    const qty = f.length && add('q') > 0 ? { num: add('qo'), den: add('q'), basis: 'qty' } : null;
    const sku = f.length && add('n') > 0 ? { num: add('h'), den: add('n'), basis: 'sku' } : st.sheet && st.sheet.n > 0 ? { num: Number(st.sheet.h), den: Number(st.sheet.n), basis: 'sku' } : null;
    return basis === 'sku' ? (sku || qty) : (qty || sku);
  }

  function reach(k, v, target) {
    if (!has(v) || !has(target) || Number(target) <= 0) return null;
    if (BY[k].dir === 'lower') return Number(v) <= 0 ? 9.99 : target / v;
    return v / target;
  }
  /* share[unit][bulan] = porsi bulanan target transaksi (jumlah 1 pada bulan aktif) */
  function tcTarget(u, cfgYear, months, share) {
    if (!has(u.tc)) return null; const s = share && share[u.key];
    const act = Array.from({ length: 12 }, (_, i) => i + 1).filter(m => unitActive(u, cfgYear, m)); if (!act.length) return null;
    const w = m => !act.includes(m) ? 0 : s ? (s[m] || 0) : 1 / act.length;
    const t = act.reduce((a, m) => a + w(m), 0); return t > 0 ? Number(u.tc) * months.reduce((a, m) => a + w(m), 0) / t : null;
  }
  /* AoV gabungan area/manager = rata-rata target toko lama tertimbang target transaksi */
  function aovTarget(units) {
    const o = units.filter(u => u.old && has(u.aov) && has(u.tc)); const d = o.reduce((a, u) => a + +u.tc, 0);
    return d > 0 ? o.reduce((a, u) => a + u.aov * u.tc, 0) / d : null;
  }
  /* ctx = {cfg, year, months, raw(unit,m), rec(unit,m), share} ; units = toko dalam cakupan; level = manager|spv|toko */
  function scorecard(ctx, units, level, fixedAov) {
    const { cfg, year, months } = ctx, T = cfg.targets || {}, W = cfg.weights || {}, cap = has(cfg.cap) ? +cfg.cap : 1.2;
    const act = units.filter(u => months.some(m => unitActive(u, year, m)));
    const rows = KPIS.map(def => {
      const k = def.k, scope = k === 'aov' && level !== 'toko' ? act.filter(u => u.old) : act, cells = [];
      let expect = 0, manual = 0;
      for (const u of scope) for (const m of months) {
        if (!unitActive(u, year, m)) continue; expect++;
        const c = cell(k, ctx.raw(u, m), ctx.rec(u, m), cfg.stock_basis); if (c && has(c.v)) { cells.push(c); if (c.src === 'manual') manual++; }
      }
      const r = k === 'tc' ? sum(cells) : mix(cells);
      let target = null;
      if (k === 'tc') { const t = scope.map(u => tcTarget(u, cfg.year, months.filter(m => unitActive(u, year, m)), ctx.share)).filter(has); target = t.length ? t.reduce((a, b) => a + b, 0) : null; }
      else if (k === 'aov') target = level === 'toko' ? (scope[0] && has(scope[0].aov) ? +scope[0].aov : null) : has(fixedAov) ? +fixedAov : aovTarget(scope);
      else target = has(T[k]) ? +T[k] : null;
      const v = r ? r.v : null, ach = reach(k, v, target), w = Number(W[k]) || 0;
      return { def, k, target, v, ach, weight: w, score: ach == null ? null : Math.min(cap, Math.max(0, ach)) * w / 100, filled: cells.length, expect, manual, src: !cells.length ? null : manual === 0 ? 'auto' : manual === cells.length ? 'manual' : 'campuran' };
    });
    const f = rows.filter(r => r.score != null && r.weight > 0), fw = f.reduce((a, r) => a + r.weight, 0), all = rows.filter(r => r.weight > 0);
    return { rows, units: act, score: fw ? f.reduce((a, r) => a + r.score, 0) / (fw / 100) : null, filled: f.length, total: all.length, complete: f.length === all.length && all.every(r => r.filled === r.expect) };
  }

  /* ---------- pembaca sumber ---------- */
  function parseCsv(txt) {
    const out = []; let row = [], cur = '', q = false; txt = String(txt).replace(/^\uFEFF/, '');
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (q) { if (c === '"') { if (txt[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && txt[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); out.push(row); } return out;
  }
  /* File SO System (satu SO per file, boleh gabungan). */
  function readSo(aoa, units) {
    const H = (aoa[0] || []).map(norm), ix = n => H.indexOf(norm(n)), I = { so: ix('SO_NO'), st: ix('STORE'), tg: ix('TANGGAL'), sys: ix('SYSTEM_AT_START'), act: ix('ACTUAL') };
    if (Object.values(I).some(i => i < 0)) throw Error('Kolom SO_NO, STORE, TANGGAL, SYSTEM_AT_START dan ACTUAL tidak ditemukan.');
    const out = new Map(), lost = new Map(), bad = { n: 0 };
    for (const r of aoa.slice(1)) {
      if (!r || !r.some(x => String(x == null ? '' : x).trim())) continue;
      const d = /^(20\d{2})-(\d{2})-(\d{2})/.exec(String(r[I.tg]).trim()), s = money(r[I.sys]), a = money(r[I.act]); if (!d || s == null || a == null) { bad.n++; continue; }
      const y = +d[1], m = +d[2], so = String(r[I.so]).trim(), code = (/^SO-[A-Z]+-(.+)-\d{6}-\d+$/i.exec(so) || [])[1];
      const u = (code && matchUnit(units, code, y, m)) || matchUnit(units, r[I.st], y, m); if (!u) { lost.set(String(r[I.st] || code), (lost.get(String(r[I.st] || code)) || 0) + 1); continue; }
      const id = y + '|' + u.key + '|' + m, g = out.get(id) || { year: y, unit: u.key, month: m, files: {} }, f = g.files[so] || (g.files[so] = { qo: 0, q: 0, h: 0, n: 0 });
      const S0 = Math.max(0, s), A0 = Math.max(0, a); f.qo += Math.min(S0, A0); f.q += Math.max(S0, A0); f.n++; if (s === a) f.h++; out.set(id, g);
    }
    return { rows: [...out.values()], lost, bad: bad.n };
  }
  /* Rekap "Data SO Partial": blok "Januari 2026" lalu STORE | TOTAL SKU | SKU HIT. */
  function readSoRecap(aoa, units) {
    let y = null, m = null; const rows = [], lost = new Map();
    for (const r of aoa) {
      const a = String(r[0] == null ? '' : r[0]).trim(), h = /^([A-Za-z]+)\s+(20\d{2})$/.exec(a); if (h && monthNo(h[1])) { m = monthNo(h[1]); y = +h[2]; continue; }
      if (!m || !a || /^(STORE|TOTAL)$/i.test(a)) continue; const n = money(r[1]), hit = money(r[2]); if (!(n > 0) || hit == null) continue;
      const u = matchUnit(units, a, y, m); if (u) rows.push({ year: y, unit: u.key, month: m, sheet: { h: hit, n } }); else lost.set(a, 1);
    }
    return { rows, lost, bad: 0 };
  }
  const OPEX = [[/listrik|genset/i, 'listrik'], [/air pdam|air minum|pdam|galon/i, 'air'], [/kantong|thermal|label|lakban|nota form|plastik|stiker/i, 'kemasan']];
  function opexGroup(a) { const s = String(a || ''); if (/pengiriman/i.test(s)) return null; const g = OPEX.find(([re]) => re.test(s)); return g ? g[1] : null; }
  function readOpex(aoa, units, year) {
    const hi = aoa.slice(0, 5).findIndex(r => r.some(x => /^debit$/i.test(String(x).trim()))), H = hi >= 0 ? aoa[hi].map(x => String(x == null ? '' : x).trim()) : [];
    const f = (re, d) => { const i = H.findIndex(h => re.test(h)); return i >= 0 ? i : d; };
    const I = { b: f(/^bulan$/i, 0), t: f(/^tanggal$/i, 1), amt: f(/^Kredit$/, 7), st: f(/^toko/i, 8), ak: f(/^akun/i, 9), db: f(/^debit$/i, 5), dp: f(/^departement$/i, 4) };
    const out = new Map(), lost = new Map(); let bad = 0, used = 0, other = 0;
    for (const r of aoa.slice(hi + 1)) {
      const g = opexGroup(r[I.ak] || r[I.db]); if (!g) continue; const m = monthNo(r[I.b]); if (!m) { if (String(r[I.b] || '').trim()) bad++; continue; }
      const ty = yearOf(r[I.t]); if (ty && ty !== year) other++; const v = money(r[I.amt]); if (v == null) { bad++; continue; }
      const label = String(r[I.st] || r[I.dp] || '').trim(), u = matchUnit(units, label, year, m); if (!u) { lost.set(label || '(kosong)', (lost.get(label || '(kosong)') || 0) + v); continue; }
      const id = u.key + '|' + m, o = out.get(id) || { year, unit: u.key, month: m, opex: { listrik: 0, air: 0, kemasan: 0 } }; o.opex[g] += v; out.set(id, o); used++;
    }
    if (other > used / 2) throw Error('Isi tab ini bukan data tahun ' + year + '.');
    if (!used) throw Error('Tidak ada baris biaya listrik, air atau kemasan yang terbaca. Periksa tab sumber.');
    return { rows: [...out.values()], lost, bad, other, used };
  }
  /* Biaya karyawan: "Toko | Jan … Des" atau "Tahun | Bulan | Toko | Biaya". */
  function readEmp(aoa, units, year) {
    const hi = aoa.slice(0, 10).findIndex(r => r.some(x => /^(TOKO|STORE|NAMATOKO)$/.test(norm(x)))); if (hi < 0) throw Error('Baris judul harus memuat kolom Toko.');
    const H = aoa[hi].map(norm), st = H.findIndex(h => /^(TOKO|STORE|NAMATOKO)$/.test(h)), bl = H.findIndex(h => /^(BULAN|MONTH)$/.test(h)), yr = H.findIndex(h => /^(TAHUN|YEAR)$/.test(h)), cost = H.findIndex(h => /BIAYA|COST|GAJI|TOTAL/.test(h));
    const mc = H.map((h, i) => [i, i === st ? null : /^\d+$/.test(h) ? null : monthNo(h)]).filter(x => x[1]), out = new Map(), lost = new Map(); let bad = 0;
    if (!(bl >= 0 && cost >= 0) && !mc.length) throw Error('Isi kolom Bulan dan Biaya, atau kolom Jan sampai Des.');
    const put = (label, m, raw) => { if (raw == null || String(raw).trim() === '') return; const v = money(raw); if (!m || v == null) { bad++; return; } const u = matchUnit(units, label, year, m); if (!u) { lost.set(String(label), (lost.get(String(label)) || 0) + v); return; } const id = u.key + '|' + m, o = out.get(id) || { year, unit: u.key, month: m, emp: { cost: 0 } }; o.emp.cost += v; out.set(id, o); };
    for (const r of aoa.slice(hi + 1)) { const label = String(r[st] == null ? '' : r[st]).trim(); if (!label || /^TOTAL/i.test(label)) continue; if (yr >= 0 && String(r[yr] || '').trim() && yearOf(r[yr]) !== year) continue; if (bl >= 0 && cost >= 0) put(label, monthNo(r[bl]), r[cost]); else for (const [i, m] of mc) put(label, m, r[i]); }
    if (!out.size) throw Error('Tidak ada biaya karyawan yang terbaca untuk ' + year + '.');
    return { rows: [...out.values()], lost, bad };
  }

  const ENGINE = { KPIS, money, monthNo, yearOf, unitActive, matchUnit, mix, cell, stockAuto, reach, tcTarget, aovTarget, scorecard, parseCsv, readSo, readSoRecap, opexGroup, readOpex, readEmp };
  if (typeof module === 'object' && module.exports) { module.exports = ENGINE; return; }
  root.KPI_OPR = ENGINE;

  /* =============================== TAMPILAN =============================== */
  if (typeof renderKpi !== 'function' || typeof opsPut !== 'function') return;
  const V = { view: 'ringkas', period: 'ytd', open: 'manager', csl: {}, busy: '', msg: null, tok: null };
  const PRE = OPS_PREFIX + 'kpi_opr_';
  /* Rasio KPI tidak boleh dijumlah oleh baris TOTAL otomatis aplikasi; tabel di sini memakai rekap Manager sendiri. */
  const mk = (h, r, f) => { const w = mkTable(h, r, f); w.classList.add('kopr-tw'); w.querySelector('table').dataset.kopr = '1'; w.querySelectorAll('tr').forEach(t => { const c = t.cells[0]; if (c) c.replaceChildren(el('div', { class: 'kopr-first' }, ...c.childNodes)); }); return w; };
  const oldInit = tableFooterInit, oldRefresh = tableFooterRefresh;
  tableFooterInit = t => t.dataset.kopr ? undefined : oldInit(t); tableFooterRefresh = (t, f) => t.dataset.kopr ? undefined : oldRefresh(t, f);
  const canWrite = () => (S.demo || !!S.ready) && !(root.V28 && typeof V28.viewOnly === 'function' && V28.viewOnly());
  const fmt = (k, v) => { if (!has(v)) return '—'; const u = BY[k].unit, n = Number(v); return u === 'rp' ? 'Rp ' + Math.round(n).toLocaleString('id-ID') : u === 'n' ? Math.round(n).toLocaleString('id-ID') : u === 'skor' ? n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : (n * 100).toLocaleString('id-ID', { minimumFractionDigits: k === 'stock' ? 1 : 2, maximumFractionDigits: k === 'stock' ? 1 : 2 }) + '%'; };
  const sign = k => BY[k].dir === 'lower' ? '≤ ' : '≥ ';
  const isoNow = () => new Date().toISOString();
  const when = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

  function ownCfg(y) { return opsGet('kpi_opr_cfg', String(y)); }
  function cfgFor(y) {
    if (ownCfg(y)) return { cfg: ownCfg(y), own: true };
    const ys = Object.keys(opsSettings()).map(k => (/kpi_opr_cfg_(\d{4})$/.exec(k) || [])[1]).filter(Boolean).map(Number).sort((a, b) => a - b);
    const y2 = ys.find(x => x > y) || ys[ys.length - 1]; return { cfg: y2 ? ownCfg(y2) : null, own: false };
  }
  function blankCfg(y) {
    const st = S.stores.filter(s => s.is_active !== false && s.spv), names = [...new Set(st.map(s => s.spv))];
    return { year: y, cap: 1.2, stock_basis: 'qty', weights: { csl: 15, aov: 20, tc: 20, opex: 10, emp: 15, stock: 20 }, targets: {}, areas: names.map((n, i) => ({ key: 'a' + (i + 1), name: spvLabel(n) })), units: st.map(s => ({ key: 's' + s.id, store_id: Number(s.id), name: s.name, area: 'a' + (names.indexOf(s.spv) + 1), old: true, alias: [] })), sources: {} };
  }
  const recKey = (y, u, m) => y + '_' + u + '_' + m;
  function context(cfg, y, months) {
    const R = new Map(), T = new Map(), sh = {};
    for (const r of dashAllRows()) { const k = Number(r.store_id) + '|' + Number(r.year) + '|' + Number(r.month); R.set(k, (R.get(k) || 0) + N(r.total_sales)); if (Number(r.year) === Number(cfg.year) && N(r.target_total) > 0) { const s = sh[r.store_id] || (sh[r.store_id] = {}); s[r.month] = (s[r.month] || 0) + N(r.target_total); } }
    for (const r of ((S.trxAll && S.trxAll.length) ? S.trxAll : S.trx) || []) { const k = Number(r.store_id) + '|' + Number(r.year) + '|' + Number(r.month), o = T.get(k) || { trx: 0, val: 0 }; o.trx += N(r.jumlah_transaksi); o.val += N(r.nilai_transaksi); T.set(k, o); }
    const share = {}; for (const u of cfg.units) if (u.store_id && sh[u.store_id]) share[u.key] = sh[u.store_id];
    const C = V.csl[y] && V.csl[y].rows || {};
    return { cfg, year: y, months, share,
      raw: (u, m) => { const k = u.store_id + '|' + y + '|' + m, t = u.store_id ? T.get(k) : null, rv = u.store_id ? R.get(k) : 0; return { rev: rv > 0 ? rv : t ? t.val : 0, trx: t ? t.trx : 0, val: t ? t.val : 0, csl: C[u.key + '|' + m] || null }; },
      rec: (u, m) => opsGet('kpi_opr', recKey(y, u.key, m)) };
  }
  /* CSL per toko per bulan memakai laporan menu CSL yang sudah ada */
  async function loadCsl(cfg, y, force) {
    const st = V.csl[y]; if (S.demo || !S.ready || (st && !force)) return; V.csl[y] = { state: 'loading', rows: st && st.rows || {} };
    try {
      const now = new Date(), last = y < now.getFullYear() ? 12 : y > now.getFullYear() ? 0 : now.getMonth() + 1, rows = {}, lost = new Map();
      const res = await Promise.all(Array.from({ length: last }, (_, i) => { const m = i + 1, p = String(m).padStart(2, '0'); return masterRpc('commercial_sheet_report_v64', { p_kind: 'csl', p_from: `${y}-${p}-01`, p_to: `${y}-${p}-${new Date(y, m, 0).getDate()}`, p_filters: {}, p_offset: 0 }).then(d => [m, d]); }));
      for (const [m, d] of res) for (const g of (d && d.groups) || []) { if (g.dim !== 'store_name' || g.csl == null) continue; const u = matchUnit(cfg.units, g.label, y, m), n = Number(g.records) || 0; if (!u) { lost.set(g.label || '(tanpa toko)', (lost.get(g.label || '(tanpa toko)') || 0) + n); continue; } const k = u.key + '|' + m, o = rows[k] || (rows[k] = { sum: 0, n: 0 }); o.sum += Number(g.csl) * n; o.n += n; }
      V.csl[y] = { state: 'ok', rows, lost, at: isoNow() };
    } catch (e) { V.csl[y] = { state: 'error', error: e.message, rows: {} }; }
    if (S.kpiTab === 'opr' && $('#p-kpi') && $('#p-kpi').childElementCount) renderKpi();
  }

  /* ---------- simpan ---------- */
  async function freshRecords(y) {
    if (S.demo) return; const got = await DB.selAll('app_settings?select=*&key=like.' + encodeURIComponent(PRE + y + '_*'));
    for (const k of Object.keys(S.settings)) if (k.startsWith(PRE + y + '_')) delete S.settings[k]; for (const r of got) S.settings[r.key] = r.value;
  }
  async function saveMany(list) {
    if (!list.length) return; const rows = list.map(r => ({ key: PRE + r.id, value: JSON.stringify({ ...r, updated_at: isoNow() }) }));
    if (S.demo) { const d = opsDemoSettings(); rows.forEach(r => { d[r.key] = r.value; }); localStorage.setItem('sc_ops_demo', JSON.stringify(d)); return; }
    if (!canWrite()) throw Error('Akses ini hanya untuk melihat.');
    for (let i = 0; i < rows.length; i += 200) await DB.write('app_settings', rows.slice(i, i + 200), 'key'); rows.forEach(r => { S.settings[r.key] = r.value; });
  }
  function recFor(cfg, y, key, m) { const u = cfg.units.find(x => x.key === key), o = opsGet('kpi_opr', recKey(y, key, m)) || {}; return { ...o, id: recKey(y, key, m), store_id: u && u.store_id || null, unit: key, year: y, month: m, auto: { ...(o.auto || {}) }, man: { ...(o.man || {}) } }; }
  /* Hasil tarik mengganti nilai otomatis bulan yang terbaca; input manual tidak disentuh. */
  async function applyPull(cfg, y, kind, parsed, src, replace) {
    const rows = parsed.rows.filter(r => r.year === y); if (!rows.length) throw Error('Tidak ada data tahun ' + y + ' pada sumber ini.');
    await freshRecords(y); const at = isoNow(), out = new Map(), months = new Set(rows.map(r => r.month));
    const get = (k, m) => { const id = recKey(y, k, m); if (!out.has(id)) out.set(id, recFor(cfg, y, k, m)); return out.get(id); };
    if (replace) for (const u of cfg.units) for (const m of months) { const o = opsGet('kpi_opr', recKey(y, u.key, m)); if (o && o.auto && o.auto[kind]) { const r = get(u.key, m); if (kind === 'stock' && r.auto.stock.sheet) r.auto.stock = { sheet: r.auto.stock.sheet, at: r.auto.stock.at }; else delete r.auto[kind]; } }
    for (const r of rows) { const o = get(r.unit, r.month); if (kind === 'stock') { const old = o.auto.stock || {}; o.auto.stock = { files: r.files ? { ...(old.files || {}), ...r.files } : old.files || {}, ...(r.sheet || old.sheet ? { sheet: r.sheet || old.sheet } : {}), at, src }; } else o.auto[kind] = { ...r[kind], at, src }; }
    await saveMany([...out.values()]);
    const lost = [...parsed.lost.keys()].filter(Boolean);
    return `${rows.length} data toko-bulan diperbarui (${[...months].sort((a, b) => a - b).map(m => MONTHS[m - 1].slice(0, 3)).join(', ')}).` + (parsed.bad ? ` ${parsed.bad} baris dilewati karena nominal, bulan atau tanggalnya tidak terbaca.` : '') + (lost.length ? ` Toko belum dikenali: ${lost.slice(0, 6).join(', ')}.` : '');
  }

  /* ---------- sumber Google ---------- */
  function sheetRef(url) { const s = String(url || ''), id = (/\/spreadsheets\/d\/([\w-]+)/.exec(s) || [])[1], gid = (/[#&?]gid=(\d+)/.exec(s) || [])[1]; if (!id) throw Error('Isi link Google Sheet sumber pada tab Struktur & Target.'); if (!gid) throw Error('Salin link saat tab yang benar sedang terbuka, agar link memuat "gid=".'); return { id, gid }; }
  async function sheetAoa(url) {
    const { id, gid } = sheetRef(url); let why = '';
    for (const u of [`https://docs.google.com/spreadsheets/d/${id}/export?format=csv&gid=${gid}`, `https://docs.google.com/spreadsheets/d/${id}/gviz/tq?tqx=out:csv&headers=0&gid=${gid}`]) {
      try { const r = await fetch(u), t = await r.text(); if (!r.ok) { why = 'HTTP ' + r.status; continue; } if (/^\s*<(!doctype|html)/i.test(t)) { why = 'sheet belum bisa dibaca lewat link'; continue; } return parseCsv(t); } catch (e) { why = e.message; }
    }
    throw Error('Sheet tidak dapat dibaca (' + why + '). Pastikan akses "Siapa saja yang memiliki link", atau unggah filenya.');
  }
  const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';
  function driveToken() {
    if (V.tok && V.tok.exp > Date.now()) return Promise.resolve(V.tok.t); const id = googleClientId(); if (!id) return Promise.reject(Error('Google Client ID belum diisi di Pengaturan.'));
    if (!root.google?.accounts?.oauth2) return googleSDK().then(() => { throw Error('Google siap. Tekan tombol tarik sekali lagi untuk membuka izin.'); });
    return new Promise((ok, no) => google.accounts.oauth2.initTokenClient({ client_id: id, login_hint: googleEmail() || undefined, scope: DRIVE_SCOPE, callback: r => { if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, DRIVE_SCOPE)) { no(Error('Izin baca Google Drive belum diberikan.')); return; } V.tok = { t: r.access_token, exp: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 }; ok(V.tok.t); }, error_callback: e => no(Error('Jendela izin Google tertutup (' + (e.type || 'batal') + ').')) }).requestAccessToken({ prompt: '' }));
  }
  async function drive(path, tok, text) {
    const r = await fetch('https://www.googleapis.com/drive/v3/' + path, { headers: { Authorization: 'Bearer ' + tok } }); if (r.ok) return text ? r.text() : r.json();
    const t = await r.text(); if (r.status === 401) V.tok = null; throw Error(/accessNotConfigured|has not been used|disabled/i.test(t) ? 'Google Drive API belum aktif pada proyek Google Cloud aplikasi ini. Aktifkan dahulu, atau unggah file CSV-nya.' : 'Google Drive menolak permintaan (' + r.status + ').');
  }
  async function children(id, tok) { const out = []; let p = ''; do { const q = encodeURIComponent(`'${id}' in parents and trashed=false`), d = await drive(`files?q=${q}&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=nextPageToken,files(id,name,mimeType)${p ? '&pageToken=' + encodeURIComponent(p) : ''}`, tok); out.push(...(d.files || [])); p = d.nextPageToken || ''; } while (p); return out; }
  const isDir = f => f.mimeType === 'application/vnd.google-apps.folder';
  const folderMonth = name => { const m = /^\s*(\d{1,2})\s*[-.–]/.exec(name); return m && +m[1] <= 12 ? +m[1] : monthNo(String(name).replace(/^[\d\s.\-–]+/, '')); };
  async function pullStockDrive(cfg, y, m, step) {
    const id = (/folders\/([\w-]+)/.exec((cfg.sources || {}).stock || '') || [])[1]; if (!id) throw Error('Isi link folder Stock Opname pada tab Struktur & Target.');
    const tok = await driveToken(); step('Membuka folder ' + y + '…'); const yd = (await children(id, tok)).find(f => isDir(f) && String(f.name).includes(String(y))); if (!yd) throw Error('Folder tahun ' + y + ' belum ada di Drive.');
    const md = (await children(yd.id, tok)).filter(f => isDir(f) && folderMonth(f.name) === m); if (!md.length) throw Error('Folder ' + MONTHS[m - 1] + ' ' + y + ' belum ada di Drive.');
    const files = [], queue = md.map(f => [f.id, 0]); while (queue.length) { const batch = queue.splice(0, 6); for (const [d, list] of await Promise.all(batch.map(async ([i, dep]) => [dep, await children(i, tok)]))) for (const f of list) { if (isDir(f)) { if (d < 4) queue.push([f.id, d + 1]); } else if (/^SO-.*\.csv$/i.test(f.name)) files.push(f); } }
    if (!files.length) throw Error('Belum ada file SO pada folder ' + MONTHS[m - 1] + ' ' + y + '.');
    const parts = []; for (let i = 0; i < files.length; i += 8) { step(`Membaca file SO ${Math.min(i + 8, files.length)} dari ${files.length}…`); parts.push(...await Promise.all(files.slice(i, i + 8).map(async f => { try { return readSo(parseCsv(await drive('files/' + f.id + '?alt=media&supportsAllDrives=true', tok, true)), cfg.units); } catch (e) { throw Error(f.name + ': ' + e.message); } }))); }
    const all = mergeSo(parts), n = all.rows.length; all.rows = all.rows.filter(r => r.month === m && r.year === y); if (n && !all.rows.length) throw Error('Tanggal pada file SO tidak sesuai dengan ' + MONTHS[m - 1] + ' ' + y + '.'); return all;
  }
  function mergeSo(parts) { const o = new Map(), lost = new Map(); let bad = 0; for (const p of parts) { bad += p.bad; p.lost.forEach((v, k) => lost.set(k, (lost.get(k) || 0) + v)); for (const r of p.rows) { const id = r.year + '|' + r.unit + '|' + r.month, g = o.get(id) || { year: r.year, unit: r.unit, month: r.month }; if (r.files) g.files = { ...(g.files || {}), ...r.files }; if (r.sheet) g.sheet = r.sheet; o.set(id, g); } } return { rows: [...o.values()], lost, bad }; }
  async function fileAoas(file) { if (/\.csv$/i.test(file.name)) return [[file.name, parseCsv(await file.text())]]; if (typeof XLSX === 'undefined') throw Error('Pembaca Excel belum termuat. Gunakan CSV.'); const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' }); return wb.SheetNames.map(n => [n, XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false })]); }
  async function readFiles(cfg, y, kind, files) {
    const parts = [], errs = [];
    for (const f of files) for (const [n, aoa] of await fileAoas(f)) { try { const p = kind === 'stock' ? (norm(aoa[0] && aoa[0][0]) === 'SONO' ? readSo(aoa, cfg.units) : readSoRecap(aoa, cfg.units)) : kind === 'opex' ? readOpex(aoa, cfg.units, y) : readEmp(aoa, cfg.units, y); if (p.rows.length) parts.push(p); } catch (e) { errs.push(f.name + (n !== f.name ? ' / ' + n : '') + ': ' + e.message); } }
    if (!parts.length) throw Error(errs[0] || 'Tidak ada data yang dikenali pada file ini.'); if (kind === 'stock') return mergeSo(parts);
    if (parts.length > 1) throw Error('Lebih dari satu tab berisi data yang sama jenisnya. Unggah satu tab saja agar tidak terhitung ganda.'); return parts[0];
  }
  async function run(kind, label, job) { if (V.busy) return; if (!canWrite()) { toast('Akses ini hanya untuk melihat.'); return; } V.busy = kind; V.msg = { kind, text: label, tone: 'neu' }; renderKpi(); try { V.msg = { kind, text: await job(t => { V.msg = { kind, text: t, tone: 'neu' }; const n = $('#kpiopr-msg-' + kind); if (n) n.textContent = t; }), tone: 'ok' }; } catch (e) { V.msg = { kind, text: e.message, tone: 'bad' }; } finally { V.busy = ''; renderKpi(); } }

  /* ---------- komponen ---------- */
  const srcPill = s => s === 'auto' ? el('span', { class: 'pill ok' }, 'Otomatis') : s === 'manual' ? el('span', { class: 'pill mid' }, 'Manual') : s === 'campuran' ? el('span', { class: 'pill neu' }, 'Campuran') : el('span', { class: 'pill neu' }, 'Belum ada');
  function scoreCell(sc) { return el('div', {}, sc.score == null ? '—' : pillCell(sc.score), sc.score != null && !sc.complete ? el('div', { class: 'sub' }, 'sementara · ' + sc.filled + '/' + sc.total + ' KPI') : null); }
  function monthsOf(y) { const now = new Date(), cy = now.getFullYear(), m = S.month || (y < cy ? 12 : y > cy ? 1 : Math.max(1, now.getMonth())); return { m, list: V.period === 'ytd' ? Array.from({ length: m }, (_, i) => i + 1) : [m], running: y === cy && m === now.getMonth() + 1 }; }
  function detailTable(sc) {
    return mk([H('KPI', { s: 1 }), H('BOBOT', { r: 1 }), H('TARGET', { r: 1 }), H('REALISASI', { r: 1 }), H('PENCAPAIAN', { r: 1 }), H('SKOR', { r: 1 }), H('TOKO-BULAN TERISI', { r: 1 }), H('SUMBER')], sc.rows.map(r => [el('div', {}, el('b', {}, r.def.name), el('div', { class: 'sub' }, r.def.formula)), r.weight + '%', r.target == null ? '—' : sign(r.k) + fmt(r.k, r.target), fmt(r.k, r.v), r.ach == null ? '—' : pillCell(r.ach), r.score == null ? '—' : pct(r.score), r.filled + '/' + r.expect, srcPill(r.src)]), ['SKOR TOTAL', sc.rows.reduce((a, r) => a + r.weight, 0) + '%', '', '', '', sc.score == null ? '—' : pct(sc.score), '', sc.complete ? 'Lengkap' : 'Sementara']);
  }
  const kpiMini = (sc, k) => { const r = sc.rows.find(x => x.k === k); return el('div', { class: 'kopr-mini' }, el('span', {}, fmt(k, r.v)), r.ach == null ? el('span', { class: 'sub' }, r.target == null ? 'target belum ada' : 'target ' + fmt(k, r.target)) : pillCell(r.ach)); };

  function viewSummary(p, cfg, y) {
    const mo = monthsOf(y), ctx = context(cfg, y, mo.list), mgr = scorecard(ctx, cfg.units, 'manager', cfg.manager_aov), areas = cfg.areas.map(a => ({ a, units: cfg.units.filter(u => u.area === a.key) })).map(x => ({ ...x, sc: scorecard(ctx, x.units, 'spv') })), label = (V.period === 'ytd' && mo.m > 1 ? 'Januari–' : '') + MONTHS[mo.m - 1] + ' ' + y;
    p.append(el('div', { class: 'grid g4' }, tile('Skor Manager', mgr.score == null ? '—' : pct(mgr.score), mgr.complete ? 'data lengkap' : !mgr.filled ? 'belum ada data' : 'sementara, ' + (mgr.filled ? mgr.filled + ' dari ' + mgr.total + ' KPI terisi' : ''), mgr.score), ...areas.map(x => tile('Skor ' + x.a.name, x.sc.score == null ? '—' : pct(x.sc.score), x.sc.units.length + ' toko · ' + x.sc.filled + '/' + x.sc.total + ' KPI terisi', x.sc.score))));
    const opts = [['manager', 'Manager Operation'], ...cfg.areas.map(a => ['a:' + a.key, a.name]), ...cfg.units.filter(u => mo.list.some(m => unitActive(u, y, m))).map(u => ['u:' + u.key, u.name])]; if (!opts.some(o => o[0] === V.open)) V.open = 'manager';
    const [t, k] = V.open.split(':'), area = areas.find(x => x.a.key === k), unit = cfg.units.find(u => u.key === k), sc = t === 'manager' ? mgr : t === 'a' ? area.sc : scorecard(ctx, [unit], 'toko');
    p.append(card('Scorecard ' + opts.find(o => o[0] === V.open)[1], label + (mo.running ? ' · bulan masih berjalan' : ''), el('div', { class: 'ops-filters' }, opsField('Lihat scorecard', opsSelect(opts, V.open, { id: 'kopr-open', onchange: e => { V.open = e.target.value; renderKpi(); } }))), detailTable(sc)));
    const heads = f => [H(f, { s: 1 }), H('SKOR', { r: 1 }), ...KPIS.map(d => H(d.short + ' · ' + cfg.weights[d.k] + '%', { r: 1 }))], total = () => ['Manager Operation', scoreCell(mgr), ...KPIS.map(d => kpiMini(mgr, d.k))], go = (id, text) => el('button', { type: 'button', class: 'kopr-link', onclick: () => { V.open = id; renderKpi(); const c = $('#kopr-open'); if (c) c.closest('.card').scrollIntoView({ block: 'start' }); } }, text);
    p.append(card('Perbandingan SPV', label + ' · realisasi dan pencapaian terhadap target area', mk(heads('SPV'), areas.map(x => [go('a:' + x.a.key, x.a.name), scoreCell(x.sc), ...KPIS.map(d => kpiMini(x.sc, d.k))]), total())));
    const rows = []; for (const x of areas) { rows.push({ cls: 'segsub', cells: [x.a.name, '', ...KPIS.map(() => '')] }); for (const u of x.sc.units) { const s = scorecard(ctx, [u], 'toko'); rows.push([go('u:' + u.key, el('span', {}, u.name, u.old ? null : el('span', { class: 'sub' }, ' · bukan toko lama'))), scoreCell(s), ...KPIS.map(d => kpiMini(s, d.k))]); } }
    p.append(card('Breakdown toko per SPV', label + ' · klik nama toko untuk scorecard lengkap', mk(heads('TOKO'), rows, total())));
    p.append(el('p', { class: 'note' }, 'AoV Manager dan SPV memakai toko lama saja. Transaksi dijumlah, biaya dihitung dari total biaya ÷ total net revenue, akurasi stok dari total stok sesuai ÷ total diperiksa, CSL dari rata-rata seluruh respons. Pencapaian tiap KPI dibatasi ' + pct(cfg.cap || 1.2, 0) + ' saat menghitung skor. KPI tanpa data tidak dihitung nol; skornya diberi label sementara.'));
  }

  function sourceCard(cfg, y, kind, title, info, buttons, status) {
    const c = el('div', { class: 'card kopr-src' }, el('div', { class: 'rowline' }, el('h3', {}, title), el('span', { class: 'spacer' }), status), el('p', { class: 'sub' }, info), el('div', { class: 'rowline' }, ...buttons));
    c.append(el('p', { class: 'kopr-msg ' + (V.msg && V.msg.kind === kind ? V.msg.tone : ''), id: 'kpiopr-msg-' + kind, role: 'status' }, V.msg && V.msg.kind === kind ? V.msg.text : '')); return c;
  }
  function upload(kind, cfg, y, accept, multiple) { const i = el('input', { type: 'file', accept, multiple: multiple ? '' : null, style: 'display:none', 'data-kopr-file': kind, onchange: e => { const f = [...e.target.files]; if (f.length) run(kind, 'Membaca file…', async () => applyPull(cfg, y, kind, await readFiles(cfg, y, kind, f), 'unggahan', kind !== 'stock')); } }); return el('span', {}, i, el('button', { class: 'btn sm', disabled: V.busy ? '' : null, onclick: () => i.click() }, 'Unggah file')); }
  function viewInput(p, cfg, y) {
    const mo = monthsOf(y), m = mo.m, ctx = context(cfg, y, [m]), units = cfg.units.filter(u => unitActive(u, y, m)), src = cfg.sources || {}, by = (src.by_year || {})[y] || {}, C = V.csl[y] || {};
    const n = k => units.filter(u => { const c = cell(k, ctx.raw(u, m), ctx.rec(u, m), cfg.stock_basis); return c && has(c.v); }).length, st = k => el('span', { class: 'pill ' + (n(k) === units.length ? 'ok' : n(k) ? 'mid' : 'neu') }, n(k) + '/' + units.length + ' toko');
    const btn = (t, f, pri) => el('button', { class: 'btn sm' + (pri ? ' pri' : ''), disabled: V.busy ? '' : null, onclick: f }, t);
    p.append(el('h2', { class: 'kopr-h' }, 'Tarik dari sumber · ' + MONTHS[m - 1] + ' ' + y), el('div', { class: 'grid g3 kopr-grid' },
      sourceCard(cfg, y, 'moka', 'AoV & Transaksi', 'Moka, ikut sinkron harian aplikasi. Tidak perlu diunggah.', [btn('Muat ulang', () => run('moka', 'Memuat ulang data Moka…', async () => { await loadAll(); return 'Data Moka terbaru sudah dimuat.'; }))], st('tc')),
      sourceCard(cfg, y, 'csl', 'CSL', C.state === 'error' ? 'Belum terbaca: ' + C.error : C.state === 'loading' ? 'Memuat hasil survei…' : 'Survei pelanggan dari menu CSL, dikelompokkan per toko.' + (C.lost && C.lost.size ? ' Toko belum dikenali: ' + [...C.lost.keys()].join(', ') + '.' : ''), [btn('Tarik CSL', () => run('csl', 'Membaca hasil survei…', async () => { await loadCsl(cfg, y, true); if (V.csl[y] && V.csl[y].state === 'error') throw Error(V.csl[y].error); return 'Hasil survei CSL terbaru sudah dimuat.'; }), 1)], st('csl')),
      sourceCard(cfg, y, 'stock', 'Akurasi stok', 'File SO System di Google Drive, per bulan. Bisa juga mengunggah banyak CSV sekaligus atau rekap Data SO Partial.', [btn('Tarik dari Drive', () => run('stock', 'Menghubungkan Google Drive…', async step => applyPull(cfg, y, 'stock', await pullStockDrive(cfg, y, m, step), 'Google Drive', true)), 1), upload('stock', cfg, y, '.csv,.xlsx,.xls', true)], st('stock')),
      sourceCard(cfg, y, 'opex', 'Listrik, air & kemasan', 'Sheet jurnal opex, seluruh bulan pada ' + y + ' ditarik sekaligus.', [btn('Tarik dari Sheet', () => run('opex', 'Membaca sheet opex…', async () => { if (!by.opex) throw Error('Link sheet opex ' + y + ' belum diisi pada tab Struktur & Target.'); return applyPull(cfg, y, 'opex', readOpex(await sheetAoa(by.opex), cfg.units, y), 'Google Sheet', true); }), 1), upload('opex', cfg, y, '.csv,.xlsx,.xls')], st('opex')),
      sourceCard(cfg, y, 'emp', 'Employee cost', by.emp ? 'Sheet biaya karyawan per toko.' : 'Sumber realisasi belum ditetapkan. Unggah file berkolom Toko dan Jan sampai Des, isi link sheet, atau input manual.', [by.emp ? btn('Tarik dari Sheet', () => run('emp', 'Membaca biaya karyawan…', async () => applyPull(cfg, y, 'emp', readEmp(await sheetAoa(by.emp), cfg.units, y), 'Google Sheet', true)), 1) : null, upload('emp', cfg, y, '.csv,.xlsx,.xls'), btn('Unduh format', () => templateEmp(cfg, y))].filter(Boolean), st('emp'))));
    const rows = []; for (const a of cfg.areas) { const us = units.filter(u => u.area === a.key); if (!us.length) continue; rows.push({ cls: 'segsub', cells: [a.name, ...KPIS.map(() => '')] }); for (const u of us) rows.push([u.name, ...KPIS.map(d => { const c = cell(d.k, ctx.raw(u, m), ctx.rec(u, m), cfg.stock_basis); return el('button', { type: 'button', class: 'kopr-cell' + (c && c.src === 'manual' ? ' man' : ''), 'aria-label': 'Input ' + d.short + ' ' + u.name, 'data-kopr-cell': u.key + ':' + d.k, onclick: () => editCell(cfg, y, m, u, d, ctx) }, el('b', {}, c && has(c.v) ? fmt(d.k, c.v) : c && has(c.cost) ? 'Rp ' + Math.round(c.cost).toLocaleString('id-ID') : 'Isi'), el('small', {}, c ? c.pending || (c.src === 'manual' ? 'Manual' : c.basis === 'sku' && cfg.stock_basis !== 'sku' ? 'Otomatis · SKU' : 'Otomatis') : 'belum ada')); })]); }
    p.append(card('Realisasi per toko', MONTHS[m - 1] + ' ' + y + ' · klik angka untuk mengisi atau mengubah manual', mk([H('TOKO', { s: 1 }), ...KPIS.map(d => H(d.short, { r: 1 }))], rows)), el('p', { class: 'note' }, 'Input manual selalu dipakai lebih dahulu dan tidak tertimpa saat data ditarik ulang. Klik angkanya lalu pilih Kembali ke otomatis untuk membatalkan input manual.'));
  }
  function templateEmp(cfg, y) { const q = v => '"' + String(v).replace(/"/g, '""') + '"', csv = '\uFEFF' + [['Toko', ...MONTHS.map(m => m.slice(0, 3))], ...cfg.units.map(u => [u.name, ...MONTHS.map(() => '')])].map(r => r.map(q).join(',')).join('\r\n'), url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), a = el('a', { href: url, download: 'Biaya-karyawan-' + y + '.csv' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
  function editCell(cfg, y, m, u, d, ctx) {
    const rec = recFor(cfg, y, u.key, m), man = rec.man[d.k] || {}, auto = cell(d.k, ctx.raw(u, m), { ...rec, man: d.k === 'aov' ? { tc: rec.man.tc } : {} }, cfg.stock_basis), { box, modal } = opsModal(d.name + ' · ' + u.name), cost = d.k === 'opex' || d.k === 'emp';
    const mode = opsSelect([['rp', 'Biaya dalam rupiah'], ['pct', 'Persen dari net revenue']], man.mode || 'rp'), val = opsInput(man.v ?? '', 'number', { step: 'any', min: 0, max: d.k === 'csl' ? 5 : d.k === 'stock' ? 100 : null, inputmode: 'decimal', id: 'kopr-val' }), note = opsInput(man.note || '', 'text', { maxlength: 500, id: 'kopr-note' }), err = el('p', { class: 'note warn', style: 'display:none', role: 'alert' });
    const rv = ctx.raw(u, m).rev, save = async clear => {
      try {
        if (!canWrite()) throw Error('Akses ini hanya untuk melihat.'); const v = val.value.trim(); if (!clear && !v) throw Error('Isi angkanya, atau pilih kembali ke otomatis.'); const x = Number(v); if (!clear && (!Number.isFinite(x) || x < 0)) throw Error('Isi angka nol atau lebih.');
        if (!clear && d.k === 'csl' && (x < 1 || x > 5)) throw Error('Skor CSL harus 1 sampai 5.'); if (!clear && (d.k === 'stock' || (cost && mode.value === 'pct')) && x > 100) throw Error('Persentase tidak boleh lebih dari 100.'); if (!clear && d.k === 'tc' && !Number.isInteger(x)) throw Error('Jumlah transaksi harus bilangan bulat.');
        if (!S.demo) await freshRecords(y); const r = recFor(cfg, y, u.key, m); if (clear) delete r.man[d.k]; else r.man[d.k] = { v: x, ...(cost ? { mode: mode.value } : {}), note: note.value.trim(), at: isoNow() }; await saveMany([r]); modal.remove(); renderKpi(); toast(clear ? 'Kembali memakai angka otomatis.' : 'Input manual tersimpan.');
      } catch (e) { err.textContent = e.message; err.style.display = 'block'; }
    };
    box.append(el('p', { class: 'sub' }, MONTHS[m - 1] + ' ' + y + ' · ' + d.formula), el('p', { class: 'note' }, 'Angka otomatis: ' + (auto && has(auto.v) ? fmt(d.k, auto.v) + (auto.cost != null ? ' (Rp ' + Math.round(auto.cost).toLocaleString('id-ID') + ')' : '') + (auto.at ? ' · ditarik ' + when(auto.at) : '') : auto && auto.pending ? auto.pending : 'belum tersedia') + (cost ? '. Net revenue: ' + (rv > 0 ? 'Rp ' + Math.round(rv).toLocaleString('id-ID') : 'belum ada') : '')), cost ? opsField('Cara mengisi', mode) : '', opsField(d.k === 'csl' ? 'Skor (1–5)' : d.k === 'tc' ? 'Jumlah transaksi' : d.k === 'aov' ? 'AoV (Rp)' : d.k === 'stock' ? 'Akurasi (%)' : 'Nilai', val), opsField('Catatan (opsional)', note), err, el('div', { class: 'rowline' }, el('button', { class: 'btn pri', id: 'kopr-save', onclick: () => save(false) }, 'Simpan input manual'), has(man.v) ? el('button', { class: 'btn', id: 'kopr-clear', onclick: () => save(true) }, 'Kembali ke otomatis') : null)); val.focus();
  }

  function viewSetup(p, info, y) {
    const cfg = JSON.parse(JSON.stringify(info.cfg || blankCfg(y))); if (!info.own) { cfg.year = y; if (info.cfg) p.append(el('p', { class: 'note warn' }, 'Struktur khusus ' + y + ' belum dibuat. Isian di bawah menyalin struktur ' + info.cfg.year + ' dan baru berlaku untuk ' + y + ' setelah disimpan.')); }
    const num = (o, k, scale, w) => opsInput(has(o[k]) ? +(o[k] * (scale || 1)).toFixed(4) : '', 'number', { step: 'any', min: 0, style: 'width:' + (w || 110) + 'px', oninput: e => { o[k] = e.target.value === '' ? null : Number(e.target.value) / (scale || 1); paint(); } });
    const sumEl = el('span', { class: 'pill neu' }), paint = () => { const t = KPIS.reduce((a, d) => a + (Number(cfg.weights[d.k]) || 0), 0); sumEl.textContent = 'Total bobot ' + t + '%'; sumEl.className = 'pill ' + (Math.abs(t - 100) < .001 ? 'ok' : 'bad'); };
    p.append(card('Bobot dan target seluruh toko', 'Berlaku untuk Manager, SPV dan toko', el('div', { class: 'rowline' }, sumEl), mk([H('KPI', { s: 1 }), H('RUMUS'), H('ARAH'), H('BOBOT %', { r: 1 }), H('BASELINE', { r: 1 }), H('TARGET ' + cfg.year, { r: 1 })], KPIS.map(d => [d.name, d.formula, d.dir === 'lower' ? 'Makin rendah makin baik' : 'Makin tinggi makin baik', num(cfg.weights, d.k, 1, 80), fmt(d.k, (cfg.baseline || {})[d.k]), d.k === 'aov' || d.k === 'tc' ? el('span', {}, d.k === 'tc' ? fmt('tc', cfg.units.reduce((a, u) => a + (Number(u.tc) || 0), 0)) : fmt('aov', cfg.manager_aov || aovTarget(cfg.units)), el('div', { class: 'sub' }, 'dari target toko')) : num(cfg.targets, d.k, d.unit === 'pct' ? 100 : 1, 100)])))); paint();
    const rows = []; for (const a of cfg.areas) { const us = cfg.units.filter(u => u.area === a.key), name = opsInput(a.name, 'text', { 'aria-label': 'Nama SPV area', oninput: e => { a.name = e.target.value; } }); rows.push({ cls: 'segsub', cells: [name, '', fmt('aov', aovTarget(us)), fmt('tc', us.reduce((x, u) => x + (Number(u.tc) || 0), 0)), '', '', ''] }); for (const u of us) { const b = u.base || {}; rows.push([u.name, opsSelect(cfg.areas.map(x => [x.key, x.name]), u.area, { 'aria-label': 'Area ' + u.name, onchange: e => { u.area = e.target.value; } }), num(u, 'aov'), num(u, 'tc'), el('input', { type: 'checkbox', checked: u.old ? '' : null, 'aria-label': 'Toko lama ' + u.name, onchange: e => { u.old = e.target.checked; } }), u.start_year ? MONTHS[(u.start || 1) - 1] + ' ' + u.start_year : 'Sudah berjalan', has(b.aov) ? el('div', { class: 'sub' }, 'AoV ' + fmt('aov', b.aov) + ' · TC ' + fmt('tc', b.tc), el('br'), 'CSL ' + fmt('csl', b.csl) + ' · biaya ' + fmt('opex', b.opex) + ' · karyawan ' + fmt('emp', b.emp)) : '—']); } }
    p.append(card('Breakdown SPV dan toko', 'Target transaksi setahun dibagi per bulan mengikuti pola target sales toko', mk([H('TOKO', { s: 1 }), H('AREA'), H('TARGET AOV', { r: 1 }), H('TARGET TRANSAKSI / TAHUN', { r: 1 }), H('TOKO LAMA'), H('MULAI'), H('BASELINE')], rows)));
    cfg.sources = cfg.sources || {}; cfg.sources.by_year = cfg.sources.by_year || {}; const sy = cfg.sources.by_year[y] = cfg.sources.by_year[y] || {}, link = (o, k, ph) => opsInput(o[k] || '', 'url', { placeholder: ph, oninput: e => { o[k] = e.target.value.trim(); } });
    p.append(card('Sumber data', 'Link sumber yang ditarik oleh tab Input & Tarik Data', el('div', { class: 'grid g2' }, opsField('Folder Google Drive Stock Opname', link(cfg.sources, 'stock', 'https://drive.google.com/drive/folders/…')), opsField('Dasar akurasi stok', opsSelect([['qty', 'Pcs (QTY), sesuai rumus KPI'], ['sku', 'Jumlah SKU, sesuai rekap SO Partial']], cfg.stock_basis || 'qty', { onchange: e => { cfg.stock_basis = e.target.value; } })), opsField('Sheet opex ' + y + ' (link tab yang benar)', link(sy, 'opex', 'https://docs.google.com/spreadsheets/d/…#gid=…')), opsField('Sheet biaya karyawan ' + y, link(sy, 'emp', 'https://docs.google.com/spreadsheets/d/…#gid=…')))));
    const err = el('p', { class: 'note warn', style: 'display:none', role: 'alert' }); p.append(err, el('div', { class: 'rowline' }, el('button', { class: 'btn pri', id: 'kopr-cfg-save', disabled: canWrite() ? null : '', onclick: async e => { const t = KPIS.reduce((a, d) => a + (Number(cfg.weights[d.k]) || 0), 0); if (Math.abs(t - 100) > .001) { err.textContent = 'Jumlah bobot harus 100%. Saat ini ' + t + '%.'; err.style.display = 'block'; return; } e.target.disabled = true; try { if (!cfg.areas.every(a => a.name.trim())) throw Error('Nama SPV tidak boleh kosong.'); const same = info.own ? info.cfg.units : []; if (cfg.units.some(u => { const o = same.find(x => x.key === u.key); return !o || o.aov !== u.aov || o.tc !== u.tc || o.old !== u.old; }) && info.own) cfg.manager_aov = null; await opsPut('kpi_opr_cfg', String(y), cfg); toast('Struktur KPI ' + y + ' tersimpan.'); renderKpi(); } catch (x) { err.textContent = x.message; err.style.display = 'block'; e.target.disabled = false; } } }, 'Simpan struktur ' + y)));
  }

  function renderOpr(p) {
    const y = Number(S.year), info = cfgFor(y), cfg = info.cfg; if (cfg) loadCsl(cfg, y);
    p.append(el('div', { class: 'tbar kopr-bar' }, [['ringkas', 'Scorecard'], ['input', 'Input & Tarik Data'], ['atur', 'Struktur & Target']].map(([k, t]) => el('button', { class: 'btn sm' + (V.view === k ? ' pri' : ''), 'aria-pressed': String(V.view === k), 'data-kopr-view': k, onclick: () => { V.view = k; V.msg = null; renderKpi(); } }, t)), V.view === 'ringkas' ? opsSelect([['ytd', 'Kumulatif sejak Januari'], ['month', 'Bulan ini saja']], V.period, { 'aria-label': 'Periode', class: 'kopr-period', onchange: e => { V.period = e.target.value; renderKpi(); } }) : null));
    if (!cfg && V.view !== 'atur') { p.append(el('div', { class: 'empty' }, el('b', {}, 'Struktur KPI Operation belum diisi'), 'Buka tab Struktur & Target untuk mengisi bobot, target dan breakdown toko.')); return; }
    if (cfg && !info.own && V.view !== 'atur') p.append(el('p', { class: 'note' }, 'Realisasi ' + y + ' dibandingkan dengan struktur dan target ' + cfg.year + '. Toko yang baru buka setelah ' + y + ' tidak ikut dihitung.'));
    if (V.view === 'input') viewInput(p, cfg, y); else if (V.view === 'atur') viewSetup(p, info, y); else viewSummary(p, cfg, y);
  }

  document.head.append(el('style', {}, `.kopr-first{min-width:116px;overflow-wrap:normal;word-break:normal}.kopr-mini{display:flex;flex-direction:column;align-items:flex-end;gap:3px;white-space:nowrap}.kopr-link{background:none;border:0;padding:4px 0;color:inherit;font:inherit;font-weight:600;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:var(--ring);text-underline-offset:3px}.kopr-cell{display:inline-flex;flex-direction:column;align-items:flex-end;gap:1px;min-width:92px;min-height:44px;justify-content:center;padding:5px 9px;border:1px solid var(--ring);border-radius:9px;background:var(--surface);color:var(--ink);font:inherit;cursor:pointer}.kopr-cell small{font-size:10.5px;color:var(--ink-2)}.kopr-cell.man{border-color:var(--warn)}.kopr-cell:hover,.kopr-cell:focus-visible,.kopr-link:focus-visible{outline:2px solid var(--s1);outline-offset:1px}.kopr-h{font-size:15px;margin:14px 0 8px}.kopr-src{display:flex;flex-direction:column;gap:8px;margin:0}.kopr-src h3{margin:0;font-size:14px}.kopr-src p{margin:0}.kopr-src .sub{flex:1}.kopr-msg{font-size:12.5px;overflow-wrap:anywhere}.kopr-msg:empty{display:none}.kopr-msg.ok{color:var(--good-ink)}.kopr-msg.bad{color:var(--crit)}.kopr-grid{margin-bottom:14px;align-items:stretch}.kopr-period{margin-left:auto;max-width:230px}@media(max-width:620px){.kopr-period{margin-left:0;max-width:none;width:100%}}`));

  const oldTabs = kpiTabs, oldRender = renderKpi;
  kpiTabs = function (active) { const bar = oldTabs(active); bar.prepend(el('button', { class: 'btn sm' + (active === 'opr' ? ' pri' : ''), 'data-kpi-tab': 'opr', onclick: () => { S.kpiTab = 'opr'; renderKpi(); } }, 'KPI Operation')); return bar; };
  renderKpi = function () {
    if (S.kpiTab !== 'opr') return oldRender();
    parkFilters(); const p = $('#p-kpi'); p.innerHTML = '';
    p.append(el('div', { class: 'phead' }, el('div', {}, el('h1', {}, 'KPI Operation'), el('p', {}, 'Enam KPI turunan dari Manager ke SPV dan toko. Data ditarik dari sumbernya, dan bisa diisi manual.'))));
    const f = pageFilterBar('kpi'); if (f) p.append(f); if (S.demo) p.append(demoBanner()); p.append(kpiTabs('opr')); renderOpr(p);
  };
  if (S.kpiTab === 'input') S.kpiTab = 'opr';
})(typeof window !== 'undefined' ? window : globalThis);
