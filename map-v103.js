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
const brandOf=n=>/MAMU/i.test(n)?'MAMU':/TIGALAPAN/i.test(n)?'TIGALAPAN':'OTHER';
const brandLbl=s=>s.brand==='MAMU'?'MAMU':s.brand==='TIGALAPAN'?'TIGALAPANKAOS':String(s.name||'').toUpperCase();
const BRAND_C={MAMU:'#e07a3f',TIGALAPAN:'#5b5bd6',OTHER:'#0e9f6e'};
const SPV_N={ILHAM:'Ilham · SPV Area 1',ZULTAN:'Zultan · SPV Area 2'};
function overrides(){try{return JSON.parse(S.settings?.[KEY]||'{}')||{};}catch{return {};}}
M.km=(a,b)=>km(a,b);function km(a,b){const R=6371,t=x=>x*Math.PI/180,dl=t(b[0]-a[0]),dn=t(b[1]-a[1]),h=Math.sin(dl/2)**2+Math.cos(t(a[0]))*Math.cos(t(b[0]))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
function cityOf(n){return norm(n).replace(/^(MAMU|TIGALAPANKAOS)\s+/,'').replace('BTP','MAKASSAR (BTP)').replace('TAMALATE','MAKASSAR (TAMALATE)');}
const nk=n=>String(n||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/,'TIGALAPANKAOS').replace(/[^A-Z0-9]/g,'');
const BASEK=Object.fromEntries(Object.entries(BASE).map(([k,v])=>[nk(k),v])),EXACTK=new Set([...EXACT].map(nk));
function stores(){
 /* sumber alamat sama dengan menu Google Review (bawaan + perubahan di aplikasi) */
 const src=typeof reviewAllStores==='function'?reviewAllStores().filter(s=>s.active!==false):(typeof REVIEW_MAP_DEFAULTS!=='undefined'?REVIEW_MAP_DEFAULTS:[]);
 const ov=overrides(),list=[];M.missing=[];
 for(const r of src){const k=nk(r.name),o=ov[k],ll=o?[o[0],o[1]]:(Number.isFinite(+r.lat)&&Number.isFinite(+r.lng)&&r.lat!==''?[+r.lat,+r.lng]:BASEK[k]);if(!ll){const sm=(S.stores||[]).find(s=>nk(s.name)===k)||r;M.missing.push({key:k,name:r.name,brand:brandOf(r.name),spv:String(sm.spv||'').toUpperCase(),address:r.address||'',url:r.maps_url||''});continue;}
  const st=(S.stores||[]).find(s=>nk(s.name)===k)||r;
  list.push({key:k,name:r.name,store_id:st.id,brand:brandOf(r.name),spv:String(st.spv||'').toUpperCase(),address:r.address||'',url:r.maps_url||'',ll,exact:!!o||(Number.isFinite(+r.lat)&&r.lat!=='')||EXACTK.has(k),city:cityOf(r.name),dist:km(HQ,ll)});}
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
function modernLayer(at){const base=L.tileLayer(tileUrl(),{maxZoom:19,maxNativeZoom:16,attribution:'Peta dasar &copy; Esri, '+at}),ref=L.tileLayer(refUrl(),{maxZoom:19,maxNativeZoom:16}),
  roads=L.tileLayer(ESRI+'Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,opacity:dark()?0.35:0.55}),g=L.layerGroup([base,roads,ref]);
 let err=0,ok=0,fell=false;const fb=()=>{if(fell)return;fell=true;const m=g._map;g.clearLayers();g.addLayer(L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:at+' contributors',className:dark()?'mp-dark-tiles':''}));};
 base.on('tileload',()=>ok++);base.on('tileerror',()=>{err++;if(err>=4&&ok===0)fb();});setTimeout(()=>{if(ok===0&&g._map)fb();},6000);
 g.setTheme=()=>{if(fell)return;base.setUrl(tileUrl());ref.setUrl(refUrl());roads.setOpacity(dark()?0.35:0.55);};return g;}
function baseLayers(){const at='&copy; OpenStreetMap';return {
 'Modern':modernLayer(at),
 'Jalan (seperti Google Maps)':L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:at+' contributors'}),
 'Satelit':L.layerGroup([L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Citra &copy; Esri, Maxar, Earthstar Geographics'}),
   L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,opacity:0.9}),
   L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:19})])};}
function routeOv(){try{return JSON.parse(S.settings?.[RKEY]||'{}')||{};}catch{return {};}}
function modesOf(s){const o=routeOv()[s.key];if(Array.isArray(o))return o.filter(m=>MODES[m]);return ROUTE_BASE[Object.keys(ROUTE_BASE).find(k=>nk(k)===s.key)]||['darat'];}
/* garis melengkung lembut antara titik (agar jalur laut/udara tidak tumpang tindih dengan darat) */
function arc(a,b,bend){const n=24,mx=(a[0]+b[0])/2,my=(a[1]+b[1])/2,dx=b[0]-a[0],dy=b[1]-a[1],cx=mx-dy*bend,cy=my+dx*bend,out=[];for(let i=0;i<=n;i++){const t=i/n,u=1-t;out.push([u*u*a[0]+2*u*t*cx+t*t*b[0],u*u*a[1]+2*u*t*cy+t*t*b[1]]);}return out;}
function routePath(s,mode){const legs=(LEGS[Object.keys(LEGS).find(k=>nk(k)===s.key)]||{})[mode];const pts=legs?[...legs,s.ll]:[DC,s.ll];const bend=mode==='udara'?0.18:mode==='laut'?-0.12:0.04;const out=[];for(let i=1;i<pts.length;i++){const seg=arc(pts[i-1],pts[i],mode==='darat'?0.03:bend);if(i>1)seg.shift();out.push(...seg);}return out;}
function pathKm(pts){let d=0;for(let i=1;i<pts.length;i++)d+=km(pts[i-1],pts[i]);return d;}
function pin(s){const c=BRAND_C[s.brand];return L.divIcon({className:'mp-pin',iconSize:[34,44],iconAnchor:[17,42],popupAnchor:[0,-38],
 html:`<div class="mp-drop" style="--c:${c}"><span>${s.brand==='MAMU'?'M':'T'}</span></div><div class="mp-shadow"></div>`});}
function popup(s){const g=`https://www.google.com/maps/dir/?api=1&destination=${s.ll[0]},${s.ll[1]}`;
 return `<div class="mp-pop"><div class="mp-pop-h" style="--c:${BRAND_C[s.brand]}">${esc(brandLbl(s))}</div><b>${esc(s.name)}</b>
 <p>${esc(s.address||'Alamat belum diisi')}</p><div class="mp-chips"><span>${esc(SPV_N[s.spv]||'SPV belum diatur')}</span><span>${s.dist<1?'Kantor pusat':Math.round(s.dist).toLocaleString('id-ID')+' km dari Makassar'}</span>${s.exact?'':'<span class="mp-approx">titik perkiraan</span>'}</div>
 <div class="mp-chips" style="margin-top:6px">${modesOf(s).map(m=>`<span style="background:${MODES[m].c}22;color:${MODES[m].c}">${MODES[m].icon} ${MODES[m].t}</span>`).join('')}</div>
 <div class="mp-act">${s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener">Google Maps</a>`:''}<a href="${g}" target="_blank" rel="noopener">Rute</a><a href="#" onclick="MAP103.street('${s.key}');return false">Street View</a></div>
 <div class="mp-act mp-act2"><a href="#" onclick="MAP103.tool('dist','${s.key}');return false">📏 Jarak ke toko lain</a><a href="#" onclick="MAP103.tool('air','${s.key}');return false">✈ Dari bandara</a><a href="#" onclick="MAPPOI104.open('${s.key}');return false">🏪 Sekitar</a></div>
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
  for(const s of miss)host.append(el('div',{class:'mp-item mp-miss'},el('span',{class:'mp-dot',style:'background:'+BRAND_C[s.brand]}),el('div',{},el('b',{},s.name),el('small',{},s.address||'Alamat belum diisi di menu Google Review'),
   el('span',{class:'rowline',style:'gap:6px;margin-top:4px'},el('button',{class:'btn sm',type:'button',onclick:()=>placeOnMap(s)},'📍 Klik di peta'),el('button',{class:'btn sm',type:'button',onclick:()=>editCoords(M.list||list,s.key)},'Isi lat, lng')))));}
 const groups=[['ILHAM','Area 1 · SPV Ilham'],['ZULTAN','Area 2 · SPV Zultan'],['','Belum ada SPV']];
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
  el('div',{class:'phead'},el('div',{},el('h1',{},'Peta Toko'),el('p',{},'Lokasi semua cabang MAMU & TIGALAPANKAOS · klik penanda atau daftar untuk alamat, SPV, dan rute.')),el('span',{class:'spacer'}),
   el('button',{class:'btn sm',onclick:()=>editCoords(list)},'Atur titik & jalur'),el('button',{class:'btn sm mp-editbtn',onclick:toggleEdit},M.edit.on?'Selesai geser':'✋ Geser penanda'),el('button',{class:'btn sm',onclick:()=>tool('dist')},'📏 Jarak antar toko'),el('button',{class:'btn sm',onclick:()=>tool('air')},'✈ Bandara → toko'),el('button',{class:'btn sm',onclick:()=>matrix(list)},'Tabel jarak'),el('button',{class:'btn sm',onclick:()=>window.MAPPOI104?.open()},'🏪 Sekitar toko'),el('button',{class:'btn sm',onclick:()=>document.getElementById('hd-v104')?.scrollIntoView({behavior:'smooth'})},'📅 Hari besar')),
  el('div',{class:'mp-stats'},...[['Toko',list.length],['Kota/kabupaten',cities.size],['MAMU',list.filter(s=>s.brand==='MAMU').length],['TIGALAPANKAOS',list.filter(s=>s.brand==='TIGALAPAN').length],...(list.some(s=>s.brand==='OTHER')||M.missing.length?[['Brand lain',list.filter(s=>s.brand==='OTHER').length+M.missing.filter(s=>s.brand==='OTHER').length]]:[]),['Terjauh dari Makassar',far.dist?Math.round(far.dist).toLocaleString('id-ID')+' km · '+far.city:'—']].map(([k,v])=>el('div',{class:'mp-stat'},el('span',{},k),el('b',{},String(v))))),
  el('div',{class:'mp-bar'},q,sel('mp-brand',[['','Semua brand'],['MAMU','MAMU'],['TIGALAPAN','TIGALAPANKAOS'],['OTHER','Brand lain (mis. Bajuta)']],M.f.brand,v=>{M.f.brand=v;refresh();}),sel('mp-spv',[['','Semua SPV'],['ILHAM','SPV Ilham (Area 1)'],['ZULTAN','SPV Zultan (Area 2)']],M.f.spv,v=>{M.f.spv=v;refresh();}),
   el('button',{class:'btn sm',onclick:()=>{M.f={brand:'',spv:'',q:'',modes:{darat:true,laut:true,udara:true}};show();}},'Tampilkan semua')),
  el('div',{class:'mp-modes',role:'group','aria-label':'Jalur distribusi'},el('b',{},'Jalur distribusi dari DC:'),...Object.entries(MODES).map(([k,m])=>{const c=el('input',{type:'checkbox'});c.checked=!!M.f.modes[k];c.onchange=()=>{M.f.modes[k]=c.checked;refresh();};return el('label',{class:'mp-mode'},c,el('i',{style:`--c:${m.c}`,class:'mp-mline mp-l-'+k}),m.icon+' '+m.t);})),
  M.poiBar=el('div',{class:'mp-poibar'}),
  el('div',{class:'mp-wrap'},mapEl,el('div',{class:'mp-side'},M.editEl=el('div',{class:'mp-editbar',hidden:''}),M.toolEl=el('div',{class:'mp-tool',hidden:''}),M.poiSide=el('div',{class:'mp-poiside',hidden:''}),side)),
  el('p',{class:'sub mp-note'},'Peta © Esri · © OpenStreetMap contributors. Titik bertanda "perkiraan" dibuat dari alamat; Master dapat menyesuaikan titik dan jalur lewat tombol Atur titik & jalur. Jalur adalah gambaran rute (bukan rute jalan sebenarnya); jarak & waktu perkiraan.'));
 let t=null;q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{M.f.q=q.value.trim();refresh();},200);};
 function refresh(){const vis=draw(list)||[];listPanel(side,list,vis);}
 try{await loadLeaflet();}catch(e){mapEl.replaceChildren(el('div',{class:'note warn',style:'margin:16px'},e.message));listPanel(side,list,list);return;}
 if(!mapEl.isConnected)return;
 if(M.map){M.map.remove();M.map=null;}
 M.map=L.map(mapEl,{zoomControl:true,scrollWheelZoom:true,attributionControl:true,worldCopyJump:false}).setView([-2.6,120.6],6);
 const bl=baseLayers();M.tiles=bl['Modern'];(bl[M.base]||M.tiles).addTo(M.map);
 L.control.layers(bl,null,{position:'topright',collapsed:false}).addTo(M.map);M.map.on('baselayerchange',e=>{M.base=e.name;});
 M.routes=L.layerGroup().addTo(M.map);M.layer=L.layerGroup().addTo(M.map);M.toolLayer=L.layerGroup().addTo(M.map);M.list=list;airMarkers();
 L.marker(DC,{icon:L.divIcon({className:'mp-pin',iconSize:[36,36],iconAnchor:[18,18],html:'<div class="mp-dc">DC</div>'}),title:'DC Makassar'}).bindTooltip('DC / gudang distribusi Makassar (titik awal semua jalur)',{className:'mp-tip',direction:'right'}).addTo(M.map);
 const zc=()=>mapEl.classList.toggle('mp-z',M.map.getZoom()>=10);M.map.on('zoomend',zc);
 refresh();zc();setTimeout(()=>M.map&&M.map.invalidateSize(),120);
 try{window.MAPPOI104&&MAPPOI104.attach(M,list);}catch(e){console.warn('poi',e);}
 try{window.HOLIDAY104&&HOLIDAY104.mount(p,list);}catch(e){console.warn('hari besar',e);}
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
/* rute jalan sebenarnya (OSRM, data jalan OpenStreetMap, gratis tanpa kunci) */
const OSRM='https://router.project-osrm.org',RC=new Map();
function road(a,b){const k=a.join()+'|'+b.join();if(RC.has(k))return RC.get(k);
 const pr=fetch(`${OSRM}/route/v1/driving/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson&steps=true`).then(r=>r.json()).then(j=>{
  if(j.code!=='Ok'||!j.routes?.length)return null;const r=j.routes[0],roads=new Map();let ferry=0;
  for(const leg of r.legs)for(const st of leg.steps){if(st.mode==='ferry'){ferry+=st.distance;continue;}const n=[st.ref,st.name].filter(Boolean).join(' · ').trim();if(n)roads.set(n,(roads.get(n)||0)+st.distance);}
  return {km:r.distance/1000,min:r.duration/60,line:r.geometry.coordinates.map(c=>[c[1],c[0]]),roads:[...roads].sort((x,y)=>y[1]-x[1]).slice(0,4).map(x=>x[0]),ferryKm:ferry/1000};
 }).catch(()=>{RC.delete(k);return undefined;});RC.set(k,pr);return pr;}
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
/* ---------- Street View: titik dirapatkan ke jalan terdekat (foto Street View hanya ada di jalan) & kamera menghadap toko ---------- */
async function street(k){const s=(M.list||stores()).find(x=>x.key===k);if(!s)return;const w=window.open('about:blank','_blank');let at=s.ll,head=0;
 try{if(w)w.document.write('<p style="font:16px sans-serif;padding:24px">Mencari titik Street View terdekat dari jalan…</p>');}catch(e){}
 try{const j=await fetch(`${OSRM}/nearest/v1/driving/${s.ll[1]},${s.ll[0]}?number=1`).then(r=>r.json());const wp=j.waypoints&&j.waypoints[0];if(j.code==='Ok'&&wp&&wp.distance<400){at=[wp.location[1],wp.location[0]];head=Math.round(bearing(at,s.ll));}}catch(e){}
 const u=`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${at[0].toFixed(6)},${at[1].toFixed(6)}&heading=${head}&pitch=0&fov=80`;
 if(w)w.location.href=u;else location.href=u;}
/* ---------- panel alat: jarak antar toko & bandara → toko ---------- */
function tool(kind,key){M.toolState={kind,key};paintTool();document.getElementById('mp-map')?.scrollIntoView({block:'nearest',behavior:'smooth'});}
function selPlace(val,opts,on){const s=el('select',{});const g1=el('optgroup',{label:'Toko'}),g2=el('optgroup',{label:'Bandara'});for(const o of opts)(o.kind==='toko'?g1:g2).append(el('option',{value:o.id,selected:o.id===val?'':null},o.name));s.append(g1);if(opts.some(o=>o.kind!=='toko'))s.append(g2);s.onchange=()=>on(s.value);return s;}
function drawRoute(r,a,b,c){if(!M.toolLayer)return;M.toolLayer.clearLayers();const pts=r&&r.line?r.line:[a,b];
 L.polyline(pts,{color:'#fff',weight:8,opacity:.9}).addTo(M.toolLayer);L.polyline(pts,{color:c||'#e11d48',weight:5,opacity:.95,dashArray:r&&r.line?null:'6 8'}).addTo(M.toolLayer);
 for(const [p,t] of [[a,'A'],[b,'B']])L.marker(p,{interactive:false,icon:L.divIcon({className:'mp-pin',iconSize:[22,22],iconAnchor:[11,11],html:`<div class="mp-ab">${t}</div>`})}).addTo(M.toolLayer);
 M.map.fitBounds(L.latLngBounds(pts).pad(0.2),{maxZoom:15});}
function routeCard(r,a,b,straight,title){const box=el('div',{class:'mp-rc'});box.append(el('div',{class:'mp-rh'},el('b',{},title)));
 if(r===undefined){box.append(el('p',{class:'note warn'},'Layanan rute jalan sedang tidak dapat dihubungi. Jarak garis lurus: '+fmtKm(straight)+' km. Cek rute pasti lewat Google Maps.'));}
 else if(r===null){box.append(el('p',{},'Tidak ada jalur darat yang tersambung (beda pulau). Jarak garis lurus ± '+fmtKm(straight)+' km — gunakan jalur laut atau udara.'));}
 else{box.append(el('div',{class:'mp-rk'},el('div',{},el('small',{},'Jarak jalan'),el('b',{},fmtKm(r.km)+' km')),el('div',{},el('small',{},'Waktu tempuh mobil'),el('b',{},fmtRange(r.min))),el('div',{},el('small',{},'Garis lurus'),el('b',{},fmtKm(straight)+' km'))),
   r.roads.length?el('p',{class:'mp-via'},'Lewat: ',...r.roads.flatMap((n,i)=>[i?' → ':'',el('b',{},n)])):'',r.ferryKm>0.5?el('p',{class:'note'},'⛴ Termasuk penyeberangan ferry ± '+fmtKm(r.ferryKm)+' km — waktu tunggu kapal belum dihitung.'):'');}
 box.append(el('div',{class:'mp-act'},el('a',{href:gdir(a,b),target:'_blank',rel:'noopener'},'Buka rute di Google Maps (lalu lintas terkini)')));return box;}
async function paintTool(){const t=M.toolState,host=M.toolEl;if(!host)return;if(!t){host.hidden=true;host.replaceChildren();M.toolLayer?.clearLayers();return;}host.hidden=false;
 const opts=places(),close=el('button',{class:'btn sm',onclick:()=>{M.toolState=null;paintTool();}},'Tutup'),out=el('div',{class:'mp-tout'},el('p',{class:'sub'},'Menghitung rute jalan…'));
 if(t.kind==='dist'){t.a=t.a||(t.key?'s:'+t.key:opts[0].id);t.b=t.b||(opts.find(o=>o.kind==='toko'&&o.id!==t.a)||opts[1]).id;
  const A=opts.find(o=>o.id===t.a)||opts[0],B=opts.find(o=>o.id===t.b)||opts[1];
  host.replaceChildren(el('div',{class:'mp-th'},el('b',{},'📏 Jarak antar toko'),el('label',{},'Dari ',selPlace(t.a,opts,v=>{t.a=v;paintTool();})),el('button',{class:'btn sm',title:'Tukar',onclick:()=>{[t.a,t.b]=[t.b,t.a];paintTool();}},'⇄'),el('label',{},'Ke ',selPlace(t.b,opts,v=>{t.b=v;paintTool();})),close),out);
  if(A.id===B.id){out.replaceChildren(el('p',{class:'sub'},'Pilih dua lokasi yang berbeda.'));return;}
  const r=await road(A.ll,B.ll);if(M.toolState!==t)return;const straight=km(A.ll,B.ll);drawRoute(r,A.ll,B.ll);
  const cards=[routeCard(r,A.ll,B.ll,straight,A.name.replace('✈ ','')+' → '+B.name.replace('✈ ',''))];
  /* bila tidak ada jalan darat: tawarkan kombinasi bandara → bandara */
  if(r===null){const na=AIRPORTS.map(x=>({x,d:km(A.ll,x.ll)})).sort((p,q)=>p.d-q.d)[0].x,nb=AIRPORTS.map(x=>({x,d:km(B.ll,x.ll)})).sort((p,q)=>p.d-q.d)[0].x;
   if(na!==nb){const [r1,r2]=await Promise.all([road(A.ll,na.ll),road(nb.ll,B.ll)]);if(M.toolState!==t)return;const fl=km(na.ll,nb.ll),flm=fl/700*60+30;
    cards.push(el('div',{class:'mp-rc'},el('div',{class:'mp-rh'},el('b',{},'Pilihan lewat udara')),el('ol',{class:'mp-steps'},
     el('li',{},'🚗 '+A.name.replace('✈ ','')+' → '+na.name+' ('+na.code+'): '+(r1?fmtKm(r1.km)+' km · '+fmtRange(r1.min):'± '+fmtKm(km(A.ll,na.ll))+' km')),
     el('li',{},'✈ Penerbangan '+na.code+' → '+nb.code+': ± '+fmtKm(fl)+' km, ± '+fmtT(flm)+' di udara (belum termasuk check-in; cek jadwal & rute langsung/transit di maskapai)'),
     el('li',{},'🚗 '+nb.name+' ('+nb.code+') → '+B.name.replace('✈ ','')+': '+(r2?fmtKm(r2.km)+' km · '+fmtRange(r2.min):'± '+fmtKm(km(nb.ll,B.ll))+' km'))),
     el('p',{class:'sub'},'Barang/kargo juga bisa lewat laut (lihat jalur distribusi di peta).')));}}
  out.replaceChildren(...cards);return;}
 /* bandara → toko */
 const stOpts=opts.filter(o=>o.kind==='toko');t.s=t.s||(t.key?'s:'+t.key:stOpts[0].id);const S0=stOpts.find(o=>o.id===t.s)||stOpts[0];
 const near=AIRPORTS.map(a=>({a,d:km(a.ll,S0.ll)})).sort((p,q)=>p.d-q.d).filter((x,i)=>i<2||x.a.code==='UPG').slice(0,3);
 host.replaceChildren(el('div',{class:'mp-th'},el('b',{},'✈ Dari bandara ke toko'),el('label',{},'Toko ',selPlace(t.s,stOpts,v=>{t.s=v;t.pick=null;paintTool();})),close),out);
 const rs=await Promise.all(near.map(x=>road(x.a.ll,S0.ll)));if(M.toolState!==t)return;
 const best=rs.map((r,i)=>({r,i})).filter(x=>x.r).sort((p,q)=>p.r.min-q.r.min)[0];const pick=t.pick??(best?best.i:0);
 out.replaceChildren(el('p',{class:'sub'},'Bandara terdekat dari '+S0.name+'. Klik salah satu untuk melihat jalurnya di peta. Waktu tempuh adalah perkiraan berkendara mobil/taksi/ojek online; lalu lintas & cuaca belum dihitung.'),
  el('div',{class:'mp-airs'},...near.map((x,i)=>{const r=rs[i],c=el('button',{type:'button',class:'mp-airc'+(i===pick?' on':''),onclick:()=>{t.pick=i;paintTool();}},
   el('b',{},'✈ '+x.a.code+' · '+x.a.name),el('small',{},x.a.city+(best&&best.i===i?' · tercepat':'')),
   el('span',{},r?fmtKm(r.km)+' km · '+fmtRange(r.min):r===null?'tidak ada jalan darat (beda pulau)':'rute tidak dapat dihitung · ± '+fmtKm(x.d)+' km garis lurus'),x.a.note?el('i',{},x.a.note):'');return c;})),
  routeCard(rs[pick],near[pick].a.ll,S0.ll,near[pick].d,near[pick].a.code+' → '+S0.name));
 drawRoute(rs[pick],near[pick].a.ll,S0.ll,'#7c3aed');}
/* ---------- tabel jarak jalan semua toko (OSRM table) ---------- */
async function matrix(list){const {box,modal}=opsModal('Tabel jarak antar toko'),pts=list.map(s=>M.edit.pending[s.key]||s.ll);
 box.append(el('p',{class:'sub'},'Jarak jalan (km) dan perkiraan waktu mobil antar toko, dihitung dari data jalan OpenStreetMap. "Udara/laut" = tidak tersambung jalan darat (beda pulau); angka abu-abu = garis lurus.'));const hold=el('div',{class:'mp-mx'},el('p',{class:'sub'},'Menghitung…'));box.append(hold);
 let d=null,t=null;try{const j=await fetch(`${OSRM}/table/v1/driving/${pts.map(p=>p[1]+','+p[0]).join(';')}?annotations=distance,duration`).then(r=>r.json());if(j.code==='Ok'){d=j.distances;t=j.durations;}}catch(e){}
 const short=n=>n.replace(/^TIGALAPANKAOS\s+/,'TLK ').replace(/^MAMU\s+/,'MAMU ');
 const tbl=el('table',{class:'mp-mxt','data-enh':'1'},el('thead',{},el('tr',{},el('th',{},''),...list.map(s=>el('th',{},short(s.name))))),el('tbody',{},...list.map((a,i)=>el('tr',{},el('th',{},short(a.name)),...list.map((b,j)=>{if(i===j)return el('td',{class:'mx-0'},'—');const v=d&&d[i][j],tt=t&&t[i][j],sl=km(pts[i],pts[j]);
   if(v==null||(v/1000>sl*4&&sl>80))return el('td',{class:'mx-x',title:'Tidak tersambung jalan darat'},el('span',{},fmtKm(sl)),el('small',{},'udara/laut'));
   return el('td',{title:a.name+' → '+b.name+': '+fmtKm(v/1000)+' km jalan, ± '+fmtT(tt/60)},el('b',{},fmtKm(v/1000)),el('small',{},fmtT(tt/60)));})))));
 hold.replaceChildren(d?tbl:el('p',{class:'note warn'},'Layanan rute jalan tidak dapat dihubungi; coba lagi nanti.'));if(!d)hold.append(tbl);}
M.tool=tool;M.street=street;
M.show=show;M.hide=()=>{try{window.MAPPOI104&&MAPPOI104.detach();}catch(e){}if(M.map){try{M.map.remove();}catch(e){}M.map=null;}M.markers=new Map();M.edit={on:false,pending:{}};M.toolState=null;};M.zoomTo=k=>{const m=M.markers.get(k);if(m&&M.map)M.map.flyTo(m.getLatLng(),17,{duration:1});};
document.head.append(el('style',{id:'map-v103'},`.mp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 12px}.mp-stat{background:var(--surface);border:1px solid var(--ring);border-radius:12px;padding:10px 14px;display:flex;flex-direction:column}.mp-stat span{font-size:12px;color:var(--ink-2)}.mp-stat b{font-size:20px}
.mp-editbar{display:flex;gap:12px;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;background:rgba(224,122,63,.10);border:1px solid rgba(224,122,63,.45);border-radius:12px;padding:10px 12px;margin:0 0 10px;font-size:13px}.mp-pend{display:flex;flex-direction:column;gap:2px;margin-top:6px;font-size:12px}
.mp-tool{background:var(--surface);border:1px solid var(--ring);border-radius:14px;padding:10px 12px;margin:0 0 10px}.mp-th{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mp-th label{display:flex;gap:6px;align-items:center;font-size:13px}.mp-th select{max-width:260px}.mp-th>button:last-child{margin-left:auto}
.mp-side{display:flex;flex-direction:column;gap:8px;min-height:0}.mp-side>.mp-list{flex:1 1 auto;min-height:120px}.mp-side>.mp-tool,.mp-side>.mp-editbar{flex:0 1 auto;max-height:72%;overflow:auto;margin:0}@media(max-width:860px){.mp-side>.mp-tool,.mp-side>.mp-editbar{max-height:none}}@media(min-width:861px){.mp-wrap:has(.mp-tool:not([hidden])){grid-template-columns:minmax(0,1fr) 380px}}
.mp-th>b{flex-basis:100%}.mp-th label{flex:1 1 140px}.mp-th label select{flex:1;min-width:0;max-width:none}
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
