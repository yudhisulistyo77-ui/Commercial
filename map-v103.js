/* V103/V104 · Peta Toko — peta semua cabang (V104: menggantikan menu PDCA; geser penanda, jarak antar toko, bandara → toko, Street View dirapatkan ke jalan).
   Peta: Leaflet + basemap CARTO (gratis, tanpa API key). Alamat & link Google Maps dari daftar Google Review.
   Titik koordinat awal adalah perkiraan; Master dapat menyesuaikan (tempel "lat, lng" dari Google Maps),
   disimpan di app_settings kunci store_map_v103. */
(function(){'use strict';
if(window.MAP103)return;
const KEY='store_map_v103',HQ=[-5.1477,119.4327];
const BASE={
 'TIGALAPANKAOS BTP':[-5.1270,119.5030],'MAMU BTP':[-5.1232,119.5118],'MAMU TAMALATE':[-5.1700,119.4352],'MAMU GOWA':[-5.2036,119.4511],
 'TIGALAPANKAOS PALU':[-0.8930,119.8601],'TIGALAPANKAOS POLMAN':[-3.4041,119.2012],'TIGALAPANKAOS BONE':[-4.5385,120.3271],
 'MAMU KENDARI':[-3.9921,122.5170],'TIGALAPANKAOS MANADO':[1.4915,124.8410],'TIGALAPANKAOS SAMARINDA':[-0.5041,117.1471],
 'MAMU PALOPO':[-3.0001,120.1952],'TIGALAPANKAOS TORAJA':[-2.9613512,119.914573]};
const EXACT=new Set(['TIGALAPANKAOS TORAJA']);
/* jalur distribusi bawaan dari DC Makassar (dapat diubah Master di "Atur titik & jalur") */
const RKEY='store_routes_v103',DC=[-5.1270,119.5030];
const ROUTE_BASE={'TIGALAPANKAOS PALU':['darat'],'TIGALAPANKAOS POLMAN':['darat'],'TIGALAPANKAOS BONE':['darat'],'MAMU PALOPO':['darat'],'TIGALAPANKAOS TORAJA':['darat'],
 'MAMU KENDARI':['darat','laut'],'TIGALAPANKAOS MANADO':['laut','udara'],'TIGALAPANKAOS SAMARINDA':['laut','udara'],'MAMU GOWA':['darat'],'MAMU TAMALATE':['darat'],'MAMU BTP':['darat'],'TIGALAPANKAOS BTP':['darat']};
const MODES={darat:{t:'Darat',c:'#16a34a',dash:'',icon:'🚚',kmh:45,note:'truk / mobil box'},laut:{t:'Laut',c:'#0284c7',dash:'10 8',icon:'🚢',kmh:22,note:'kapal / ferry'},udara:{t:'Udara',c:'#9333ea',dash:'2 7',icon:'✈',kmh:500,note:'kargo udara'}};
/* titik pelabuhan/bandara yang dilalui supaya garis laut & udara masuk akal */
const PORT={MKS:[-5.1135,119.4085],BAJOE:[-4.5683,120.3786],KOLAKA:[-4.0447,121.5829],BITUNG:[1.4404,125.1925],BPN:[-1.2667,116.8105],UPG:[-5.0617,119.5540],MDC:[1.5493,124.9258],SRI:[-0.3734,117.2560]};
const LEGS={'MAMU KENDARI':{laut:[DC,PORT.BAJOE,PORT.KOLAKA]},'TIGALAPANKAOS MANADO':{laut:[DC,PORT.MKS,PORT.BITUNG],udara:[DC,PORT.UPG,PORT.MDC]},'TIGALAPANKAOS SAMARINDA':{laut:[DC,PORT.MKS,PORT.BPN],udara:[DC,PORT.UPG,PORT.SRI]}};
const M=window.MAP103={map:null,layer:null,markers:new Map(),edit:{on:false,pending:{}},f:{brand:'',spv:'',q:'',modes:{darat:true,laut:true,udara:true}}};
const norm=s=>String(s||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/,'TIGALAPANKAOS').replace(/\s+/g,' ').trim();
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/* V104: brand ketiga (mis. BAJUTA CLOTHING) tidak lagi dianggap TIGALAPANKAOS */
const brandOf=n=>/MAMU/i.test(n)?'MAMU':/GRAFIKA/i.test(n)?'GRAFIKA':/TIGALAPAN/i.test(n)?'TIGALAPAN':'OTHER';
const brandLbl=s=>s.brand==='MAMU'?'MAMU':s.brand==='TIGALAPAN'?'TIGALAPANKAOS':String(s.name||'').toUpperCase();
const BRAND_C={MAMU:'#e07a3f',TIGALAPAN:'#5b5bd6',GRAFIKA:'#c9720f',OTHER:'#0e9f6e'};
/* V122: daftar SPV dari tabel people, supaya SPV baru ikut tampil */
const spvs=()=>{const p=(S.people||[]).filter(x=>x.role==='SPV'&&x.is_active!==false).map(x=>[String(x.name).toUpperCase(),x.label||x.name]);return p.length?p:[['ILHAM','SPV Ilham'],['ZULTAN','SPV Zultan']];};
const spvName=k=>spvs().find(x=>x[0]===k)?.[1]||k;
function overrides(){try{return JSON.parse(S.settings?.[KEY]||'{}')||{};}catch{return {};}}
M.km=(a,b)=>km(a,b);function km(a,b){const R=6371,t=x=>x*Math.PI/180,dl=t(b[0]-a[0]),dn=t(b[1]-a[1]),h=Math.sin(dl/2)**2+Math.cos(t(a[0]))*Math.cos(t(b[0]))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
function cityOf(n){return norm(n).replace(/^(MAMU|TIGALAPANKAOS)\s+/,'').replace('BTP','MAKASSAR (BTP)').replace('TAMALATE','MAKASSAR (TAMALATE)');}
const nk=n=>String(n||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/,'TIGALAPANKAOS').replace(/[^A-Z0-9]/g,'');
const BASEK=Object.fromEntries(Object.entries(BASE).map(([k,v])=>[nk(k),v])),EXACTK=new Set([...EXACT].map(nk));
/* V105: toko tambahan langsung dari Peta Toko (hanya peta), link Street View khusus, dan titik dari alamat */
const XKEY='map_extra_stores_v105',SVKEY='store_sv_v105';
function extras(){try{const v=JSON.parse(S.settings?.[XKEY]||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
function svLinks(){try{return JSON.parse(S.settings?.[SVKEY]||'{}')||{};}catch{return {};}}
/* koordinat dari link Google Maps versi panjang (…/@-5.12,119.50,17z atau …!3d-5.12!4d119.50 atau ?q=-5.12,119.50) */
function llFromUrl(u){const t=decodeURIComponent(String(u||''));let m=t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||t.match(/[?&](?:q|query|ll|destination|viewpoint|cbll)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/)||t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
 if(!m)return null;const a=+m[1],b=+m[2];return Math.abs(a)<=12&&b>=94&&b<=142?[a,b]:null;}
const GEO_LS='geo105:';function geoGet(k,addr){try{const v=JSON.parse(localStorage.getItem(GEO_LS+k)||'null');return v&&v.a===addr?v:null;}catch{return null;}}
function geoSet(k,addr,ll,src){try{localStorage.setItem(GEO_LS+k,JSON.stringify({a:addr,ll,src,t:Date.now()}));}catch(e){}}
function cityFromAddr(a){const m=String(a||'').match(/\b(?:Kota|Kabupaten|Kab\.?)\s+([A-Za-z .'-]+?)(?:,|\s+\d{5}|$)/i);return m?m[1].trim().toUpperCase():'';}
/* titik dari alamat (OpenStreetMap Nominatim, cadangan Photon). Hasil = perkiraan; Master tetap bisa geser/simpan titik tepat. */
function addrVariants(a){const clean=String(a).replace(/\b[23456789CFGHJMPQRVWX]{4,}\+[23456789CFGHJMPQRVWX]{2,}\b/g,'').replace(/\s+/g,' ').trim(),parts=clean.split(',').map(x=>x.trim()).filter(Boolean),out=[clean];
 for(let i=1;i<parts.length-1;i++)out.push(parts.slice(i).join(', '));return [...new Set(out)].slice(0,4);}
async function geocode(addr){for(const q of addrVariants(addr)){
  try{const j=await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=id&accept-language=id&q='+encodeURIComponent(q)).then(r=>r.ok?r.json():[]);if(j&&j[0])return {ll:[+(+j[0].lat).toFixed(6),+(+j[0].lon).toFixed(6)],src:'OSM Nominatim',q};}catch(e){}
  await new Promise(r=>setTimeout(r,1100));
  try{const j=await fetch('https://photon.komoot.io/api/?limit=1&lat=-3&lon=120&q='+encodeURIComponent(q)).then(r=>r.ok?r.json():null);const f=j&&j.features&&j.features[0];if(f&&f.properties&&f.properties.countrycode==='ID')return {ll:[+f.geometry.coordinates[1].toFixed(6),+f.geometry.coordinates[0].toFixed(6)],src:'Photon',q};}catch(e){}}
 return null;}
async function runGeo(){if(M.geoBusy||!M.pendingGeo||!M.pendingGeo.length)return;M.geoBusy=true;let hit=0;
 try{for(const g of M.pendingGeo.slice(0,8)){const r=await geocode(g.addr);if(r){geoSet(g.k,g.addr,r.ll,r.src);hit++;}else geoSet(g.k,g.addr,null,'tidak ditemukan');await new Promise(r=>setTimeout(r,1100));}}finally{M.geoBusy=false;}
 if(hit&&M.map&&document.getElementById('p-peta')?.isConnected){toast(hit+' toko ditaruh di peta dari alamatnya (titik perkiraan — geser bila perlu).');M.keepView=true;await show();M.keepView=false;}}
function stores(){
 /* sumber alamat sama dengan menu Google Review (bawaan + perubahan di aplikasi) + toko tambahan dari Peta Toko */
 const rv=typeof reviewAllStores==='function'?reviewAllStores().filter(s=>s.active!==false):(typeof REVIEW_MAP_DEFAULTS!=='undefined'?REVIEW_MAP_DEFAULTS:[]);
 const src=[...rv];for(const x of extras())if(!src.some(r=>nk(r.name)===nk(x.name)))src.push({...x,extra:true});
 M.pendingGeo=[];
 const ov=overrides(),list=[];M.missing=[];
 for(const r of src){const k=nk(r.name),o=ov[k],fromRow=Number.isFinite(+r.lat)&&Number.isFinite(+r.lng)&&r.lat!==''&&r.lat!=null?[+r.lat,+r.lng]:null,fromUrl=llFromUrl(r.maps_url),addr=String(r.address||'').trim(),geo=!o&&!fromRow&&!fromUrl&&!BASEK[k]&&addr?geoGet(k,addr):null;
  let ll=o?[o[0],o[1]]:fromRow||fromUrl||BASEK[k]||(geo&&geo.ll)||null;if(!ll&&addr&&!geoGet(k,addr))M.pendingGeo.push({k,addr,name:r.name});
  if(!ll){const sm=(S.stores||[]).find(s=>nk(s.name)===k)||r;M.missing.push({key:k,name:r.name,brand:brandOf(r.name),spv:String(sm.spv||'').toUpperCase(),address:r.address||'',url:r.maps_url||''});continue;}
  const st=(S.stores||[]).find(s=>nk(s.name)===k)||r;
  list.push({key:k,name:r.name,store_id:((S.stores||[]).find(x=>nk(x.name)===k)||{}).id??null,brand:r.extra&&r.brand?brandOf(r.brand):brandOf(r.name),spv:String(st.spv||r.spv||'').toUpperCase(),address:r.address||'',url:r.maps_url||'',ll,exact:!!o||!!fromRow||!!fromUrl||EXACTK.has(k),geo:!o&&!fromRow&&!fromUrl&&!BASEK[k]&&!!geo,extra:!!r.extra,city:r.extra&&r.city?String(r.city).toUpperCase():BASEK[k]?cityOf(r.name):(cityFromAddr(addr)||cityOf(r.name)),dist:km(HQ,ll)});}
 return list.sort((a,b)=>a.dist-b.dist);
}
function loadLeaflet(){if(window.L)return Promise.resolve();if(M.loading)return M.loading;
 M.loading=new Promise((ok,bad)=>{const css=document.createElement('link');css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';css.crossOrigin='';document.head.append(css);
  const js=document.createElement('script');js.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';js.crossOrigin='';js.onload=()=>ok();js.onerror=()=>{M.loading=null;bad(Error('Pustaka peta (Leaflet) tidak dapat dimuat. Periksa koneksi internet lalu coba lagi.'));};document.head.append(js);});
 return M.loading;}
const dark=()=>document.documentElement.dataset.theme==='dark';
/* V104: CARTO sering diblokir/kosong di jaringan kantor → Modern pakai kanvas Esri (abu terang/gelap) + label, dengan cadangan otomatis ke OpenStreetMap */
const ESRI='https://server.arcgisonline.com/ArcGIS/rest/services/';
function tileUrl(){return ESRI+(dark()?'Canvas/World_Dark_Gray_Base':'Canvas/World_Light_Gray_Base')+'/MapServer/tile/{z}/{y}/{x}';}
function refUrl(){return ESRI+(dark()?'Canvas/World_Dark_Gray_Reference':'Canvas/World_Light_Gray_Reference')+'/MapServer/tile/{z}/{y}/{x}';}
const ZMAX=21;
/* V105: Modern = kanvas Esri (z ≤ 16); saat diperbesar ke level jalan (z ≥ 17) otomatis memakai peta jalan OSM berwarna lembut agar nama jalan & bangunan tetap tajam */
function modernLayer(at){const base=L.tileLayer(tileUrl(),{maxZoom:ZMAX,maxNativeZoom:16,attribution:'Peta dasar &copy; Esri, '+at}),ref=L.tileLayer(refUrl(),{maxZoom:ZMAX,maxNativeZoom:16}),
  roads=L.tileLayer(ESRI+'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxZoom:ZMAX,maxNativeZoom:19,opacity:dark()?0.35:0.55}),g=L.layerGroup([base,roads,ref]);
 const hi=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:ZMAX,maxNativeZoom:19,attribution:at+' contributors',className:'mp-modern-hi'+(dark()?' mp-dark-tiles':'')});
 const zsync=()=>{const m=g._map;if(!m)return;const z=m.getZoom();if(z>=17){if(!m.hasLayer(hi))m.addLayer(hi);}else if(m.hasLayer(hi))m.removeLayer(hi);};
 g.on('add',()=>{g._map.on('zoomend',zsync);zsync();});g.on('remove',e=>{const m=e.target._map||M.map;m&&m.off('zoomend',zsync);m&&m.hasLayer(hi)&&m.removeLayer(hi);});
 let err=0,ok=0,fell=false;const fb=()=>{if(fell)return;fell=true;const m=g._map;g.clearLayers();g.addLayer(L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:ZMAX,maxNativeZoom:19,attribution:at+' contributors',className:dark()?'mp-dark-tiles':''}));};
 base.on('tileload',()=>ok++);base.on('tileerror',()=>{err++;if(err>=4&&ok===0)fb();});setTimeout(()=>{if(ok===0&&g._map)fb();},6000);
 g.setTheme=()=>{if(fell)return;base.setUrl(tileUrl());ref.setUrl(refUrl());roads.setOpacity(dark()?0.35:0.55);};return g;}
function baseLayers(){const at='&copy; OpenStreetMap';return {
 'Modern':modernLayer(at),
 'Jalan (seperti Google Maps)':L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:ZMAX,maxNativeZoom:19,attribution:at+' contributors'}),
 'Satelit':L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:ZMAX,maxNativeZoom:19,attribution:'Citra &copy; Esri, Maxar, Earthstar Geographics'}),
   L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxZoom:ZMAX,maxNativeZoom:19,opacity:0.9}),
   L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:ZMAX,maxNativeZoom:19})])};}
function routeOv(){try{return JSON.parse(S.settings?.[RKEY]||'{}')||{};}catch{return {};}}
function modesOf(s){const o=routeOv()[s.key];if(Array.isArray(o))return o.filter(m=>MODES[m]);return ROUTE_BASE[Object.keys(ROUTE_BASE).find(k=>nk(k)===s.key)]||['darat'];}
/* garis melengkung lembut antara titik (agar jalur laut/udara tidak tumpang tindih dengan darat) */
function arc(a,b,bend){const n=24,mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,dx=b[0]-a[0],dy=b[1]-a[1],cx=mx-dy*bend,cy=my+dx*bend,out=[];for(let i=0;i<=n;i++){const t=i/n,u=1-t;out.push([u*u*a[0]+2*u*t*cx+t*t*b[0],u*u*a[1]+2*u*t*cy+t*t*b[1]]);}return out;}
function routePath(s,mode){const legs=(LEGS[Object.keys(LEGS).find(k=>nk(k)===s.key)]||{})[mode];const pts=legs?[...legs,s.ll]:[DC,s.ll];const bend=mode==='udara'?0.18:mode==='laut'?-0.12:0.04;const out=[];for(let i=1;i<pts.length;i++){const seg=arc(pts[i-1],pts[i],mode==='darat'?0.03:bend);if(i>1)seg.shift();out.push(...seg);}return out;}
function pathKm(pts){let d=0;for(let i=1;i<pts.length;i++)d+=km(pts[i-1],pts[i]);return d;}
function pin(s){const c=BRAND_C[s.brand];return L.divIcon({className:'mp-pin',iconSize:[34,44],iconAnchor:[17,42],popupAnchor:[0,-38],
 html:`<div class="mp-drop" style="--c:${c}"><span>${s.brand==='MAMU'?'M':s.brand==='GRAFIKA'?'G':'T'}</span></div><div class="mp-shadow"></div>`});}
function popup(s){const g=`https://www.google.com/maps/dir/?api=1&destination=${s.ll[0]},${s.ll[1]}`;
 return `<div class="mp-pop"><div class="mp-pop-h" style="--c:${BRAND_C[s.brand]}">${esc(brandLbl(s))}</div><b>${esc(s.name)}</b>
 <p>${esc(s.address||'Alamat belum diisi')}</p><div class="mp-chips"><span>${esc(spvName(s.spv)||'SPV belum diatur')}</span><span>${s.dist<1?'Kantor pusat':Math.round(s.dist).toLocaleString('id-ID')+' km dari Makassar'}</span>${s.exact?'':'<span class="mp-approx">titik perkiraan</span>'}</div>
 <div class="mp-chips" style="margin-top:6px">${modesOf(s).map(m=>`<span style="background:${MODES[m].c}22;color:${MODES[m].c}">${MODES[m].icon} ${MODES[m].t}</span>`).join('')}</div>
 <div class="mp-act">${s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener">Google Maps</a>`:''}<a href="${g}" target="_blank" rel="noopener">Rute</a><a href="#" onclick="MAP103.street('${s.key}');return false">Street View</a></div>
 <div class="mp-act mp-act2"><a href="#" onclick="MAP103.tool('dist','${s.key}');return false">📏 Jarak ke toko lain</a><a href="#" onclick="MAP103.tool('air','${s.key}');return false">✈ Dari bandara</a><a href="#" onclick="MAP103.tool('bus','${s.key}');return false">🚌 Dari terminal</a><a href="#" onclick="MAP103.tool('port','${s.key}');return false">⚓ Dari pelabuhan</a><a href="#" onclick="MAPPOI104.open('${s.key}');return false">🏪 Sekitar</a></div>
 ${master()?`<div class="mp-act mp-act3"><a href="#" onclick="MAP103.setSv('${s.key}');return false">🎥 Atur link Street View</a>${s.extra?`<a href="#" onclick="MAP103.storeForm('${s.key}');return false">✎ Edit toko</a>`:''}</div>`:''}
 ${s.geo?'<p class="mp-geo">Titik dibuat otomatis dari alamat — geser penanda (✋) bila belum tepat.</p>':''}
 <button type="button" class="mp-zoomin" onclick="MAP103.zoomTo('${s.key}')">Perbesar ke jalan sekitar toko</button></div>`;}
function draw(list){
 if(!M.map)return;M.layer.clearLayers();M.markers.clear();
 const vis=list.filter(s=>(!M.f.brand||s.brand===M.f.brand)&&(!M.f.spv||s.spv===M.f.spv)&&(!M.f.q||(s.name+' '+s.address+' '+s.city).toUpperCase().includes(M.f.q.toUpperCase())));
 for(const s of vis){const pend=M.edit.pending[s.key];const m=L.marker(pend||s.ll,{icon:pin(s),title:s.name,riseOnHover:true,draggable:M.edit.on,autoPan:true}).bindPopup(popup(s),{maxWidth:300,className:'mp-popwrap'}).bindTooltip(s.name,{direction:'top',offset:[0,-40],className:'mp-tip'});m.on('dragend',e=>{const ll=e.target.getLatLng();M.edit.pending[s.key]=[+ll.lat.toFixed(6),+ll.lng.toFixed(6)];editBar();});m.addTo(M.layer);M.markers.set(s.key,m);}
 /* label kota (satu per kota agar tidak bertumpuk); saat diperbesar label kota disembunyikan */
 const cities=new Map();for(const s of vis){const c=s.city.replace(/\s*\(.*\)/,'');if(!cities.has(c))cities.set(c,[]);cities.get(c).push(s);}
 const cl=[];for(const [c,arr] of cities){const ll=[arr.reduce((a,s)=>a+s.ll[0],0)/arr.length,arr.reduce((a,s)=>a+s.ll[1],0)/arr.length];const near=cl.find(k=>km(k.ll,ll)<60);if(near){near.names.push(c);near.arr.push(...arr);near.ll=[near.arr.reduce((a,s)=>a+s.ll[0],0)/near.arr.length,near.arr.reduce((a,s)=>a+s.ll[1],0)/near.arr.length];}else cl.push({names:[c],arr:[...arr],ll});}
 for(const k of cl)L.marker(k.ll,{interactive:false,keyboard:false,icon:L.divIcon({className:'mp-city',iconSize:[0,0],html:`<span>${esc(k.names.join(' & '))}${k.arr.length>1?' · '+k.arr.length+' toko':''}</span>`})}).addTo(M.layer);
 /* jalur distribusi */
 M.routes.clearLayers();for(const s of vis){if(s.dist<15)continue;for(const m of modesOf(s)){if(!M.f.modes[m])continue;const pts=routePath(s,m),md=MODES[m],d=pathKm(pts)*(m==='darat'?1.25:1),h=d/md.kmh;
  const line=L.polyline(pts,{color:md.c,weight:m==='darat'?3.5:3,opacity:.85,dashArray:md.dash||null,className:'mp-route mp-'+m}).bindTooltip(`${md.icon} ${md.t} · DC Makassar → ${esc(s.name)}<br>± ${Math.round(d).toLocaleString('id-ID')} km · ${md.note}${h>=1?' · ± '+(h>=24?Math.round(h/24*10)/10+' hari':Math.round(h)+' jam')+' perjalanan':''}`,{sticky:true,className:'mp-tip'});
  line.addTo(M.routes);const mid=pts[Math.floor(pts.length*0.55)];if(d>150)L.marker(mid,{interactive:false,keyboard:false,icon:L.divIcon({className:'mp-veh',iconSize:[22,22],iconAnchor:[11,11],html:`<span style="background:${md.c}">${md.icon}</span>`})}).addTo(M.routes);}}
 if(vis.length&&!M.keepView)M.map.fitBounds(L.latLngBounds(vis.map(s=>s.ll)).pad(0.15),{maxZoom:14,animate:true});
 return vis;}
function listPanel(host,list,vis){
 host.replaceChildren();
 /* V104: toko yang belum punya titik (mis. BAJUTA CLOTHING) tetap tampil, bisa langsung ditaruh di peta */
 const miss=(M.missing||[]).filter(s=>!M.f.brand||s.brand===M.f.brand);
 if(miss.length){host.append(el('div',{class:'mp-gh mp-miss-h'},'Belum ada titik · '+miss.length+' toko'));
  for(const s of miss)host.append(el('div',{class:'mp-item mp-miss'},el('span',{class:'mp-dot',style:'background:'+BRAND_C[s.brand]}),el('div',{},el('b',{},s.name),el('small',{},s.address||'Alamat belum diisi di menu Google Review'),s.address&&geoGet(s.key,String(s.address).trim())?el('small',{class:'mp-km'},'Alamat tidak ditemukan otomatis — taruh titik manual'):s.address?el('small',{class:'mp-km'},'Mencari titik dari alamat…'):'',
   el('span',{class:'rowline',style:'gap:6px;margin-top:4px'},el('button',{class:'btn sm',type:'button',onclick:()=>placeOnMap(s)},'📍 Klik di peta'),el('button',{class:'btn sm',type:'button',onclick:()=>editCoords(M.list||list,s.key)},'Isi lat, lng')))));}
 const groups=[...spvs(),...[...new Set(vis.map(s=>s.spv||''))].filter(k=>k&&!spvs().some(x=>x[0]===k)).map(k=>[k,k]),['','Belum ada SPV']];
 for(const [k,t] of groups){const rows=vis.filter(s=>(s.spv||'')===k);if(!rows.length)continue;
  host.append(el('div',{class:'mp-gh'},t+' · '+rows.length+' toko'));
  for(const s of rows)host.append(el('button',{type:'button',class:'mp-item',onclick:()=>{const m=M.markers.get(s.key);if(!m)return;if(M.edit.on){M.map.flyTo(m.getLatLng(),18,{duration:0.8});return;}M.map.flyTo(s.ll,16,{duration:0.8});setTimeout(()=>m.openPopup(),850);}},
   el('span',{class:'mp-dot',style:'background:'+BRAND_C[s.brand]}),el('div',{},el('b',{},s.name),el('small',{},(s.address||'Alamat belum diisi').replace(/,\s*(Kota|Kabupaten|Kab)\b.*$/i,'')),el('small',{class:'mp-km'},(s.dist<1?'Kantor pusat':Math.round(s.dist).toLocaleString('id-ID')+' km')+(s.exact?'':' · titik perkiraan')))));}
}
function editCoords(list,focusKey){list=[...list,...(M.missing||[]).map(s=>({...s,ll:null}))];
 if(!(typeof MASTER!=='undefined'&&MASTER.verified)){toast('Masuk sebagai Master untuk mengatur titik peta.');return;}
 const {box,modal}=opsModal('Atur titik & jalur distribusi'),ov=overrides();
 box.append(el('p',{class:'sub'},'Buka toko di Google Maps → klik kanan pada titik toko → klik angka koordinat (mis. -5.1270, 119.5030) untuk menyalin → tempel di kolomnya. Kosongkan untuk memakai titik bawaan.'));
 const inputs=list.map(s=>{const i=el('input',{type:'text',value:ov[s.key]?ov[s.key].join(', '):'',placeholder:s.ll?s.ll.map(v=>v.toFixed(5)).join(', '):'belum ada titik — isi lat, lng'});const cur=modesOf(s),ms=Object.keys(MODES).map(m=>{const c=el('input',{type:'checkbox'});c.checked=cur.includes(m);c.dataset.m=m;return c;});return [s,i,ms];});
 box.append(el('div',{class:'mp-edit'},...inputs.map(([s,i,ms])=>el('div',{class:'mp-erow'},el('span',{},s.name),i,el('span',{class:'mp-emodes'},...ms.map(c=>el('label',{},c,MODES[c.dataset.m].icon+' '+MODES[c.dataset.m].t)))))));
 const err=el('p',{class:'note warn',role:'alert',hidden:''});if(focusKey){const f=inputs.find(x=>x[0].key===focusKey);if(f)setTimeout(()=>{f[1].scrollIntoView({block:'center'});f[1].focus();},60);}
 const save=el('button',{class:'btn pri',onclick:async()=>{const next={},routes={};for(const [s,i,ms] of inputs){routes[s.key]=ms.filter(c=>c.checked).map(c=>c.dataset.m);const v=i.value.trim().replace(/[°()]/g,'').replace(/@/,'');if(!v)continue;const m=v.match(/(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)/)?.slice(0,3).map((x,ix)=>ix?x.replace(',','.'):x)||null;if(!m||Math.abs(+m[1])>12||+m[2]<94||+m[2]>142){err.hidden=false;err.textContent='Format koordinat '+s.name+' tidak valid. Contoh: -5.1270, 119.5030';i.focus();return;}next[s.key]=[+m[1],+m[2]];}
  try{save.disabled=true;const value=JSON.stringify(next),rv=JSON.stringify(routes);await DB.write('app_settings',[{key:KEY,value},{key:RKEY,value:rv}],'key');S.settings[KEY]=value;S.settings[RKEY]=rv;toast('Titik & jalur peta disimpan.');modal.remove();show();}catch(e){err.hidden=false;err.textContent=e.message;save.disabled=false;}}},'Simpan titik');
 box.append(err,el('div',{class:'rowline',style:'justify-content:flex-end;margin-top:10px'},save));
}
async function show(){
 const p=$('#p-peta');if(!p)return;
 const list=stores(),cities=new Set(list.map(s=>s.city.replace(/\s*\(.*\)/,''))),far=list.reduce((m,s)=>s.dist>m.dist?s:m,{dist:0});
 const sel=(id,opts,val,on)=>{const s=el('select',{id},...opts.map(([v,l])=>el('option',{value:v,selected:val===v?'':null},l)));s.onchange=()=>on(s.value);return s;};
 const q=el('input',{type:'search',placeholder:'Cari toko / kota / alamat',value:M.f.q,'aria-label':'Cari toko'});
 const side=el('div',{class:'mp-list'}),mapEl=el('div',{class:'mp-map',id:'mp-map',role:'region','aria-label':'Peta toko'});
 p.replaceChildren(
  el('div',{class:'phead'},el('div',{},el('h1',{},'Peta Toko'),el('p',{},'Lokasi semua cabang MAMU & TIGALAPANKAOS · klik penanda atau daftar untuk alamat, SPV, dan rute.')),el('span',{class:'spacer'})),
  /* V108: tombol dikelompokkan dalam bilah alat yang rata & sama lebar */
  el('div',{class:'mp-toolbar',role:'toolbar','aria-label':'Alat peta'},
   el('button',{class:'btn sm pri',onclick:()=>storeForm()},'＋ Tambah toko'),el('button',{class:'btn sm',onclick:()=>editCoords(list)},'Atur titik & jalur'),el('button',{class:'btn sm mp-editbtn',onclick:toggleEdit},M.edit.on?'Selesai geser':'✋ Geser penanda'),el('button',{class:'btn sm',onclick:()=>tool('dist')},'📏 Jarak antar toko'),el('button',{class:'btn sm',onclick:()=>tool('air')},'✈ Bandara → toko'),el('button',{class:'btn sm',onclick:()=>tool('bus')},'🚌 Terminal → toko'),el('button',{class:'btn sm',onclick:()=>tool('port')},'⚓ Pelabuhan → toko'),el('button',{class:'btn sm',onclick:()=>matrix(list)},'Tabel jarak'),el('button',{class:'btn sm',onclick:()=>window.MAPPOI104?.open()},'🏪 Sekitar toko'),el('button',{class:'btn sm',onclick:()=>document.getElementById('hd-v104')?.scrollIntoView({behavior:'smooth'})},'📅 Hari besar')),
  el('div',{class:'mp-stats'},...[['Toko',list.length],['Kota/kabupaten',cities.size],['MAMU',list.filter(s=>s.brand==='MAMU').length],['TIGALAPANKAOS',list.filter(s=>s.brand==='TIGALAPAN').length],...(list.some(s=>s.brand==='GRAFIKA')||M.missing.some(s=>s.brand==='GRAFIKA')?[['GRAFIKA',list.filter(s=>s.brand==='GRAFIKA').length+M.missing.filter(s=>s.brand==='GRAFIKA').length]]:[]),...(list.some(s=>s.brand==='OTHER')||M.missing.some(s=>s.brand==='OTHER')?[['Brand lain',list.filter(s=>s.brand==='OTHER').length+M.missing.filter(s=>s.brand==='OTHER').length]]:[]),['Terjauh dari Makassar',far.dist?Math.round(far.dist).toLocaleString('id-ID')+' km · '+far.city:'—']].map(([k,v])=>el('div',{class:'mp-stat'},el('span',{},k),el('b',{},String(v))))),
  el('div',{class:'mp-bar'},q,sel('mp-brand',[['','Semua brand'],['MAMU','MAMU'],['TIGALAPAN','TIGALAPANKAOS'],['GRAFIKA','GRAFIKA'],['OTHER','Brand lain (mis. Bajuta)']],M.f.brand,v=>{M.f.brand=v;refresh();}),sel('mp-spv',[['','Semua SPV'],...spvs()],M.f.spv,v=>{M.f.spv=v;refresh();}),
   el('button',{class:'btn sm',onclick:()=>{M.f={brand:'',spv:'',q:'',modes:{darat:true,laut:true,udara:true}};show();}},'Tampilkan semua')),
  el('div',{class:'mp-modes',role:'group','aria-label':'Jalur distribusi'},el('b',{},'Jalur distribusi dari DC:'),...Object.entries(MODES).map(([k,m])=>{const c=el('input',{type:'checkbox'});c.checked=!!M.f.modes[k];c.onchange=()=>{M.f.modes[k]=c.checked;refresh();};return el('label',{class:'mp-mode'},c,el('i',{style:`--c:${m.c}`,class:'mp-mline mp-l-'+k}),m.icon+' '+m.t);})),
  M.poiBar=el('div',{class:'mp-poibar'}),
  M.fsEl=el('div',{class:'mp-fs'},el('div',{class:'mp-wrap'},mapEl,el('div',{class:'mp-side'},M.editEl=el('div',{class:'mp-editbar',hidden:''}),M.poiSide=el('div',{class:'mp-poiside',hidden:''}),side)),
  M.toolEl=el('section',{class:'mp-tool mp-toolwide',hidden:'','aria-live':'polite'})),
  el('p',{class:'sub mp-note'},'Peta © Esri · © OpenStreetMap contributors. Titik bertanda "perkiraan" dibuat dari alamat; Master dapat menyesuaikan titik dan jalur lewat tombol Atur titik & jalur. Jalur adalah gambaran rute (bukan rute jalan sebenarnya); jarak & waktu perkiraan.'));
 let t=null;q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{M.f.q=q.value.trim();refresh();},200);};
 function refresh(){const vis=draw(list)||[];listPanel(side,list,vis);}
 try{await loadLeaflet();}catch(e){mapEl.replaceChildren(el('div',{class:'note warn',style:'margin:16px'},e.message));listPanel(side,list,list);return;}
 if(!mapEl.isConnected)return;
 if(M.map){M.map.remove();M.map=null;}
 M.map=L.map(mapEl,{zoomControl:true,scrollWheelZoom:true,attributionControl:true,worldCopyJump:false,maxZoom:ZMAX,zoomSnap:0.5}).setView([-2.6,120.6],6);
 const bl=baseLayers();M.tiles=bl['Modern'];(bl[M.base]||M.tiles).addTo(M.map);
 L.control.layers(bl,null,{position:'topright',collapsed:false}).addTo(M.map);fsControl();M.map.on('baselayerchange',e=>{M.base=e.name;});
 M.routes=L.layerGroup().addTo(M.map);M.layer=L.layerGroup().addTo(M.map);M.toolLayer=L.layerGroup().addTo(M.map);M.list=list;airMarkers();
 L.marker(DC,{icon:L.divIcon({className:'mp-pin',iconSize:[36,36],iconAnchor:[18,18],html:'<div class="mp-dc">DC</div>'}),title:'DC Makassar'}).bindTooltip('DC / gudang distribusi Makassar (titik awal semua jalur)',{className:'mp-tip',direction:'right'}).addTo(M.map);
 const zc=()=>mapEl.classList.toggle('mp-z',M.map.getZoom()>=10);M.map.on('zoomend',zc);
 refresh();zc();setTimeout(()=>M.map&&M.map.invalidateSize(),120);
 try{window.MAPPOI104&&MAPPOI104.attach(M,list);}catch(e){console.warn('poi',e);}
 try{window.HOLIDAY104&&HOLIDAY104.mount(p,list);}catch(e){console.warn('hari besar',e);}
 setTimeout(runGeo,400);
 if(!M.themeObs){M.themeObs=new MutationObserver(()=>{if(M.tiles&&M.tiles.setTheme)M.tiles.setTheme();});M.themeObs.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});}
}

/* ================= V104 ================= */
const master=()=>typeof MASTER!=='undefined'&&MASTER.verified;
/* bandara komersial (koordinat dari data penerbangan resmi/Wikipedia) */
const AIRPORTS=[
 {code:'UPG',name:'Bandara Sultan Hasanuddin',city:'Makassar (Maros)',ll:[-5.0617,119.5540]},
 {code:'PLW',name:'Bandara Mutiara SIS Al-Jufrie',city:'Palu',ll:[-0.9185,119.9100]},
 {code:'KDI',name:'Bandara Haluoleo',city:'Kendari',ll:[-4.0816,122.4182]},
 {code:'MDC',name:'Bandara Sam Ratulangi',city:'Manado',ll:[1.5493,124.9258]},
 {code:'AAP',name:'Bandara APT Pranoto',city:'Samarinda',ll:[-0.3734,117.2560]},
 {code:'LLO',name:'Bandara Lagaligo Bua',city:'Palopo (Luwu)',ll:[-3.0847,120.2453]},
 {code:'TRT',name:'Bandara Toraja (Buntu Kunik)',city:'Tana Toraja',ll:[-3.1858,119.9178]},
 {code:'MJU',name:'Bandara Tampa Padang',city:'Mamuju',ll:[-2.5833,119.0333]},
 {code:'APD',name:'Bandara Arung Palakka',city:'Bone',ll:[-4.4595,120.3101],note:'penerbangan tidak rutin — cek jadwal maskapai dulu'}];
const fmtKm=v=>v<10?v.toLocaleString('id-ID',{maximumFractionDigits:1}):Math.round(v).toLocaleString('id-ID');
const fmtT=m=>m<60?Math.round(m)+' mnt':(m/60<24?(Math.floor(m/60)+' j '+(Math.round(m%60)?Math.round(m%60)+' mnt':'')):Math.round(m/60/24*10)/10+' hari');
const fmtRange=m=>fmtT(m)+' – '+fmtT(m*1.4);
function bearing(a,b){const t=x=>x*Math.PI/180,y=Math.sin(t(b[1]-a[1]))*Math.cos(t(b[0])),x=Math.cos(t(a[0]))*Math.sin(t(b[0]))-Math.sin(t(a[0]))*Math.cos(t(b[0]))*Math.cos(t(b[1]-a[1]));return (Math.atan2(y,x)*180/Math.PI+360)%360;}
/* rute jalan sebenarnya (OSRM, data jalan OpenStreetMap, gratis tanpa kunci).
   V105: server cadangan (FOSSGIS) bila server utama sibuk, pilih rute tercepat dari beberapa alternatif,
   dan catat seberapa jauh titik awal/akhir dirapatkan ke jalan (indikator akurasi titik). */
const OSRMS=['https://router.project-osrm.org','https://routing.openstreetmap.de/routed-car'],OSRM=OSRMS[0],RC=new Map();
/* V106: kedua server rute ditanya bersamaan (yang tercepat dipakai), hasil disimpan 14 hari di browser,
   dan rute antar toko / bandara→toko yang sudah dihitung GitHub Actions (poi-cache-v105.json) dipakai langsung. */
async function osrmGet(path){const acs=[],tasks=OSRMS.map(base=>{const ac=new AbortController();acs.push(ac);const to=setTimeout(()=>ac.abort(),12000);
  return fetch(base+path,{signal:ac.signal}).then(r=>r.ok?r.json():Promise.reject(Error('HTTP '+r.status))).then(j=>{if(j.code==='Ok'||j.code==='NoRoute')return j;throw Error(j.code);}).finally(()=>clearTimeout(to));});
 try{const j=await Promise.any(tasks);acs.forEach(a=>a.abort());return j;}catch(e){throw (e.errors&&e.errors[0])||e;}}
const RT_LS='rt106:',k5=p=>p.map(v=>(+v).toFixed(5)).join(',');
function preRoutes(){return (M.pre&&M.pre.routes)||null;}
function loadPre(){if(M.preP)return M.preP;M.preP=(window.MAPPOI104&&MAPPOI104.sharedData?MAPPOI104.sharedData():fetch('poi-cache-v105.json?d='+new Date().toISOString().slice(0,10)).then(r=>r.ok?r.json():null)).then(j=>{M.pre=j||{};return M.pre;}).catch(()=>{M.pre={};return M.pre;});return M.preP;}
function road(a,b){const k=k5(a)+'|'+k5(b);if(RC.has(k))return RC.get(k);
 const pr=(async()=>{await Promise.race([loadPre(),new Promise(r=>setTimeout(r,1500))]);const pre=preRoutes();if(pre&&pre[k])return pre[k];
  try{const v=JSON.parse(localStorage.getItem(RT_LS+k)||'null');if(v&&Date.now()-v.t<14*864e5)return v.r;}catch(e){}
  const j=await osrmGet(`/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson&steps=true&alternatives=true`);
  if(j.code!=='Ok'||!j.routes?.length){try{localStorage.setItem(RT_LS+k,JSON.stringify({t:Date.now(),r:null}));}catch(e){}return null;}
  const r=[...j.routes].sort((x,y)=>x.duration-y.duration)[0],roads=new Map();let ferry=0;
  for(const leg of r.legs)for(const st of leg.steps){if(st.mode==='ferry'){ferry+=st.distance;continue;}const n=[st.ref,st.name].filter(Boolean).join(' · ').trim();if(n)roads.set(n,(roads.get(n)||0)+st.distance);}
  const alt=j.routes.filter(x=>x!==r).sort((x,y)=>x.distance-y.distance)[0],step=Math.max(1,Math.floor(r.geometry.coordinates.length/400));
  const out={km:r.distance/1000,min:r.duration/60,line:r.geometry.coordinates.filter((c,i,arr)=>i%step===0||i===arr.length-1).map(c=>[+c[1].toFixed(5),+c[0].toFixed(5)]),roads:[...roads].sort((x,y)=>y[1]-x[1]).slice(0,5).map(x=>x[0]),ferryKm:ferry/1000,
   snapA:j.waypoints?.[0]?.distance||0,snapB:j.waypoints?.[1]?.distance||0,altKm:alt&&alt.distance<r.distance*0.93?alt.distance/1000:null,altMin:alt?alt.duration/60:null};
  try{localStorage.setItem(RT_LS+k,JSON.stringify({t:Date.now(),r:out}));}catch(e){}return out;})().catch(()=>{RC.delete(k);return undefined;});
 RC.set(k,pr);return pr;}
/* titik terminal penumpang bandara: dari data siap pakai / simpanan browser; bila belum ada dipakai titik bandara dulu dan
   terminal dicari di latar belakang (tidak menahan perhitungan rute) */
const TERM_LS='term105:';
function terminalNow(a){const pre=M.pre&&M.pre.terminals&&M.pre.terminals[a.code];if(pre)return pre;try{const v=JSON.parse(localStorage.getItem(TERM_LS+a.code)||'null');if(v&&v.ll)return v.ll;}catch(e){}return null;}
async function terminalOf(a){await Promise.race([loadPre(),new Promise(r=>setTimeout(r,1500))]);const t=terminalNow(a);if(t)return t;termLookup(a);return a.ll;}
function termLookup(a){if((M.termBusy||(M.termBusy={}))[a.code])return;M.termBusy[a.code]=1;
 const q=`[out:json][timeout:15];(way["aeroway"="terminal"](around:5000,${a.ll[0]},${a.ll[1]});relation["aeroway"="terminal"](around:5000,${a.ll[0]},${a.ll[1]}););out center bb;`;
 (async()=>{for(const u of ['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter']){try{const j=await fetch(u,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)}).then(r=>r.ok?r.json():null);if(!j)continue;
   const best=(j.elements||[]).filter(e=>e.center).map(e=>({e,area:e.bounds?(e.bounds.maxlat-e.bounds.minlat)*(e.bounds.maxlon-e.bounds.minlon):0})).sort((x,y)=>y.area-x.area)[0];
   try{localStorage.setItem(TERM_LS+a.code,JSON.stringify({ll:best?[+best.e.center.lat.toFixed(6),+best.e.center.lon.toFixed(6)]:null,t:Date.now()}));}catch(e){}return;}catch(e){}}})();}
const gdir=(a,b)=>`https://www.google.com/maps/dir/?api=1&origin=${a[0]},${a[1]}&destination=${b[0]},${b[1]}&travelmode=driving`;
function places(){return [...(M.list||stores()).map(s=>({id:'s:'+s.key,name:s.name,ll:(M.edit.pending[s.key]||s.ll),kind:'toko',s})),...AIRPORTS.map(a=>({id:'a:'+a.code,name:'✈ '+a.name+' ('+a.code+')',ll:a.ll,kind:'bandara',a}))];}
function airMarkers(){if(!M.map)return;M.airLayer=L.layerGroup().addTo(M.map);for(const a of AIRPORTS)L.marker(a.ll,{icon:L.divIcon({className:'mp-pin',iconSize:[26,26],iconAnchor:[13,13],html:'<div class="mp-air">✈</div>'}),title:a.name,zIndexOffset:-200}).bindTooltip(`${a.name} (${a.code}) · ${a.city}${a.note?'<br><i>'+a.note+'</i>':''}`,{className:'mp-tip',direction:'top'}).addTo(M.airLayer);}
/* ---------- geser penanda (disimpan di aplikasi ini saja, tidak mengubah Google Maps) ---------- */
function toggleEdit(){if(!master()){toast('Masuk sebagai Master untuk menggeser penanda toko.');return;}
 if(M.edit.on&&Object.keys(M.edit.pending).length&&!confirm('Ada '+Object.keys(M.edit.pending).length+' posisi yang belum disimpan. Buang perubahan?'))return;
 M.edit={on:!M.edit.on,pending:{}};for(const m of M.markers.values())m.dragging&&m.dragging[M.edit.on?'enable':'disable']();
 document.querySelector('.mp-editbtn')&&(document.querySelector('.mp-editbtn').textContent=M.edit.on?'Selesai geser':'✋ Geser penanda');
 if(M.edit.on&&M.map&&M.map.getZoom()<15)toast('Pilih toko di daftar kanan (peta otomatis diperbesar), ganti ke mode Satelit, lalu seret penanda ke bangunan toko.');editBar();}
function editBar(){const b=M.editEl;if(!b)return;b.hidden=!M.edit.on;if(!M.edit.on){b.replaceChildren();return;}const n=Object.keys(M.edit.pending);
 b.replaceChildren(el('div',{},el('b',{},'Mode geser penanda aktif. '),'Seret penanda toko ke posisi bangunan yang tepat (paling akurat di mode Satelit, perbesar sampai level jalan). Hanya mengubah titik di aplikasi ini.',
   n.length?el('div',{class:'mp-pend'},...n.map(k=>{const s=(M.list||[]).find(x=>x.key===k),o=s?km(s.ll,M.edit.pending[k])*1000:0;return el('span',{},(s?s.name:k)+' · bergeser '+(o<1000?Math.round(o)+' m':fmtKm(o/1000)+' km')+' → '+M.edit.pending[k].join(', '));})):el('div',{class:'sub'},'Belum ada penanda yang digeser.')),
  el('div',{class:'rowline'},el('button',{class:'btn pri sm',disabled:n.length?null:'',onclick:saveDrag},'Simpan posisi'+(n.length?' ('+n.length+')':'')),el('button',{class:'btn sm',onclick:()=>{M.edit.pending={};M.keepView=true;show().finally(()=>M.keepView=false);}},'Kembalikan'),el('button',{class:'btn sm',onclick:toggleEdit},'Tutup')));}
async function saveDrag(){const next={...overrides(),...M.edit.pending};try{const value=JSON.stringify(next);await DB.write('app_settings',[{key:KEY,value}],'key');S.settings[KEY]=value;toast('Posisi '+Object.keys(M.edit.pending).length+' toko disimpan.');M.edit.pending={};RC.clear();M.keepView=true;await show();M.keepView=false;editBar();}catch(e){toast('Gagal menyimpan: '+e.message);}}
/* V104: taruh titik toko yang belum ada dengan klik di peta */
function placeOnMap(s){if(!master()){toast('Masuk sebagai Master untuk menaruh titik toko.');return;}if(!M.map)return;
 toast('Klik lokasi '+s.name+' di peta (perbesar & pakai mode Satelit agar tepat). Tekan Esc untuk batal.');const box=M.map.getContainer();box.style.cursor='crosshair';
 const done=()=>{box.style.cursor='';M.map&&M.map.off('click',pick);document.removeEventListener('keydown',esc1);};
 const esc1=e=>{if(e.key==='Escape')done();};document.addEventListener('keydown',esc1);
 async function pick(e){done();const ll=[+e.latlng.lat.toFixed(6),+e.latlng.lng.toFixed(6)];if(!confirm('Simpan titik '+s.name+' di '+ll.join(', ')+'?'))return;
  try{const next={...overrides(),[s.key]:ll},value=JSON.stringify(next);await DB.write('app_settings',[{key:KEY,value}],'key');S.settings[KEY]=value;toast('Titik '+s.name+' disimpan.');RC.clear();M.keepView=true;await show();M.keepView=false;}catch(err){toast('Gagal menyimpan: '+err.message);}}
 M.map.on('click',pick);}
/* ---------- Street View (V105) ----------
   Dulu titik dirapatkan ke jalan lewat OSRM; itu bisa memilih jalan yang salah (mis. jalan di belakang toko) sehingga meleset jauh.
   Sekarang: (1) bila Master sudah menyimpan link Street View khusus toko → dipakai langsung (paling tepat);
   (2) jika tidak, Google diminta membuka panorama TERDEKAT dari penanda toko itu sendiri, kamera diarahkan ke toko
   hanya bila jalan terdekat < 60 m. Jadi ketepatan mengikuti ketepatan penanda toko. */
async function street(k){const s=(M.list||stores()).find(x=>x.key===k);if(!s)return;const custom=svLinks()[k];
 if(custom){window.open(custom,'_blank','noopener');return;}
 const w=window.open('about:blank','_blank');let head=null;
 try{if(w)w.document.write('<p style="font:16px sans-serif;padding:24px">Membuka Street View terdekat dari titik toko…</p>');}catch(e){}
 try{const j=await osrmGet(`/nearest/v1/driving/${s.ll[1]},${s.ll[0]}?number=1`);const wp=j.waypoints&&j.waypoints[0];if(wp&&wp.distance>4&&wp.distance<60)head=Math.round(bearing([wp.location[1],wp.location[0]],s.ll));}catch(e){}
 const u=`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.ll[0].toFixed(6)},${s.ll[1].toFixed(6)}`+(head!=null?`&heading=${head}&pitch=0&fov=80`:'');
 if(w)w.location.href=u;else location.href=u;}
async function setSv(k){if(!master()){toast('Masuk sebagai Master untuk menyimpan link Street View.');return;}const s=(M.list||[]).find(x=>x.key===k);if(!s)return;
 const {box,modal}=opsModal('Link Street View · '+s.name),cur=svLinks()[k]||'',inp=el('input',{type:'url',value:cur,placeholder:'https://www.google.com/maps/@-5.12,119.50,3a,75y,…'}),err=el('p',{class:'note warn',hidden:''});
 box.append(el('p',{class:'sub'},'Di Google Maps buka Street View tepat di depan toko → arahkan kamera ke toko → salin URL dari bilah alamat (atau Bagikan → Salin link) → tempel di sini. Kosongkan untuk kembali ke Street View otomatis.'),inp,err,
  el('div',{class:'rowline',style:'justify-content:flex-end;margin-top:10px'},el('button',{class:'btn pri',onclick:async()=>{const v=inp.value.trim();if(v){try{const u=new URL(v);if(u.protocol!=='https:'||!/(^|\.)google\.[a-z.]+$|^maps\.app\.goo\.gl$|^goo\.gl$/.test(u.hostname))throw 0;}catch{err.hidden=false;err.textContent='Gunakan link https Google Maps / Street View.';return;}}
   const next={...svLinks()};if(v)next[k]=v;else delete next[k];try{const value=JSON.stringify(next);await DB.write('app_settings',[{key:SVKEY,value}],'key');S.settings[SVKEY]=value;modal.remove();toast('Link Street View disimpan.');}catch(e){err.hidden=false;err.textContent=e.message;}}},'Simpan')));}
/* ---------- V105: tambah / ubah toko langsung dari Peta Toko (tersimpan di app_settings map_extra_stores_v105; hanya untuk peta) ---------- */
function storeForm(key){if(!master()){toast('Masuk sebagai Master untuk menambah toko.');return;}
 const all=extras(),row=key?all.find(x=>nk(x.name)===key)||{}:{},editing=!!row.name;
 const {box,modal}=opsModal(editing?'Ubah toko · '+row.name:'Tambah toko di peta');
 const f=(lbl,inp,hint)=>el('label',{class:'fld'},lbl,inp,hint?el('small',{class:'sub'},hint):'');
 const name=el('input',{type:'text',value:row.name||'',maxlength:80,placeholder:'mis. BAJUTA CLOTHING PANAKKUKANG'}),
  brand=el('select',{},...[['MAMU','MAMU'],['TIGALAPANKAOS','TIGALAPANKAOS'],['LAIN','Brand lain']].map(([v,t])=>el('option',{value:v,selected:(row.brand||'LAIN')===v?'':null},t))),
  city=el('input',{type:'text',value:row.city||'',maxlength:60,placeholder:'mis. MAKASSAR'}),
  spv=el('select',{},...[['','Belum ada SPV'],...spvs()].map(([v,t])=>el('option',{value:v,selected:(row.spv||'')===v?'':null},t))),
  addr=el('input',{type:'text',value:row.address||'',maxlength:300,placeholder:'Alamat lengkap'}),url=el('input',{type:'url',value:row.maps_url||'',placeholder:'https://maps.app.goo.gl/… atau https://www.google.com/maps/…'}),
  co=el('input',{type:'text',value:row.lat!=null&&row.lat!==''?row.lat+', '+row.lng:'',placeholder:'-5.1270, 119.5030'}),err=el('p',{class:'note warn',role:'alert',hidden:''}),info=el('small',{class:'sub'});
 const parse=v=>{const m=String(v||'').replace(/[°()]/g,'').match(/(-?\d+(?:\.\d+)?)\s*[,; ]\s*(-?\d+(?:\.\d+)?)/);if(!m)return null;const a=+m[1],b=+m[2];return Math.abs(a)<=12&&b>=94&&b<=142?[a,b]:null;};
 const pick=el('button',{class:'btn sm',type:'button',onclick:()=>{modal.hidden=true;toast('Klik lokasi toko di peta (perbesar & mode Satelit agar tepat). Esc untuk batal.');const c=M.map.getContainer();c.style.cursor='crosshair';
   const done=()=>{c.style.cursor='';M.map.off('click',on);document.removeEventListener('keydown',esc1);modal.hidden=false;};const esc1=e=>{if(e.key==='Escape')done();};const on=e=>{co.value=e.latlng.lat.toFixed(6)+', '+e.latlng.lng.toFixed(6);done();};document.addEventListener('keydown',esc1);M.map.on('click',on);}},'📍 Pilih di peta'),
  find=el('button',{class:'btn sm',type:'button',onclick:async()=>{const u=llFromUrl(url.value);if(u){co.value=u.join(', ');info.textContent='Koordinat diambil dari link Google Maps.';return;}if(!addr.value.trim()){info.textContent='Isi alamat dulu.';return;}info.textContent='Mencari titik dari alamat…';find.disabled=true;const r=await geocode(addr.value).catch(()=>null);find.disabled=false;if(r){co.value=r.ll.join(', ');info.textContent='Ditemukan lewat '+r.src+' (perkiraan). Cek di peta & geser bila perlu.';M.map&&M.map.flyTo(r.ll,17);}else info.textContent='Alamat tidak ditemukan otomatis — pakai 📍 Pilih di peta atau tempel lat, lng dari Google Maps.';}},'🔎 Cari dari alamat / link');
 box.append(el('p',{class:'sub'},'Toko ini hanya ditambahkan ke Peta Toko (tidak membuat outlet Moka atau mengubah menu lain). Untuk toko yang sudah ada di menu Google Review, cukup isi titiknya lewat daftar "Belum ada titik".'),
  f('Nama toko *',name),el('div',{class:'grid g2'},f('Brand',brand),f('SPV',spv)),f('Kota / kabupaten',city),f('Alamat',addr),f('Link Google Maps',url,'Link panjang Google Maps otomatis terbaca titiknya; link pendek maps.app.goo.gl tetap disimpan untuk tombol Google Maps.'),
  f('Koordinat (lat, lng)',co,'Klik kanan lokasi di Google Maps → klik angka koordinat untuk menyalin.'),el('div',{class:'rowline',style:'gap:6px'},pick,find),info,err,
  el('div',{class:'rowline',style:'justify-content:space-between;margin-top:12px'},editing?el('button',{class:'btn',type:'button',onclick:async()=>{if(!confirm('Hapus '+row.name+' dari peta?'))return;try{await saveExtras(all.filter(x=>x!==row));modal.remove();toast('Toko dihapus dari peta.');show();}catch(e){err.hidden=false;err.textContent=e.message;}}},'Hapus dari peta'):el('span'),
   el('button',{class:'btn pri',type:'button',onclick:async()=>{const n=name.value.trim().toUpperCase().replace(/\s+/g,' ');if(!n){err.hidden=false;err.textContent='Nama toko wajib diisi.';return;}
    const clash=(M.list||[]).concat(M.missing||[]).some(x=>x.key===nk(n)&&(!editing||nk(row.name)!==nk(n)));if(clash){err.hidden=false;err.textContent='Nama toko sudah ada di peta.';return;}
    let ll=parse(co.value)||llFromUrl(url.value);if(co.value.trim()&&!parse(co.value)){err.hidden=false;err.textContent='Format koordinat tidak valid. Contoh: -5.1270, 119.5030';return;}
    if(url.value.trim()){try{const u=new URL(url.value.trim());if(u.protocol!=='https:')throw 0;}catch{err.hidden=false;err.textContent='Link Google Maps harus https.';return;}}
    if(!ll&&!addr.value.trim()){err.hidden=false;err.textContent='Isi koordinat, link Google Maps panjang, atau alamat agar toko bisa ditaruh di peta.';return;}
    const rec={id:row.id||Date.now(),name:n,brand:brand.value==='LAIN'?'':brand.value,city:city.value.trim().toUpperCase(),spv:spv.value,address:addr.value.trim(),maps_url:url.value.trim(),lat:ll?ll[0]:'',lng:ll?ll[1]:''};
    try{await saveExtras(editing?all.map(x=>x===row?rec:x):[...all,rec]);modal.remove();toast(editing?'Toko diperbarui.':'Toko ditambahkan ke peta.');M.keepView=false;await show();const m=M.markers.get(nk(n));if(m&&M.map){M.map.flyTo(m.getLatLng(),16);setTimeout(()=>m.openPopup(),900);}}catch(e){err.hidden=false;err.textContent=e.message;}}},editing?'Simpan perubahan':'Tambah toko')));
 setTimeout(()=>name.focus(),50);}
async function saveExtras(list){const value=JSON.stringify(list);await DB.write('app_settings',[{key:XKEY,value}],'key');S.settings[XKEY]=value;}
/* ---------- panel alat: jarak antar toko & bandara → toko ---------- */
function tool(kind,key){M.toolState={kind,key};paintTool();requestAnimationFrame(()=>{const t=M.toolEl;if(!t)return;const r=t.getBoundingClientRect();if(r.top>innerHeight-120||r.top<0)window.scrollBy({top:r.top-innerHeight*0.45,behavior:'smooth'});});}
function selPlace(val,opts,on){const s=el('select',{});const g1=el('optgroup',{label:'Toko'}),g2=el('optgroup',{label:'Bandara'});for(const o of opts)(o.kind==='toko'?g1:g2).append(el('option',{value:o.id,selected:o.id===val?'':null},o.name));s.append(g1);if(opts.some(o=>o.kind!=='toko'))s.append(g2);s.onchange=()=>on(s.value);return s;}
function drawRoute(r,a,b,c){if(!M.toolLayer)return;M.toolLayer.clearLayers();const pts=r&&r.line?r.line:[a,b];
 L.polyline(pts,{color:'#fff',weight:8,opacity:.9}).addTo(M.toolLayer);L.polyline(pts,{color:c||'#e11d48',weight:5,opacity:.95,dashArray:r&&r.line?null:'6 8'}).addTo(M.toolLayer);
 for(const [p,t] of [[a,'A'],[b,'B']])L.marker(p,{interactive:false,icon:L.divIcon({className:'mp-pin',iconSize:[22,22],iconAnchor:[11,11],html:`<div class="mp-ab">${t}</div>`})}).addTo(M.toolLayer);
 M.map.fitBounds(L.latLngBounds(pts).pad(0.2),{maxZoom:15});}
function routeCard(r,a,b,straight,title){const box=el('div',{class:'mp-rc'});box.append(el('div',{class:'mp-rh'},el('b',{},title)));
 if(r===undefined){box.append(el('p',{class:'note warn'},'Layanan rute jalan sedang tidak dapat dihubungi. Jarak garis lurus: '+fmtKm(straight)+' km. Cek rute pasti lewat Google Maps.'));}
 else if(r===null){box.append(el('p',{},'Tidak ada jalur darat yang tersambung (beda pulau). Jarak garis lurus ± '+fmtKm(straight)+' km — gunakan jalur laut atau udara.'));}
 else{box.append(el('div',{class:'mp-rk'},el('div',{},el('small',{},'Jarak jalan'),el('b',{},fmtKm(r.km)+' km')),el('div',{},el('small',{},'Waktu tempuh mobil'),el('b',{},fmtRange(r.min))),el('div',{},el('small',{},'Garis lurus'),el('b',{},fmtKm(straight)+' km'))),
   r.roads.length?el('p',{class:'mp-via'},'Jalan utama yang dilewati: ',...r.roads.flatMap((n,i)=>[i?' · ':'',el('b',{},n)])):'',
   r.altKm?el('p',{class:'sub'},'Ada rute alternatif lebih pendek ± '+fmtKm(r.altKm)+' km (± '+fmtT(r.altMin)+'), biasanya lewat jalan lebih kecil.'):'',
   (r.snapA>150||r.snapB>150)?el('p',{class:'note warn'},'Titik '+(r.snapA>150?'awal':'tujuan')+' berjarak '+Math.round(Math.max(r.snapA,r.snapB))+' m dari jalan terdekat — kemungkinan penanda belum tepat. Geser penanda (✋) agar jarak lebih akurat.'):'',r.ferryKm>0.5?el('p',{class:'note'},'⛴ Termasuk penyeberangan ferry ± '+fmtKm(r.ferryKm)+' km — waktu tunggu kapal belum dihitung.'):'');}
 box.append(el('div',{class:'mp-act'},el('a',{href:gdir(a,b),target:'_blank',rel:'noopener'},'Buka rute di Google Maps (lalu lintas terkini)')));return box;}
/* V109: peta layar penuh (tombol ⛶ di bawah zoom; Esc untuk keluar) */
function fsControl(){const C=L.Control.extend({options:{position:'topleft'},onAdd(){const d=L.DomUtil.create('div','leaflet-bar mp-fsbtn');const a=L.DomUtil.create('a','',d);a.href='#';a.role='button';a.title='Layar penuh';a.setAttribute('aria-label','Layar penuh');a.innerHTML='⛶';
  L.DomEvent.on(a,'click',e=>{L.DomEvent.stop(e);toggleFs();});L.DomEvent.disableClickPropagation(d);M.fsBtn=a;return d;}});new C().addTo(M.map);}
function fsSync(){const on=M.fsEl&&M.fsEl.classList.contains('mp-fson');document.documentElement.classList.toggle('mp-fsdoc',!!on);if(M.fsBtn){M.fsBtn.innerHTML=on?'✕':'⛶';M.fsBtn.title=on?'Keluar layar penuh (Esc)':'Layar penuh';}setTimeout(()=>M.map&&M.map.invalidateSize(),160);}
function toggleFs(force){const w=M.fsEl;if(!w)return;const on=force!=null?force:!w.classList.contains('mp-fson');w.classList.toggle('mp-fson',on);
 try{if(on&&w.requestFullscreen&&!document.fullscreenElement)w.requestFullscreen().catch(()=>{});else if(!on&&document.fullscreenElement)document.exitFullscreen().catch(()=>{});}catch(e){}fsSync();}
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&M.fsEl&&M.fsEl.classList.contains('mp-fson')){M.fsEl.classList.remove('mp-fson');fsSync();}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&M.fsEl&&M.fsEl.classList.contains('mp-fson'))toggleFs(false);});
function approxWarn(...xs){const a=xs.filter(o=>o&&o.s&&!o.s.exact);return a.length?el('p',{class:'note warn'},'⚠ Titik '+a.map(o=>o.s.name).join(' & ')+' masih perkiraan, jadi jarak bisa meleset. '+(master()?'Geser penanda (✋) atau isi lat, lng di "Atur titik & jalur".':'Minta Master menyesuaikan titiknya.')):'';}
/* V107: terminal bus & pelabuhan dari OpenStreetMap (data siap pakai mingguan; cadangan query langsung) */
const HUBK={bus:{t:'Terminal bus',ic:'🚌',c:'#0d9488'},port:{t:'Pelabuhan',ic:'⚓',c:'#1d4ed8'}},HUB_R={bus:40000,port:70000};
const BUS_PREF=['regional daya','malengkeri','mamboro','puwatu','malalayang','karombasan','paal 2','sungai kunjang','samarinda seberang','lempake','dangerakko','bolu','petta ponggawae','pekkabata','sungguminasa','pallangga'];
const PORT_PREF=['soekarno','paotere','pantoloan','taipa','bungkutoko','nusantara kendari','kendari','manado','bitung','samarinda','palaran','tanjung ringgit','bajoe','kolaka','majene','polewali','bone','makassar new port'];
function hubKind(t){const n=String(t.name||'').toLowerCase();if(t.aeroway||/bandara|airport/.test(n))return null;
 if(t.amenity==='ferry_terminal'||t.landuse==='port'||t.industrial==='port'||t.harbour||t['seamark:type']==='harbour'||/^(pelabuhan|dermaga|terminal penumpang)/.test(n))return 'port';
 if(t.amenity==='bus_station'||(t.public_transport==='station'&&t.bus==='yes'))return 'bus';return null;}
function rankHubs(list,ll,kind){const pref=kind==='bus'?BUS_PREF:PORT_PREF;return list.filter(h=>km(h.ll,ll)*1000<=HUB_R[kind]).map(h=>{const nm=h.name.toLowerCase();return {...h,sc:km(h.ll,ll)-(pref.some(p=>nm.includes(p))?30:0)-((kind==='bus'&&nm.includes('terminal'))||(kind==='port'&&/pelabuhan|port/.test(nm))?8:0)};}).sort((a,b)=>a.sc-b.sc).slice(0,3);}
async function hubsNear(kind,ll){await Promise.race([loadPre(),new Promise(r=>setTimeout(r,1500))]);const pre=M.pre&&M.pre.hubs&&M.pre.hubs[kind];
 if(pre&&pre.length){const r=rankHubs(pre,ll,kind);if(r.length)return r;}
 const ck='hub107:'+kind+':'+ll.map(v=>v.toFixed(2)).join(',');try{const v=JSON.parse(localStorage.getItem(ck)||'null');if(v&&Date.now()-v.t<30*864e5)return rankHubs(v.d,ll,kind);}catch(e){}
 const R=HUB_R[kind],dl=R/111320,dn=R/(111320*Math.max(0.2,Math.cos(ll[0]*Math.PI/180))),b=`(${(ll[0]-dl).toFixed(5)},${(ll[1]-dn).toFixed(5)},${(ll[0]+dl).toFixed(5)},${(ll[1]+dn).toFixed(5)})`;
 /* query ringan (hanya tag terminal/pelabuhan, tanpa pencarian nama) & dua server ditanya bersamaan */
 const q=kind==='bus'?`[out:json][timeout:25];(nwr${b}["amenity"="bus_station"];nwr${b}["public_transport"="station"]["bus"="yes"];);out center tags qt;`
  :`[out:json][timeout:25];(nwr${b}["amenity"="ferry_terminal"];nwr${b}["landuse"="port"]["name"];nwr${b}["industrial"="port"]["name"];nwr${b}["harbour"]["name"];);out center tags qt;`;
 /* V109: Overpass sering tidak merespons → tiga sumber ditanya bersamaan (Overpass, Photon, Nominatim); hasil pertama yang berisi dipakai */
 const viaOP=overpassRace(q).then(els=>{const o=hubsFromEls(els,kind);if(!o.length)throw Error('kosong');return o;});
 const viaPh=hubsPhoton(kind,ll,R).then(o=>{if(!o.length)throw Error('kosong');return o;});
 const viaNo=hubsNominatim(kind,ll,dl,dn).then(o=>{if(!o.length)throw Error('kosong');return o;});
 let out;try{out=await Promise.any([viaOP,viaPh,viaNo]);}catch(e){const errs=(e.errors||[]).map(x=>String(x&&x.message||x));if(errs.length&&errs.every(m=>m==='kosong'))out=[];else if(errs.some(m=>m==='kosong'))out=[];else throw Error('server peta tidak merespons — periksa koneksi internet');}
 if(out.length)try{localStorage.setItem(ck,JSON.stringify({t:Date.now(),d:out}));}catch(e){}return rankHubs(out,ll,kind);}
function hubsFromEls(els,kind){const out=[];
 for(const e of els){const t=e.tags||{},k=hubKind(t),name=String(t.name||'').trim();if(k!==kind||!name)continue;const p=(e.type==='node'||e.lat!=null)?[e.lat,e.lon]:e.center?[e.center.lat,e.center.lon]:null;if(!p)continue;
  const dup=out.find(h=>h.name.toLowerCase()===name.toLowerCase()&&km(h.ll,p)<2);if(dup){if(e.type!=='node')dup.ll=[+p[0].toFixed(6),+p[1].toFixed(6)];continue;}
  out.push({id:e.type[0]+e.id,name,ll:[+p[0].toFixed(6),+p[1].toFixed(6)],sub:t.amenity==='ferry_terminal'||t.ferry==='yes'?'Penyeberangan (ferry)':kind==='port'?'Pelabuhan':'Terminal bus'});}
 return out;}
/* tag tebakan dari nama untuk hasil pencarian (Photon/Nominatim) */
function hubTagFix(t){const nm=String(t.name||'').toLowerCase();if(t.amenity==='bus_station'||t.amenity==='ferry_terminal'||t.harbour||t.landuse==='port'||t.industrial==='port')return t;
 if(/^(pelabuhan|dermaga|terminal penumpang|ferry|port )/.test(nm))return {...t,harbour:'yes'};
 if(/^terminal/.test(nm)&&!/bandara|airport|peti ?kemas|petikemas|bbm|pertamina|cargo|kargo/.test(nm))return {...t,amenity:'bus_station'};return t;}
function fetchJ(u,ms){const ac=new AbortController(),to=setTimeout(()=>ac.abort(),ms||20000);return fetch(u,{signal:ac.signal,headers:{'Accept':'application/json'}}).then(r=>r.ok?r.json():Promise.reject(Error('server '+r.status))).finally(()=>clearTimeout(to));}
async function hubsPhoton(kind,ll,R){const qs=kind==='bus'?['terminal bus','terminal']:['pelabuhan','dermaga','ferry terminal'];
 const res=await Promise.allSettled(qs.map(q=>fetchJ(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${ll[0]}&lon=${ll[1]}&limit=40&location_bias_scale=0.2`)));
 if(res.every(r=>r.status==='rejected'))throw Error('photon gagal');const els=[];
 for(const r of res)if(r.status==='fulfilled')for(const f of (r.value.features||[])){const pr=f.properties||{},c=f.geometry&&f.geometry.coordinates;if(!c||pr.countrycode&&pr.countrycode!=='ID')continue;
  if(km([c[1],c[0]],ll)*1000>R)continue;els.push({type:(pr.osm_type||'N').toLowerCase()==='w'?'way':(pr.osm_type||'N').toLowerCase()==='r'?'relation':'node',id:pr.osm_id,lat:c[1],lon:c[0],tags:hubTagFix({[pr.osm_key]:pr.osm_value,name:pr.name})});}
 return hubsFromEls(els,kind);}
async function hubsNominatim(kind,ll,dl,dn){const qs=kind==='bus'?['terminal bus','terminal']:['pelabuhan','dermaga'],els=[];let ok=0;
 for(const q of qs){try{const rows=await fetchJ(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=40&bounded=1&countrycodes=id&q=${encodeURIComponent(q)}&viewbox=${(ll[1]-dn).toFixed(5)},${(ll[0]+dl).toFixed(5)},${(ll[1]+dn).toFixed(5)},${(ll[0]-dl).toFixed(5)}`);ok++;
  for(const x of rows||[])els.push({type:x.osm_type||'node',id:x.osm_id,lat:+x.lat,lon:+x.lon,tags:hubTagFix({[x.category||x.class]:x.type,name:x.name||String(x.display_name||'').split(',')[0]})});}catch(e){}
  await new Promise(r=>setTimeout(r,1100));}
 if(!ok)throw Error('nominatim gagal');return hubsFromEls(els,kind);}
async function overpassRace(q){const urls=['https://overpass-api.de/api/interpreter','https://overpass.private.coffee/api/interpreter','https://maps.mail.ru/osm/tools/overpass/api/interpreter'],acs=[];
 const tasks=urls.map(u=>{const ac=new AbortController();acs.push(ac);const to=setTimeout(()=>ac.abort(),28000);return fetch(u,{method:'POST',signal:ac.signal,headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'data='+encodeURIComponent(q)}).then(r=>r.ok?r.json():Promise.reject(Error('server '+r.status))).then(j=>{if(j.remark&&/runtime error|timed out/i.test(j.remark)&&!(j.elements||[]).length)throw Error('server sibuk');return j.elements||[];}).finally(()=>clearTimeout(to));});
 try{const r=await Promise.any(tasks);acs.forEach(a=>a.abort());return r;}catch(e){throw Error('server OpenStreetMap tidak merespons');}}
function drawHubs(hubs,kind){if(!M.toolLayer||!M.map)return;for(const h of hubs)L.marker(h.ll,{icon:L.divIcon({className:'mp-hub',iconSize:[26,26],iconAnchor:[13,13],html:`<div class="mp-hubi" style="--c:${HUBK[kind].c}">${HUBK[kind].ic}</div>`}),zIndexOffset:600}).bindTooltip(esc(h.name)+'<br><small>'+esc(h.sub)+'</small>',{className:'mp-tip',direction:'top'}).addTo(M.toolLayer);}
async function paintTool(){const t=M.toolState,host=M.toolEl;if(!host)return;if(!t){host.hidden=true;host.replaceChildren();M.toolLayer?.clearLayers();return;}host.hidden=false;
 const opts=places(),close=el('button',{class:'btn sm',onclick:()=>{M.toolState=null;paintTool();}},'Tutup'),out=el('div',{class:'mp-tout'},el('div',{class:'mp-calc'},el('i'),'Menghitung rute jalan…'));
 if(t.kind==='dist'){t.a=t.a||(t.key?'s:'+t.key:opts[0].id);t.b=t.b||(opts.find(o=>o.kind==='toko'&&o.id!==t.a)||opts[1]).id;
  const A=opts.find(o=>o.id===t.a)||opts[0],B=opts.find(o=>o.id===t.b)||opts[1];
  host.replaceChildren(el('div',{class:'mp-th'},el('b',{},'📏 Jarak antar toko'),el('label',{},'Dari ',selPlace(t.a,opts,v=>{t.a=v;paintTool();})),el('button',{class:'btn sm',title:'Tukar',onclick:()=>{[t.a,t.b]=[t.b,t.a];paintTool();}},'⇄'),el('label',{},'Ke ',selPlace(t.b,opts,v=>{t.b=v;paintTool();})),close),out);
  if(A.id===B.id){out.replaceChildren(el('p',{class:'sub'},'Pilih dua lokasi yang berbeda.'));return;}
  const [pa,pb]=await Promise.all([A.kind==='bandara'?terminalOf(A.a):A.ll,B.kind==='bandara'?terminalOf(B.a):B.ll]);if(M.toolState!==t)return;
  const r=await road(pa,pb);if(M.toolState!==t)return;const straight=km(pa,pb);drawRoute(r,pa,pb);
  const cards=[approxWarn(A,B),routeCard(r,pa,pb,straight,A.name.replace('✈ ','')+' → '+B.name.replace('✈ ',''))];
  /* bila tidak ada jalan darat: tawarkan kombinasi bandara → bandara */
  if(r===null){const na=AIRPORTS.map(x=>({x,d:km(A.ll,x.ll)})).sort((p,q)=>p.d-q.d)[0].x,nb=AIRPORTS.map(x=>({x,d:km(B.ll,x.ll)})).sort((p,q)=>p.d-q.d)[0].x;
   if(na!==nb){const [ta,tb]=await Promise.all([terminalOf(na),terminalOf(nb)]);const [r1,r2]=await Promise.all([road(A.ll,ta),road(tb,B.ll)]);if(M.toolState!==t)return;const fl=km(na.ll,nb.ll),flm=fl/700*60+30;
    cards.push(el('div',{class:'mp-rc'},el('div',{class:'mp-rh'},el('b',{},'Pilihan lewat udara')),el('ol',{class:'mp-steps'},
     el('li',{},'🚗 '+A.name.replace('✈ ','')+' → '+na.name+' ('+na.code+'): '+(r1?fmtKm(r1.km)+' km · '+fmtRange(r1.min):'± '+fmtKm(km(A.ll,na.ll))+' km')),
     el('li',{},'✈ Penerbangan '+na.code+' → '+nb.code+': ± '+fmtKm(fl)+' km, ± '+fmtT(flm)+' di udara (belum termasuk check-in; cek jadwal & rute langsung/transit di maskapai)'),
     el('li',{},'🚗 '+nb.name+' ('+nb.code+') → '+B.name.replace('✈ ','')+': '+(r2?fmtKm(r2.km)+' km · '+fmtRange(r2.min):'± '+fmtKm(km(nb.ll,B.ll))+' km'))),
     el('p',{class:'sub'},'Barang/kargo juga bisa lewat laut (lihat jalur distribusi di peta).')));}}
  out.replaceChildren(...cards);return;}
 /* V107: terminal bus / pelabuhan → toko */
 if(t.kind==='bus'||t.kind==='port'){const HK=HUBK[t.kind],stO=opts.filter(o=>o.kind==='toko');t.s=t.s||(t.key?'s:'+t.key:stO[0].id);const S1=stO.find(o=>o.id===t.s)||stO[0];
  host.replaceChildren(el('div',{class:'mp-th'},el('b',{},HK.ic+' Dari '+HK.t.toLowerCase()+' ke toko'),el('label',{},'Toko ',selPlace(t.s,stO,v=>{t.s=v;t.pick=null;paintTool();})),close),out);
  out.replaceChildren(el('div',{class:'mp-calc'},el('i'),'Mencari '+HK.t.toLowerCase()+' terdekat di OpenStreetMap…'));
  const gq=`https://www.google.com/maps/search/${encodeURIComponent(t.kind==='bus'?'terminal bus':'pelabuhan')}/@${S1.ll[0]},${S1.ll[1]},11z`;
  let hubs=[];try{hubs=await hubsNear(t.kind,S1.ll);}catch(e){if(M.toolState!==t)return;out.replaceChildren(el('p',{class:'note warn'},'Data '+HK.t.toLowerCase()+' belum bisa dimuat ('+e.message+'). ',el('a',{href:'#',onclick:ev=>{ev.preventDefault();paintTool();}},'Coba lagi'),' · ',el('a',{href:gq,target:'_blank',rel:'noopener'},'Cari di Google Maps')));return;}if(M.toolState!==t)return;
  out.replaceChildren(el('div',{class:'mp-calc'},el('i'),'Menghitung rute jalan dari '+hubs.length+' '+HK.t.toLowerCase()+'…'));
  if(!hubs.length){out.replaceChildren(el('p',{class:'sub'},'Tidak ditemukan '+HK.t.toLowerCase()+' dalam radius '+Math.round(HUB_R[t.kind]/1000)+' km dari '+S1.name+' pada data OpenStreetMap. ',el('a',{href:gq,target:'_blank',rel:'noopener'},'Cari di Google Maps')));return;}
  const rs=await Promise.all(hubs.map(h=>road(h.ll,S1.ll)));if(M.toolState!==t)return;
  const best=rs.map((r,i)=>({r,i})).filter(x=>x.r).sort((a,b)=>a.r.min-b.r.min)[0],pick=t.pick??(best?best.i:0);
  out.replaceChildren(approxWarn(S1),el('p',{class:'sub'},HK.t+' terdekat dari '+S1.name+' (data OpenStreetMap'+(M.pre&&M.pre.hubs?', '+String(M.pre.generated||'').slice(0,10):'')+'). Klik salah satu untuk melihat jalurnya. Waktu tempuh = perkiraan mobil/taksi tanpa macet.'),
   el('div',{class:'mp-airs'},...hubs.map((h,i)=>{const r=rs[i];return el('button',{type:'button',class:'mp-airc'+(i===pick?' on':''),onclick:()=>{t.pick=i;paintTool();}},
    el('b',{},HK.ic+' '+h.name),el('small',{},h.sub+' · '+fmtKm(km(h.ll,S1.ll))+' km garis lurus'+(best&&best.i===i?' · tercepat':'')),
    el('span',{},r?fmtKm(r.km)+' km · '+fmtRange(r.min):r===null?'tidak ada jalan darat':'rute tidak dapat dihitung'),el('a',{href:gdir(h.ll,S1.ll),target:'_blank',rel:'noopener',onclick:e=>e.stopPropagation()},'Buka di Google Maps'));})),
   routeCard(rs[pick],hubs[pick].ll,S1.ll,km(hubs[pick].ll,S1.ll),hubs[pick].name+' → '+S1.name));
  drawRoute(rs[pick],hubs[pick].ll,S1.ll,HK.c);drawHubs(hubs,t.kind);return;}
 /* bandara → toko */
 const stOpts=opts.filter(o=>o.kind==='toko');t.s=t.s||(t.key?'s:'+t.key:stOpts[0].id);const S0=stOpts.find(o=>o.id===t.s)||stOpts[0];
 const near=AIRPORTS.map(a=>({a,d:km(a.ll,S0.ll)})).sort((p,q)=>p.d-q.d).filter((x,i)=>i<2||x.a.code==='UPG').slice(0,3);
 host.replaceChildren(el('div',{class:'mp-th'},el('b',{},'✈ Dari bandara ke toko'),el('label',{},'Toko ',selPlace(t.s,stOpts,v=>{t.s=v;t.pick=null;paintTool();})),close),out);
 const terms=await Promise.all(near.map(x=>terminalOf(x.a)));if(M.toolState!==t)return;const rs=await Promise.all(near.map((x,i)=>road(terms[i],S0.ll)));if(M.toolState!==t)return;
 const best=rs.map((r,i)=>({r,i})).filter(x=>x.r).sort((p,q)=>p.r.min-q.r.min)[0];const pick=t.pick??(best?best.i:0);
 out.replaceChildren(approxWarn(S0),el('p',{class:'sub'},'Bandara terdekat dari '+S0.name+'. Rute dihitung dari terminal penumpang (data OpenStreetMap) lewat jalan raya. Klik salah satu untuk melihat jalurnya di peta. Waktu tempuh = perkiraan mobil/taksi tanpa macet; cek angka terkini di Google Maps.'),
  el('div',{class:'mp-airs'},...near.map((x,i)=>{const r=rs[i],c=el('button',{type:'button',class:'mp-airc'+(i===pick?' on':''),onclick:()=>{t.pick=i;paintTool();}},
   el('b',{},'✈ '+x.a.code+' · '+x.a.name),el('small',{},x.a.city+(best&&best.i===i?' · tercepat':'')),
   el('span',{},r?fmtKm(r.km)+' km · '+fmtRange(r.min):r===null?'tidak ada jalan darat (beda pulau)':'rute tidak dapat dihitung · ± '+fmtKm(x.d)+' km garis lurus'),x.a.note?el('i',{},x.a.note):'');return c;})),
  routeCard(rs[pick],terms[pick],S0.ll,km(terms[pick],S0.ll),near[pick].a.code+' (terminal) → '+S0.name));
 drawRoute(rs[pick],terms[pick],S0.ll,'#7c3aed');}
/* ---------- tabel jarak jalan semua toko (OSRM table) ---------- */
async function matrix(list){const {box,modal}=opsModal('Tabel jarak antar toko'),pts=list.map(s=>M.edit.pending[s.key]||s.ll);
 box.append(el('p',{class:'sub'},'Jarak jalan (km) dan perkiraan waktu mobil antar toko, dihitung dari data jalan OpenStreetMap. "Udara/laut" = tidak tersambung jalan darat (beda pulau); angka abu-abu = garis lurus.'));const hold=el('div',{class:'mp-mx'},el('p',{class:'sub'},'Menghitung…'));box.append(hold);
 let d=null,t=null;await Promise.race([loadPre(),new Promise(r=>setTimeout(r,1500))]);const pre=preRoutes();
 if(pre){const n=pts.length,dd=[],tt=[];let ok=true;for(let i=0;i<n&&ok;i++){dd.push([]);tt.push([]);for(let j=0;j<n;j++){if(i===j){dd[i].push(0);tt[i].push(0);continue;}const r=pre[k5(pts[i])+'|'+k5(pts[j])];if(r===undefined){ok=false;break;}dd[i].push(r?r.km*1000:null);tt[i].push(r?r.min*60:null);}}if(ok){d=dd;t=tt;}}
 if(!d){try{const j=await osrmGet(`/table/v1/driving/${pts.map(p=>p[1]+','+p[0]).join(';')}?annotations=distance,duration`);if(j.code==='Ok'){d=j.distances;t=j.durations;}}catch(e){}}
 const appx=list.filter(s=>!s.exact);if(appx.length)box.insertBefore(el('p',{class:'note warn'},'Titik '+appx.map(s=>s.name).join(', ')+' masih perkiraan — jarak dari/ke toko tersebut bisa meleset sampai beberapa km.'),hold);
 const short=n=>n.replace(/^TIGALAPANKAOS\s+/,'TLK ').replace(/^MAMU\s+/,'MAMU ');
 const tbl=el('table',{class:'mp-mxt','data-enh':'1'},el('thead',{},el('tr',{},el('th',{},''),...list.map(s=>el('th',{},short(s.name))))),el('tbody',{},...list.map((a,i)=>el('tr',{},el('th',{},short(a.name)),...list.map((b,j)=>{if(i===j)return el('td',{class:'mx-0'},'—');const v=d&&d[i][j],tt=t&&t[i][j],sl=km(pts[i],pts[j]);
   if(v==null||(v/1000>sl*4&&sl>80))return el('td',{class:'mx-x',title:'Tidak tersambung jalan darat'},el('span',{},fmtKm(sl)),el('small',{},'udara/laut'));
   return el('td',{title:a.name+' → '+b.name+': '+fmtKm(v/1000)+' km jalan, ± '+fmtT(tt/60)},el('b',{},fmtKm(v/1000)),el('small',{},fmtT(tt/60)));})))));
 hold.replaceChildren(d?tbl:el('p',{class:'note warn'},'Layanan rute jalan tidak dapat dihubungi; coba lagi nanti.'));if(!d)hold.append(tbl);}
M.tool=tool;M.street=street;M.setSv=setSv;M.storeForm=storeForm;
M.show=show;M.hide=()=>{try{window.MAPPOI104&&MAPPOI104.detach();}catch(e){}if(M.map){try{M.map.remove();}catch(e){}M.map=null;}M.markers=new Map();M.edit={on:false,pending:{}};M.toolState=null;};M.zoomTo=k=>{const m=M.markers.get(k);if(m&&M.map)M.map.flyTo(m.getLatLng(),18.5,{duration:1});};
document.head.append(el('style',{id:'map-v103'},`.mp-map{position:relative;z-index:0;isolation:isolate}.mp-toolbar{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;margin:0}@media(max-width:900px){.mp-toolbar{grid-template-columns:repeat(auto-fit,minmax(138px,1fr))}}.mp-fsbtn a{font-size:17px;line-height:30px!important;font-weight:700}.mp-fs.mp-fson{position:fixed;inset:0;z-index:9000;background:var(--bg,#f4f5fb);padding:10px;overflow:auto;display:flex;flex-direction:column;gap:10px}.mp-fs.mp-fson .mp-wrap{flex:1 0 auto;height:calc(100vh - 20px);min-height:calc(100vh - 20px)}.mp-fs.mp-fson .mp-map{height:100%!important;min-height:100%}.mp-fs.mp-fson .mp-side{max-height:calc(100vh - 20px);overflow:auto}html.mp-fsdoc,html.mp-fsdoc body{overflow:hidden}.mp-fs.mp-fson:fullscreen{padding:10px}@media(max-width:860px){.mp-fs.mp-fson .mp-side{display:none}.mp-fs.mp-fson .mp-wrap{display:block}}.mp-toolbar .btn{height:38px;justify-content:center;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:0 10px;font-size:12.5px}.mp-hubi{width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:#fff;border:2.5px solid var(--c);box-shadow:0 2px 6px rgba(0,0,0,.3);font-size:14px}.mp-airc a{font-size:11px;margin-top:2px}.mp-act3 a{font-size:11.5px}.mp-geo{font-size:11px;color:#b45309;margin:6px 0 0}.mp-modern-hi{filter:saturate(.45) brightness(1.04)}.mp-dark-tiles.mp-modern-hi{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9) saturate(.5)}
.mp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 12px}.mp-stat{background:var(--surface);border:1px solid var(--ring);border-radius:12px;padding:10px 14px;display:flex;flex-direction:column}.mp-stat span{font-size:12px;color:var(--ink-2)}.mp-stat b{font-size:20px}
.mp-editbar{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;background:rgba(224,122,63,.10);border:1px solid rgba(224,122,63,.45);border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:13px}.mp-pend{display:flex;flex-direction:column;gap:2px;margin-top:6px;font-size:12px}
.mp-tool{background:var(--surface);border:1px solid var(--ring);border-radius:14px;padding:10px 12px;margin:0 0 10px}.mp-th{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mp-th label{display:flex;gap:6px;align-items:center;font-size:13px}.mp-th select{max-width:260px}.mp-th>button:last-child{margin-left:auto}
.mp-side{display:flex;flex-direction:column;gap:8px;min-height:0}.mp-side>.mp-list{flex:1 1 auto;min-height:120px}.mp-side>.mp-tool,.mp-side>.mp-editbar{flex:0 1 auto;max-height:72%;overflow:auto;margin:0}@media(max-width:860px){.mp-side>.mp-tool,.mp-side>.mp-editbar{max-height:none}}
.mp-toolwide{margin:12px 0 0;padding:14px 16px;border:1px solid var(--ring);border-radius:16px;background:var(--surface);box-shadow:0 6px 24px rgba(15,23,42,.08)}
.mp-toolwide .mp-th{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.mp-toolwide .mp-th>b{font-size:16px;flex:0 0 auto;margin-right:6px}.mp-toolwide .mp-th label{flex:1 1 230px;font-size:13px}.mp-toolwide .mp-th label select{flex:1;min-width:0;max-width:none;height:36px}.mp-toolwide .mp-th>button:last-child{margin-left:auto}
.mp-toolwide .mp-tout{margin-top:12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px;align-items:start}.mp-toolwide .mp-tout>.note,.mp-toolwide .mp-tout>.sub{grid-column:1/-1;margin:0}
.mp-toolwide .mp-rc{padding:12px 14px;background:var(--surface-2)}.mp-toolwide .mp-rh b{font-size:14.5px}.mp-toolwide .mp-rk{gap:22px}.mp-toolwide .mp-rk b{font-size:22px}.mp-toolwide .mp-via{font-size:13px}
.mp-toolwide .mp-airs{grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}.mp-toolwide .mp-airc{padding:10px 12px}.mp-toolwide .mp-airc span{font-size:14px}
.mp-calc{display:flex;gap:8px;align-items:center;font-size:13px;color:var(--ink-2)}.mp-calc i{width:14px;height:14px;border-radius:50%;border:2px solid #7c3aed;border-top-color:transparent;animation:mpspin .8s linear infinite}@keyframes mpspin{to{transform:rotate(360deg)}}
.mp-tout{margin-top:8px;display:grid;gap:8px}.mp-tout>.sub{grid-column:1/-1;margin:0}.mp-rc{border:1px solid var(--ring);border-radius:12px;padding:10px}.mp-rh{margin-bottom:6px}.mp-rk{display:flex;gap:16px;flex-wrap:wrap}.mp-rk div{display:flex;flex-direction:column}.mp-rk small{color:var(--ink-2);font-size:11px}.mp-rk b{font-size:17px}.mp-via{font-size:12.5px;margin:8px 0 4px}.mp-steps{margin:4px 0;padding-left:18px;font-size:13px;display:grid;gap:4px}
.mp-airs{display:grid;gap:6px}.mp-airc{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:2px;border:1px solid var(--ring);border-radius:10px;padding:8px 10px;background:var(--surface);cursor:pointer;font:inherit;color:inherit}.mp-airc.on{border-color:#7c3aed;box-shadow:0 0 0 2px rgba(124,58,237,.2)}.mp-airc small{color:var(--ink-2)}.mp-airc span{font-size:13px;font-weight:600}.mp-airc i{font-size:11.5px;color:#b45309}
.mp-air{width:26px;height:26px;border-radius:50%;background:#7c3aed;color:#fff;display:grid;place-items:center;font-size:14px;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)}.mp-ab{width:22px;height:22px;border-radius:50%;background:#e11d48;color:#fff;display:grid;place-items:center;font:700 12px sans-serif;border:2px solid #fff}.mp-act2{margin-top:4px}
.mp-mx{overflow:auto;max-height:70vh}.mp-mxt{border-collapse:collapse;font-size:11.5px}.mp-mxt th,.mp-mxt td{border:1px solid var(--ring);padding:4px 6px;text-align:center;white-space:nowrap}.mp-mxt td b,.mp-mxt td small,.mp-mxt td span{display:block}.mp-mxt td small{color:var(--ink-2);font-size:10px}.mp-mxt .mx-x{color:var(--ink-2);background:var(--surface-2)}.mp-mxt thead th{position:sticky;top:0;background:var(--surface-2)}.mp-mxt tbody th{text-align:left;position:sticky;left:0;background:var(--surface-2)}
.mp-dark-tiles{filter:invert(1) hue-rotate(180deg) brightness(.85) contrast(.9)}
.mp-bar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px}.mp-bar input{flex:1 1 220px;min-width:0}
.mp-wrap{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;height:min(calc(100vh - 300px),640px);min-height:420px}
.mp-map{border-radius:16px;overflow:hidden;border:1px solid var(--ring);min-height:0;background:var(--surface-2)}
.mp-list{overflow:auto;border:1px solid var(--ring);border-radius:16px;background:var(--surface);padding:6px}
.mp-gh{font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--ink-2);padding:10px 10px 4px}
.mp-item{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;background:transparent;border:0;border-radius:10px;padding:8px 10px;cursor:pointer;color:var(--ink);font:inherit}.mp-item:hover,.mp-item:focus-visible{background:var(--accent-soft,rgba(91,91,214,.10));outline:none}
.mp-item b{display:block;font-size:13px}.mp-item small{display:block;font-size:12px;color:var(--ink-2);line-height:1.35}.mp-item .mp-km{margin-top:2px}.mp-dot{width:10px;height:10px;border-radius:50%;margin-top:4px;flex:0 0 10px}
.mp-pin{background:none;border:0}.mp-drop{width:30px;height:30px;margin:0 2px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:var(--c);box-shadow:0 4px 10px rgba(0,0,0,.28);display:flex;align-items:center;justify-content:center;border:2px solid #fff;animation:mpdrop .5s ease-out}.mp-drop span{transform:rotate(45deg);color:#fff;font:700 13px system-ui}
.mp-shadow{width:14px;height:5px;margin:4px auto 0;border-radius:50%;background:rgba(0,0,0,.25)}@keyframes mpdrop{from{transform:translateY(-14px) rotate(-45deg);opacity:0}}
.mp-modes{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:center;margin:0 0 10px;font-size:13px}.mp-mode{display:inline-flex;gap:6px;align-items:center;cursor:pointer}.mp-mline{display:inline-block;width:26px;height:0;border-top:3px solid var(--c)}.mp-l-laut{border-top-style:dashed}.mp-l-udara{border-top-style:dotted}
.mp-route.mp-laut,.mp-route.mp-udara{animation:mpflow 2.4s linear infinite}.mp-route.mp-darat{stroke-linecap:round}@keyframes mpflow{to{stroke-dashoffset:-36}}
.mp-veh span{display:flex;width:22px;height:22px;border-radius:50%;align-items:center;justify-content:center;font-size:12px;color:#fff;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.3)}
.mp-dc{width:36px;height:36px;border-radius:10px;background:#111827;color:#fff;font:800 12px system-ui;display:flex;align-items:center;justify-content:center;border:3px solid #fbbf24;box-shadow:0 4px 12px rgba(0,0,0,.35)}
.mp-zoomin{margin-top:8px;width:100%;border:1px solid #d6d8e1;background:#f8f9fc;border-radius:8px;padding:6px;font:600 12px var(--font,system-ui);cursor:pointer}.mp-act a:nth-child(3){background:#b45309}
.leaflet-control-layers{border-radius:12px!important;border:1px solid var(--ring)!important;font:12px var(--font,system-ui)}
.mp-city{pointer-events:none}.mp-city span{position:absolute;left:0;top:6px;transform:translateX(-50%);white-space:nowrap;background:var(--surface);color:var(--ink);border:1px solid var(--ring);border-radius:999px;padding:2px 9px;font:700 11px var(--font,system-ui);box-shadow:0 2px 6px rgba(0,0,0,.18)}.mp-z .mp-city{display:none}
.mp-tip{background:var(--surface);color:var(--ink);border:1px solid var(--ring);border-radius:8px;font-weight:600;font-size:11px;box-shadow:0 2px 6px rgba(0,0,0,.15);padding:2px 7px}.mp-tip:before{display:none}
.mp-popwrap .leaflet-popup-content-wrapper{border-radius:14px;padding:0;overflow:hidden}.mp-popwrap .leaflet-popup-content{margin:0;width:280px!important}.mp-pop{padding:0 14px 12px;font:13px/1.45 var(--font,system-ui)}.mp-pop b{font-size:14px;display:block;margin-top:8px}.mp-pop p{margin:4px 0 8px;color:#555}
.mp-pop-h{margin:0 -14px;padding:6px 14px;background:var(--c);color:#fff;font-size:11px;font-weight:700;letter-spacing:.06em}.mp-chips{display:flex;flex-wrap:wrap;gap:4px}.mp-chips span{font-size:11px;background:#eef0f6;border-radius:999px;padding:2px 8px}.mp-chips .mp-approx{background:#fdf2d8;color:#8a5a00}
.mp-act{display:flex;gap:6px;margin-top:10px}.mp-act a{flex:1;text-align:center;border-radius:8px;padding:6px 8px;background:#4f46e5;color:#fff!important;text-decoration:none;font-weight:600;font-size:12px}.mp-act a+a{background:#0f766e}
.mp-edit{display:grid;gap:8px;max-height:55vh;overflow:auto}.mp-erow{display:grid;grid-template-columns:190px minmax(140px,1fr) auto;gap:8px;align-items:center;font-size:13px}.mp-emodes{display:flex;gap:10px}.mp-emodes label{display:inline-flex;gap:4px;align-items:center}.mp-note{margin-top:8px}
@media(max-width:860px){.mp-wrap{grid-template-columns:1fr;height:auto}.mp-map{height:62vh}.mp-list{max-height:none}.mp-erow{grid-template-columns:1fr}}`));
})();
