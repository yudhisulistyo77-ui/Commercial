/* V96 · Kantor Virtual — meja karyawan AI terjadwal (GitHub Actions → Supabase → dashboard & Telegram).
   Karyawan AI hanya membaca data & menyiapkan usulan; keputusan (mis. TF stok) menunggu ACC Manager (akun Master). */
(function(){'use strict';
if(window.OFFICE96)return;
const DESKS=[
 {id:'sales',name:'Analis Sales',role:'Briefing, target, MoM',icon:'M3 17l5-5 4 4 8-8M14 8h6v6',when:'Setiap hari 07.21 WITA'},
 {id:'stock',name:'Admin Stok',role:'Stok tipis, usulan TF',icon:'M3 7l9-4 9 4-9 4-9-4zm0 0v10l9 4 9-4V7',when:'Setiap hari 07.21 WITA'},
 {id:'sync',name:'Admin Sinkron',role:'Moka & snapshot stok',icon:'M4 12a8 8 0 0114-5l2 2M20 12a8 8 0 01-14 5l-2-2M20 4v5h-5M4 20v-5h5',when:'Setiap hari 07.21 WITA'},
 {id:'visit',name:'Sekretaris Visit',role:'Jadwal, itinerary, hasil visit',icon:'M7 3v4M17 3v4M4 9h16M5 5h14v15H5z',when:'Setiap hari 17.07 WITA'},
 {id:'loss',name:'Analis Loss',role:'Loss sales, item & alasan',icon:'M12 3l9 16H3zM12 10v4M12 17h.01',when:'Setiap hari 07.21 WITA'},
 {id:'complain',name:'Admin Komplain',role:'Komplain pelayanan & produk',icon:'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',when:'Setiap hari 07.21 WITA'},
 {id:'csl',name:'Analis CSL',role:'Kepuasan pelanggan 1–5',icon:'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.6 6.7 19.4l1.2-6L3.4 9.3l6-.7z',when:'Setiap hari 07.21 WITA'},
 {id:'review',name:'Admin Google Review',role:'Review, rating, input harian',icon:'M12 21s-7-4.5-7-11a7 7 0 0114 0c0 6.5-7 11-7 11zM12 7v4M12 13.5h.01',when:'Setiap hari 07.21 WITA'},
 {id:'event',name:'Pengelola Event',role:'Hari besar, HUT instansi, porseni & warna',icon:'M7 3v4M17 3v4M4 9h16M5 5h14v15H5zM12 11.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z',when:'Otomatis setiap halaman dibuka (kalender aplikasi)',local:true}
];
const O=window.OFFICE96={data:null,busy:false,epoch:0};
const rp=v=>v==null||v===''||!Number.isFinite(Number(v))?'—':'Rp '+Math.round(Number(v)).toLocaleString('id-ID');
const n0=v=>v==null||v===''?'—':Number(v).toLocaleString('id-ID',{maximumFractionDigits:1});
const pc=v=>v==null?'—':(Number(v)*100).toLocaleString('id-ID',{maximumFractionDigits:0})+'%';
const wita=t=>{if(!t)return '—';const d=new Date(t);return d.toLocaleString('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});};
const jam=t=>t?new Date(t).toLocaleTimeString('id-ID',{timeZone:'Asia/Makassar',hour:'2-digit',minute:'2-digit'}):'';
const isToday=t=>t&&new Date(t).toLocaleDateString('en-CA',{timeZone:'Asia/Makassar'})===opsToday();
const icon=d=>el('span',{class:'of-ic',html:`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`});
async function call(fn,args={}){if(typeof MASTER!=='undefined'&&MASTER.verified&&typeof masterRpc==='function')return masterRpc(fn,args);return DB.rpc(fn,args);}
function explain(e){const t=String(e?.message||e);if(/PGRST202|42883|Could not find|does not exist/i.test(t))return 'Fungsi Kantor Virtual belum terpasang. Jalankan V96.sql di Supabase SQL Editor.';if(/42501|Manager|Master/i.test(t))return t.replace(/^\[\d+\]\s*/,'').replace(/^\{.*"message":"([^"]+)".*$/,'$1');return t;}
function csv(name,heads,rows){const cell=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"',text='﻿'+[heads,...rows].map(r=>r.map(cell).join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'})),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
function pill(status,run){const map={ok:['of-ok','Selesai '+jam(run)],idle:['of-idle','Menunggu data'],warn:['of-warn','Perlu perhatian'],error:['of-bad','Gagal bekerja']};const [c,t]=run?map[status]||map.ok:['of-idle','Belum bekerja'];return el('span',{class:'of-pill '+c},t);}

/* ---------- rincian laporan per meja ---------- */
function tableBox(heads,rows,file){const wrap=el('div',{});wrap.append(el('div',{class:'rowline',style:'justify-content:flex-end;margin:0 0 8px'},el('button',{class:'btn sm',onclick:()=>csv(file,heads.map(h=>h.t),rows.map(r=>r.map(c=>c instanceof Node?c.textContent:c)))},'Unduh CSV')),mkTable(heads,rows));return wrap;}
function detail(rep){
 const b=rep.body||{},box=[];
 if(rep.desk==='ai'){box.push(el('p',{class:'sub'},(b.model?'Model '+b.model+' · ':'')+(b.catatan||'')),el('ul',{class:'of-ai'},...(b.briefing||[]).map(t=>el('li',{},t))));return box;}
 box.push(el('p',{class:'note'},rep.summary||''));
 if(b.ai&&(b.ai.analisa||(b.ai.tindakan||[]).length))box.push(el('div',{class:'of-aibox'},el('b',{},'Analisa AI'+(b.ai.model?' · '+b.ai.model:'')),b.ai.analisa?el('p',{},b.ai.analisa):'',(b.ai.tindakan||[]).length?el('ul',{},...b.ai.tindakan.map(t=>el('li',{},t))):''));
 if(rep.desk==='sales'&&b.rows){
  box.push(el('p',{class:'sub'},'Sumber: '+(b.source||'')+' · MTD '+(b.cur||[]).join(' s.d. ')+' · banding '+(b.prev||[]).join(' s.d. ')));
  box.push(tableBox([H('TOKO',{s:1}),H('KEMARIN',{r:1}),H('ACH HARIAN',{r:1}),H('MTD',{r:1}),H('TARGET MTD',{r:1}),H('ACH MTD',{r:1}),H('MoM',{r:1})],
   b.rows.map(r=>[r.store,rp(r.kemarin),pc(r.ach_kemarin),rp(r.mtd),rp(r.target_mtd),pc(r.ach_mtd),r.mom==null?'—':(r.mom>=0?'+':'')+pc(r.mom)]),'briefing-sales-'+rep.period+'.csv'));
 }
 if(rep.desk==='stock'){
  if(b.rule)box.push(el('p',{class:'sub'},'Aturan: stok < '+b.rule.cover_days+' hari jual (rata-rata 14 hari) dianggap tipis; usulan TF mengisi sampai '+b.rule.target_days+' hari, dibatasi stok DC ('+(b.dc||[]).join(', ')+'). Snapshot '+wita(b.snapshot_at)+'.'));
  if(b.thin)box.push(el('h3',{},'Item laris stok tipis'),tableBox([H('TOKO',{s:1}),H('ITEM'),H('STOK',{r:1}),H('LAKU/HARI',{r:1}),H('CUKUP (HARI)',{r:1}),H('STOK DC',{r:1})],b.thin.map(r=>[r.store,r.item,n0(r.stok),n0(r.laku_per_hari),n0(r.cukup_hari),n0(r.dc)]),'stok-tipis-'+rep.period+'.csv'));
 }
 if(rep.desk==='visit'){
  const s=(t,rows,f)=>rows&&rows.length?[el('h3',{},t),tableBox([H('TANGGAL'),H('SPV'),H('TOKO'),H('METODE'),H('STATUS')],rows.map(r=>[r.date,r.spv,r.cabang,r.metode,r.status||'Planned']),f)]:[];
  box.push(...s('Jadwal besok',b.tomorrow,'visit-besok.csv'));
  if(b.itinerary&&b.itinerary.length)box.push(el('h3',{},'Itinerary besok'),tableBox([H('JAM'),H('KEGIATAN'),H('DETAIL'),H('TRIP')],b.itinerary.map(r=>[r.time,r.task,r.detail,r.trip]),'itinerary-besok.csv'));
  box.push(...s('Jadwal berikutnya',b.upcoming,'visit-berikutnya.csv'));
  box.push(...s('Belum diisi hasilnya ('+(b.overdue_total||0)+')',b.overdue,'visit-belum-diisi.csv'));
 }
 if(rep.desk==='sync'&&b.coverage)box.push(tableBox([H('TOKO',{s:1}),H('DATA MOKA S.D.')],Object.entries(b.coverage).sort().map(([k,v])=>[k,v]),'cakupan-sinkron.csv'));
 if(rep.desk==='loss'&&b.total){box.push(el('p',{class:'sub'},'7 hari '+(b.week||[]).join(' s.d. ')+' vs '+(b.prev_week||[]).join(' s.d. ')+' · MTD '+rp(b.total.mtd_rp)+' ('+n0(b.total.mtd_qty)+' pcs) · bulan lalu hari yang sama '+rp(b.total.prev_mtd_rp)));
  if(b.top_items)box.push(el('h3',{},'Item loss terbesar (7 hari)'),tableBox([H('ITEM'),H('LOSS',{r:1})],b.top_items.map(r=>[r.item,rp(r.rp)]),'loss-item.csv'));
  if(b.reasons)box.push(el('h3',{},'Alasan'),tableBox([H('ALASAN'),H('LOSS',{r:1})],b.reasons.map(r=>[r.alasan,rp(r.rp)]),'loss-alasan.csv'));
  if(b.by_store)box.push(el('h3',{},'Per toko (7 hari)'),tableBox([H('TOKO',{s:1}),H('LOSS',{r:1}),H('PCS',{r:1}),H('7 HARI SEBELUMNYA',{r:1})],Object.values(b.by_store).sort((a,c)=>c.rp-a.rp).map(r=>[r.store,rp(r.rp),n0(r.qty),rp(r.prev_rp)]),'loss-toko.csv'));}
 if(rep.desk==='complain'){if(b.rule)box.push(el('p',{class:'sub'},'Aturan: '+b.rule+'.'));
  if(b.open&&b.open.length)box.push(el('h3',{},'Belum selesai ('+b.open_total+')'),tableBox([H('TANGGAL'),H('JENIS'),H('TOKO'),H('KATEGORI'),H('ALASAN'),H('STATUS'),H('SLA')],b.open.map(r=>[r.tanggal,r.jenis,r.toko,r.kategori,r.alasan,r.status,r.sla]),'komplain-terbuka.csv'));
  if(b.by_store)box.push(el('h3',{},'Per toko'),tableBox([H('TOKO',{s:1}),H('BULAN INI',{r:1}),H('TERBUKA',{r:1}),H('LEWAT SLA',{r:1})],Object.values(b.by_store).sort((a,c)=>c.open-a.open).map(r=>[r.store,n0(r.mtd),n0(r.open),n0(r.breach)]),'komplain-toko.csv'));}
 if(rep.desk==='csl'&&b.by_store){const f2=v=>v==null?'—':Number(v).toFixed(2).replace('.',',');box.push(el('p',{class:'sub'},'Batas perhatian: di bawah '+f2(b.min)+' (skala 1–5).'),tableBox([H('TOKO',{s:1}),H('RESPONDEN',{r:1}),H('OFFLINE',{r:1}),H('ONLINE',{r:1}),H('OFFLINE BLN LALU',{r:1})],Object.values(b.by_store).sort((a,c)=>(a.offline??9)-(c.offline??9)).map(r=>[r.store,n0(r.responden),f2(r.offline),f2(r.online),f2(r.offline_prev)]),'csl-toko.csv'));}
 if(rep.desk==='review'&&b.by_store){box.push(tableBox([H('TOKO',{s:1}),H('REVIEW BARU',{r:1}),H('TARGET',{r:1}),H('ACH PACE',{r:1}),H('RATING',{r:1}),H('INPUT TERAKHIR')],Object.values(b.by_store).sort((a,c)=>(a.ach_pace??9)-(c.ach_pace??9)).map(r=>[r.store,n0(r.actual),n0(r.target),pc(r.ach_pace),r.rating==null?'—':String(r.rating).replace('.',','),r.last_input||'—']),'google-review-toko.csv'));}
 if(String(rep.desk).startsWith('store-')&&b.issues)box.push(el('h3',{},'Perlu perhatian'),el('ul',{},...(b.issues.length?b.issues:['Tidak ada isu']).map(t=>el('li',{},t))));
 if(b.error)box.push(el('pre',{style:'white-space:pre-wrap;overflow-wrap:anywhere'},b.error));
 return box;
}
async function openReport(id,fallback){const {box}=opsModal(fallback?.title||'Laporan');box.classList.add('of-modal');box.append(el('div',{class:'empty'},'Memuat laporan…'));try{const rep=fallback?.body?fallback:await call('commercial_office_report_v96',{p_id:id});box.querySelector('.empty')?.remove();box.append(el('p',{class:'sub'},(rep.desk==='ai'?'Asisten AI (Gemini)':DESKS.find(d=>d.id===rep.desk)?.name||(String(rep.desk).startsWith('store-')?'Admin '+shortStore(rep.body?.store||''):rep.desk))+' · '+(rep.period?'data '+tglData(rep.period)+' · dikerjakan ':'')+wita(rep.run_at)),...detail(rep));}catch(e){box.querySelector('.empty')?.remove();box.append(el('p',{class:'note warn'},explain(e)));}}

/* ---------- antrean persetujuan ---------- */
function taskRows(t){const rows=(t.detail&&t.detail.rows)||[];return rows;}
function openTask(t){
 const {box,modal}=opsModal(t.title);box.classList.add('of-modal');
 const d=t.detail||{},rows=taskRows(t);
 box.append(el('p',{class:'sub'},'Dibuat '+wita(t.created_at)+(d.rule?' · '+d.rule:'')+(t.value?' · nilai HPP '+rp(t.value):'')));
 if(d.per_store)box.append(mkTable([H('TOKO',{s:1}),H('ITEM',{r:1}),H('PCS',{r:1})],Object.entries(d.per_store).sort((a,b)=>b[1].pcs-a[1].pcs).map(([k,v])=>[k,n0(v.item),n0(v.pcs)])));
 if(rows.length)box.append(el('h3',{},'Rincian'),tableBox([H('TOKO',{s:1}),H('ITEM'),H('SKU'),H('STOK',{r:1}),H('LAKU/HARI',{r:1}),H('CUKUP',{r:1}),H('TF',{r:1}),H('NILAI',{r:1})],rows.map(r=>[r.store,r.item,r.sku,n0(r.stok),n0(r.laku_per_hari),n0(r.cukup_hari),n0(r.tf),rp(r.nilai)]),'usulan-tf-'+String(t.created_at).slice(0,10)+'.csv'));
 if(t.status==='pending')box.append(actions(t,()=>modal.remove()));
 else box.append(el('p',{class:'note'},statusText(t)));
}
function statusText(t){return ({approved:'Disetujui',rejected:'Ditolak',expired:'Kedaluwarsa'}[t.status]||'Menunggu')+(t.decided_by?' oleh '+t.decided_by:'')+(t.decided_at?' · '+wita(t.decided_at):'')+(t.note?' · '+t.note:'');}
function actions(t,done){
 if(!O.data?.is_manager)return el('p',{class:'sub of-wait'},'Menunggu persetujuan Manager.');
 const note=el('input',{type:'text',placeholder:'Catatan (opsional)',maxlength:500,class:'of-note'});
 const go=async status=>{if(O.busy)return;O.busy=true;try{await call('commercial_office_decide_v96',{p_id:t.id,p_status:status,p_note:note.value});toast(status==='approved'?'Usulan disetujui.':'Usulan ditolak.');done?.();await load(true);}catch(e){toast(explain(e));}finally{O.busy=false;}};
 return el('div',{class:'of-act'},note,el('button',{class:'btn sm',onclick:()=>go('rejected')},'Tolak'),el('button',{class:'btn sm pri',onclick:()=>go('approved')},'Setujui'));
}


/* ---------- V99: kantor isometrik yang lebih nyata — layar komputer menampilkan pekerjaan, Ruang Manager,
   Musholla, Ruang Istirahat; dua ruangan (Analis & Admin Toko) yang selalu muat di layar ---------- */
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const LOOK={event:['#f59e0b','#5a3a0a'],sales:['#5b5bd6','#2f2f6b'],stock:['#e07a3f','#5a2f14'],sync:['#2f9e8f','#123b35'],visit:['#d6467e','#4b1528'],loss:['#c0392b','#3b1a14'],complain:['#8e6bd6','#2b1f4b'],csl:['#1f8fbf','#0f2f44'],review:['#d9a400','#3b2c08']};
const SKIN=['#f1c7a3','#e0ac85','#c98d63','#f3d2b4'];
const rpS=v=>{v=Number(v||0);return Math.abs(v)>=1e9?'Rp'+(v/1e9).toLocaleString('id-ID',{maximumFractionDigits:2})+'M':Math.abs(v)>=1e6?'Rp'+(v/1e6).toLocaleString('id-ID',{maximumFractionDigits:0})+'jt':'Rp'+Math.round(v).toLocaleString('id-ID');};
const f2=v=>v==null?'—':Number(v).toFixed(2).replace('.',',');
const STORE_LOOK=n=>/MAMU/i.test(n)?['#e07a3f','#5a2f14']:/TIGALAPAN/i.test(n)?['#5b5bd6','#2f2f6b']:['#2f9e8f','#123b35'];
const shortStore=n=>String(n||'').toUpperCase().replace(/TIGALAPAN\s*KAOS|TIGALAPANKAOS/,'TK').replace(/\s+/g,' ').trim().replace(/\b([A-Z])([A-Z]+)\b/g,(m,a,b)=>m==='TK'||m==='BTP'||m==='MAMU'?m:a+b.toLowerCase());
function eventReport(){let ev=[];try{ev=window.HOLIDAY104?HOLIDAY104.upcoming(30):[];}catch(e){ev=[];}
 const hot=ev.filter(e=>e.dd<=7||(e.rel>=3&&e.dd<=14)),late=ev.filter(e=>e.r&&e.r.lead&&e.prep<new Date()),now=new Date().toISOString();
 const sum=ev.length?ev.slice(0,4).map(e=>e.title+' ('+(e.dd===0?'hari ini':e.dd+' hr')+')').join(' · '):'Tidak ada event dalam 30 hari.';
 return {id:null,desk:'event',status:hot.length||late.length?'warn':'ok',run_at:now,period:now.slice(0,10),title:'Pengelola Event · '+ev.length+' event 30 hari',summary:(hot.length?hot.length+' event perlu segera disiapkan. ':'')+sum,
  body:{n30:ev.length,hot:hot.length,late:late.length,events:ev.map(e=>({date:e.date.toISOString().slice(0,10),title:e.title,dd:e.dd,stores:e.tags.includes('*')?'Semua toko':e.st.map(s=>s.name).join(', '),warna:(e.r.w||[]).join(', '),siapkan:e.prep.toISOString().slice(0,10)}))}};}
function withEvents(D){return {...D,desks:[...(D.desks||[]).filter(r=>r.desk!=='event'),eventReport()]};}
function shortLine(d,r){if(d.soon)return 'Segera hadir';if(!r)return 'Belum bekerja';const b=r.body||{};
 if(r.status==='error')return 'Gagal, cek laporan';
 if(d.id==='sales'&&b.total)return 'MTD '+pc(b.total.ach_mtd)+' target'+(b.total.mom!=null?' · MoM '+(b.total.mom>=0?'+':'')+pc(b.total.mom):'');
 if(d.id==='stock')return b.tf_total!=null?'Usulan TF '+n0(b.tf_total)+' item':'Cek stok tipis';
 if(d.id==='visit')return (b.tomorrow||[]).length?'Besok '+b.tomorrow.length+' visit':(b.overdue_total?b.overdue_total+' visit belum diisi':'Besok tidak ada visit');
 if(d.id==='sync'){const v=Object.values(b.coverage||{});return v.length?'Data s.d. '+v.sort()[0]:'Cek sinkron';}
 if(d.id==='loss'&&b.total)return '7 hari '+rpS(b.total.week_rp)+(b.total.wow!=null?' · '+(b.total.wow>=0?'+':'')+pc(b.total.wow):'');
 if(d.id==='complain')return b.open_total!=null?b.open_total+' terbuka · '+(b.mtd_total||0)+' bln ini':'Cek komplain';
 if(d.id==='csl'&&b.avg)return 'Offline '+f2(b.avg.offline)+' · '+(b.responden||0)+' resp.';
 if(d.id==='review'&&b.total)return 'Review '+n0(b.total.actual)+(b.total.target?'/'+n0(b.total.target):'');
 if(d.id==='event')return (b.n30||0)+' event 30 hari'+(b.hot?' · '+b.hot+' segera':'');
 if(String(d.id).startsWith('store-'))return (b.ach_mtd!=null?'MTD '+pc(b.ach_mtd):'MTD —')+((b.issues||[]).length?' · '+b.issues.length+' isu':' · aman');
 return r.title||'';}
/* angka besar yang tampil di layar komputer tiap meja */
function screenInfo(id,r){const b=r?.body||{};
 if(!r)return {big:'—',kind:'off'};
 if(id==='sales')return {big:b.total?.ach_mtd!=null?pc(b.total.ach_mtd):'—',kind:'bars',sub:'MTD'};
 if(id==='stock')return {big:b.tf_total!=null?n0(b.tf_total):'—',kind:'rows',sub:'TF'};
 if(id==='loss')return {big:b.total?rpS(b.total.week_rp):'—',kind:'hbars',sub:'LOSS'};
 if(id==='complain')return {big:b.open_total!=null?String(b.open_total):'—',kind:'chat',sub:'OPEN'};
 if(id==='csl')return {big:f2(b.avg?.offline),kind:'stars',sub:'CSL'};
 if(id==='review')return {big:b.total?n0(b.total.actual)+(b.total.target?'/'+n0(b.total.target):''):'—',kind:'review',sub:'REVIEW'};
 if(id==='visit')return {big:String((b.tomorrow||[]).length),kind:'cal',sub:'BESOK'};
 if(id==='sync')return {big:r.status==='ok'?'OK':'!',kind:'sync',sub:'MOKA'};
 if(id==='event')return {big:String(b.n30||0),kind:'cal',sub:'EVENT'};
 if(String(id).startsWith('store-'))return {big:b.ach_mtd!=null?pc(b.ach_mtd):'—',kind:'line',sub:'MTD'};
 return {big:'',kind:'bars'};}
function tglData(v){try{return new Date(String(v).slice(0,10)+'T12:00:00+08:00').toLocaleDateString('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short',year:'numeric'});}catch{return String(v);}}
function pillOf(state,r){return {work:['#2f9e44','Selesai '+(r?jam(r.run_at):'')],warn:['#d98b00','Perhatian'],error:['#e5484d','Gagal'],idle:['#8b8d98',r?'Selesai '+jam(r.run_at):'Belum bekerja'],away:['#8b8d98','Segera']}[state];}
function stateOf(d,r){return d.soon?'away':!r?'idle':r.status==='error'?'error':r.status==='warn'?'warn':isToday(r.run_at)?'work':'idle';}

function isoKit(S0){
 const P=(x,y,z=0)=>[(x-y)*S0*0.866,(x+y)*S0*0.5-z*S0];
 const pts=a=>a.map(q=>P(...q).map(v=>v.toFixed(1)).join(',')).join(' ');
 const poly=(a,fill,extra='')=>`<polygon points="${pts(a)}" fill="${fill}" ${extra}/>`;
 const box=(x,y,z,w,d,h,top,left,right,extra='')=>poly([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],left,extra)+poly([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],right,extra)+poly([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],top,extra);
 const plant=(x,y,s=1)=>{const [cx,cy]=P(x+0.2,y+0.2,0.45);const r=S0/36*s;return box(x,y,0,0.4,0.4,0.45,'#e9e2d6','#cfc5b4','#bfb4a1')+`<g class="of3-leaf"><ellipse cx="${cx}" cy="${cy-14*r}" rx="${12*r}" ry="${16*r}" fill="#4f9d5d"/><ellipse cx="${cx-8*r}" cy="${cy-6*r}" rx="${8*r}" ry="${11*r}" fill="#3f8a4d"/><ellipse cx="${cx+8*r}" cy="${cy-7*r}" rx="${8*r}" ry="${11*r}" fill="#5fb36d"/></g>`;};
 const k=S0/36;
 /* orang duduk di belakang meja, menghadap penonton */
 const seated=(x,y,z,shirt,hair,skin,state,extra='')=>{const [cx,cy]=P(x,y,z);if(state==='away')return '';const sl=state==='idle';
  return `<g class="of3-p of3-${state}">
  <rect x="${cx-12*k}" y="${cy-4*k}" width="${24*k}" height="${26*k}" rx="${10*k}" fill="${shirt}"/>
  <g class="of3-head"><circle cx="${cx}" cy="${cy-14*k}" r="${10*k}" fill="${skin}"/><path d="M${cx-10*k} ${cy-15*k} a${10*k} ${10*k} 0 0 1 ${20*k} 0 q${-10*k} ${-6*k} ${-20*k} 0z" fill="${hair}"/>
  ${sl?`<path d="M${cx-5*k} ${cy-12*k} h${3.5*k} M${cx+1.5*k} ${cy-12*k} h${3.5*k}" stroke="#3b2b22" stroke-width="${1.2*k}"/>`:`<circle cx="${cx-3.6*k}" cy="${cy-12.5*k}" r="${1.2*k}" fill="#2b1d16" class="of3-eye"/><circle cx="${cx+3.6*k}" cy="${cy-12.5*k}" r="${1.2*k}" fill="#2b1d16" class="of3-eye"/><path d="M${cx-3*k} ${cy-8.5*k} q${3*k} ${2*k} ${6*k} 0" stroke="#9a5b3f" stroke-width="${1*k}" fill="none"/>`}</g>
  ${sl?`<text x="${cx+11*k}" y="${cy-26*k}" class="of3-z">z z</text>`:''}${state==='warn'||state==='error'?`<g class="of3-alert"><circle cx="${cx+15*k}" cy="${cy-30*k}" r="${8*k}" fill="${state==='error'?'#e5484d':'#f5a524'}"/><text x="${cx+15*k}" y="${cy-26.5*k}" text-anchor="middle" class="of3-bang">!</text></g>`:''}${extra}</g>`;};
 const walker=(shirt,hair,prop,skin='#f1c7a3',cap='')=>`<g class="of3-walk"><ellipse cx="0" cy="2" rx="${10*k}" ry="${3.5*k}" fill="rgba(0,0,0,.14)"/>
  <g class="of3-legs"><rect class="of3-leg l" x="${-5.5*k}" y="${-13*k}" width="${4.5*k}" height="${14*k}" rx="${2.2*k}" fill="#3a3f4b"/><rect class="of3-leg r" x="${1*k}" y="${-13*k}" width="${4.5*k}" height="${14*k}" rx="${2.2*k}" fill="#2f3440"/></g>
  <rect x="${-8.5*k}" y="${-32*k}" width="${17*k}" height="${21*k}" rx="${7.5*k}" fill="${shirt}"/>${prop||''}
  <circle cx="0" cy="${-40*k}" r="${7.5*k}" fill="${skin}"/><path d="M${-7.5*k} ${-41*k} a${7.5*k} ${7.5*k} 0 0 1 ${15*k} 0 q${-7.5*k} ${-4*k} ${-15*k} 0z" fill="${hair}"/>${cap}</g>`;
 const route=(pts2,dur,pause,begin,sit=false)=>{const there=pts2.map(q=>P(q[0],q[1],0)),back=[...there].reverse().slice(1),all=[...there,...back];
  const d='M'+all.map(q=>q.map(v=>v.toFixed(1)).join(' ')).join(' L'),walkEnd=sit?0.7:1,kk=v=>(v*walkEnd).toFixed(3);
  return `<animateMotion dur="${dur}s" begin="${begin}s" repeatCount="indefinite" path="${d}" keyPoints="0;0.5;0.5;1${sit?';1':''}" keyTimes="0;${kk(0.5-pause/2)};${kk(0.5+pause/2)};${kk(1)}${sit?';1':''}" calcMode="linear"/>`;};
 const room=(W,H,winX,winY)=>{let g=poly([[0,0,0],[W,0,0],[W,H,0],[0,H,0]],'var(--of3-floor)');
  for(let i=1;i<W;i++)g+=`<polyline points="${pts([[i,0,0],[i,H,0]])}" class="of3-grid"/>`;for(let j=1;j<H;j++)g+=`<polyline points="${pts([[0,j,0],[W,j,0]])}" class="of3-grid"/>`;
  g+=poly([[0,0,0],[W,0,0],[W,0,2.6],[0,0,2.6]],'var(--of3-wall1)')+poly([[0,0,0],[0,H,0],[0,H,2.6],[0,0,2.6]],'var(--of3-wall2)');
  g+=poly([[0,0,0],[W,0,0],[W,0,0.12],[0,0,0.12]],'var(--of3-base)')+poly([[0,0,0],[0,H,0],[0,H,0.12],[0,0,0.12]],'var(--of3-base)');
  for(const wx of winX)g+=poly([[wx,0,0.95],[wx+2.4,0,0.95],[wx+2.4,0,2.15],[wx,0,2.15]],'var(--of3-win)','class="of3-winf"')+`<polyline points="${pts([[wx+1.2,0,0.95],[wx+1.2,0,2.15]])}" class="of3-mull"/>`;
  for(const wy of winY)g+=poly([[0,wy,0.95],[0,wy+2.4,0.95],[0,wy+2.4,2.15],[0,wy,2.15]],'var(--of3-win)','class="of3-winf"')+`<polyline points="${pts([[0,wy+1.2,0.95],[0,wy+1.2,2.15]])}" class="of3-mull"/>`;
  return g;};
 /* tempelan di dinding kiri (bidang x=0): teks/gambar dengan transform miring */
 const wallX=(y0,z0,w,h,inner)=>{const [ex,ey]=P(0,y0+w,z0+h),a=0.866*S0*w/100,b=-0.5*S0*w/100,d=S0*h/60;return `<g transform="matrix(${a.toFixed(3)} ${b.toFixed(3)} 0 ${d.toFixed(3)} ${ex.toFixed(1)} ${ey.toFixed(1)})">${inner}</g>`;};
 const wallY=(x0,z0,w,h,inner)=>{const [ex,ey]=P(x0,0,z0+h),a=0.866*S0*w/100,b=0.5*S0*w/100,d=S0*h/60;return `<g transform="matrix(${a.toFixed(3)} ${b.toFixed(3)} 0 ${d.toFixed(3)} ${ex.toFixed(1)} ${ey.toFixed(1)})">${inner}</g>`;};
 const callout=(x,y,z,name,pillC,pillT,line,pulse,w,extra='')=>{const [lx,ly]=P(x,y,z),roomC=Math.max(8,Math.floor(w/6.4)-pillT.length);
  return `<g class="of3-call${extra}" transform="translate(${(lx-w/2).toFixed(1)} ${(ly-50).toFixed(1)})"><line x1="${w/2}" y1="42" x2="${w/2}" y2="52" class="of3-stem"/><rect width="${w}" height="42" rx="10" class="of3-card"/><circle cx="13" cy="14" r="4.5" fill="${pillC}" class="${pulse?'of3-pulse':''}"/><text x="23" y="18" class="of3-t">${esc(name)}</text><text x="10" y="33" class="of3-l"><tspan class="of3-s" fill="${pillC}">${esc(pillT)}</tspan> · ${esc(line.length>roomC?line.slice(0,roomC-1)+'…':line)}</text></g>`;};
 const label=(x,y,z,t,icon='')=>{const [lx,ly]=P(x,y,z),w=Math.round(t.length*6.6+(icon?26:16));return `<g class="of3-tag" transform="translate(${(lx-w/2).toFixed(1)} ${(ly-22).toFixed(1)})"><rect width="${w}" height="20" rx="10" class="of3-tagbg"/>${icon?`<text x="10" y="14.5" class="of3-tagi">${icon}</text>`:''}<text x="${icon?22:8}" y="14" class="of3-tagt">${esc(t)}</text></g>`;};
 return {P,pts,poly,box,plant,seated,walker,route,room,callout,label,wallX,wallY,S0,k};
}
/* isi layar komputer (koordinat 100×60, dipetakan ke bidang monitor) */
function screenSvg(info,state,color){
 const on=state!=='idle'&&state!=='away'&&info.kind!=='off',bg=on?'#0f1729':'#151922';
 let g=`<rect width="100" height="60" rx="3" fill="${bg}"/>`;
 if(!on)return g+`<circle cx="50" cy="30" r="6" fill="none" stroke="#2a3140" stroke-width="2"/><path d="M50 26v5" stroke="#2a3140" stroke-width="2"/>`;
 g+=`<rect width="100" height="9" rx="3" fill="#1d2840"/><circle cx="6" cy="4.5" r="1.6" fill="#ef4444"/><circle cx="11" cy="4.5" r="1.6" fill="#f59e0b"/><circle cx="16" cy="4.5" r="1.6" fill="#22c55e"/><text x="96" y="6.6" text-anchor="end" class="of3-scrt">${esc(info.sub||'')}</text>`;
 g+=`<text x="5" y="34" class="of3-scrbig" style="font-size:${String(info.big||'').length>5?14:22}px" fill="${state==='warn'?'#fbbf24':state==='error'?'#f87171':'#e2e8f0'}">${esc(info.big||'')}</text>`;
 const acc=color||'#60a5fa',K=info.kind;
 if(K==='bars'){[18,30,24,38,44].forEach((h,i)=>g+=`<rect class="of3-grow" style="animation-delay:${i*.15}s" x="${58+i*8}" y="${54-h}" width="5" height="${h}" rx="1" fill="${i===4?acc:'#3b82f6'}"/>`);}
 else if(K==='rows'){for(let i=0;i<5;i++)g+=`<rect x="56" y="${15+i*8.5}" width="4" height="4" rx="1" fill="${['#22c55e','#f59e0b','#ef4444','#22c55e','#f59e0b'][i]}"/><rect x="63" y="${15.5+i*8.5}" width="${20+(i*7)%14}" height="3" rx="1.5" fill="#475569"/>`;g+=`<rect class="of3-scan" x="54" y="14" width="42" height="6" fill="rgba(96,165,250,.18)"/>`;}
 else if(K==='hbars'){[34,26,19,12,8].forEach((w,i)=>g+=`<rect class="of3-growx" style="animation-delay:${i*.15}s" x="56" y="${14+i*8.5}" width="${w}" height="5" rx="1" fill="${i<2?'#f87171':'#fb923c'}"/>`);}
 else if(K==='chat'){g+=`<rect x="54" y="13" width="30" height="9" rx="4" fill="#334155"/><rect x="64" y="26" width="30" height="9" rx="4" fill="${acc}"/><rect x="54" y="39" width="24" height="9" rx="4" fill="#334155"/><g class="of3-typing"><circle cx="86" cy="45" r="1.6" fill="#94a3b8"/><circle cx="91" cy="45" r="1.6" fill="#94a3b8"/><circle cx="96" cy="45" r="1.6" fill="#94a3b8"/></g>`;}
 else if(K==='stars'){for(let i=0;i<5;i++){const cx=58+i*8.5,cy=24;g+=`<path d="M${cx} ${cy-4}l1.2 2.6 2.8.3-2.1 1.9.6 2.8-2.5-1.4-2.5 1.4.6-2.8-2.1-1.9 2.8-.3z" fill="${i<4?'#fbbf24':'#475569'}"/>`;}g+=`<rect x="56" y="36" width="40" height="4" rx="2" fill="#334155"/><rect class="of3-growx" x="56" y="36" width="32" height="4" rx="2" fill="#22c55e"/>`;}
 else if(K==='review'){g+=`<path d="M76 14l3.6 7.4 8.1.9-6 5.5 1.7 8-7.4-4.2-7.4 4.2 1.7-8-6-5.5 8.1-.9z" fill="#fbbf24" class="of3-pulse2"/><rect x="56" y="44" width="40" height="4" rx="2" fill="#334155"/><rect class="of3-growx" x="56" y="44" width="16" height="4" rx="2" fill="#60a5fa"/>`;}
 else if(K==='cal'){for(let r=0;r<4;r++)for(let c=0;c<6;c++)g+=`<rect x="${55+c*7}" y="${14+r*9}" width="5.5" height="7" rx="1" fill="${r===1&&c===3?acc:'#334155'}"/>`;}
 else if(K==='sync'){for(let i=0;i<3;i++)g+=`<rect x="56" y="${16+i*10}" width="38" height="4" rx="2" fill="#334155"/><rect class="of3-growx" style="animation-delay:${i*.3}s" x="56" y="${16+i*10}" width="${38-i*6}" height="4" rx="2" fill="#22c55e"/>`;g+=`<path class="of3-spin" d="M75 50a5 5 0 1 1-3.5-4.8" fill="none" stroke="#60a5fa" stroke-width="1.6"/>`;}
 else if(K==='line'){g+=`<polyline points="56,48 64,40 71,43 79,30 86,34 95,20" fill="none" stroke="${acc}" stroke-width="2.2" class="of3-draw"/><rect x="56" y="50" width="38" height="1" fill="#334155"/>`;}
 else if(K==='acc'){for(let i=0;i<3;i++)g+=`<rect x="54" y="${13+i*13}" width="42" height="10" rx="2" fill="#1e293b"/><rect x="57" y="${16+i*13}" width="20" height="3" rx="1.5" fill="#64748b"/><rect x="83" y="${15+i*13}" width="10" height="6" rx="2" fill="${i===0?'#f59e0b':'#22c55e'}"/>`;}
 const bl=String(info.big||'').length;return g+`<rect class="of3-cursor" x="${Math.min(50,6+bl*(bl>5?6.5:10))}" y="22" width="1.6" height="10" fill="#e2e8f0"/>`;
}
/* satu meja kerja: kursi, orang (menghadap penonton), meja, keyboard, monitor dengan layar terbaca */
function workstation(K,o){const {P,box,poly,seated}=K,{x,y,state,shirt,hair,skin,info,accent}=o,S0=K.S0;
 let g=box(x-1.05,y+1.45,0,0.75,0.75,0.42,'#3d4250','#2c303a','#353a46')+box(x-1.0,y+1.5,0.42,0.12,0.65,0.75,'#3d4250','#2c303a','#353a46');
 g+=seated(x-0.55,y+1.85,1.12,shirt,hair,skin,state,o.seatAnim||'');
 g+=box(x,y,0,1.25,2.6,0.74,'#f3e6cf','#d9c7a8','#c8b391');
 g+=box(x+0.35,y+1.55,0.74,0.42,0.8,0.03,'#e5e7ee','#c9cbd4','#b9bcc6')+box(x+0.45,y+2.45,0.74,0.22,0.15,0.03,'#e5e7ee','#c9cbd4','#b9bcc6');
 if(state!=='away'&&state!=='idle'){const [hx,hy]=P(x+0.55,y+1.95,0.79);g+=`<g class="of3-hands">${o.seatAnim||''}<ellipse cx="${(hx-5*K.k).toFixed(1)}" cy="${hy.toFixed(1)}" rx="${3.2*K.k}" ry="${2.2*K.k}" fill="${skin}"/><ellipse cx="${(hx+6*K.k).toFixed(1)}" cy="${(hy-2*K.k).toFixed(1)}" rx="${3.2*K.k}" ry="${2.2*K.k}" fill="${skin}"/></g>`;}
 g+=box(x+0.55,y+0.95,0.74,0.3,0.3,0.03,'#2b2f3a','#1f232c','#2b2f3a')+box(x+0.62,y+1.05,0.77,0.08,0.1,0.22,'#2b2f3a','#1f232c','#2b2f3a');
 const sx=x+0.72,sy0=y+0.12,sy1=y+2.02,z0=0.98,z1=2.12;
 g+=box(x+0.6,sy0,z0-0.04,0.12,sy1-sy0,z1-z0+0.08,'#23262e','#1a1d24','#2b2f38');
 const a=0.866*S0*(sy1-sy0)/100,b=-0.5*S0*(sy1-sy0)/100,d=S0*(z1-z0)/60,[ex,ey]=P(sx,sy1,z1);
 g+=`<g class="of3-scr" transform="matrix(${a.toFixed(3)} ${b.toFixed(3)} 0 ${d.toFixed(3)} ${ex.toFixed(1)} ${ey.toFixed(1)})">${screenSvg(info,state,accent)}</g>`;
 return g;}
function deskStation(K,d,x,y,r,shirt,hair,skin,o={}){
 const state=stateOf(d,r),info=d.soon?{kind:'off'}:screenInfo(d.id,r);
 let g=workstation(K,{x,y,state,shirt,hair,skin,info,accent:shirt,seatAnim:o.seatAnim});
 const [pc_,pt]=pillOf(state,r),line=shortLine(d,r);
 g+=K.callout(x+0.4,y+1.2,2.35,d.name,pc_,pt,line,state==='work',o.w||196);
 if(r?.body?.ai){const [lx,ly]=K.P(x+0.4,y+1.2,2.35),w=o.w||196;g+=`<g class="of3-aib" transform="translate(${(lx+w/2-30).toFixed(1)} ${(ly-56).toFixed(1)})"><rect width="26" height="14" rx="7" fill="#4f46e5"/><text x="13" y="10.3" text-anchor="middle" class="of3-aibt">AI</text></g>`;}
 return `<g class="of3-st${d.soon?' soon':''}" data-desk="${d.id}" tabindex="${d.soon?-1:0}" role="button" aria-label="${esc(d.name+': '+line)}">${g}</g>`;}
/* waktu WITA untuk suasana: shalat & istirahat */
function witaNow(){const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Makassar',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date()).split(':').map(Number);return p[0]*60+p[1];}
/* V103: suasana kantor mengikuti jam WITA (bisa disimulasikan dari pilihan "Suasana") */
function witaDay(){return new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Makassar',weekday:'short'}).format(new Date());}
function autoMode(){const m=witaNow(),inR=(a,b)=>m>=a&&m<b,day=witaDay();
 if(day==='Sun')return 'off';
 if(day==='Fri'&&inR(11*60+45,13*60))return 'jumat';
 if(inR(12*60,12*60+25)||inR(15*60+15,15*60+40)||inR(18*60,18*60+25))return 'pray';
 if(inR(12*60+25,13*60))return 'rest';
 return 'work';}
const MODE_TXT={work:'Jam kerja',rest:'Istirahat siang',pray:'Waktu shalat berjamaah',jumat:'Shalat Jumat',off:'Hari Minggu · libur'};
function moments(){const m=witaNow(),mode=(O.mood&&O.mood!=='auto')?O.mood:autoMode();return {mode,pray:mode==='pray',rest:mode==='rest',away:mode!=='work',hm:m};}
/* orang berdiri diam (kerumunan istirahat) */
function stander(K,x,y,shirt,hair,skin,prop='',cls='of3-stand'){const [cx,cy]=K.P(x,y,0),k=K.k;return `<g class="${cls}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><ellipse cx="0" cy="2" rx="${10*k}" ry="${3.5*k}" fill="rgba(0,0,0,.14)"/><rect x="${-5.5*k}" y="${-13*k}" width="${4.5*k}" height="${14*k}" rx="${2.2*k}" fill="#3a3f4b"/><rect x="${1*k}" y="${-13*k}" width="${4.5*k}" height="${14*k}" rx="${2.2*k}" fill="#2f3440"/><rect x="${-8.5*k}" y="${-32*k}" width="${17*k}" height="${21*k}" rx="${7.5*k}" fill="${shirt}"/>${prop}<g class="of3-talk"><circle cx="0" cy="${-40*k}" r="${7.5*k}" fill="${skin}"/><path d="M${-7.5*k} ${-41*k} a${7.5*k} ${7.5*k} 0 0 1 ${15*k} 0 q${-7.5*k} ${-4*k} ${-15*k} 0z" fill="${hair}"/></g></g>`;}
/* orang shalat (berdiri–rukuk–sujud bergantian) */
function worshipper(K,x,y,i){const [cx,cy]=K.P(x,y,0.02),k=K.k,white=i%2?'#f8fafc':'#e2e8f0';return `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)})"><ellipse cx="0" cy="${2*k}" rx="${11*k}" ry="${4*k}" fill="rgba(0,0,0,.12)"/><g class="of3-prayer" style="animation-delay:${(i%3)*0.15}s"><rect x="${-8*k}" y="${-24*k}" width="${16*k}" height="${24*k}" rx="${7*k}" fill="${white}"/><circle cx="0" cy="${-31*k}" r="${7*k}" fill="${SKIN[i%SKIN.length]}"/><path d="M${-7*k} ${-33*k}h${14*k}v${-4*k}h${-14*k}z" fill="#111"/></g></g>`;}
/* perjalanan seorang karyawan: berdiri dari kursi → jalan → singgah → kembali → duduk.
   Mengembalikan animasi untuk orang di kursi (disembunyikan selama pergi) dan SVG orang yang berjalan. */
function tripPlan(K,o){const {from,to,via=[],T,begin,stay,hide=false,prop='',shirt,hair,skin}=o,v=1.5;
 const pts=[from,...via,to];let L=0;for(let i=1;i<pts.length;i++)L+=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);
 const g=Math.max(2,L/v),tot=Math.min(T-1,2*g+stay),f1=g/T,f2=(g+stay)/T,f3=tot/T,F=x=>Math.min(0.999,x).toFixed(4);
 const scr=pts.map(q=>K.P(q[0],q[1],0)),all=[...scr,...[...scr].reverse().slice(1)],d='M'+all.map(q=>q.map(v=>v.toFixed(1)).join(' ')).join(' L');
 const motion=`<animateMotion dur="${T}s" begin="${begin}s" repeatCount="indefinite" path="${d}" keyPoints="0;0.5;0.5;1;1" keyTimes="0;${F(f1)};${F(f2)};${F(f3)};1" calcMode="linear"/>`;
 const vis=hide?`<animate attributeName="opacity" values="1;0;1;0" keyTimes="0;${F(f1)};${F(f2)};${F(f3)}" calcMode="discrete" dur="${T}s" begin="${begin}s" repeatCount="indefinite"/>`:`<animate attributeName="opacity" values="1;0" keyTimes="0;${F(f3)}" calcMode="discrete" dur="${T}s" begin="${begin}s" repeatCount="indefinite"/>`;
 const seat=`<animate attributeName="opacity" values="0;1" keyTimes="0;${F(f3)}" calcMode="discrete" dur="${T}s" begin="${begin}s" repeatCount="indefinite"/>`;
 return {seat,svg:`<g class="of3-trip" opacity="0" aria-hidden="true">${motion}${vis}${K.walker(shirt,hair,prop,skin)}</g>`,T,begin,a:f1,b:f2,to};}
/* V106: balon percakapan — tampil saat orang tiba di tujuan (koordinasi dengan atasan / rekan) */
function bubble(K,x,y,z,text,c,T,begin,a,b){text=String(text||'').replace(/\s+/g,' ').trim();if(!text)return '';
 /* V108: teks dibungkus beberapa baris (tidak terpotong); maks 5 baris × ±30 huruf */
 const words=text.split(' '),lines=[];let cur='';for(const w of words){if((cur+' '+w).trim().length>30&&cur){lines.push(cur);cur=w;}else cur=(cur+' '+w).trim();}if(cur)lines.push(cur);
 if(lines.length>5){lines.length=5;lines[4]=lines[4].replace(/.{0,2}$/,'')+'…';}
 const longest=Math.max(...lines.map(l=>l.length)),w=Math.round(Math.min(30,longest)*5.6+20),h=lines.length*13+9,[px,py]=K.P(x,y,z),F=v=>Math.min(0.999,Math.max(0,v)).toFixed(4);
 K.minY=Math.min(K.minY??1e9,py-52-h);const tx=lines.map((l,k)=>`<tspan x="${w/2}" y="${13.5+k*13}">${esc(l)}</tspan>`).join('');
 return `<g class="of3-bub" opacity="0" aria-hidden="true"><animate attributeName="opacity" values="0;1;0" keyTimes="0;${F(a)};${F(b)}" calcMode="discrete" dur="${T}s" begin="${begin}s" repeatCount="indefinite"/><g transform="translate(${(px-w/2).toFixed(1)} ${(py-52-h).toFixed(1)})"><rect width="${w}" height="${h}" rx="9" fill="#fff" stroke="${c}" stroke-width="1.6"/><path d="M${w/2-5} ${h-1} L${w/2} ${h+7} L${w/2+5} ${h-1}" fill="#fff" stroke="${c}" stroke-width="1.6"/><rect x="${w/2-6}" y="${h-3}" width="12" height="3" fill="#fff"/><text text-anchor="middle" class="of3-bubt">${tx}</text></g></g>`;}
const PROPS={doc:k=>`<g><rect x="${5*k}" y="${-28*k}" width="${10*k}" height="${13*k}" rx="1.5" fill="#fff" stroke="#c9ccd6"/><line x1="${7*k}" y1="${-24*k}" x2="${13*k}" y2="${-24*k}" stroke="#9aa0ad"/></g>`,
 cup:k=>`<g><rect x="${6*k}" y="${-26*k}" width="${6*k}" height="${7*k}" rx="1.5" fill="#fff" stroke="#c9ccd6"/></g>`,
 tab:k=>`<g><rect x="${5*k}" y="${-29*k}" width="${11*k}" height="${14*k}" rx="2" fill="#1f2937"/><rect x="${6.5*k}" y="${-27.5*k}" width="${8*k}" height="${10*k}" rx="1" fill="#60a5fa"/></g>`};
const HIDE='<set attributeName="opacity" to="0"/>';
/* rencana aktivitas jam kerja: tiap orang punya satu kegiatan berulang (koordinasi, toilet, kopi, printer, diskusi),
   jadwalnya digeser supaya selalu ada beberapa orang yang bergerak, tidak semua sekaligus */
function dayPlan(K,people,spots,talk){const seatA={},walk=[];
 people.forEach((p,i)=>{const kinds=p.kinds||['coord','toilet','coffee','peer','printer'],kind=kinds[i%kinds.length],T=58+((i*23)%47),begin=(i*13)%T;
  let to,prop='',stay=6,hide=false,via=[];const ex=[p.x-1.7,p.y+1.85];
  if(kind==='toilet'&&spots.toilet){to=spots.toilet;hide=true;stay=12;}
  else if(kind==='coffee'&&spots.coffee){to=spots.coffee;prop=PROPS.cup(K.k);stay=8;}
  else if(kind==='printer'&&spots.printer){to=spots.printer;prop=PROPS.doc(K.k);stay=5;}
  else if(kind==='coord'&&p.boss){to=p.boss;prop=PROPS.doc(K.k);stay=9;}
  else {var q=people[(i+3)%people.length];if(!q||q===p){return;}to=[q.x-1.6,q.y+2.6];prop=PROPS.tab(K.k);stay=8;}
  if(talk&&kind==='coord'&&p.boss){stay=12;}else if(talk&&kind==='peer')stay=11;
  via=[ex,[ex[0],to[1]]];
  const t=tripPlan(K,{from:[p.x-0.55,p.y+1.85],via,to,T,begin,stay,hide,prop,shirt:p.shirt,hair:p.hair,skin:p.skin});seatA[p.id]=t.seat;walk.push(t.svg);
  if(talk&&!hide){const tk=talk(p,kind,kind==='peer'?q:null);if(tk){const mid=t.a+(t.b-t.a)*0.48;walk.push(bubble(K,to[0],to[1],1.6,tk.say,p.shirt,t.T,t.begin,t.a+0.004,tk.reply?mid:t.b));if(tk.reply&&tk.at)walk.push(bubble(K,tk.at[0],tk.at[1],1.6,tk.reply,tk.c||'#1e3a8a',t.T,t.begin,mid,t.b));}}});
 return {seatA,svg:walk.join('')};}
function musholla(K,x0,y0,w,h,mo){const {box,poly,P,label}=K;let g='';
 g+=poly([[x0,y0,0.01],[x0+w,y0,0.01],[x0+w,y0+h,0.01],[x0,y0+h,0.01]],'#2f7d5b');
 g+=poly([[x0+0.12,y0+0.12,0.015],[x0+w-0.12,y0+0.12,0.015],[x0+w-0.12,y0+h-0.12,0.015],[x0+0.12,y0+h-0.12,0.015]],'#3a9168');
 for(let i=0;i<3;i++){const sx=x0+0.45+i*((w-0.9)/3),sw=(w-0.9)/3-0.25;g+=poly([[sx,y0+0.4,0.02],[sx+sw,y0+0.4,0.02],[sx+sw,y0+0.4+1.7,0.02],[sx,y0+0.4+1.7,0.02]],'#b8323b')+poly([[sx+0.08,y0+0.48,0.025],[sx+sw-0.08,y0+0.48,0.025],[sx+sw-0.08,y0+2.02,0.025],[sx+0.08,y0+2.02,0.025]],'none','stroke="#f0c75e" stroke-width="1"')+poly([[sx+sw*0.3,y0+0.48,0.026],[sx+sw*0.7,y0+0.48,0.026],[sx+sw*0.5,y0+0.8,0.026]],'#f0c75e');}
 g+=box(x0+w,y0-0.05,0,0.12,h+0.1,1.25,'#e7e2d8','#d6d0c3','#c9c2b3')+box(x0-0.05,y0+h,0,w*0.55,0.12,1.25,'#e7e2d8','#d6d0c3','#c9c2b3');
 g+=box(x0+w*0.62,y0+h+0.25,0,1.1,0.4,0.55,'#a47b55','#8a6443','#7b583a');
 for(let i=0;i<3;i++)g+=box(x0+w*0.62+0.1+i*0.33,y0+h+0.3,0.55,0.22,0.3,0.08,'#333','#222','#2a2a2a');
 g+=box(x0+0.2,y0+0.05,0,0.6,0.35,1.05,'#8b6a4a','#735638','#664c31')+box(x0+0.28,y0+0.1,1.05,0.12,0.25,0.18,'#3b6e4f','#2e5a40','#2a5039');
 if(mo.pray){const n=mo.n||6;for(let i=0;i<n;i++){const c=i%3,r=Math.floor(i/3);g+=worshipper(K,x0+0.85+c*((w-1.2)/3),y0+0.75+r*1.05,i);}}
 g+=label(x0+1.4,y0+h*0.75,1.5,mo.pray?'Musholla · waktu shalat':'Musholla','☪');
 return g;}
function pantry(K,x0,y0,w,h,mo){const {box,poly,P,label}=K;let g='';
 g+=poly([[x0,y0,0.01],[x0+w,y0,0.01],[x0+w,y0+h,0.01],[x0,y0+h,0.01]],'var(--of3-pantry)');
 g+=box(x0,y0,0,w,0.55,0.9,'#f1ece3','#ddd5c8','#cfc6b7')+box(x0,y0,0.9,w,0.55,0.05,'#4b5563','#374151','#3f4856');
 g+=box(x0+0.3,y0+0.08,0.95,0.42,0.35,0.5,'#1f2937','#111827','#1a2230')+box(x0+0.38,y0+0.4,0.95,0.12,0.06,0.12,'#ef4444','#dc2626','#b91c1c');
 g+=box(x0+1.1,y0+0.1,0.95,0.3,0.3,0.55,'#e5e7eb','#d1d5db','#c3c7ce')+box(x0+1.15,y0+0.15,1.5,0.2,0.2,0.3,'#93c5fd','#60a5fa','#3b82f6');
 g+=box(x0+w-0.8,y0+0.05,0,0.75,0.7,1.9,'#f8fafc','#e2e8f0','#cbd5e1')+`<polyline points="${K.pts([[x0+w-0.05,y0+0.75,1.2],[x0+w-0.05,y0+0.75,0.8]])}" stroke="#94a3b8" stroke-width="2"/>`;
 const tx=x0+w*0.45,ty=y0+h*0.62,[tcx,tcy]=P(tx,ty,0.72);
 g+=box(tx-0.06,ty-0.06,0,0.12,0.12,0.7,'#9ca3af','#6b7280','#4b5563')+`<ellipse cx="${tcx}" cy="${tcy}" rx="${0.75*K.S0}" ry="${0.4*K.S0}" fill="#f5f0e6" stroke="#d6cdbd"/>`;
 g+=`<rect x="${tcx-6*K.k}" y="${tcy-8*K.k}" width="${6*K.k}" height="${7*K.k}" rx="1.5" fill="#fff" stroke="#c9ccd6"/><g class="of3-steam"><path d="M${tcx-3*K.k} ${tcy-10*K.k} q${2*K.k} ${-3*K.k} 0 ${-6*K.k}" stroke="#cbd5e1" fill="none"/></g>`;
 for(const [dx,dy] of [[-0.9,0.2],[0.6,0.9]])g+=box(tx+dx,ty+dy,0,0.4,0.4,0.42,'#d97706','#b45309','#92400e');
 if(mo.rest&&mo.crowd){mo.crowd.forEach((p,i)=>{g+=stander(K,x0+0.55+(i%4)*1.05,y0+1.35+Math.floor(i/4)*1.15,p.shirt,p.hair,p.skin,PROPS.cup(K.k));});}
 g+=box(x0+0.3,y0+h-0.9,0,1.9,0.8,0.4,'#7fae8a','#5f8f6a','#6e9f79')+box(x0+0.3,y0+h-0.25,0.4,1.9,0.2,0.4,'#7fae8a','#5f8f6a','#6e9f79');
 g+=label(x0+w/2,y0+h/2,1.75,mo.rest?'Ruang Istirahat · jam istirahat':'Ruang Istirahat','☕');
 return g;}
function wallClock(K,x0,z0){const {P}=K,[cx,cy]=P(x0,0,z0),r=0.32*K.S0,m=witaNow(),ha=((m/60)%12)*30,ma=(m%60)*6;
 return `<g class="of3-clock"><ellipse cx="${cx}" cy="${cy}" rx="${r*0.866}" ry="${r}" fill="#fff" stroke="#334155" stroke-width="2"/><line x1="${cx}" y1="${cy}" x2="${cx+Math.sin(ha*Math.PI/180)*r*0.45}" y2="${cy-Math.cos(ha*Math.PI/180)*r*0.5}" stroke="#111" stroke-width="2"/><line x1="${cx}" y1="${cy}" x2="${cx+Math.sin(ma*Math.PI/180)*r*0.7}" y2="${cy-Math.cos(ma*Math.PI/180)*r*0.75}" stroke="#334155" stroke-width="1.4"/></g>`;}
const CD=20;
/* V101: tim Commercial yang tampil di kantor (ubah di sini bila ada pergantian) */
const TEAM={manager:{name:'Yudhi Sulistyo',role:'Manager Commercial'},
 spv:{ILHAM:{name:'Ilham',role:'SPV Area 1',color:'#7c3aed',mat:'rgba(124,58,237,.10)'},ZULTAN:{name:'Zultan',role:'SPV Area 2',color:'#0d9488',mat:'rgba(13,148,136,.11)'}}};
const SPV_CITY={ILHAM:/SAMARINDA|POLMAN|PALU|MANADO/,ZULTAN:/KENDARI|PALOPO|TORAJA|BONE/};
function spvOfStore(id,name){const st=(globalThis.S?.stores||S?.stores||[]).find(x=>Number(x.id)===Number(id));const v=String(st?.spv||'').toUpperCase();
 for(const k of Object.keys(TEAM.spv))if(v.includes(k))return k;const n=String(name||'').toUpperCase();for(const [k,re] of Object.entries(SPV_CITY))if(re.test(n))return k;return '';}
function personCallout(K,x,y,z,name,role,roleC,dotC,line,w){const [lx,ly]=K.P(x,y,z),rw=Math.round(role.length*5.9+14),nx=23+Math.round(name.length*7.4)+8;w=Math.max(w,nx+rw+10);const room=Math.max(8,Math.floor(w/6.2));
 return `<g class="of3-call of3-person" transform="translate(${(lx-w/2).toFixed(1)} ${(ly-50).toFixed(1)})"><line x1="${w/2}" y1="42" x2="${w/2}" y2="52" class="of3-stem"/><rect width="${w}" height="42" rx="10" class="of3-card"/><circle cx="13" cy="14" r="4.5" fill="${dotC}"/><text x="23" y="18" class="of3-t">${esc(name)}</text><rect x="${nx}" y="6.5" width="${rw}" height="15" rx="7.5" fill="${roleC}"/><text x="${nx+rw/2}" y="17.3" text-anchor="middle" class="of3-role">${esc(role)}</text><text x="10" y="33" class="of3-l">${esc(line.length>room?line.slice(0,room-1)+'…':line)}</text></g>`;}
/* ===== Ruang Analis ===== */
const MAIN_SEATS={event:[17.2,8.6],sales:[5.6,3.9],stock:[9.6,0.2],sync:[13.6,-3.5],visit:[17.6,-7.2],loss:[9.4,8.1],complain:[13.4,4.4],csl:[17.4,0.7],review:[21.4,-3.0]};
/* V107 · Obrolan tim otomatis dari laporan: laporan ke Manager, minta cek data antar meja, pengingat yang belum dikerjakan,
   koordinasi admin toko ↔ SPV, dan balasan. Teks dibangun dari angka laporan nyata (tidak dikarang). */
const SHORTN=id=>(DESKS.find(d=>d.id===id)||{}).name||id;
function teamTalk(D){const latest=Object.fromEntries((D.desks||[]).map(r=>[r.desk,r])),M=[],add=(from,to,text,type,ref)=>{if(text)M.push({from,to,text:String(text),type,ref});};
 const line=id=>{const d=DESKS.find(x=>x.id===id);return d?shortLine(d,latest[id]):'';},has=id=>latest[id]&&isToday(latest[id].run_at);
 const mainIds=DESKS.filter(d=>!d.soon&&d.id!=='event').map(d=>d.id),storeRows=(D.desks||[]).filter(r=>String(r.desk).startsWith('store-')),pend=(D.tasks||[]).filter(t=>t.status==='pending');
 /* laporan pagi ke Manager */
 for(const id of mainIds.filter(has).slice(0,4))add(id,'manager','Laporan hari ini sudah masuk, Pak: '+line(id),'Laporan',id);
 const okIds=mainIds.filter(has);if(okIds.length)add('manager',okIds[0],'Terima kasih. Tolong pantau terus dan kabari kalau ada yang janggal.','Balasan');
 /* minta cek data antar meja */
 const lb=latest.loss?.body||{},sb=latest.stock?.body||{},cb=latest.complain?.body||{},rb=latest.review?.body||{},salb=latest.sales?.body||{};
 if(latest.loss){add('loss','stock','Bisa cek stok untuk item yang sering loss? '+line('loss'),'Minta cek','loss');add('stock','loss',latest.stock?'Siap, sudah saya cek: '+line('stock'):'Siap, saya cek data stok dulu ya.','Balasan','stock');}
 if(latest.complain&&latest.csl)add('complain','csl','Komplain: '+line('complain')+'. Tolong cek CSL toko terkait ya.','Minta cek','complain'),add('csl','complain','Oke, CSL: '+line('csl'),'Balasan','csl');
 if(latest.review)add('review','complain','Google Review: '+line('review')+'. Ada ulasan negatif yang perlu ditindaklanjuti?','Minta cek','review');
 const low=storeRows.filter(r=>r.body&&r.body.ach_mtd!=null).sort((a,b)=>a.body.ach_mtd-b.body.ach_mtd)[0];
 if(low)add('sales','visit','MTD terendah '+shortStore(low.body.store||low.title)+' ('+pc(low.body.ach_mtd)+'). Bisa dijadwalkan visit?','Minta cek',low.desk),add('visit','sales',latest.visit?'Baik, '+line('visit'):'Baik, saya masukkan ke jadwal visit.','Balasan','visit');
 /* koordinasi admin toko ↔ SPV */
 for(const r of storeRows.filter(r=>(r.body?.issues||[]).length).slice(0,3)){const b=r.body||{},k=spvOfStore(b.store_id,b.store),t=TEAM.spv[k];if(!t)continue;
  add(r.desk,'spv-'+k,'Pak '+t.name+', '+shortStore(b.store||r.title)+': '+b.issues[0],'Laporan',r.desk);add('spv-'+k,r.desk,'Oke, saya follow up ke kepala toko hari ini 👍','Balasan');}
 /* pengingat yang belum dikerjakan */
 for(const id of mainIds.filter(id=>!has(id)&&!(DESKS.find(d=>d.id===id)||{}).local).slice(0,3))add('manager',id,'⏰ Laporan '+SHORTN(id).toLowerCase()+' hari ini belum masuk. Tolong dicek ya.','Pengingat',id);
 const old=pend.filter(t=>Date.now()-new Date(t.created_at).getTime()>864e5);
 if(pend.length)add(pend[0].desk||'stock','manager','⏰ '+pend.length+' usulan menunggu ACC'+(old.length?' ('+old.length+' sudah lebih dari 1 hari)':'')+': '+pend[0].title,'Pengingat','tasks');
 /* event */
 try{const ev=(eventReport().body.events||[]).filter(e=>e.dd<=14).slice(0,2);for(const e of ev){add('event','stock','📅 '+e.title+' '+(e.dd===0?'hari ini':e.dd+' hari lagi')+' ('+e.stores+'). Mohon siapkan warna '+e.warna.toLowerCase()+'.','Pengingat','event');}
  if(ev.length)add('stock','event','Siap, saya cek stok warnanya di DC & toko.','Balasan');}catch(e){}
 if(!M.length)add('manager','sales','Selamat pagi tim! Laporan hari ini belum ada, tunggu sinkron berikutnya ya.','Pengingat');
 return M;}
const WHO=id=>id==='manager'?{n:TEAM.manager.name,c:'#2d3a5a',r:'Manager'}:String(id).startsWith('spv-')?{n:TEAM.spv[id.slice(4)]?.name||'SPV',c:TEAM.spv[id.slice(4)]?.color||'#475569',r:TEAM.spv[id.slice(4)]?.role||'SPV'}:String(id).startsWith('store-')?{n:'Admin '+id.slice(6).replace(/^\d+$/,'toko'),c:'#64748b',r:'Admin toko'}:{n:SHORTN(id),c:(LOOK[id]||['#64748b'])[0],r:'Karyawan AI'};
function storeName(D,id){const r=(D.desks||[]).find(x=>x.desk===id);return r?('Admin '+shortStore(r.body?.store||r.title)):WHO(id).n;}
function officeScene(D){
 const latest=Object.fromEntries((D.desks||[]).map(r=>[r.desk,r])),K=isoKit(30),{P,box,plant,walker,route,room,callout,poly,label,wallX,wallY}=K,mo=moments();
 const W=23,H=20,shift=[-2.2,6.6];
 const seats=Object.fromEntries(Object.entries(MAIN_SEATS).map(([id,[x,y]])=>[id,[x+shift[0],y+shift[1]]]));
 const away=mo.away,pendDesks=away?[]:[...new Set((D.tasks||[]).filter(t=>t.status==='pending').map(t=>t.desk))].filter(id=>seats[id]);
 const seatAnim=i=>`<animate attributeName="opacity" values="0;1" keyTimes="0;0.7" calcMode="discrete" dur="${CD}s" begin="${i*4}s" repeatCount="indefinite"/>`;
 /* V103: semua orang di ruangan ini + rencana aktivitasnya */
 const people=DESKS.filter(d=>seats[d.id]&&!d.soon).map(d=>{const [x,y]=seats[d.id],[sh,ha]=LOOK[d.id]||['#888','#333'];return {id:d.id,x,y,shirt:sh,hair:ha,skin:SKIN[(d.id.length)%SKIN.length],boss:[3.3,3.1],kinds:d.id==='stock'||d.id==='loss'?['coord','printer','toilet','peer','coffee']:['coffee','coord','peer','toilet','printer']};});
 const mgrP={id:'mgr',shirt:'#2d3a5a',hair:'#1f1a17',skin:SKIN[1]};
 const spots={toilet:[0.9,11.7],coffee:[19.5,10.7],printer:[9.9,1.6]};
 const nameOf=id=>(DESKS.find(d=>d.id===id)||{}).name||id,lineOf=id=>{const d=DESKS.find(x=>x.id===id);return d?shortLine(d,latest[id]):'';};
 const REPLY=['Siap, lanjutkan 👍','Bagus, tindak lanjuti ya','Kirim rinciannya ke saya','Koordinasikan dengan SPV','Oke, saya ACC nanti','Pertahankan!'];
 const mgrAt=[1.2,2.3];
 const talk=(p,kind,q)=>{const L=lineOf(p.id);if(kind==='coord')return {say:'Pak, '+(L||'laporan sudah siap'),reply:REPLY[(p.id.length+new Date().getDate())%REPLY.length],at:mgrAt,c:'#1e3a8a'};
  if(kind==='peer'&&q)return {say:'Bisa bantu cek data '+nameOf(q.id).replace(/^(Analis|Admin)\s+/,'').toLowerCase()+'?',reply:'Siap, saya cek 👍',at:[q.x-0.55,q.y+1.85],c:q.shirt};
  if(kind==='coffee')return {say:'Ngopi dulu ☕'};if(kind==='printer')return {say:'Cetak laporan 🖨'};return null;};
 const plan=away?{seatA:{},svg:''}:dayPlan(K,people.filter(p=>!pendDesks.includes(p.id)),spots,talk);
 /* V107: obrolan bergiliran di atas meja (urutannya sama dengan panel "Obrolan tim") */
 if(!away){const feed=teamTalk(D).filter(m=>m.from==='manager'||people.some(p=>p.id===m.from)),slot=6,TT=Math.max(1,feed.length)*slot;
  feed.forEach((m,i)=>{const p=people.find(x=>x.id===m.from),at=m.from==='manager'?mgrAt:[p.x-0.55,p.y+1.85],c=m.from==='manager'?'#1e3a8a':p.shirt;
   plan.svg+=bubble(K,at[0],at[1],1.6,(m.type==='Pengingat'?'':'')+m.text,c,TT,0,i/feed.length+0.0005,(i+0.92)/feed.length);});}
 /* Manager berkeliling ke meja yang perlu perhatian */
 let mgrTrip=null;if(!away){const target=people.find(p=>latest[p.id]&&latest[p.id].status==='warn'&&!pendDesks.includes(p.id))||people.find(p=>p.id==='sales');
  if(target){const to=[target.x-1.6,target.y+2.6];mgrTrip=tripPlan(K,{from:[1.15,2.25],via:[[3.3,2.25],[3.3,to[1]]],to,T:84,begin:31,stay:14,shirt:'#2d3a5a',hair:'#1f1a17',skin:SKIN[1],prop:PROPS.tab(K.k)});
   const mid=mgrTrip.a+(mgrTrip.b-mgrTrip.a)*0.45;plan.svg+=mgrTrip.svg+bubble(K,to[0],to[1],1.75,'Bagaimana '+nameOf(target.id).toLowerCase()+'?','#1e3a8a',84,31,mgrTrip.a+0.004,mid)+bubble(K,target.x-0.55,target.y+1.85,1.6,'Pak, '+(lineOf(target.id)||'sedang saya cek'),target.shirt,84,31,mid,mgrTrip.b);}}
 mo.n=people.length+1;mo.crowd=[...people,mgrP];
 let g=room(W,H,[11,14.5,18],[4.5,8]);
 /* pintu toilet (dinding kiri) & printer (dinding belakang) */
 g+=K.wallX(10.9,0,1.3,2.05,`<rect width="100" height="60" fill="#a47b55"/><rect x="6" y="4" width="88" height="56" fill="#8a6443"/><circle cx="82" cy="34" r="3" fill="#f5d38a"/><rect x="30" y="10" width="40" height="12" rx="3" fill="#fff"/><text x="50" y="19" text-anchor="middle" class="of3-door">TOILET</text>`);
 g+=K.box(9.4,0.25,0,1.1,0.8,0.8,'#e5e7eb','#cbd5e1','#94a3b8')+K.box(9.5,0.32,0.8,0.9,0.6,0.16,'#334155','#1e293b','#0f172a')+K.label(9.95,0.6,1.35,'Printer','🖨');
 g+=wallClock(K,20.9,1.95);
 /* papan Analisa AI di dinding belakang */
 const ai=latest.ai,aiTxt=ai?(ai.body?.briefing||[])[0]||ai.summary||'':'Isi GEMINI_API_KEY untuk analisa AI';
 g+=`<g class="of3-aiboard" data-desk="ai" role="button" tabindex="0" aria-label="Papan Analisa AI">`+wallY(4.7,0.75,4.8,1.65,`<rect width="100" height="60" rx="3" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/><rect width="100" height="12" rx="3" fill="#4f46e5"/><text x="5" y="8.6" class="of3-aih">Analisa AI${ai?' · '+esc(jam(ai.run_at)):''}</text>`+String(aiTxt).match(/.{1,30}(\s|$)/g)?.slice(0,5).map((t,i)=>`<text x="5" y="${21+i*8.5}" class="of3-ait">${esc(t.trim())}</text>`).join('')+`</g>`)+`</g>`;
 /* Ruang Manager (kaca) */
 const pend=Number(D.pending||0);
 g+=poly([[0,0,0.01],[4.2,0,0.01],[4.2,4.2,0.01],[0,4.2,0.01]],'var(--of3-mgrfloor)');
 g+=workstation(K,{x:1.7,y:0.4,state:pend?'work':'idle',shirt:'#2d3a5a',hair:'#1f1a17',skin:SKIN[1],info:{big:pend?String(pend):'0',kind:'acc',sub:'ACC'},accent:'#f59e0b',seatAnim:away?HIDE:(mgrTrip?mgrTrip.seat:'')});
 g+=plant(0.2,3.6);
 g+=poly([[4.2,0,0],[4.2,4.2,0],[4.2,4.2,2.3],[4.2,0,2.3]],'var(--of3-glass)','class="of3-glassw"')+poly([[0,4.2,0],[2.4,4.2,0],[2.4,4.2,2.3],[0,4.2,2.3]],'var(--of3-glass)','class="of3-glassw"');
 g+=`<g class="of3-mgr" data-desk="mgr" role="button" tabindex="0" aria-label="${esc(TEAM.manager.name+' · '+TEAM.manager.role)}: ${pend} menunggu persetujuan">${personCallout(K,2.1,1.6,2.45,TEAM.manager.name,TEAM.manager.role,'#1e3a8a',pend?'#d98b00':'#2f9e44',pend?pend+' usulan menunggu ACC Bapak':'Tidak ada antrean ACC',236)}</g>`;
 /* Musholla (kiri depan) & Ruang Istirahat (kanan depan) */
 g+=musholla(K,0.35,14.2,4.6,4.4,mo);
 g+=pantry(K,18.2,9.6,4.5,4.6,mo);
 g+=plant(0.2,0.2)+plant(22.4,0.2)+plant(0.2,19.4)+plant(22.4,19.4)+plant(10.4,19.4);
 const order=DESKS.filter(d=>seats[d.id]).sort((a,b)=>(seats[a.id][0]+seats[a.id][1])-(seats[b.id][0]+seats[b.id][1]));
 for(const d of order){const [x,y]=seats[d.id],[sh,ha]=LOOK[d.id]||['#888','#333'],pi=pendDesks.indexOf(d.id);g+=deskStation(K,d,x,y,latest[d.id],sh,ha,SKIN[(d.id.length)%SKIN.length],{seatAnim:away?HIDE:pi>=0?seatAnim(pi):(plan.seatA[d.id]||'')});}
 g+=plan.svg;
 if(mo.mode==='jumat'||mo.mode==='off'){const [cx,cy]=P(11,11,0.4);g+=K.label(11,11,0.6,mo.mode==='jumat'?'Shalat Jumat · kembali ±13.00 WITA':'Hari Minggu · kantor libur',mo.mode==='jumat'?'🕌':'🗓');}
 const doc=b=>`<g class="of3-doc"><animate attributeName="opacity" values="1;0" keyTimes="0;0.35" calcMode="discrete" dur="${CD}s" begin="${b}s" repeatCount="indefinite"/><rect x="${5*K.k}" y="${-28*K.k}" width="${10*K.k}" height="${13*K.k}" rx="1.5" fill="#fff" stroke="#c9ccd6"/><line x1="${7*K.k}" y1="${-24*K.k}" x2="${13*K.k}" y2="${-24*K.k}" stroke="#9aa0ad"/><line x1="${7*K.k}" y1="${-21*K.k}" x2="${13*K.k}" y2="${-21*K.k}" stroke="#9aa0ad"/></g>`;
 pendDesks.forEach((id,i)=>{const [x,y]=seats[id],[sh,ha]=LOOK[id]||['#888','#333'];
  const m=route([[x-0.55,y+1.85],[x-0.55,y+3.1],[x-2,y+3.1],[x-2,5.3],[5.2,5.3],[5.2,2.6],[3.4,2.6]],CD,0.14,i*4,true);
  g+=`<g class="of3-courier" opacity="0" aria-hidden="true">${m}<animate attributeName="opacity" values="1;0" keyTimes="0;0.7" calcMode="discrete" dur="${CD}s" begin="${i*4}s" repeatCount="indefinite"/>${walker(sh,ha,doc(i*4),SKIN[i%SKIN.length])}</g>`;});
 const cup=`<g><rect x="${6*K.k}" y="${-26*K.k}" width="${6*K.k}" height="${7*K.k}" rx="1.5" fill="#fff" stroke="#c9ccd6"/></g>`;
 if(mo.mode!=='off'&&mo.mode!=='jumat')g+=`<g class="of3-ob" aria-hidden="true">${route([[18.2,15.6],[17.6,15.6],[17.6,5.6],[6.8,5.6]],30,0.1,0)}${walker('#7a8899','#2b2622',cup,SKIN[2])}</g>`;
 const [x0]=P(0,H,0),[x1]=P(W,0,0),[,yTop]=P(0,0,2.6),[,yBot]=P(W,H,0);const vTop=Math.min(yTop-64,(K.minY??1e9)-6);
 return `<svg viewBox="${(x0-14).toFixed(0)} ${vTop.toFixed(0)} ${(x1-x0+28).toFixed(0)} ${(yBot+12-vTop).toFixed(0)}" class="of3-svg" role="img" aria-label="Ruang Analis: meja karyawan AI, Ruang Manager, Musholla dan Ruang Istirahat">${g}</svg>`;
}
/* ===== Ruang Admin Toko ===== */
function storeScene(D){
 const rows=(D.desks||[]).filter(r=>String(r.desk).startsWith('store-')).sort((a,b)=>String(a.body?.store||'').localeCompare(String(b.body?.store||''),'id'));
 if(!rows.length)return '';
 const K=isoKit(30),{P,box,plant,walker,route,room,label,poly,pts,wallX}=K;
 /* V102: tiap SPV punya zona sendiri (kiri = Area 1, kanan = Area 2). Meja SPV di depan zona menghadap timnya,
    admin toko 2 kolom di belakangnya. Ada lorong di tengah; sudut ruangan dipakai untuk meja rapat, lemari arsip,
    printer & pojok istirahat. */
 const zones=[];for(const k of Object.keys(TEAM.spv)){const list=rows.filter(r=>spvOfStore(r.body?.store_id,r.body?.store)===k);if(list.length)zones.push({k,list});}
 const rest=rows.filter(r=>!spvOfStore(r.body?.store_id,r.body?.store));
 if(rest.length){if(zones.length)zones.sort((a,b)=>a.list.length-b.list.length)[0].list.push(...rest);else zones.push({k:'',list:rest});zones.sort((a,b)=>Object.keys(TEAM.spv).indexOf(a.k)-Object.keys(TEAM.spv).indexOf(b.k));}
 const dS=7.6,aisle=3.2,sS=9.6,items=[];
 zones.forEach((z,zi)=>{const side=zones.length===1?0:(zi===0?-1:1),c0=side===0?-dS/2:side<0?-(aisle/2+dS*1.5):(aisle/2+dS*0.5),mid=c0+dS/2;
  if(z.k)items.push({spv:z.k,list:z.list,d:mid,s:0});
  z.list.forEach((r,i)=>items.push({r,area:z.k,d:c0+dS*(i%2),s:sS*(1+Math.floor(i/2))}));
  z.mid=mid;});
 const raw0=items.map(it=>({...it,x:(it.s+it.d)/2,y:(it.s-it.d)/2}));
 const mx=Math.min(...raw0.map(o=>o.x)),my=Math.min(...raw0.map(o=>o.y)),ox=-mx+3.6,oy=-my+2.0,raw=raw0.map(o=>({...o,x:o.x+ox,y:o.y+oy}));
 const W=Math.max(...raw.map(o=>o.x))+3.0,H=Math.max(...raw.map(o=>o.y))+4.4;
 const sd=(s_,d_)=>[(s_+d_)/2+ox,(s_-d_)/2+oy];
 const mo=moments(),away=mo.away;
 /* V103: aktivitas — admin ke meja SPV-nya, SPV mendatangi admin, antar toko berkoordinasi, toilet, minum, printer */
 const spvSeat={};for(const it of raw)if(it.spv)spvSeat[it.spv]=[it.x-1.4,it.y+2.7];
 const people=raw.map((it,i)=>{const name=it.spv?TEAM.spv[it.spv].name:(it.r.body?.store||it.r.title),[sh,ha]=it.spv?[TEAM.spv[it.spv].color,'#1f1a17']:STORE_LOOK(name);
  const team=it.spv?raw.filter(o=>o.area===it.spv):[];const tgt=team.length?team[i%team.length]:null;
  return {id:it.spv?'spv-'+it.spv:it.r.desk,x:it.x,y:it.y,shirt:sh,hair:ha,skin:SKIN[(String(name).length)%SKIN.length],boss:it.spv?(tgt?[tgt.x-1.6,tgt.y+2.6]:null):spvSeat[it.area],kinds:it.spv?['coord','coffee','coord','toilet']:['coord','toilet','coffee','peer','printer','coord']};});
 const spots={toilet:[0.9,H-6.6],coffee:[W-2.4,H-1.9],printer:[W-1.0,1.7]};
 const byDesk=Object.fromEntries(rows.map(r=>[r.desk,r])),seatOf=Object.fromEntries(raw.map(it=>[it.spv?'spv-'+it.spv:it.r.desk,[it.x-0.55,it.y+1.85]]));
 const talkS=(p,kind,q)=>{if(kind==='coord'){if(p.id.startsWith('spv-')){const k=p.id.slice(4),t=TEAM.spv[k],team=raw.filter(o=>o.area===k);const tgt=team.length?team[people.indexOf(p)%team.length]:null;if(!tgt)return null;const r=tgt.r,b=r.body||{};
    return {say:'Gimana MTD '+shortStore(b.store||r.title)+' hari ini?',reply:b.ach_mtd!=null?'MTD '+pc(b.ach_mtd)+((b.issues||[]).length?', ada '+b.issues.length+' isu':', aman Pak'):'Masih saya rekap',at:seatOf[r.desk],c:STORE_LOOK(b.store||'')[0]};}
   const r=byDesk[p.id],b=(r&&r.body)||{},k=Object.keys(TEAM.spv).find(x=>'spv-'+x&&spvOfStore(b.store_id,b.store)===x),t=TEAM.spv[k];if(!t)return null;
   return {say:'Pak '+t.name+', '+((b.issues||[])[0]||('MTD '+pc(b.ach_mtd))),reply:(b.issues||[]).length?'Oke, segera follow up 👍':'Mantap, pertahankan!',at:seatOf['spv-'+k],c:t.color};}
  if(kind==='peer'&&q&&!q.id.startsWith('spv-')){const qb=(byDesk[q.id]||{}).body||{};return {say:'Stok '+shortStore(qb.store||'')+' ada lebih? Mau TF',reply:'Bisa, saya cek dulu',at:seatOf[q.id],c:q.shirt};}
  if(kind==='coffee')return {say:'Istirahat sebentar ☕'};return null;};
 const plan=away?{seatA:{},svg:''}:dayPlan(K,people,spots,talkS);
 let g=room(W,H,[W*0.3,W*0.55],[H*0.32,H*0.57])+wallClock(K,W*0.78,1.95);
 g+=K.wallX(H-7.4,0,1.3,2.05,`<rect width="100" height="60" fill="#a47b55"/><rect x="6" y="4" width="88" height="56" fill="#8a6443"/><circle cx="82" cy="34" r="3" fill="#f5d38a"/><rect x="30" y="10" width="40" height="12" rx="3" fill="#fff"/><text x="50" y="19" text-anchor="middle" class="of3-door">TOILET</text>`);
 const sMax=Math.max(...items.map(i=>i.s))+4.5;
 /* label zona di lantai */
 for(const z of zones){const t=TEAM.spv[z.k];if(!t)continue;const [lx,ly]=sd(sMax-0.6,z.mid);g+=label(lx,ly,0.05,'Area '+t.role.replace(/\D+/g,'')+' · '+t.name);}
 /* papan ranking MTD di dinding kiri */
 {const rk=[...rows].filter(r=>r.body?.ach_mtd!=null).sort((a,b)=>b.body.ach_mtd-a.body.ach_mtd),top=rk.slice(0,3),bot=rk.slice(-2).reverse();
  const line=(r,i,y,c)=>`<text x="6" y="${y}" class="of3-ait">${i}. ${esc(shortStore(r.body.store))}</text><text x="94" y="${y}" text-anchor="end" class="of3-ait" fill="${c}">${esc(pc(r.body.ach_mtd))}</text>`;
  g+=`<g class="of3-aiboard" data-rank="1" role="button" tabindex="0" aria-label="Papan ranking MTD toko">`+wallX(3.0,0.75,4.4,1.7,`<rect width="100" height="60" rx="3" fill="#ffffff" stroke="#94a3b8" stroke-width="1.5"/><rect width="100" height="11" rx="3" fill="#0f766e"/><text x="5" y="8" class="of3-aih">Ranking MTD vs target</text>`+top.map((r,i)=>line(r,i+1,20+i*8,'#15803d')).join('')+`<line x1="5" y1="${20+top.length*8-3}" x2="95" y2="${20+top.length*8-3}" stroke="#e2e8f0"/>`+bot.map((r,i)=>line(r,rk.length-i,24+top.length*8+i*8,'#b91c1c')).join(''))+`</g>`;}
 /* sudut belakang: lemari arsip + papan target */
 g+=box(0.25,0.9,0,0.6,1.7,1.7,'#9aa3b2','#7d8696','#6f7888')+box(0.9,0.25,0,1.7,0.6,1.7,'#9aa3b2','#7d8696','#6f7888')+plant(0.2,0.2);
 /* sudut kiri: meja rapat area */
 {const mx_=1.8,my_=H-4.2,[cx,cy]=P(mx_+0.9,my_+0.9,0.72);g+=box(mx_+0.8,my_+0.8,0,0.2,0.2,0.7,'#9ca3af','#6b7280','#4b5563')+`<ellipse cx="${cx}" cy="${cy}" rx="${1.05*K.S0}" ry="${0.6*K.S0}" fill="#e9dcc5" stroke="#b9a888" stroke-width="1.5"/>`;
  for(const [dx,dy] of [[-0.1,0.6],[1.5,0.4],[0.6,-0.3],[0.7,1.7]])g+=box(mx_+dx,my_+dy,0,0.45,0.45,0.42,'#475569','#334155','#3b4757');
  g+=label(mx_+0.9,my_+0.9,1.5,'Meja rapat area','👥')+plant(0.2,H-0.6);}
 /* sudut kanan: printer & ATK */
 g+=box(W-1.25,0.3,0,0.85,0.75,0.85,'#e5e7eb','#cbd5e1','#94a3b8')+box(W-1.15,0.38,0.85,0.65,0.55,0.12,'#334155','#1e293b','#0f172a')+box(W-1.2,1.4,0,0.75,1.4,1.1,'#c8a27a','#a9845d','#987550')+label(W-0.85,1.4,1.75,'Printer & ATK','🖨')+plant(W-0.6,H*0.45);
 /* sudut depan: pojok istirahat */
 g+=box(W-2.8,H-1.0,0,1.8,0.6,0.9,'#f1ece3','#ddd5c8','#cfc6b7')+box(W-2.6,H-0.9,0.9,0.3,0.3,0.55,'#e5e7eb','#d1d5db','#c3c7ce')+box(W-2.55,H-0.85,1.45,0.2,0.2,0.3,'#93c5fd','#60a5fa','#3b82f6')+box(W-1.9,H-0.9,0.9,0.6,0.35,0.3,'#f59e0b','#d97706','#b45309');
 g+=box(W-5.8,H-1.3,0,2.2,0.8,0.4,'#7fae8a','#5f8f6a','#6e9f79')+box(W-5.8,H-0.55,0.4,2.2,0.22,0.4,'#7fae8a','#5f8f6a','#6e9f79')+label(W-3.6,H-1.1,1.9,'Pojok istirahat','☕')+plant(W-0.6,H-0.6);
 /* karpet meja (warna per SPV) */
 for(const it of raw){const t=TEAM.spv[it.spv||it.area];if(t)g+=poly([[it.x-1.5,it.y-0.3,0.005],[it.x+1.7,it.y-0.3,0.005],[it.x+1.7,it.y+2.9,0.005],[it.x-1.5,it.y+2.9,0.005]],t.mat);}
 const seats=raw.sort((a,b)=>(a.x+a.y)-(b.x+b.y));
 for(const it of seats){const {x,y}=it;
  if(it.spv){const t=TEAM.spv[it.spv],warn=it.list.filter(r=>r.status==='warn'||r.status==='error').length,ai=it.list.filter(r=>r.body?.ai).length,n=it.list.length;
   let w=workstation(K,{x,y,state:warn?'warn':'work',shirt:t.color,hair:'#1f1a17',skin:SKIN[it.spv.length%SKIN.length],info:{big:warn+'/'+n,kind:'rows',sub:'TOKO'},accent:t.color,seatAnim:away?HIDE:(plan.seatA['spv-'+it.spv]||'')});
   w+=personCallout(K,x+0.4,y+1.2,2.35,t.name,t.role,t.color,warn?'#d98b00':'#2f9e44',n+' toko · '+warn+' perhatian'+(ai?' · '+ai+' saran AI':''),198);
   g+=`<g class="of3-st" data-spv="${it.spv}" tabindex="0" role="button" aria-label="${esc(t.role+' '+t.name)}">${w}</g>`;continue;}
  const r=it.r,name=r.body?.store||r.title,d={id:r.desk,name:'Admin '+shortStore(name)},[sh,ha]=STORE_LOOK(name);g+=deskStation(K,d,x,y,r,sh,ha,SKIN[(name.length)%SKIN.length],{w:178,seatAnim:away?HIDE:(plan.seatA[r.desk]||'')});}
 g+=plan.svg;
 if(mo.rest){people.forEach((p,i)=>{const n=people.length,half=Math.ceil(n/2);g+=i<half?stander(K,W-6.2+(i%4)*1.0,H-3.4+Math.floor(i/4)*0.9,p.shirt,p.hair,p.skin,PROPS.cup(K.k)):stander(K,1.4+((i-half)%3)*0.9,H-5.6+Math.floor((i-half)/3)*1.0,p.shirt,p.hair,p.skin,PROPS.cup(K.k));});}
 if(mo.mode==='pray'||mo.mode==='jumat'||mo.mode==='off'){const [cx,cy]=sd(sMax*0.45,0);g+=K.label(cx,cy,0.6,mo.mode==='pray'?'Sedang shalat berjamaah di Musholla':mo.mode==='jumat'?'Shalat Jumat · kembali ±13.00 WITA':'Hari Minggu · kantor libur',mo.mode==='off'?'🗓':'🕌');}
 if(mo.mode!=='off'&&mo.mode!=='jumat'){const p1=sd(sMax-1,0),p2=sd(1,0);g+=`<g class="of3-ob" aria-hidden="true">${route([[W-3.6,H-2.0],p1,p2],28,0.1,0)}${walker('#7a8899','#2b2622','',SKIN[2])}</g>`;}
 const [x0]=P(0,H,0),[x1]=P(W,0,0),[,yTop]=P(0,0,2.6),[,yBot]=P(W,H,0);const vTop=Math.min(yTop-64,(K.minY??1e9)-6);
 return `<svg viewBox="${(x0-14).toFixed(0)} ${vTop.toFixed(0)} ${(x1-x0+28).toFixed(0)} ${(yBot+12-vTop).toFixed(0)}" class="of3-svg" role="img" aria-label="Ruang Admin Toko: meja admin per toko dan statusnya">${g}</svg>`;
}
function openSpv(k,D){const t=TEAM.spv[k];if(!t)return;const rows=(D.desks||[]).filter(r=>String(r.desk).startsWith('store-')&&spvOfStore(r.body?.store_id,r.body?.store)===k).sort((a,b)=>(b.body?.issues||[]).length-(a.body?.issues||[]).length);
 const {box}=opsModal(t.role+' · '+t.name);box.classList.add('of-modal');
 box.append(el('p',{class:'sub'},rows.length+' toko di area ini · '+rows.filter(r=>r.status==='warn'||r.status==='error').length+' perlu perhatian. Klik Laporan untuk rincian tiap toko.'));
 box.append(tableBox([H('TOKO',{s:1}),H('MTD',{r:1}),H('PERLU PERHATIAN'),H('SARAN AI'),H('')],rows.map(r=>[r.body?.store||r.title,pc(r.body?.ach_mtd),(r.body?.issues||[]).join('; ')||'Aman',r.body?.ai?((r.body.ai.tindakan||[]).join('; ')||r.body.ai.analisa||'—'):'—',el('button',{class:'btn sm',onclick:()=>openReport(r.id,r)},'Laporan')]),'area-'+k.toLowerCase()+'.csv'));}
function openRank(D){const rows=(D.desks||[]).filter(r=>String(r.desk).startsWith('store-')).sort((a,b)=>(b.body?.ach_mtd??-1)-(a.body?.ach_mtd??-1));const {box}=opsModal('Ranking MTD vs target');box.classList.add('of-modal');
 box.append(tableBox([H('#',{r:1}),H('TOKO',{s:1}),H('SPV'),H('MTD',{r:1}),H('PERLU PERHATIAN')],rows.map((r,i)=>[String(i+1),r.body?.store||r.title,(TEAM.spv[spvOfStore(r.body?.store_id,r.body?.store)]||{}).name||'—',pc(r.body?.ach_mtd),(r.body?.issues||[]).join('; ')||'Aman']),'ranking-mtd.csv'));}
function sceneEl(D){
 const storeN=(D.desks||[]).filter(r=>String(r.desk).startsWith('store-')).length;
 if(!O.room||(O.room==='stores'&&!storeN))O.room='main';
 const wrap=el('div',{class:'of3-wrap'}),inner=el('div',{class:'of3-inner'});
 const tab=(id,t,sub)=>el('button',{type:'button',role:'tab','aria-selected':O.room===id?'true':'false',class:'of3-tab'+(O.room===id?' on':''),onclick:()=>{O.room=id;draw();}},el('b',{},t),el('span',{},sub));
 const tabs=el('div',{class:'of3-tabs',role:'tablist','aria-label':'Pilih ruangan'});
 const zb=el('button',{type:'button',class:'btn sm of3-zoom',onclick:()=>{wrap.classList.toggle('zoom');zb.textContent=wrap.classList.contains('zoom')?'Perkecil':'Perbesar';if(wrap.classList.contains('zoom'))requestAnimationFrame(()=>{inner.scrollLeft=(inner.scrollWidth-inner.clientWidth)*0.4;});}},'Perbesar');
 const mood=el('select',{class:'of3-mood','aria-label':'Suasana kantor',title:'Suasana kantor (otomatis mengikuti jam WITA)'},...[['auto','Suasana: otomatis'],['work','Simulasi: jam kerja'],['rest','Simulasi: istirahat'],['pray','Simulasi: shalat'],['jumat','Simulasi: Jumat']].map(([v,l])=>el('option',{value:v,selected:(O.mood||'auto')===v?'':null},l)));
 mood.onchange=()=>{O.mood=mood.value;draw();};
 const draw=()=>{tabs.replaceChildren(tab('main','Ruang Analis','9 staf · Manager · Musholla · Istirahat'),...(storeN?[tab('stores','Ruang Admin Toko',Object.values(TEAM.spv).map(t=>t.name).join(' & ')+' · '+storeN+' admin toko')]:[]),el('span',{class:'of3-modetxt'},MODE_TXT[moments().mode]||''),mood,zb);inner.innerHTML=O.room==='stores'?storeScene(D):officeScene(D);O.lastMode=moments().mode;};
 clearInterval(O.modeTimer);O.modeTimer=setInterval(()=>{if(!wrap.isConnected){clearInterval(O.modeTimer);return;}if(moments().mode!==O.lastMode)draw();},60000);
 draw();
 const latest=Object.fromEntries((D.desks||[]).map(r=>[r.desk,r]));
 inner.addEventListener('click',e=>{if(e.target.closest('[data-rank]')){openRank(D);return;}const sp=e.target.closest('[data-spv]');if(sp){openSpv(sp.dataset.spv,D);return;}const st=e.target.closest('[data-desk]');if(!st)return;const id=st.dataset.desk;
  if(id==='mgr'){document.querySelector('.of-queue')?.scrollIntoView({behavior:'smooth',block:'start'});return;}
  if(id==='event'){window.HOLIDAY104?HOLIDAY104.openAlarm():toast('Kalender hari besar belum termuat.');return;}
  const r=latest[id];if(r)openReport(r.id,r);else if(id==='ai')toast('Analisa AI muncul setelah secret GEMINI_API_KEY diisi dan workflow berjalan.');else if(!DESKS.find(d=>d.id===id)?.soon)toast('Meja ini belum pernah bekerja. Jalankan workflow Kantor Virtual.');});
 inner.addEventListener('keydown',e=>{const t=e.target.closest('[data-desk],[data-spv],[data-rank]');if((e.key==='Enter'||e.key===' ')&&t){e.preventDefault();t.dispatchEvent(new MouseEvent('click',{bubbles:true}));}});
 wrap.append(tabs,inner,el('p',{class:'of3-legend'},el('span',{},el('i',{style:'background:#4f46e5'}),'Ada saran AI (Gemini)'),el('span',{},el('i',{style:'background:#2f9e44'}),'Selesai hari ini'),el('span',{},el('i',{style:'background:#d98b00'}),'Perlu perhatian'),el('span',{},el('i',{style:'background:#e5484d'}),'Gagal'),el('span',{},el('i',{style:'background:#8b8d98'}),'Belum bekerja'),el('span',{class:'of3-hint'},'Klik meja atau papan AI untuk membuka laporan')));
 return wrap;
}

/* ---------- V107: panel Obrolan tim ---------- */
function feedCard(D){const msgs=teamTalk(D),c=el('section',{class:'card of-feed'}),log=el('div',{class:'of-feed-log',role:'log','aria-live':'off'}),TAG={'Laporan':'lap','Minta cek':'ask','Pengingat':'rem','Balasan':'rep'};
 const filt=el('select',{'aria-label':'Jenis pesan'},...[['','Semua pesan'],['Laporan','Laporan'],['Minta cek','Minta cek data'],['Pengingat','Pengingat'],['Balasan','Balasan']].map(([v,t])=>el('option',{value:v},t)));
 const row=m=>{const f=String(m.from).startsWith('store-')?{n:storeName(D,m.from),c:'#64748b',r:'Admin toko'}:WHO(m.from),to=String(m.to).startsWith('store-')?storeName(D,m.to):WHO(m.to).n;
  return el('div',{class:'of-fm '+(TAG[m.type]||''),tabindex:'0',onclick:()=>{if(m.ref==='event'){window.HOLIDAY104&&HOLIDAY104.openAlarm();return;}const r=(D.desks||[]).find(x=>x.desk===m.ref);if(r&&r.id)openReport(r.id,r);}},
   el('i',{class:'of-av',style:'background:'+f.c},f.n.split(/\s+/).map(w=>w[0]).join('').slice(0,2).toUpperCase()),
   el('div',{},el('div',{class:'of-fh'},el('b',{},f.n),el('span',{},' → '+to),el('em',{class:'of-tag'},m.type)),el('p',{},m.text)));};
 let i=0,timer=null;const show=()=>{const f=filt.value,list=f?msgs.filter(m=>m.type===f):msgs;log.replaceChildren(...list.slice(0,Math.max(1,i)).map(row));if(i<list.length){const ty=el('div',{class:'of-typing'},el('span'),el('span'),el('span'),' '+WHO(list[i]?.from||'manager').n.split(' ')[0]+' sedang mengetik…');log.append(ty);}log.scrollTop=log.scrollHeight;};
 const tick=()=>{if(!c.isConnected){clearInterval(timer);return;}const f=filt.value,list=f?msgs.filter(m=>m.type===f):msgs;i=i>=list.length+2?1:i+1;show();};
 filt.onchange=()=>{i=999;show();};
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;if(reduce)i=999;else timer=setInterval(tick,3500);i=reduce?999:1;
 c.append(el('div',{class:'of-chat-h'},el('div',{},el('h2',{},'🗨️ Obrolan tim'),el('p',{class:'sub'},'Percakapan otomatis antar karyawan AI dari laporan hari ini: laporan ke Manager, minta cek data, pengingat & balasan. Klik pesan untuk membuka laporannya.')),filt),log);show();return c;}
/* ---------- V106: Asisten AI Kantor (chat) ----------
   Pertanyaan dikirim ke Supabase Edge Function "office-chat" yang memegang GEMINI_API_KEY (tidak pernah ada di browser/repo).
   Function hanya membaca laporan karyawan AI (angka agregat, tanpa nama/HP pelanggan) + event yang dikirim halaman ini.
   Bila function belum dipasang, jawaban dibuat dari laporan yang sama tanpa AI (rangkuman otomatis). */
const CHAT_Q=[['Rangkum hasil kerja hari ini','Rangkum hasil kerja semua karyawan AI hari ini: apa yang selesai, temuan utama, dan yang perlu saya putuskan.'],
 ['Toko yang perlu perhatian','Toko mana saja yang perlu perhatian hari ini dan apa tindakan prioritasnya?'],
 ['Keputusan saya hari ini','Apa saja yang perlu saya putuskan atau ACC hari ini, urutkan dari yang paling penting.'],
 ['Event 30 hari & warna','Event apa saja 30 hari ke depan dan warna/stok apa yang perlu disiapkan per toko?']];
function chatContext(D){const ev=(eventReport().body.events||[]).slice(0,20);return {today:opsToday(),events:ev};}
function localAnswer(D,q){const desks=(D.desks||[]).filter(r=>r.desk!=='event'),stores=desks.filter(r=>String(r.desk).startsWith('store-')),main=desks.filter(r=>!String(r.desk).startsWith('store-')&&r.desk!=='ai'),pend=(D.tasks||[]).filter(t=>t.status==='pending'),ev=eventReport().body.events||[];
 const L=[];const wq=String(q).toLowerCase();
 const summary=/rangkum|ringkas|hasil kerja/.test(wq);
 if(!summary&&/event|warna|hari besar|porseni/.test(wq)){L.push('Event 30 hari ke depan ('+ev.length+'):');for(const e of ev.slice(0,12))L.push('• '+e.date+' · '+e.title+' — '+e.stores+' · warna: '+e.warna+' · siapkan stok mulai '+e.siapkan);return L.join('\n');}
 if(!summary&&/toko|perhatian/.test(wq)){const w=stores.filter(r=>r.status==='warn'||r.status==='error').sort((a,b)=>(b.body?.issues||[]).length-(a.body?.issues||[]).length);L.push(w.length+' dari '+stores.length+' toko perlu perhatian:');for(const r of w.slice(0,12))L.push('• '+(r.body?.store||r.title)+' — MTD '+pc(r.body?.ach_mtd)+'; '+((r.body?.issues||[]).join('; ')||r.summary||''));return L.join('\n');}
 if(!summary&&/putus|acc|setuju/.test(wq)){L.push(pend.length?pend.length+' usulan menunggu ACC:':'Tidak ada usulan yang menunggu ACC.');for(const t of pend.slice(0,10))L.push('• '+t.title+(t.value?' · '+rp(t.value):'')+' ('+(DESKS.find(d=>d.id===t.desk)?.name||t.desk)+')');const hot=ev.filter(e=>e.dd<=7);if(hot.length)L.push('','Event ≤7 hari: '+hot.map(e=>e.title).join(', '));return L.join('\n');}
 L.push('Rangkuman hasil kerja ('+opsToday()+'):');for(const r of main)L.push('• '+(DESKS.find(d=>d.id===r.desk)?.name||r.desk)+': '+(r.summary||r.title));
 const w=stores.filter(r=>r.status==='warn').length;L.push('• Admin toko: '+w+' dari '+stores.length+' toko perlu perhatian.');if(pend.length)L.push('• '+pend.length+' usulan menunggu ACC Bapak.');if(ev.length)L.push('• '+ev.length+' event dalam 30 hari ('+ev.filter(e=>e.dd<=7).length+' dalam 7 hari).');
 const ai=desks.find(r=>r.desk==='ai');if(ai)L.push('','Analisa AI pagi: '+((ai.body?.briefing||[]).join(' ')||ai.summary));return L.join('\n');}
async function askAI(D,msgs){const url=String(S.url||'').replace(/\/+$/,'')+'/functions/v1/office-chat';let token='';try{token=masterToken();}catch(e){throw Object.assign(Error(e.message),{auth:true});}
 const r=await fetch(url,{method:'POST',headers:{apikey:S.key,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({messages:msgs.slice(-10),context:chatContext(D)}),signal:AbortSignal.timeout(60000)});
 const j=await r.json().catch(()=>({}));if(!r.ok||!j.ok)throw Object.assign(Error(j.error||('HTTP '+r.status)),{missing:r.status===404||/not found|NOT_FOUND|Requested function/i.test(String(j.error||j.msg||j.message||''))});return j;}
function chatCard(D){const c=el('section',{class:'card of-chat'}),log=el('div',{class:'of-chat-log',role:'log','aria-live':'polite'}),msgs=O.chat||(O.chat=[]);
 const head=el('div',{class:'of-chat-h'},el('div',{},el('h2',{},'💬 Asisten AI Kantor'),el('p',{class:'sub'},'Tanya atau minta rangkuman hasil kerja karyawan AI. Memakai Gemini lewat server (kunci tidak ada di aplikasi); data yang dikirim hanya laporan agregat.')),el('button',{class:'btn sm',type:'button',onclick:()=>{O.chat=[];c.replaceWith(chatCard(D));}},'Percakapan baru'));
 const isM=typeof MASTER!=='undefined'&&MASTER.verified;
 if(!isM){c.append(head,el('p',{class:'note'},'Asisten AI hanya untuk Manager (masuk sebagai Master).'));return c;}
 const paintLog=()=>{log.replaceChildren(...(msgs.length?msgs.map(m=>el('div',{class:'of-msg '+(m.role==='user'?'me':'ai')+(m.local?' local':'')},el('div',{class:'of-bubble'},...String(m.content).split('\n').map((t,i)=>i?[el('br'),t]:[t]).flat()),m.note?el('small',{class:'sub'},m.note):'')):[el('p',{class:'sub'},'Pilih pertanyaan cepat di bawah atau ketik sendiri.')]));log.scrollTop=log.scrollHeight;};
 const input=el('textarea',{rows:2,maxlength:1500,placeholder:'mis. Rangkum temuan Analis Loss minggu ini dan sarankan 3 tindakan'}),send=el('button',{class:'btn pri',type:'button'},'Kirim');
 const ask=async q=>{q=String(q||'').trim();if(!q||O.chatBusy)return;O.chatBusy=true;send.disabled=true;msgs.push({role:'user',content:q});const wait={role:'model',content:'Sedang menyusun jawaban…',local:true};msgs.push(wait);paintLog();
  try{const j=await askAI(D,msgs.filter(m=>m!==wait&&!m.local).map(m=>({role:m.role,content:m.content})));msgs.splice(msgs.indexOf(wait),1,{role:'model',content:j.text,note:'Gemini · '+(j.model||'')});}
  catch(e){msgs.splice(msgs.indexOf(wait),1,{role:'model',content:localAnswer(D,q),local:true,note:e.auth?'Masuk dengan PIN Master untuk memakai AI. Ini rangkuman otomatis dari laporan.':e.missing?'Rangkuman otomatis (tanpa AI) — fungsi office-chat belum dipasang. Lihat panduan V106 untuk mengaktifkan AI.':'AI sedang tidak tersedia ('+e.message+'). Ini rangkuman otomatis dari laporan.'});}
  finally{O.chatBusy=false;send.disabled=false;paintLog();}};
 send.onclick=()=>{const v=input.value;input.value='';ask(v);};input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send.click();}};
 c.append(head,log,el('div',{class:'of-chat-q'},...CHAT_Q.map(([t,q])=>el('button',{class:'btn sm',type:'button',onclick:()=>ask(q)},t))),el('div',{class:'of-chat-in'},input,send));paintLog();return c;}
/* ---------- halaman ---------- */
function paint(p){
 const D=withEvents(O.data||{desks:[],tasks:[],history:[]}),latest=Object.fromEntries((D.desks||[]).map(r=>[r.desk,r]));
 const alerts=(D.desks||[]).filter(r=>r.status==='warn'||r.status==='error').length,storeRows=(D.desks||[]).filter(r=>String(r.desk).startsWith('store-'));
 const metric=(k,v,cls)=>el('div',{class:'of-metric'},el('span',{},k),el('b',{class:cls||null},v));
 p.append(el('div',{class:'of-metrics'},metric('Pekerjaan selesai hari ini',n0(D.today_done||0)),metric('Menunggu persetujuan',n0(D.pending||0),D.pending?'of-tw':''),metric('Meja perlu perhatian',n0(alerts),alerts?'of-tb':'')));
 p.append(sceneEl(D));
 p.append(el('div',{class:'of-duo'},feedCard(D),chatCard(D)));
 const grid=el('div',{class:'of-grid'});
 for(const d of DESKS){
  const r=latest[d.id];
  const head=el('div',{class:'of-head'},icon(d.icon),el('div',{class:'of-name'},el('b',{},d.name),el('span',{},d.role)),d.soon?el('span',{class:'of-pill of-idle'},'Segera'):pill(r?.status,r?.run_at));
  const c=el('div',{class:'of-desk'+(d.soon?' of-soon':'')+(r&&!isToday(r.run_at)&&!d.soon?' of-stale':'')},head);
  if(d.soon)c.append(el('p',{},'Meja ini disiapkan setelah tiga meja utama berjalan stabil.'));
  else if(r){c.append(el('p',{class:'of-sum'},r.summary||r.title),el('div',{class:'of-foot'},el('span',{title:'Dikerjakan '+wita(r.run_at)},(r.period?(d.id==='visit'?'Agenda ':'Data ')+tglData(r.period)+' · ':(isToday(r.run_at)?'':'Terakhir '+wita(r.run_at)+' · '))+d.when),el('button',{class:'btn sm',onclick:()=>d.id==='event'?(window.HOLIDAY104&&HOLIDAY104.openAlarm()):openReport(r.id,r)},d.id==='event'?'Lihat event':'Lihat laporan')));}
  else c.append(el('p',{class:'of-sum'},'Belum pernah bekerja. Jalankan workflow "Kantor Virtual" di GitHub Actions atau tunggu jadwal.'),el('div',{class:'of-foot'},el('span',{},d.when)));
  grid.append(c);
 }
 p.append(grid);
 if(storeRows.length){const sr=[...storeRows].sort((a,b)=>(b.body?.issues||[]).length-(a.body?.issues||[]).length||String(a.body?.store).localeCompare(String(b.body?.store),'id'));
  p.append(card('Admin Toko',storeRows.filter(r=>r.status==='warn').length+' dari '+storeRows.length+' toko perlu perhatian · '+(sr[0].period?'data '+tglData(sr[0].period)+' · ':'')+'dikerjakan '+wita(sr[0].run_at),mkTable([H('TOKO',{s:1}),H('MTD',{r:1}),H('PERLU PERHATIAN'),H('SARAN AI'),H('')],sr.map(r=>[r.body?.store||r.title,pc(r.body?.ach_mtd),(r.body?.issues||[]).join('; ')||'Aman',r.body?.ai?((r.body.ai.tindakan||[]).join('; ')||r.body.ai.analisa||'—'):'—',el('button',{class:'btn sm',onclick:()=>openReport(r.id)},'Laporan')]))));}
 const tasks=D.tasks||[],pending=tasks.filter(t=>t.status==='pending'),done=tasks.filter(t=>t.status!=='pending').slice(0,10);
 const q=card('Antrean persetujuan',pending.length?pending.length+' menunggu · hanya Manager yang dapat menyetujui':'Tidak ada yang menunggu');
 if(!pending.length)q.append(el('p',{class:'sub'},'Usulan dari karyawan AI (mis. TF stok dari DC) akan muncul di sini.'));
 for(const t of pending)q.append(el('div',{class:'of-task'},el('div',{class:'of-tt'},el('b',{},t.title),el('span',{},(DESKS.find(d=>d.id===t.desk)?.name||t.desk)+' · '+wita(t.created_at)+(t.value?' · '+rp(t.value):''))),el('button',{class:'btn sm',onclick:()=>openTask(t)},'Lihat rincian'),actions(t)));
 if(done.length){q.append(el('h3',{class:'of-h3'},'Keputusan terakhir'));for(const t of done)q.append(el('div',{class:'of-task of-done'},el('div',{class:'of-tt'},el('b',{},t.title),el('span',{},statusText(t))),el('button',{class:'btn sm',onclick:()=>openTask(t)},'Rincian')));}
 q.classList.add('of-queue');p.append(q);
 const h=(D.history||[]);
 p.append(card('Riwayat pekerjaan',h.length+' laporan terakhir',mkTable([H('WAKTU'),H('MEJA'),H('STATUS'),H('RINGKASAN',{s:0})],h.slice(0,25).map(r=>({cells:[wita(r.run_at),DESKS.find(d=>d.id===r.desk)?.name||r.desk,({ok:'Selesai',warn:'Perhatian',error:'Gagal',idle:'Menunggu'})[r.status]||r.status,el('a',{href:'#',onclick:e=>{e.preventDefault();openReport(r.id);}},r.title)]})))));
}
async function load(force){
 const p=$('#p-office');if(!p)return;const epoch=++O.epoch;
 p.replaceChildren(el('div',{class:'phead'},el('div',{},el('h1',{},'Kantor Virtual'),el('p',{},'Karyawan AI bekerja terjadwal dan gratis: pagi 07.21 WITA (analis sales, stok, sinkron, loss, komplain, CSL, Google Review dan admin tiap toko), sore 17.07 WITA (Sekretaris Visit). Mereka hanya membaca data dan menyiapkan usulan; keputusan tetap di Manager.')),el('span',{class:'spacer'}),el('button',{class:'btn sm',onclick:()=>load(true)},'Muat ulang')));
 if(S.demo){p.append(el('div',{class:'note'},'Kantor Virtual memakai data Supabase asli; tidak tersedia di mode contoh.'));return;}
 if(!O.data||force){p.append(el('div',{class:'empty'},'Memanggil staf virtual…'));try{O.data=await call('commercial_office_v96',{p_history:60});}catch(e){if(epoch!==O.epoch)return;p.querySelector('.empty')?.remove();p.append(el('div',{class:'note warn'},explain(e)));return;}if(epoch!==O.epoch||S.page!=='office')return;p.querySelector('.empty')?.remove();}
 paint(p);
}
O.show=()=>load(false);O.hide=()=>{clearInterval(O.modeTimer);O.modeTimer=null;O.epoch++;};
const css=`.of-duo{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;margin:14px 0}.of-duo>.card{margin:0}@media(max-width:1000px){.of-duo{grid-template-columns:1fr}}.of-feed{padding:16px}.of-feed-log{height:340px;overflow:auto;display:flex;flex-direction:column;gap:8px;margin-top:12px;padding:10px;border:1px solid var(--ring);border-radius:12px;background:var(--surface-2)}.of-fm{display:grid;grid-template-columns:30px 1fr;gap:8px;padding:8px 10px;border-radius:12px;background:var(--surface);border:1px solid var(--ring);cursor:pointer;animation:offm .35s ease-out}.of-fm:hover{border-color:#6366f1}.of-fm.rem{border-left:4px solid #dc2626}.of-fm.ask{border-left:4px solid #f59e0b}.of-fm.lap{border-left:4px solid #4f46e5}.of-fm.rep{border-left:4px solid #10b981}.of-fm p{margin:2px 0 0;font-size:12.5px;line-height:1.4}.of-av{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;color:#fff;font-style:normal;font-size:11px;font-weight:700}.of-fh{font-size:12px;display:flex;gap:4px;align-items:baseline;flex-wrap:wrap}.of-fh span{color:var(--ink-2)}.of-tag{margin-left:auto;font-style:normal;font-size:10px;padding:0 6px;border-radius:999px;background:var(--surface-2)}.of-typing{font-size:11.5px;color:var(--ink-2);display:flex;align-items:center;gap:3px;padding:2px 6px}.of-typing span{width:6px;height:6px;border-radius:50%;background:#94a3b8;animation:oftp 1s infinite}.of-typing span:nth-child(2){animation-delay:.15s}.of-typing span:nth-child(3){animation-delay:.3s}@keyframes oftp{0%,80%,100%{opacity:.3}40%{opacity:1}}@keyframes offm{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){.of-fm,.of-typing span{animation:none}}
.of-chat{margin:14px 0;padding:16px}.of-duo .of-chat-log{height:250px;max-height:none}.of-chat-h{display:flex;justify-content:space-between;gap:12px;align-items:flex-start}.of-chat-h h2{margin:0;font-size:17px}.of-chat-h p{margin:4px 0 0;font-size:12px}.of-chat-log{max-height:340px;overflow:auto;display:flex;flex-direction:column;gap:8px;margin:12px 0;padding:10px;border:1px solid var(--ring);border-radius:12px;background:var(--surface-2)}.of-msg{display:flex;flex-direction:column;max-width:86%}.of-msg.me{align-self:flex-end;align-items:flex-end}.of-msg .of-bubble{padding:8px 12px;border-radius:14px;font-size:13px;line-height:1.45;background:var(--surface);border:1px solid var(--ring)}.of-msg.me .of-bubble{background:#4f46e5;color:#fff;border-color:#4f46e5}.of-msg.local .of-bubble{border-style:dashed}.of-msg small{font-size:10.5px;margin-top:2px}.of-chat-q{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.of-chat-in{display:flex;gap:8px;align-items:flex-end}.of-chat-in textarea{flex:1;resize:vertical;min-height:44px}
.of3-bubt{font:600 10.5px system-ui,sans-serif;fill:#1f2937}.of3-svg{overflow:visible}.of3-bub rect{filter:drop-shadow(0 1px 2px rgba(0,0,0,.18))}
.of-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:0 0 14px}
.of-metric{background:var(--surface);border:1px solid var(--ring);border-radius:12px;padding:12px 14px;display:flex;flex-direction:column;gap:2px}.of-metric span{font-size:12px;color:var(--ink-2)}.of-metric b{font-size:22px}.of-metric b.of-tw{color:var(--warn,#b7791f)}.of-metric b.of-tb{color:var(--bad,#c0392b)}
.of-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:12px;margin:0 0 16px}
.of-desk{background:var(--surface);border:1px solid var(--ring);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:8px;min-width:0}
.of-desk.of-soon{border-style:dashed;opacity:.75}.of-desk.of-stale{border-color:var(--warn,#d69e2e)}
.of-head{display:flex;align-items:center;gap:10px}.of-ic{width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--accent-soft,rgba(91,91,214,.12));color:var(--accent,#5b5bd6);flex:0 0 34px}.of-ic svg{width:18px;height:18px}
.of-name{display:flex;flex-direction:column;min-width:0;flex:1}.of-name b{font-size:14px}.of-name span{font-size:12px;color:var(--ink-2)}
.of-pill{font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;white-space:nowrap}.of-ok{background:rgba(46,160,67,.14);color:#2f855a}.of-warn{background:rgba(214,158,46,.18);color:#975a16}.of-bad{background:rgba(229,62,62,.14);color:#c53030}.of-idle{background:var(--ring);color:var(--ink-2)}
.of-desk p{margin:0;font-size:13px;line-height:1.5}.of-sum{display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
.of-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;font-size:12px;color:var(--ink-2)}
.of-task{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px 12px;align-items:center;padding:10px 0;border-top:1px solid var(--ring)}.of-task .of-act,.of-task .of-wait{grid-column:1/-1}
.of-tt{display:flex;flex-direction:column;min-width:0}.of-tt b{font-size:13px}.of-tt span{font-size:12px;color:var(--ink-2)}.of-done{opacity:.8}.of-h3{margin:14px 0 0;font-size:13px}
.of-act{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.of-note{flex:1 1 200px;min-width:0}
.of-modal{max-width:min(1000px,96vw)}
.of3-wrap{background:var(--surface);border:1px solid var(--ring);border-radius:16px;padding:8px 8px 10px;margin:0 0 14px;--of3-base:#d9d2c4;--of3-aisle:rgba(120,120,135,.10);--of3-pantry:#efe4d2;--of3-mgrfloor:#e8e4f3;--of3-floor:#f4efe6;--of3-wall1:#ebe7f6;--of3-wall2:#e2ddf1;--of3-win:#cfe6f7;--of3-glass:rgba(150,200,235,.28)}
[data-theme="dark"] .of3-wrap{--of3-floor:#2a2c33;--of3-wall1:#30323b;--of3-wall2:#2b2d35;--of3-win:#3b5568;--of3-glass:rgba(120,170,210,.18);--of3-base:#24262c;--of3-aisle:rgba(255,255,255,.05);--of3-pantry:#33302b;--of3-mgrfloor:#2f3139}
.of3-inner{display:flex;justify-content:center}.of3-svg{display:block;width:100%;height:auto;max-height:min(calc(100vh - 210px),820px)}
.of3-tabs{display:flex;gap:8px;margin:2px 4px 6px;flex-wrap:wrap;align-items:stretch}.of3-tab{flex:0 1 auto}.of3-zoom{display:none;align-self:center}.of3-mood{margin-left:auto;align-self:center;max-width:190px}.of3-modetxt{align-self:center;font-size:12px;font-weight:600;color:var(--ink-2);margin-left:auto}.of3-modetxt+.of3-mood{margin-left:0}@media(max-width:760px){.of3-tab{flex:1 1 0;min-width:0}.of3-tab span{display:none}.of3-zoom{display:inline-flex}.of3-wrap.zoom .of3-inner{overflow-x:auto;justify-content:flex-start}.of3-wrap.zoom .of3-svg{min-width:880px;max-height:none}}.of3-tab{display:flex;flex-direction:column;align-items:flex-start;gap:1px;padding:7px 12px;border-radius:10px;border:1px solid var(--ring);background:transparent;color:var(--ink);cursor:pointer;font:inherit;text-align:left}.of3-tab b{font-size:13px}.of3-tab span{font-size:11px;color:var(--ink-2)}.of3-tab.on{border-color:var(--accent,#5b5bd6);background:var(--accent-soft,rgba(91,91,214,.10))}
.of3-scrbig{font:700 22px var(--font,system-ui)}.of3-scrt{font:600 6px var(--font,system-ui);fill:#94a3b8}.of3-role{font:600 9px var(--font,system-ui);fill:#fff}.of3-door{font:700 8px var(--font,system-ui);fill:#334155}.of3-stand .of3-talk{animation:of3nod 2.6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}.of3-aibt{font:700 8.5px var(--font,system-ui);fill:#fff}.of3-aih{font:700 7.5px var(--font,system-ui);fill:#fff}.of3-ait{font:500 6.6px var(--font,system-ui);fill:#1e293b}
.of3-tag{pointer-events:none}.of3-tagbg{fill:var(--surface);stroke:var(--ring);filter:drop-shadow(0 2px 4px rgba(20,20,40,.10))}.of3-tagt{font:600 11px var(--font,system-ui);fill:var(--ink)}.of3-tagi{font:11px system-ui}
.of3-aiboard{cursor:pointer;outline:none}.of3-aiboard:hover rect:first-child,.of3-aiboard:focus-visible rect:first-child{stroke:var(--accent,#5b5bd6);stroke-width:3}
.of3-winf{stroke:rgba(255,255,255,.6);stroke-width:1}.of3-mull{stroke:rgba(255,255,255,.7);stroke-width:1.2;fill:none}
.of3-grow{transform-box:fill-box;transform-origin:50% 100%;animation:of3grow 2.6s ease-in-out infinite}.of3-growx{transform-box:fill-box;transform-origin:0 50%;animation:of3growx 3s ease-in-out infinite}
.of3-scan{animation:of3scan 2.4s linear infinite}.of3-cursor{animation:of3blink 1s steps(2) infinite}.of3-typing circle{animation:of3blink 1.2s infinite}.of3-typing circle:nth-child(2){animation-delay:.2s}.of3-typing circle:nth-child(3){animation-delay:.4s}
.of3-spin{transform-box:fill-box;transform-origin:center;animation:of3rot 1.4s linear infinite}.of3-pulse2{transform-box:fill-box;transform-origin:center;animation:of3pulse 2s ease-in-out infinite}.of3-draw{stroke-dasharray:80;animation:of3draw 3s ease-in-out infinite}
.of3-idle .of3-scr,.of3-st .of3-scr{opacity:1}.of3-hands{animation:of3type .35s ease-in-out infinite alternate}.of3-work .of3-head,.of3-warn .of3-head{animation:of3nod 3.2s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
.of3-steam path{animation:of3steam 2s ease-in-out infinite}.of3-prayer{animation:of3bow 6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
@keyframes of3grow{0%,100%{transform:scaleY(.55)}50%{transform:scaleY(1)}}@keyframes of3growx{0%,100%{transform:scaleX(.6)}50%{transform:scaleX(1)}}@keyframes of3scan{from{transform:translateY(0)}to{transform:translateY(36px)}}@keyframes of3blink{50%{opacity:0}}@keyframes of3rot{to{transform:rotate(360deg)}}@keyframes of3draw{from{stroke-dashoffset:80}to{stroke-dashoffset:0}}@keyframes of3nod{0%,100%{transform:rotate(0)}50%{transform:rotate(-4deg)}}@keyframes of3steam{0%{opacity:0;transform:translateY(0)}50%{opacity:.9}100%{opacity:0;transform:translateY(-6px)}}@keyframes of3bow{0%,35%,100%{transform:scaleY(1)}50%,70%{transform:scaleY(.72)}}
.of-aibox{background:var(--accent-soft,rgba(91,91,214,.08));border:1px solid var(--ring);border-radius:10px;padding:10px 12px;margin:6px 0 10px}.of-aibox p{margin:4px 0}.of-aibox ul,.of-ai{margin:4px 0 0 18px;padding:0}
.of3-grid{fill:none;stroke:rgba(120,110,90,.10);stroke-width:1}.of3-glassw{stroke:rgba(110,160,200,.55);stroke-width:1.2}
.of3-st{cursor:pointer;outline:none}.of3-st.soon{cursor:default;opacity:.62}.of3-st:not(.soon):hover .of3-card,.of3-st:focus-visible .of3-card,.of3-mgr:hover .of3-card,.of3-mgr:focus-visible .of3-card{stroke:var(--accent,#5b5bd6);stroke-width:2}
.of3-mgr{cursor:pointer;outline:none}
.of3-card{fill:var(--surface);stroke:var(--ring);stroke-width:1;filter:drop-shadow(0 3px 6px rgba(20,20,40,.10))}.of3-stem{stroke:var(--ink-2);stroke-width:1;stroke-dasharray:2 3;opacity:.6}
.of3-t{font:600 12.5px var(--font,system-ui);fill:var(--ink)}.of3-s{font:600 10.5px var(--font,system-ui)}.of3-l{font:400 11.5px var(--font,system-ui);fill:var(--ink-2)}
.of3-z{font:600 11px system-ui;fill:#8b8d98;animation:of3z 2.4s ease-in-out infinite}.of3-bang{font:700 12px system-ui;fill:#fff}
.of3-work .of3-arms{animation:of3type .5s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:center}
.of3-walk .of3-leg{transform-box:fill-box;transform-origin:50% 0;animation:of3step .5s ease-in-out infinite alternate}.of3-walk .of3-leg.r{animation-direction:alternate-reverse}.of3-walk{animation:of3bounce .25s ease-in-out infinite alternate}.of3-courier,.of3-ob{pointer-events:none}
@keyframes of3step{from{transform:rotate(-22deg)}to{transform:rotate(22deg)}}@keyframes of3bounce{to{transform:translateY(-1.5px)}}
.of3-alert{animation:of3bob 1.2s ease-in-out infinite}.of3-screen.on{animation:of3glow 2.2s ease-in-out infinite}.of3-pulse{animation:of3pulse 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:center}
@keyframes of3type{from{transform:translateY(0)}to{transform:translateY(1.6px)}}@keyframes of3bob{50%{transform:translateY(-3px)}}@keyframes of3glow{50%{opacity:.72}}@keyframes of3pulse{50%{transform:scale(1.5);opacity:.55}}@keyframes of3z{0%,100%{opacity:.25;transform:translateY(0)}50%{opacity:1;transform:translateY(-4px)}}
@media(prefers-reduced-motion:reduce){.of3-wrap *{animation:none!important}.of3-courier,.of3-ob{display:none}}
.of3-title{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline;margin:4px 8px 2px}.of3-title b{font-size:14px}.of3-title span{font-size:12px;color:var(--ink-2)}
.of3-legend{display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 8px 0;font-size:12px;color:var(--ink-2)}.of3-legend span{display:inline-flex;align-items:center;gap:6px}.of3-legend i{width:9px;height:9px;border-radius:50%;display:inline-block}.of3-hint{margin-left:auto}.of3-legend .of3-swipe{display:none}@media(max-width:760px){.of3-legend .of3-swipe{display:inline;width:100%}.of3-hint{margin-left:0}}
@media(max-width:620px){.of-task{grid-template-columns:1fr}.of-grid{grid-template-columns:1fr}}
[data-theme="dark"] .of-ok{color:#68d391}[data-theme="dark"] .of-warn{color:#f6e05e}[data-theme="dark"] .of-bad{color:#fc8181}`;
document.head.append(el('style',{id:'office-v96'},css));
})();
