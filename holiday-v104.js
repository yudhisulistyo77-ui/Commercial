/* V104 · Hari besar di area toko + estimasi warna yang dibutuhkan (tampil di menu Peta Toko).
   Sumber tanggal:
   - Libur nasional & cuti bersama: SKB 3 Menteri 2026 dan 2027 (2027 ditandatangani 15 Sep 2026).
     Tanggal hari besar Islam mengikuti SKB; Kementerian Agama dapat menggeser lewat sidang isbat.
   - Hari jadi daerah: Perda/peringatan resmi masing-masing daerah (berulang tiap tahun).
   Estimasi warna = gabungan (1) kebiasaan warna busana untuk acara tersebut dan (2) data penjualan toko di area itu
   pada bulan yang sama tahun lalu dibandingkan rata-rata setahun (naik/turun pangsa per warna). */
(function(){'use strict';
const H=window.HOLIDAY104={store:'',days:120,cache:new Map()};
/* region per toko */
const AREA=[
 [/BTP|TAMALATE|MAKASSAR/,['MAKASSAR','SULSEL'],'mus'],[/GOWA/,['GOWA','MAKASSAR','SULSEL'],'mus'],[/BONE/,['BONE','SULSEL'],'mus'],
 [/PALOPO/,['PALOPO','LUWU','SULSEL'],'mix'],[/TORAJA/,['TORUT','TATOR','SULSEL'],'kr'],[/POLMAN|POLEWALI/,['POLMAN','SULBAR'],'mus'],
 [/PALU/,['PALU','SULTENG'],'mus'],[/KENDARI/,['KENDARI','SULTRA'],'mus'],[/MANADO/,['MANADO','SULUT'],'kr'],[/SAMARINDA/,['SAMARINDA','KALTIM'],'mus']];
function areaOf(name){const n=String(name||'').toUpperCase();const a=AREA.find(([rx])=>rx.test(n));return a?{tags:a[1],rel:a[2]}:{tags:[],rel:'mus'};}
/* warna (nama sama dengan kosakata warna item) */
const W={MERAH:'#d32f2f',PUTIH:'#f7f7f5',HITAM:'#161616',HIJAU:'#2e7d32','HIJAU BOTOL':'#1b4d2e',ARMY:'#4b5320',SAGE:'#9caf88',CREAM:'#efe3c8',MOCCA:'#8b6a4f',COKLAT:'#6d4c41',NAVY:'#1f2a44',MAROON:'#7b1e2b',KUNING:'#f2c230',GOLD:'#c9a227',UNGU:'#6a3d9a','BIRU':'#1e63c4',PINK:'#e88aa8',ABU:'#8b9099','BIRU MUDA':'#7fb3e0',ORANGE:'#ef7d22'};
/* daftar acara. scope: 'all' = semua toko; atau tag area. w = warna (urut prioritas), why = alasan singkat, lead = hari persiapan stok */
const NAT=[
 // 2026 (SKB 2026)
 ['2026-12-24','Cuti bersama Natal','natal'],['2026-12-25','Hari Raya Natal','natal'],
 // 2027 (SKB 2027)
 ['2027-01-01','Tahun Baru 2027','newyear'],['2027-01-05','Isra Mikraj 1448 H','islam'],['2027-02-05','Cuti bersama Imlek','imlek'],['2027-02-06','Tahun Baru Imlek 2578','imlek'],
 ['2027-02-08','Awal Ramadan 1448 H (perkiraan, menunggu isbat)','ramadan'],['2027-03-08','Hari Suci Nyepi','nyepi'],['2027-03-10','Idulfitri 1448 H','lebaran'],['2027-03-11','Idulfitri 1448 H (hari ke-2)','lebaran2'],
 ['2027-03-26','Wafat Yesus Kristus (Jumat Agung)','jumatagung'],['2027-03-28','Paskah','paskah'],['2027-05-01','Hari Buruh','buruh'],['2027-05-06','Kenaikan Yesus Kristus','kenaikan'],
 ['2027-05-17','Iduladha 1448 H','adha'],['2027-05-20','Waisak 2571 BE','waisak'],['2027-06-01','Hari Lahir Pancasila','pancasila'],['2027-06-06','Tahun Baru Islam 1449 H','muharram'],
 ['2027-08-15','Maulid Nabi Muhammad SAW','maulid'],['2027-08-17','HUT ke-82 Kemerdekaan RI','ri'],['2027-12-24','Cuti bersama Natal','natal'],['2027-12-25','Hari Raya Natal','natal'],['2027-12-26','Isra Mikraj 1449 H','islam']];
/* berulang tiap tahun (MM-DD) */
const YEARLY=[
 ['01-09','HUT Provinsi Kalimantan Timur',['KALTIM'],'hutdaerah'],['01-21','Hari Jadi Kota Samarinda',['SAMARINDA'],'hutdaerah'],
 ['01-23','Hari Jadi Luwu & Hari Perlawanan Rakyat Luwu',['LUWU','PALOPO'],'hutluwu'],['04-06','Hari Jadi Bone',['BONE'],'hutbone'],
 ['04-13','HUT Provinsi Sulawesi Tengah',['SULTENG'],'hutdaerah'],['04-21','Hari Kartini',['*'],'kartini'],['04-27','HUT Provinsi Sulawesi Tenggara',['SULTRA'],'hutdaerah'],
 ['05-09','HUT Kota Kendari',['KENDARI'],'hutdaerah'],['07-02','HUT Kota Palopo',['PALOPO'],'hutdaerah'],['07-14','HUT Kota Manado',['MANADO'],'hutdaerah'],
 ['07-13','Tahun ajaran baru sekolah (perkiraan pertengahan Juli)',['*'],'sekolah'],['08-31','HUT Kabupaten Tana Toraja',['TATOR'],'hutdaerah'],
 ['09-22','HUT Provinsi Sulawesi Barat',['SULBAR'],'hutdaerah'],['09-23','HUT Provinsi Sulawesi Utara',['SULUT'],'hutdaerah'],['09-27','HUT Kota Palu',['PALU'],'hutdaerah'],
 ['10-19','Hari Jadi Sulawesi Selatan',['SULSEL'],'hutdaerah'],['10-22','Hari Santri Nasional',['*'],'santri'],['10-28','Hari Sumpah Pemuda',['*'],'pemuda'],
 ['11-09','Hari Jadi Kota Makassar',['MAKASSAR'],'hutdaerah'],['11-17','Hari Jadi Gowa',['GOWA'],'hutdaerah'],['11-25','Hari Guru Nasional',['*'],'guru'],
 ['11-26','HUT Kabupaten Toraja Utara',['TORUT'],'hutdaerah'],['12-01','Musim wisata & Lovely December Toraja',['TORUT','TATOR'],'toraja'],['12-22','Hari Ibu',['*'],'ibu'],
 ['12-29','Hari Jadi Polewali Mandar',['POLMAN'],'hutdaerah']];
/* aturan warna per jenis acara; rel = relevansi per mayoritas warga (mus/kr/mix) */
const RULE={
 natal:{w:['MERAH','PUTIH','HIJAU BOTOL','HITAM'],why:'Ibadah & kumpul keluarga Natal; merah-hijau-putih tema Natal, hitam untuk ibadah malam.',lead:30,rel:{kr:3,mix:2,mus:1}},
 newyear:{w:['HITAM','PUTIH','NAVY'],why:'Malam tahun baru & liburan: warna netral dan gelap paling banyak dicari.',lead:21,rel:{kr:2,mix:2,mus:2}},
 islam:{w:['PUTIH','HIJAU','HITAM'],why:'Pengajian & acara masjid: busana putih dan warna kalem.',lead:14,rel:{mus:2,mix:2,kr:1}},
 imlek:{w:['MERAH','GOLD','KUNING'],why:'Merah & emas = warna keberuntungan Imlek; relevan di toko kota dengan komunitas Tionghoa.',lead:21,rel:{mus:1,mix:1,kr:1},tags:['MAKASSAR','MANADO','SAMARINDA']},
 ramadan:{w:['PUTIH','HITAM','NAVY','ARMY','SAGE'],why:'Awal Ramadan: tarawih & buka bersama — putih, hitam, dan warna kalem naik.',lead:21,rel:{mus:3,mix:2,kr:1}},
 lebaran:{w:['PUTIH','CREAM','SAGE','MOCCA','NAVY','HIJAU'],why:'Puncak penjualan: baju lebaran & seragam keluarga; warna pastel/earth tone dan putih. Siapkan stok 3–4 minggu sebelum.',lead:35,rel:{mus:3,mix:3,kr:2}},
 lebaran2:{w:['PUTIH','CREAM','SAGE'],why:'Silaturahmi hari ke-2; stok lebaran masih bergerak.',lead:0,rel:{mus:2,mix:2,kr:1}},
 nyepi:{w:['PUTIH'],why:'Relevansi kecil di area toko (komunitas Hindu kecil).',lead:7,rel:{mus:1,mix:1,kr:1}},
 jumatagung:{w:['HITAM','PUTIH','UNGU'],why:'Ibadah Jumat Agung: hitam/gelap dan putih.',lead:14,rel:{kr:3,mix:2,mus:1}},
 paskah:{w:['PUTIH','UNGU','KUNING'],why:'Paskah: putih dominan, ungu & kuning cerah untuk acara gereja/keluarga.',lead:21,rel:{kr:3,mix:2,mus:1}},
 buruh:{w:['MERAH','HITAM'],why:'Aksi & acara serikat pekerja biasanya kaos merah/hitam seragam.',lead:10,rel:{mus:1,mix:1,kr:1}},
 kenaikan:{w:['PUTIH'],why:'Ibadah Kenaikan.',lead:7,rel:{kr:2,mix:1,mus:1}},
 adha:{w:['PUTIH','HIJAU','HITAM'],why:'Salat Id & kurban; putih dan warna gelap praktis.',lead:14,rel:{mus:2,mix:2,kr:1}},
 waisak:{w:['KUNING','PUTIH'],why:'Relevansi kecil di area toko.',lead:7,rel:{mus:1,mix:1,kr:1}},
 pancasila:{w:['MERAH','PUTIH'],why:'Upacara instansi & sekolah.',lead:10,rel:{mus:1,mix:1,kr:1}},
 muharram:{w:['PUTIH','HIJAU'],why:'Pawai obor & pengajian tahun baru Islam.',lead:10,rel:{mus:2,mix:1,kr:1}},
 maulid:{w:['PUTIH','HIJAU','KUNING'],why:'Peringatan Maulid (di Sulsel/Sulbar ramai, mis. Maudu Lompoa & Maulid Mandar): putih-hijau, kuning cerah.',lead:14,rel:{mus:2,mix:2,kr:1}},
 ri:{w:['MERAH','PUTIH','HITAM'],why:'Lomba, gerak jalan & seragam komunitas sepanjang Agustus: merah-putih paling laku; hitam untuk sablon tim.',lead:30,rel:{mus:3,mix:3,kr:3}},
 hutdaerah:{w:['PUTIH','HITAM'],why:'Jalan sehat, lomba & kaos panitia HUT daerah: biasanya kaos putih/hitam disablon logo HUT (warna logo tiap tahun berbeda — cek tema pemda).',lead:21,rel:{mus:2,mix:2,kr:2}},
 hutbone:{w:['PUTIH','MERAH','HITAM'],why:'Rangkaian Hari Jadi Bone cukup panjang (ziarah, Mattompang, pesta rakyat) — kaos panitia & komunitas.',lead:21,rel:{mus:2,mix:2,kr:2}},
 hutluwu:{w:['PUTIH','MERAH','HITAM'],why:'Pekan budaya Tana Luwu beberapa hari menjelang 23 Januari.',lead:14,rel:{mus:2,mix:2,kr:2}},
 kartini:{w:['PINK','PUTIH'],why:'Acara sekolah & kantor (umumnya kebaya, kaos untuk panitia).',lead:7,rel:{mus:1,mix:1,kr:1}},
 sekolah:{w:['PUTIH','HITAM','NAVY'],why:'Tahun ajaran baru & masa orientasi: kaos putih/hitam polos untuk MPLS/ospek & olahraga.',lead:21,rel:{mus:2,mix:2,kr:2}},
 santri:{w:['PUTIH','HIJAU','HITAM'],why:'Apel & kegiatan pesantren: putih dan hijau.',lead:14,rel:{mus:2,mix:1,kr:1}},
 pemuda:{w:['MERAH','PUTIH','HITAM'],why:'Upacara & kegiatan organisasi pemuda/kampus.',lead:10,rel:{mus:1,mix:1,kr:1}},
 guru:{w:['PUTIH','NAVY'],why:'Acara sekolah & PGRI.',lead:7,rel:{mus:1,mix:1,kr:1}},
 toraja:{w:['HITAM','MERAH','PUTIH'],why:'Desember ramai wisata & pulang kampung; hitam juga dipakai di upacara adat (Rambu Solo\').',lead:21,rel:{mus:2,mix:2,kr:3}},
 ibu:{w:['PINK','MAROON','PUTIH'],why:'Hadiah & acara keluarga.',lead:7,rel:{mus:1,mix:1,kr:1}}};
const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
function todayW(){const d=new Date(Date.now()+8*3600e3);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));}
const asD=s=>new Date(s+'T00:00:00Z'),days=(a,b)=>Math.round((b-a)/864e5);
const LBL=['Min','Sen','Sel','Rab','Kam','Jum','Sab'],MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const fmt=d=>LBL[d.getUTCDay()]+', '+d.getUTCDate()+' '+MON[d.getUTCMonth()]+' '+d.getUTCFullYear();
function events(from,n){const to=new Date(from.getTime()+n*864e5),out=[];
 for(const [d,t,k] of NAT){const x=asD(d);if(x>=from&&x<=to)out.push({date:x,title:t,kind:k,tags:RULE[k].tags||['*'],nat:true});}
 for(let y=from.getUTCFullYear();y<=to.getUTCFullYear();y++)for(const [md,t,tg,k] of YEARLY){const x=asD(y+'-'+md);if(x>=from&&x<=to)out.push({date:x,title:t,kind:k,tags:tg,nat:false});}
 /* gabungkan acara yang berurutan & sejenis (mis. cuti bersama + hari H) */
 out.sort((a,b)=>a.date-b.date);const merged=[];for(const e of out){const p=merged[merged.length-1];if(p&&RULE[p.kind]===RULE[e.kind]&&days(p.end||p.date,e.date)<=1&&p.tags.join()===e.tags.join()){p.end=e.date;p.title=p.title.includes(e.title)?p.title:(e.kind===p.kind&&/Cuti bersama/.test(p.title)?e.title+' (+ cuti bersama)':p.title);continue;}merged.push({...e});} return merged;}
function storesFor(e,list){return list.filter(s=>{const a=areaOf(s.name);return e.tags.includes('*')||e.tags.some(t=>a.tags.includes(t));});}
function relevance(e,stores){const r=RULE[e.kind];if(!stores.length)return 0;return Math.max(...stores.map(s=>r.rel[areaOf(s.name).rel]||1));}
const REL_T=['','Rendah','Sedang','Tinggi'];
/* data penjualan: pangsa warna bulan acara tahun lalu vs setahun penuh tahun lalu */
async function colorData(e,stores){if(typeof productRollup!=='function'||typeof colorRowsFromProducts!=='function')return null;
 const ids=stores.map(s=>s.store_id).filter(Boolean);if(!ids.length)return null;const y=e.date.getUTCFullYear()-1,m=e.date.getUTCMonth()+1,m1=e.date.getUTCDate()<=10&&m>1?m-1:m;
 const key=ids.join(',')+'|'+y+'|'+m1+'-'+m;if(H.cache.has(key))return H.cache.get(key);
 const pr=(async()=>{const [win,base]=await Promise.all([productRollup('product',y,m1,m,{stores:ids,limit:300}),productRollup('product',y,1,12,{stores:ids,limit:300})]);
  const cw=colorRowsFromProducts(win),cb=colorRowsFromProducts(base),tw=cw.reduce((a,r)=>a+r.qty,0),tb=cb.reduce((a,r)=>a+r.qty,0);if(!tw||!tb)return {rows:[],y,m1,m};
  const bmap=new Map(cb.map(r=>[r.k,r.qty/tb]));
  return {y,m1,m,rows:cw.map(r=>({k:r.k,qty:r.qty,share:r.qty/tw,lift:bmap.get(r.k)?(r.qty/tw)/bmap.get(r.k):null})).sort((a,b)=>b.qty-a.qty).slice(0,8)};})().catch(err=>({err:err.message}));
 H.cache.set(key,pr);return pr;}
function hex(name){try{if(typeof colorHex==='function'){const h=colorHex(name);if(h)return h;}}catch(e){}const k=String(name).toUpperCase();return W[k]||W[Object.keys(W).find(x=>k.includes(x))]||'#bbb';}
const sw=(name,extra)=>el('span',{class:'hd-sw'},el('i',{style:'background:'+hex(name)}),name.charAt(0)+name.slice(1).toLowerCase(),extra||'');
function card(e,list){const st=storesFor(e,list),rel=relevance(e,st),r=RULE[e.kind],t0=todayW(),dd=days(t0,e.date),prep=new Date(e.date.getTime()-r.lead*864e5),prepLate=r.lead&&days(t0,prep)<0;
 const data=el('div',{class:'hd-data'},el('small',{class:'sub'},'Memuat data penjualan tahun lalu…'));
 const c=el('div',{class:'hd-card rel'+rel},
  el('div',{class:'hd-date'},el('b',{},String(e.date.getUTCDate())),el('span',{},MON[e.date.getUTCMonth()]+' '+String(e.date.getUTCFullYear()).slice(2)),el('small',{},dd===0?'hari ini':dd>0?dd+' hari lagi':'')),
  el('div',{class:'hd-body'},
   el('div',{class:'hd-t'},el('b',{},e.title),el('span',{class:'hd-rel'},'Relevansi '+REL_T[rel]),e.nat?el('span',{class:'hd-tag'},'Libur nasional / cuti bersama'):'' ),
   el('small',{class:'sub'},fmt(e.date)+(e.end?' – '+fmt(e.end):'')+' · '+(e.tags.includes('*')?'semua toko':st.map(s=>s.name).join(', ')||'—')),
   r.lead?el('small',{class:'hd-prep'+(prepLate?' late':'')},'Siapkan stok mulai '+fmt(prep)+(prepLate?' (sudah lewat — prioritaskan kirim)':'')):'',
   el('div',{class:'hd-cols'},el('div',{},el('div',{class:'hd-h'},'Warna yang dibutuhkan (kebiasaan acara)'),el('div',{class:'hd-sws'},...r.w.map(x=>sw(x))),el('small',{class:'sub'},r.why)),data)));
 colorData(e,st).then(d=>{if(!d){data.replaceChildren(el('small',{class:'sub'},'Data penjualan per warna belum tersedia untuk toko ini.'));return;}if(d.err){data.replaceChildren(el('small',{class:'sub'},'Data penjualan belum terbaca: '+d.err));return;}
  if(!d.rows.length){data.replaceChildren(el('div',{class:'hd-h'},'Data penjualan '+MON[d.m1-1]+(d.m1!==d.m?'–'+MON[d.m-1]:'')+' '+d.y),el('small',{class:'sub'},'Belum ada penjualan tercatat pada periode itu.'));return;}
  data.replaceChildren(el('div',{class:'hd-h'},'Terlaris di area ini · '+MON[d.m1-1]+(d.m1!==d.m?'–'+MON[d.m-1]:'')+' '+d.y),el('div',{class:'hd-sws'},...d.rows.slice(0,6).map(x=>sw(x.k,el('em',{class:x.lift>=1.15?'up':x.lift&&x.lift<=0.87?'down':''},' '+Math.round(x.share*100)+'%'+(x.lift?(x.lift>=1.15?' ▲':x.lift<=0.87?' ▼':''):''))))),
   el('small',{class:'sub'},'% = pangsa qty warna pada periode itu. ▲/▼ = lebih tinggi/rendah dari rata-rata setahun → indikasi kebutuhan khusus acara.'));});
 return c;}
function render(host,list){const sel=el('select',{'aria-label':'Toko'},el('option',{value:''},'Semua toko'),...list.map(s=>el('option',{value:s.key,selected:s.key===H.store?'':null},s.name))),rng=el('select',{'aria-label':'Rentang'},...[[60,'60 hari ke depan'],[120,'4 bulan ke depan'],[365,'12 bulan ke depan']].map(([v,t])=>el('option',{value:v,selected:v===H.days?'':null},t)));
 const minRel=el('select',{'aria-label':'Relevansi'},...[[1,'Semua relevansi'],[2,'Sedang & tinggi'],[3,'Tinggi saja']].map(([v,t])=>el('option',{value:v,selected:v===(H.minRel||1)?'':null},t)));
 sel.onchange=()=>{H.store=sel.value;render(host,list);};rng.onchange=()=>{H.days=+rng.value;render(host,list);};minRel.onchange=()=>{H.minRel=+minRel.value;render(host,list);};
 const scope=H.store?list.filter(s=>s.key===H.store):list,ev=events(todayW(),H.days).filter(e=>storesFor(e,scope).length).filter(e=>relevance(e,storesFor(e,scope))>=(H.minRel||1));
 const bodyEl=el('div',{class:'hd-list'});let shown=0;for(const e of ev){if(shown>=(H.more?200:12))break;bodyEl.append(card(e,scope));shown++;}
 host.replaceChildren(el('div',{class:'hd-head'},el('div',{},el('h2',{},'📅 Hari besar di area toko & estimasi warna'),el('p',{class:'sub'},'Daftar bergerak otomatis mengikuti tanggal hari ini (WITA). Libur nasional sesuai SKB 3 Menteri 2026 & 2027; hari jadi daerah berulang tiap tahun. Tanggal hari besar Islam dapat bergeser sesuai sidang isbat Kemenag.')),
   el('div',{class:'hd-f'},sel,rng,minRel)),ev.length?bodyEl:el('p',{class:'sub'},'Tidak ada hari besar pada rentang ini.'),ev.length>shown?el('button',{class:'btn sm',type:'button',onclick:()=>{H.more=true;render(host,list);}},'Tampilkan semua '+ev.length):'');}
H.mount=(page,list)=>{if(!page)return;let host=page.querySelector('#hd-v104');if(!host){host=el('section',{id:'hd-v104',class:'card hd-v104'});const note=page.querySelector('.mp-note');(note?note.after(host):page.append(host));}render(host,list);};
H.events=events;
document.head.append(el('style',{id:'holiday-v104'},`.hd-v104{margin-top:14px;padding:16px}.hd-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px}.hd-head h2{margin:0;font-size:17px}.hd-head p{margin:4px 0 0;font-size:12px;max-width:760px}
.hd-f{display:flex;gap:6px;flex-wrap:wrap}.hd-list{display:grid;gap:8px}
.hd-card{display:grid;grid-template-columns:64px 1fr;gap:12px;border:1px solid var(--ring);border-radius:14px;padding:10px 12px;background:var(--surface)}.hd-card.rel3{border-left:4px solid #dc2626}.hd-card.rel2{border-left:4px solid #f59e0b}.hd-card.rel1{border-left:4px solid var(--ring)}
.hd-date{display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:12px;background:var(--surface-2);padding:6px 4px;text-align:center}.hd-date b{font-size:22px;line-height:1}.hd-date span{font-size:11px;font-weight:600}.hd-date small{font-size:10px;color:var(--ink-2);margin-top:2px}
.hd-t{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.hd-t b{font-size:14px}.hd-rel,.hd-tag{font-size:10.5px;border-radius:999px;padding:1px 8px;background:var(--surface-2)}.rel3 .hd-rel{background:#fee2e2;color:#991b1b}.rel2 .hd-rel{background:#fef3c7;color:#92400e}
.hd-prep{display:block;font-size:11.5px;color:#0f766e;margin-top:2px}.hd-prep.late{color:#b45309}
.hd-cols{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px}.hd-h{font-size:11px;font-weight:700;color:var(--ink-2);margin-bottom:4px}.hd-sws{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:3px}
.hd-sw{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;border:1px solid var(--ring);border-radius:999px;padding:2px 8px 2px 3px;background:var(--surface)}.hd-sw i{width:14px;height:14px;border-radius:50%;border:1px solid rgba(0,0,0,.25)}.hd-sw em{font-style:normal;color:var(--ink-2)}.hd-sw em.up{color:#15803d;font-weight:700}.hd-sw em.down{color:#b91c1c}
.hd-data small,.hd-cols small{font-size:11px}
@media(max-width:760px){.hd-cols{grid-template-columns:1fr}.hd-card{grid-template-columns:52px 1fr}}`));
})();
