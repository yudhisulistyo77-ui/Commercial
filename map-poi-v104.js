/* V104 · Peta Toko — "Sekitar toko": usaha sablon & konveksi (data Member + OpenStreetMap), kompetitor, dan instansi
   (bank, ekspedisi, kampus/sekolah, kantor pemerintah, pusat belanja) di radius toko.
   Sumber:
   - Member: commercial_member_profiles_v47 (nama usaha & kota; nomor HP tidak ditampilkan). Titik = pusat kota (perkiraan)
     sampai Master menaruh titik tepatnya.
   - OpenStreetMap lewat Overpass API (gratis, tanpa kunci). Kelengkapan data OSM di daerah berbeda-beda.
   - Titik tambahan dari Master (disimpan di app_settings kunci map_poi_v104, hanya di aplikasi ini). */
(function(){'use strict';
const PKEY='map_poi_v104';
const CATS={
 sablon:{t:'Sablon & konveksi',ic:'🎨',c:'#db2777'},
 komp:{t:'Kompetitor (toko pakaian)',ic:'👕',c:'#dc2626'},
 mall:{t:'Pusat belanja / pasar',ic:'🏬',c:'#9333ea'},
 bank:{t:'Bank',ic:'🏦',c:'#2563eb'},
 eksp:{t:'Ekspedisi & pos',ic:'📦',c:'#ea580c'},
 edu:{t:'Kampus & sekolah',ic:'🎓',c:'#0891b2'},
 gov:{t:'Kantor pemerintah',ic:'🏛',c:'#475569'}};
const P=window.MAPPOI104={on:false,store:'',radius:2000,cats:{sablon:true,komp:true,mall:true,bank:true,eksp:true,edu:false,gov:false},members:null,cache:new Map(),last:null};
const MEMBER_RX='(sablon|konveksi|konfeksi|screen ?pri?nt|scr[e]?an|sceen|printing|dtf|garmen|cetak|percetakan|jahit|bordir|tailor|apparel|clothing|merch|advertising|stiker)';
const BIG_COMP=/uniqlo|h\s*&\s*m|zara|matahari|ramayana|3\s*second|erigo|executive|cotton ink|giordano|hammer|levi|planet surf|minimal|eiger|lois|nevada|mr\.?\s*dp|carrefour|transmart|kaos polos|distro|thrift/i;
const COURIER=/jne|j\s*&\s*t|sicepat|ninja|lion ?parcel|anteraja|tiki|wahana|id ?express|spx|shopee ?express|pos ?indonesia|kantor pos|dakota|indah ?cargo|jnt/i;
const SABLON_N=/sablon|konveksi|konfeksi|screen ?print|digital ?print|percetakan|printing|dtf|bordir|jahit|tailor|garmen/i;
/* pusat kota/kabupaten (perkiraan) untuk menaruh usaha Member yang belum punya titik */
const CITY={MAKASSAR:[-5.1477,119.4327],GOWA:[-5.2069,119.4530],PALU:[-0.8986,119.8707],KENDARI:[-3.9985,122.5130],BONE:[-4.5386,120.3279],SAMARINDA:[-0.5022,117.1536],MANADO:[1.4748,124.8421],GORONTALO:[0.5435,123.0568],'POLEWALI MANDAR':[-3.4140,119.3436],MAROS:[-5.0067,119.5733],TAKALAR:[-5.4167,119.4500],WAJO:[-4.1300,120.0270],PALOPO:[-2.9925,120.1969],PANGKEP:[-4.8314,119.5544],MAMUJU:[-2.6800,118.8860],'LUWU TIMUR':[-2.6330,121.0870],'TANA TORAJA':[-3.1000,119.8530],MAJENE:[-3.5410,118.9700],SIDRAP:[-3.9170,119.7950],SINJAI:[-5.1240,120.2530],BANTAENG:[-5.5440,119.9500],BULUKUMBA:[-5.5530,120.1950],LUWU:[-3.3870,120.3650],ENREKANG:[-3.5630,119.7710],'TORAJA UTARA':[-2.9690,119.8980],PINRANG:[-3.7920,119.6470],BARRU:[-4.4170,119.6170],BALIKPAPAN:[-1.2379,116.8529],'LUWU UTARA':[-2.5530,120.3280],JENEPONTO:[-5.6770,119.7330],BITUNG:[1.4450,125.1820],SOPPENG:[-4.3520,119.8860],PASANGKAYU:[-1.1700,119.3700],'PARIGI MOUTONG':[-0.8100,120.1700],TENGGARONG:[-0.4190,116.9870],KOLAKA:[-4.0500,121.6000],MOROWALI:[-2.5500,121.9700],POSO:[-1.3960,120.7520],PAREPARE:[-4.0135,119.6255],'KOLAKA UTARA':[-3.4800,121.0300],TOMOHON:[1.3250,124.8380],'TOLI TOLI':[1.0400,120.8170],SELAYAR:[-6.1200,120.4600],KOTAMOBAGU:[0.7350,124.3150],'LUWUK BANGGAI':[-0.9520,122.7880],BANGGAI:[-0.9520,122.7880],'MINAHASA TENGGARA':[1.0900,124.7200],'MINAHASA UTARA':[1.4200,124.9800],TERNATE:[0.7900,127.3800],'TOJO UNA UNA':[-0.8670,121.5960],AMPANA:[-0.8670,121.5960],BAUBAU:[-5.4700,122.6100],MANOKWARI:[-0.8610,134.0620],'MINAHASA SELATAN':[1.1800,124.5800],MAMASA:[-2.9400,119.3700],'KONAWE SELATAN':[-4.3200,122.3700],MUNA:[-4.8400,122.7200],BUTON:[-5.4900,122.8500],JAYAPURA:[-2.5330,140.7170],BONTANG:[0.1330,117.5000],NUNUKAN:[4.1390,117.6700],'KUTAI TIMUR':[0.5060,117.5500],'MOROWALI UTARA':[-1.9900,121.3400],KONAWE:[-3.8500,122.0300],SOROWAKO:[-2.5300,121.3600],DONGGALA:[-0.6800,119.7400],MINAHASA:[1.3050,124.9130],MALILI:[-2.6330,121.0870],AMBON:[-3.6950,128.1810],SORONG:[-0.8760,131.2550],'KUTAI KARTANEGARA':[-0.4190,116.9870]};
const ALIAS={'PARE PARE':'PAREPARE','BAU BAU':'BAUBAU','PARIGI MAUTONG':'PARIGI MOUTONG',PARIGI:'PARIGI MOUTONG',TARNATE:'TERNATE',KOTAMUBAGU:'KOTAMOBAGU',POLEWALI:'POLEWALI MANDAR',POLMAN:'POLEWALI MANDAR',TORAJA:'TANA TORAJA',RAHA:'MUNA','MUNA BARAT':'MUNA',MASAMBA:'LUWU UTARA',MKS:'MAKASSAR',MAKSSAR:'MAKASSAR',TOPOYO:'MAMUJU'};
const cityKey=c=>{let k=String(c||'').toUpperCase().replace(/^(KAB(UPATEN)?\.?|KOTA)\s+/,'').replace(/\s+/g,' ').trim();return ALIAS[k]||k;};
const nmClean=n=>String(n||'').replace(/^\s*(MK|RT|MB|RS)[\d.]*\s+/i,'').replace(/\s+\d{3,}$/,'').trim();
const nk2=v=>String(v||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/g,'TIGALAPANKAOS').replace(/[^A-Z0-9,]/g,'');
const km=(a,b)=>{const R=6371,t=x=>x*Math.PI/180,dl=t(b[0]-a[0]),dn=t(b[1]-a[1]),h=Math.sin(dl/2)**2+Math.cos(t(a[0]))*Math.cos(t(b[0]))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
const fmtD=d=>d<1?Math.round(d*1000)+' m':d.toLocaleString('id-ID',{maximumFractionDigits:1})+' km';
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const isMaster=()=>typeof MASTER!=='undefined'&&MASTER.verified;
function manual(){try{const v=JSON.parse(S.settings?.[PKEY]||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
async function saveManual(list){const value=JSON.stringify(list);await DB.write('app_settings',[{key:PKEY,value}],'key');S.settings[PKEY]=value;}

/* ---------- data Member usaha sablon/konveksi ---------- */
async function loadMembers(){if(P.members)return P.members;if(P.mLoading)return P.mLoading;
 P.mLoading=(async()=>{let rows=[];
  /* lewat RPC direktori Member yang sudah dipakai menu Member (mengikuti hak akses toko; nomor HP tidak diambil) */
  const KW=['sablon','konveksi','konfeksi','print','dtf','bordir','apparel','clothing','percetakan','jahit','garmen','screen','merch','advertising'],seen=new Map();
  try{if(S.key&&!S.demo){await Promise.all(KW.map(async kw=>{for(let off=0;off<1200;off+=200){const j=await DB.rpc('commercial_member_directory_v51',{p_query:kw,p_limit:200,p_offset:off});const rs=(j&&j.rows)||[];
     for(const x of rs)if(!seen.has(x.key)&&new RegExp(MEMBER_RX,'i').test(x.name||''))seen.set(x.key,{customer_key:x.key,name:x.name,city:x.city,stores:x.stores||''});if(rs.length<200)break;}}));}}catch(e){P.mErr='Data Member belum terbaca: '+e.message;}
  rows=[...seen.values()];
  const pins=Object.fromEntries(manual().filter(x=>x.member).map(x=>[x.member,x]));
  P.members=rows.map(r=>{const ck=cityKey(r.city),pin=pins[r.customer_key];return {id:r.customer_key,name:nmClean(r.name),city:r.city||'',stores:String(r.stores||'').toUpperCase(),ck,ll:pin?[pin.lat,pin.lng]:(CITY[ck]||null),exact:!!pin};});
  return P.members;})().finally(()=>P.mLoading=null);return P.mLoading;}

/* ---------- OpenStreetMap (Overpass) · V105 ----------
   Penyebab V104 lambat/kosong: satu query besar dengan batas 400 hasil — di kota besar hasil terpotong sehingga kategori
   seperti bank/instansi bisa kosong, dan query nama (regex) membuat server lambat/timeout.
   V105: (1) data siap pakai poi-cache-v105.json yang dibangun otomatis tiap minggu oleh GitHub Actions (radius 10 km
   untuk semua toko) → tampil seketika; (2) bila belum ada/lebih lama, query langsung dipecah per kelompok, dijalankan
   paralel di beberapa server Overpass, tanpa batas 400, dan hasil tampil bertahap. */
const OVERPASS=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
const GROUPS=[
 {id:'instansi',t:'Bank, ekspedisi & kantor',f:a=>`nwr${a}["amenity"~"^(bank|post_office|townhall)$"];nwr${a}["office"~"^(government|courier|logistics)$"];nwr${a}["shop"="courier"];`},
 {id:'toko',t:'Toko pakaian & pusat belanja',f:a=>`nwr${a}["shop"~"^(clothes|fashion|boutique|department_store|mall)$"];nwr${a}["amenity"="marketplace"];`},
 {id:'sablon',t:'Sablon, percetakan & penjahit',f:a=>`nwr${a}["shop"~"^(tailor|copyshop|printing|sewing)$"];nwr${a}["craft"~"^(tailor|printer|dressmaker|sewing|screen_printer)$"];`},
 {id:'edu',t:'Kampus & sekolah',f:a=>`nwr${a}["amenity"~"^(university|college|school)$"];`},
 {id:'nama',t:'Nama usaha (sablon/konveksi/ekspedisi)',f:a=>`nwr${a}[~"^(shop|craft|office|amenity)$"~"."]["name"~"sablon|konveksi|konfeksi|screen print|digital print|percetakan|bordir|JNE|J&T|SiCepat|Ninja Xpress|Lion Parcel|AnterAja|TIKI|Wahana|ID Express|SPX",i];`}];
function classify(t){const n=t.name||t.brand||'',sh=t.shop||'',am=t.amenity||'',of=t.office||'',cr=t.craft||'';
 if(SABLON_N.test(n)||/^(tailor|copyshop|printing|sewing)$/.test(sh)||cr)return 'sablon';
 if(COURIER.test(n)||sh==='courier'||/^(courier|logistics)$/.test(of)||am==='post_office')return 'eksp';
 if(am==='bank')return 'bank';
 if(/^(university|college|school)$/.test(am))return 'edu';
 if(of==='government'||am==='townhall')return 'gov';
 if(sh==='mall'||sh==='department_store'||am==='marketplace')return 'mall';
 if(/^(clothes|fashion|boutique)$/.test(sh))return 'komp';
 return null;}
const mkItem=(id,cat,name,ll,addr)=>({id,cat,name:name||(CATS[cat].t+' (tanpa nama)'),ll,big:cat==='komp'&&BIG_COMP.test(name||''),addr:addr||'',src:'OSM'});
function fromElements(els){const out=[];for(const e of els||[]){const t=e.tags||{},cat=classify(t);if(!cat)continue;const p=(e.type==='node'||e.lat!=null)?[e.lat,e.lon]:e.center?[e.center.lat,e.center.lon]:null;if(!p)continue;
  out.push(mkItem(e.type[0]+e.id,cat,t.name||t.brand||t.operator,p,[t['addr:street'],t['addr:housenumber']].filter(Boolean).join(' ')));}return out;}
const LS='poi105:';
function cacheGet(k){if(P.cache.has(k))return P.cache.get(k);try{const v=JSON.parse(localStorage.getItem(LS+k)||'null');if(v&&Date.now()-v.t<7*864e5){P.cache.set(k,v.d);return v.d;}}catch(e){}return null;}
function cacheSet(k,d){P.cache.set(k,d);try{localStorage.setItem(LS+k,JSON.stringify({t:Date.now(),d}));}catch(e){try{for(const x of Object.keys(localStorage))if(x.startsWith(LS)||x.startsWith('poi104:'))localStorage.removeItem(x);}catch(_){}}}
/* data siap pakai dari GitHub Actions */
async function shared(){if(P.sharedP)return P.sharedP;P.sharedP=fetch('poi-cache-v105.json?d='+new Date().toISOString().slice(0,10),{cache:'no-cache'}).then(r=>r.ok?r.json():null).catch(()=>null);return P.sharedP;}
function sharedFor(sh,key,ll,r){const x=sh&&sh.stores&&sh.stores[key];if(!x||!x.ll||km(x.ll,ll)>0.05||r>(sh.radius||0))return null;
 return {items:(x.items||[]).map(a=>mkItem(a[0],a[1],a[2],[a[3],a[4]],a[5]||'')),date:sh.generated};}
/* V109: semua server Overpass ditanya bersamaan (maks 25 dtk); yang pertama menjawab dipakai */
async function overpass(query,start){const acs=[];const tasks=OVERPASS.map(u=>{const ac=new AbortController();acs.push(ac);const to=setTimeout(()=>ac.abort(),25000);
  return fetch(u,{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(query)}).then(r=>r.ok?r.json():Promise.reject(Error('server '+r.status))).then(j=>{if(j.remark&&/runtime error|timed out/i.test(j.remark)&&!(j.elements||[]).length)throw Error('server sibuk');return j.elements||[];}).finally(()=>clearTimeout(to));});
 try{const r=await Promise.any(tasks);acs.forEach(a=>a.abort());return r;}catch(e){throw Error('server OpenStreetMap tidak merespons');}}
/* cadangan bila Overpass gagal: pencarian Nominatim dalam kotak sekitar toko (antre 1 permintaan/detik) */
const NOMI_Q={instansi:['bank','kantor pos','kantor pemerintah','JNE','J&T','SiCepat'],toko:['toko pakaian','butik','mall','pasar'],sablon:['sablon','konveksi','percetakan','penjahit'],edu:['sekolah','universitas'],nama:[]};
let nomiChain=Promise.resolve();
function nomiOne(q,ll,dl,dn){const job=nomiChain.then(async()=>{const ac=new AbortController(),to=setTimeout(()=>ac.abort(),15000);
  try{const r=await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=50&bounded=1&countrycodes=id&q=${encodeURIComponent(q)}&viewbox=${(ll[1]-dn).toFixed(5)},${(ll[0]+dl).toFixed(5)},${(ll[1]+dn).toFixed(5)},${(ll[0]-dl).toFixed(5)}`,{signal:ac.signal});if(!r.ok)throw Error('server '+r.status);return await r.json();}
  finally{clearTimeout(to);await new Promise(x=>setTimeout(x,1100));}});nomiChain=job.catch(()=>{});return job;}
async function nomiGroup(id,ll,dl,dn){const qs=NOMI_Q[id]||[];if(!qs.length)return [];let ok=0;const els=[];
 for(const q of qs){try{for(const x of await nomiOne(q,ll,dl,dn)||[])els.push({type:x.osm_type||'node',id:x.osm_id,lat:+x.lat,lon:+x.lon,tags:{[x.category||x.class]:x.type,name:x.name||String(x.display_name||'').split(',')[0]}});ok++;}catch(e){}}
 if(!ok)throw Error('Nominatim juga gagal');return els;}
/* query langsung, bertahap per kelompok; onPart dipanggil tiap kelompok selesai */
async function osmLive(ll,r,onPart,skipEdu){const k=ll.map(v=>v.toFixed(4)).join(',')+'@'+r,c=cacheGet(k);if(c){onPart(c,GROUPS.length,GROUPS.length,[]);return c;}
 /* kotak batas (lebih cepat dari 'around'); jarak disaring ulang saat ditampilkan */
 const dl=r/111320,dn=r/(111320*Math.max(0.2,Math.cos(ll[0]*Math.PI/180))),a=`(${(ll[0]-dl).toFixed(5)},${(ll[1]-dn).toFixed(5)},${(ll[0]+dl).toFixed(5)},${(ll[1]+dn).toFixed(5)})`,seen=new Map(),errs=[];let done=0;
 await Promise.all(GROUPS.map(async(g,i)=>{try{let els;try{els=await overpass(`[out:json][timeout:25];(${g.f(a)});out center tags qt;`,i);}catch(e0){els=await nomiGroup(g.id,ll,dl,dn);}for(const it of fromElements(els))if(!seen.has(it.id))seen.set(it.id,it);}catch(e){if(g.id!=='nama')errs.push(g.t+': '+e.message);}
  done++;onPart([...seen.values()],done,GROUPS.length,errs);}));
 const out=[...seen.values()];if(!errs.length)cacheSet(k,out);return out;}
async function osm(ll,r,key,onPart){const sh=await shared(),hit=sharedFor(sh,key,ll,r);P.sharedHit=!!hit;if(hit){const items=hit.items.filter(x=>km(ll,x.ll)*1000<=r*1.02);onPart&&onPart(items,1,1,[],hit.date);return items;}
 return osmLive(ll,r,onPart||(()=>{}));}
P.refreshLive=()=>{P.forceLive=true;run();};
P.sharedData=()=>shared();P.overpass=q=>overpass(q,0);

/* ---------- gambar & panel ---------- */
const icon=(c,big,exact=true)=>L.divIcon({className:'poi-pin',iconSize:[24,24],iconAnchor:[12,12],html:`<div class="poi-i${big?' big':''}${exact?'':' approx'}" style="--c:${CATS[c].c}">${CATS[c].ic}</div>`});
function storeOf(){const M=window.MAP103,list=M.list||[];return list.find(s=>s.key===P.store)||list[0]||null;}
async function run(){const M=window.MAP103,s=storeOf(),box=P.el;if(!M.map||!s||!box)return;P.store=s.key;const ll=(M.edit?.pending?.[s.key])||s.ll,r=P.radius,tok=P.tok=(P.tok||0)+1;
 if(!P.layer)P.layer=L.layerGroup().addTo(M.map);P.layer.clearLayers();
 P.layer.addLayer(L.circle(ll,{radius:r,color:'#4f46e5',weight:1.5,dashArray:'6 6',fillOpacity:0.04,interactive:false}));
 M.map.fitBounds(L.latLng(ll).toBounds(r*2.2),{animate:true});
 P.last=null;P.prog={done:0,total:1,errs:[],date:null};paint({loading:true});
 if(!P.members&&!P.mLoading)loadMembers().then(()=>{if(P.on&&P.store===s.key&&P.tok===tok)build(s,ll,r,P.osmItems||[]);}).catch(()=>{});
 const live=P.forceLive;P.forceLive=false;P.osmItems=[];
 const onPart=(items,done,total,errs,date)=>{if(P.tok!==tok)return;P.osmItems=items;P.prog={done,total,errs,date:date||null};build(s,ll,r,items);};
 try{if(live){const k=ll.map(v=>v.toFixed(4)).join(',')+'@'+r;P.cache.delete(k);try{localStorage.removeItem(LS+k);}catch(e){}await osmLive(ll,r,onPart);}else await osm(ll,r,s.key,onPart);}
 catch(e){if(P.tok===tok){P.prog={done:1,total:1,errs:[e.message]};build(s,ll,r,[]);}}}
function build(s,ll,r,osmItems){const M=window.MAP103;if(!M.map||!P.layer)return;const mem=P.members||[],items=[];
 for(const x of osmItems){const d=km(ll,x.ll);if(d*1000<=r*1.02)items.push({...x,d});}
 for(const x of manual())if(!x.member&&CATS[x.cat]){const d=km(ll,[x.lat,x.lng]);if(d*1000<=r)items.push({id:'m'+x.id,cat:x.cat,name:x.name,ll:[x.lat,x.lng],d,src:'Master',manual:x,big:x.cat==='komp'&&BIG_COMP.test(x.name)});}
 /* member: yang punya titik tepat dihitung bila dalam radius; sisanya ditampilkan per kota toko (perkiraan) */
 const sc=cityKey(s.city.replace(/\s*\(.*\)/,'')),near=[];
 for(const m of mem){if(m.exact){const d=km(ll,m.ll);if(d*1000<=r)items.push({id:'mb'+m.id,cat:'sablon',name:m.name,ll:m.ll,d,src:'Member',member:m});}else if(m.ck===sc||(m.ll&&km(ll,m.ll)<=25)||nk2(m.stores).includes(nk2(s.name)))near.push(m);}
 items.sort((a,b)=>a.d-b.d);const sk=nk2(s.name);near.sort((a,b)=>(nk2(b.stores).includes(sk)-nk2(a.stores).includes(sk))||((b.ck===sc)-(a.ck===sc))||a.name.localeCompare(b.name));
 P.last={s,ll,items,near,err:P.prog.errs.length&&P.prog.done>=P.prog.total&&!osmItems.length?P.prog.errs.join(' · '):''};
 /* gambar ulang lapisan titik (lingkaran radius dipertahankan) */
 P.layer.eachLayer(l=>{if(!(l instanceof L.Circle))P.layer.removeLayer(l);});
 const shown=items.filter(it=>P.cats[it.cat]),many=shown.length>250,rend=many?(P.canvas||(P.canvas=L.canvas({padding:0.3}))):null;
 for(const it of shown){const tip=`${CATS[it.cat].ic} ${esc(it.name)}<br><small>${CATS[it.cat].t} · ${fmtD(it.d)} dari ${esc(s.name)} · sumber ${it.src}</small>`;
  const mk=many&&!it.big?L.circleMarker(it.ll,{renderer:rend,radius:5,color:'#fff',weight:1,fillColor:CATS[it.cat].c,fillOpacity:.95}):L.marker(it.ll,{icon:icon(it.cat,it.big),title:it.name,zIndexOffset:-100});
  mk.bindTooltip(tip,{className:'mp-tip',direction:'top'}).addTo(P.layer);}
 if(P.cats.sablon&&near.length){const byCity=new Map();for(const m of near){if(!m.ll||km(ll,m.ll)>80)continue;const k=m.ck;if(!byCity.has(k))byCity.set(k,{ll:m.ll,n:0});byCity.get(k).n++;}
  for(const [k,v] of byCity)L.marker(v.ll,{icon:L.divIcon({className:'poi-pin',iconSize:[44,44],iconAnchor:[22,22],html:`<div class="poi-bub" style="--c:${CATS.sablon.c}"><b>${v.n}</b><small>member</small></div>`}),zIndexOffset:-300}).bindTooltip(`🎨 ${v.n} usaha sablon/konveksi Member di ${esc(k)}<br><small>titik pusat kota (perkiraan) — buka daftar di panel untuk menaruh titik tepatnya</small>`,{className:'mp-tip',direction:'top'}).addTo(P.layer);}
 paint();}
function paint(o={}){const box=P.el;if(!box)return;const M=window.MAP103,list=M.list||[],s=storeOf();
 const stSel=el('select',{'aria-label':'Toko'},...list.map(x=>el('option',{value:x.key,selected:x.key===P.store?'':null},x.name)));stSel.onchange=()=>{P.store=stSel.value;run();};
 const rSel=el('select',{'aria-label':'Radius'},...[500,1000,2000,3000,5000,10000].map(v=>el('option',{value:v,selected:v===P.radius?'':null},'Radius '+(v<1000?v+' m':v/1000+' km'))));rSel.onchange=()=>{P.radius=+rSel.value;run();};
 const head=el('div',{class:'poi-h'},el('div',{class:'rowline',style:'justify-content:space-between'},el('b',{},'🏪 Sekitar toko'),el('button',{class:'btn sm',type:'button',onclick:close},'Tutup')),el('div',{class:'poi-sel'},stSel,rSel),
  el('div',{class:'poi-cats'},...Object.entries(CATS).map(([k,c])=>{const i=el('input',{type:'checkbox'});i.checked=!!P.cats[k];i.onchange=()=>{P.cats[k]=i.checked;run();};
   const n=P.last&&!o.loading?(k==='sablon'?P.last.items.filter(x=>x.cat===k).length+P.last.near.length:P.last.items.filter(x=>x.cat===k).length):'';return el('label',{class:'poi-cat',style:`--c:${c.c}`},i,c.ic+' '+c.t+(n!==''?' · '+n:''));})));
 if(o.loading){box.replaceChildren(head,el('p',{class:'sub'},'Memuat data sekitar '+(s?s.name:'')+'…'));return;}
 const pg=P.prog||{done:1,total:1,errs:[]},status=pg.done<pg.total?el('p',{class:'sub poi-note poi-prog'},'Memuat bertahap… '+pg.done+'/'+pg.total+' kelompok data selesai'):pg.date?el('p',{class:'sub poi-note'},'Data OpenStreetMap per '+String(pg.date).slice(0,10)+' (diperbarui otomatis tiap minggu). ',el('a',{href:'#',onclick:e=>{e.preventDefault();P.refreshLive();}},'Muat ulang langsung')):el('p',{class:'sub poi-note'},'Data OpenStreetMap langsung. ',el('a',{href:'#',onclick:e=>{e.preventDefault();P.refreshLive();}},'Muat ulang'));
 const L0=P.last;if(!L0){box.replaceChildren(head);return;}
 const body=el('div',{class:'poi-list'});
 body.append(status);if(L0.err)body.append(el('p',{class:'note warn'},'Data OpenStreetMap belum bisa dimuat ('+L0.err+'). Data Member & titik Master tetap tampil. ',el('a',{href:'#',onclick:e=>{e.preventDefault();P.refreshLive();}},'Coba lagi')));else if(pg.errs&&pg.errs.length&&pg.done>=pg.total)body.append(el('p',{class:'note warn'},'Sebagian data belum termuat ('+pg.errs.join(' · ')+'). ',el('a',{href:'#',onclick:e=>{e.preventDefault();P.refreshLive();}},'Coba lagi')));
 if(P.mLoading)body.append(el('p',{class:'sub poi-note'},'Memuat data Member sablon/konveksi…'));if(P.mErr)body.append(el('p',{class:'note warn'},P.mErr));
 const shown=L0.items.filter(x=>P.cats[x.cat]);
 if(P.cats.komp){const big=shown.filter(x=>x.big);if(big.length)body.append(el('div',{class:'poi-gh'},'Kompetitor utama terdekat'),...big.slice(0,5).map(row));}
 for(const [k,c] of Object.entries(CATS)){if(!P.cats[k])continue;const arr=shown.filter(x=>x.cat===k);
  if(k==='sablon'&&L0.near.length){body.append(el('div',{class:'poi-gh'},`${c.ic} Member sablon/konveksi di ${L0.s.city.replace(/\s*\(.*\)/,'')} & sekitar (${L0.near.length})`),el('p',{class:'sub poi-note'},'Alamat Member belum tersedia dari Moka → titik di peta = pusat kota. '+(isMaster()?'Klik 📍 untuk menaruh titik tepat usaha tersebut.':'Master dapat menaruh titik tepatnya.')),
    ...L0.near.slice(0,P.moreNear?400:12).map(m=>el('div',{class:'poi-r'},el('span',{class:'poi-dot',style:'background:'+c.c}),el('div',{},el('b',{},m.name),el('small',{},(m.city||'kota belum diisi')+' · Member'+(m.stores?' · belanja di '+m.stores.toLowerCase().replace(/(^|[\s,])\S/g,c=>c.toUpperCase()):''))),isMaster()?el('button',{class:'btn sm',type:'button',title:'Taruh titik usaha ini di peta',onclick:()=>pinMember(m)},'📍'):'')),
    L0.near.length>12&&!P.moreNear?el('button',{class:'btn sm',type:'button',onclick:()=>{P.moreNear=true;paint();}},'Tampilkan semua '+L0.near.length):'');}
  if(!arr.length){if(k!=='sablon'||!L0.near.length)body.append(el('div',{class:'poi-gh muted'},`${c.ic} ${c.t} · `+((P.prog&&P.prog.done<P.prog.total)?'memuat…':'tidak ada data dalam radius')));continue;}
  body.append(el('div',{class:'poi-gh'},`${c.ic} ${c.t} · ${arr.length}`),...arr.slice(0,40).map(row));}
 box.replaceChildren(head,body,el('div',{class:'rowline poi-foot'},isMaster()?el('button',{class:'btn sm',type:'button',onclick:addPoint},'➕ Tambah titik'):'',el('button',{class:'btn sm',type:'button',onclick:summary},'Ringkasan semua toko')),
  el('p',{class:'sub poi-note'},'Sumber: OpenStreetMap (komunitas — bisa belum lengkap di beberapa daerah), data Member, dan titik yang ditambahkan Master. Jarak = garis lurus dari toko.'));}
function row(it){const c=CATS[it.cat];return el('button',{type:'button',class:'poi-r',onclick:()=>{const M=window.MAP103;M.map.flyTo(it.ll,18,{duration:0.8});}},el('span',{class:'poi-dot',style:'background:'+c.c}),
 el('div',{},el('b',{},it.name+(it.big?' ★':'')),el('small',{},fmtD(it.d)+(it.addr?' · '+it.addr:'')+' · '+it.src)),
 it.manual&&isMaster()?el('span',{class:'poi-x',title:'Hapus titik ini',onclick:e=>{e.stopPropagation();delPoint(it.manual);}},'✕'):'');}
function close(){P.on=false;P.el?.parentElement?.classList.remove('poi-open');if(P.layer){P.layer.clearLayers();}if(P.el){P.el.hidden=true;P.el.replaceChildren();}}
function open(key){const M=window.MAP103;if(!M.map){toast('Peta belum siap.');return;}P.on=true;if(key)P.store=key;if(!P.el)return;P.el.hidden=false;P.el.parentElement?.classList.add('poi-open');run();P.el.scrollIntoView({block:'nearest',behavior:'smooth'});}
/* ---------- titik Master ---------- */
function pickOnMap(msg,cb){const M=window.MAP103;toast(msg);const box=M.map.getContainer();box.style.cursor='crosshair';const done=()=>{box.style.cursor='';M.map.off('click',f);document.removeEventListener('keydown',k);};const k=e=>{if(e.key==='Escape')done();};const f=e=>{done();cb([+e.latlng.lat.toFixed(6),+e.latlng.lng.toFixed(6)]);};document.addEventListener('keydown',k);M.map.on('click',f);}
async function pinMember(m){pickOnMap('Klik lokasi usaha '+m.name+' di peta (pakai mode Satelit agar tepat). Esc untuk batal.',async ll=>{if(!confirm('Simpan titik '+m.name+' di '+ll.join(', ')+'?'))return;
 try{const list=manual().filter(x=>x.member!==m.id);list.push({id:Date.now(),member:m.id,cat:'sablon',name:m.name,lat:ll[0],lng:ll[1]});await saveManual(list);P.members=null;toast('Titik '+m.name+' disimpan.');run();}catch(e){toast('Gagal menyimpan: '+e.message);}});}
function addPoint(){const {box,modal}=opsModal('Tambah titik di sekitar toko');const cat=el('select',{},...Object.entries(CATS).map(([k,c])=>el('option',{value:k},c.ic+' '+c.t))),nm=el('input',{type:'text',placeholder:'Nama tempat, mis. Uniqlo Mall Panakkukang / BRI Unit Daya'}),co=el('input',{type:'text',placeholder:'lat, lng — mis. -5.1270, 119.5030 (atau klik di peta)'}),err=el('p',{class:'note warn',hidden:''});
 box.append(el('p',{class:'sub'},'Titik hanya tersimpan di aplikasi ini. Koordinat bisa disalin dari Google Maps (klik kanan pada lokasi → klik angka koordinat).'),el('label',{class:'fld'},'Kategori',cat),el('label',{class:'fld'},'Nama',nm),el('label',{class:'fld'},'Koordinat',co),
  el('button',{class:'btn sm',type:'button',onclick:()=>{modal.hidden=true;pickOnMap('Klik lokasi tempat di peta. Esc untuk batal.',ll=>{co.value=ll.join(', ');modal.hidden=false;});}},'📍 Pilih di peta'),err,
  el('div',{class:'rowline',style:'justify-content:flex-end;margin-top:10px'},el('button',{class:'btn pri',type:'button',onclick:async()=>{const m=co.value.replace(',','|').match(/(-?\d+(?:\.\d+)?)\s*\|\s*(-?\d+(?:\.\d+)?)/)||co.value.match(/(-?\d+(?:\.\d+)?)[\s;]+(-?\d+(?:\.\d+)?)/);
   if(!nm.value.trim()){err.hidden=false;err.textContent='Nama wajib diisi.';return;}if(!m||Math.abs(+m[1])>12||+m[2]<94||+m[2]>142){err.hidden=false;err.textContent='Koordinat tidak valid. Contoh: -5.1270, 119.5030';return;}
   try{const list=manual();list.push({id:Date.now(),cat:cat.value,name:nm.value.trim(),lat:+m[1],lng:+m[2]});await saveManual(list);modal.remove();toast('Titik ditambahkan.');run();}catch(e){err.hidden=false;err.textContent=e.message;}}},'Simpan')));}
async function delPoint(x){if(!confirm('Hapus titik '+x.name+'?'))return;try{await saveManual(manual().filter(y=>y.id!==x.id));toast('Titik dihapus.');run();}catch(e){toast('Gagal: '+e.message);}}
/* ---------- ringkasan semua toko (dimuat satu per satu agar tidak membebani server peta) ---------- */
async function summary(){const M=window.MAP103,list=M.list||[];const {box}=opsModal('Ringkasan sekitar toko · radius '+(P.radius<1000?P.radius+' m':P.radius/1000+' km'));
 const tb=el('tbody');box.append(el('p',{class:'sub'},'Jumlah tempat dalam radius tiap toko. Sablon/konveksi = OpenStreetMap + Member yang sudah bertitik; angka dalam kurung = Member di kota yang sama (titik perkiraan).'),
  el('div',{class:'tw'},el('table',{class:'poi-sum'},el('thead',{},el('tr',{},el('th',{},'Toko'),...Object.values(CATS).map(c=>el('th',{},c.ic+' '+c.t)))),tb)));
 const mem=await loadMembers().catch(()=>[]);
 for(const s of list){if(!box.isConnected)return;const tr=el('tr',{},el('td',{},s.name),...Object.keys(CATS).map(()=>el('td',{class:'num'},'…')));tb.append(tr);
  let os=[];try{os=(await osm(s.ll,P.radius,s.key)).filter(x=>km(s.ll,x.ll)*1000<=P.radius*1.02);}catch(e){tr.cells[1].textContent='gagal';continue;}
  const sc=cityKey(s.city.replace(/\s*\(.*\)/,''));Object.keys(CATS).forEach((k,i)=>{let n=os.filter(x=>x.cat===k).length+manual().filter(x=>!x.member&&x.cat===k&&km(s.ll,[x.lat,x.lng])*1000<=P.radius).length;let extra='';
   if(k==='sablon'){n+=mem.filter(m=>m.exact&&km(s.ll,m.ll)*1000<=P.radius).length;extra=' ('+mem.filter(m=>!m.exact&&m.ck===sc).length+')';}tr.cells[i+1].textContent=n+extra;});
  if(!P.sharedHit)await new Promise(r=>setTimeout(r,900));}}
P.open=open;P.close=close;
P.attach=(M)=>{P.layer=null;const host=M.poiSide;if(!host)return;host.classList.add('mp-poi');P.el=host;if(P.on){host.hidden=false;host.parentElement?.classList.add('poi-open');run();}};
P.detach=()=>{P.layer=null;P.el=null;};
document.head.append(el('style',{id:'map-poi-v104'},`.mp-poi[hidden]{display:none}.mp-poi{border:1px solid var(--ring);border-radius:14px;background:var(--surface);padding:10px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-height:0;overflow:hidden}.mp-side.poi-open>.mp-list{display:none}
.poi-h{display:flex;flex-direction:column;gap:6px}.poi-sel{display:grid;grid-template-columns:1fr 112px;gap:6px}.poi-sel select{min-width:0}
.poi-cats{display:flex;flex-wrap:wrap;gap:4px}.poi-cat{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;padding:2px 8px 2px 4px;border-radius:999px;border:1px solid color-mix(in srgb,var(--c) 40%,transparent);cursor:pointer}.poi-cat input{margin:0;accent-color:var(--c)}
.poi-list{overflow:auto;min-height:0;flex:1 1 auto;display:flex;flex-direction:column;gap:2px}.poi-gh{font-size:11px;font-weight:700;letter-spacing:.03em;margin:8px 0 2px;color:var(--ink-2)}.poi-gh.muted{font-weight:500;opacity:.7;margin:4px 0}
.poi-r{display:grid;grid-template-columns:10px 1fr auto;gap:8px;align-items:center;text-align:left;background:none;border:0;border-radius:8px;padding:5px 6px;cursor:pointer;color:inherit;font:inherit}.poi-r:hover{background:var(--surface-2)}.poi-r b{font-size:12.5px;display:block}.poi-r small{font-size:11px;color:var(--ink-2)}
.poi-dot{width:10px;height:10px;border-radius:50%}.poi-x{color:#dc2626;font-weight:700;padding:0 4px}.poi-note{font-size:11px;margin:2px 0}.poi-foot{gap:6px}
.poi-i{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-size:13px;background:#fff;border:2px solid var(--c);box-shadow:0 1px 4px rgba(0,0,0,.25)}.poi-i.big{width:28px;height:28px;margin:-2px;border-width:3px}
.poi-bub{width:44px;height:44px;border-radius:50%;background:color-mix(in srgb,var(--c) 22%,#fff);border:2px dashed var(--c);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;color:#831843}.poi-bub b{font-size:14px}.poi-bub small{font-size:8px}
.poi-sum{font-size:12px}.poi-sum td.num{text-align:center}`));
})();
