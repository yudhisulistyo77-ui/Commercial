/* V103 · Peta Toko — visualisasi peta modern semua cabang (menggantikan menu PICA di navigasi).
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
const M=window.MAP103={map:null,layer:null,markers:new Map(),f:{brand:'',spv:'',q:'',modes:{darat:true,laut:true,udara:true}}};
const norm=s=>String(s||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/,'TIGALAPANKAOS').replace(/\s+/g,' ').trim();
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const brandOf=n=>/MAMU/i.test(n)?'MAMU':'TIGALAPAN';
const BRAND_C={MAMU:'#e07a3f',TIGALAPAN:'#5b5bd6'};
const SPV_N={ILHAM:'Ilham · SPV Area 1',ZULTAN:'Zultan · SPV Area 2'};
function overrides(){try{return JSON.parse(S.settings?.[KEY]||'{}')||{};}catch{return {};}}
function km(a,b){const R=6371,t=x=>x*Math.PI/180,dl=t(b[0]-a[0]),dn=t(b[1]-a[1]),h=Math.sin(dl/2)**2+Math.cos(t(a[0]))*Math.cos(t(b[0]))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(h));}
function cityOf(n){return norm(n).replace(/^(MAMU|TIGALAPANKAOS)\s+/,'').replace('BTP','MAKASSAR (BTP)').replace('TAMALATE','MAKASSAR (TAMALATE)');}
const nk=n=>String(n||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/,'TIGALAPANKAOS').replace(/[^A-Z0-9]/g,'');
const BASEK=Object.fromEntries(Object.entries(BASE).map(([k,v])=>[nk(k),v])),EXACTK=new Set([...EXACT].map(nk));
function stores(){
 /* sumber alamat sama dengan menu Google Review (bawaan + perubahan di aplikasi) */
 const src=typeof reviewAllStores==='function'?reviewAllStores().filter(s=>s.active!==false):(typeof REVIEW_MAP_DEFAULTS!=='undefined'?REVIEW_MAP_DEFAULTS:[]);
 const ov=overrides(),list=[];
 for(const r of src){const k=nk(r.name),o=ov[k],ll=o?[o[0],o[1]]:(Number.isFinite(+r.lat)&&Number.isFinite(+r.lng)&&r.lat!==''?[+r.lat,+r.lng]:BASEK[k]);if(!ll)continue;
  const st=(S.stores||[]).find(s=>nk(s.name)===k)||r;
  list.push({key:k,name:r.name,store_id:st.id,brand:brandOf(r.name),spv:String(st.spv||'').toUpperCase(),address:r.address||'',url:r.maps_url||'',ll,exact:!!o||EXACTK.has(k),city:cityOf(r.name),dist:km(HQ,ll)});}
 return list.sort((a,b)=>a.dist-b.dist);
}
function loadLeaflet(){if(window.L)return Promise.resolve();if(M.loading)return M.loading;
 M.loading=new Promise((ok,bad)=>{const css=document.createElement('link');css.rel='stylesheet';css.href='https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';css.crossOrigin='';document.head.append(css);
  const js=document.createElement('script');js.src='https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';js.crossOrigin='';js.onload=()=>ok();js.onerror=()=>{M.loading=null;bad(Error('Pustaka peta (Leaflet) tidak dapat dimuat. Periksa koneksi internet lalu coba lagi.'));};document.head.append(js);});
 return M.loading;}
const dark=()=>document.documentElement.dataset.theme==='dark';
function tileUrl(){return dark()?'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png':'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png';}
function baseLayers(){const at='&copy; OpenStreetMap';return {
 'Modern':L.tileLayer(tileUrl(),{maxZoom:20,subdomains:'abcd',attribution:at+' &copy; CARTO'}),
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
 return `<div class="mp-pop"><div class="mp-pop-h" style="--c:${BRAND_C[s.brand]}">${esc(s.brand==='MAMU'?'MAMU':'TIGALAPANKAOS')}</div><b>${esc(s.name)}</b>
 <p>${esc(s.address||'Alamat belum diisi')}</p><div class="mp-chips"><span>${esc(SPV_N[s.spv]||'SPV belum diatur')}</span><span>${s.dist<1?'Kantor pusat':Math.round(s.dist).toLocaleString('id-ID')+' km dari Makassar'}</span>${s.exact?'':'<span class="mp-approx">titik perkiraan</span>'}</div>
 <div class="mp-chips" style="margin-top:6px">${modesOf(s).map(m=>`<span style="background:${MODES[m].c}22;color:${MODES[m].c}">${MODES[m].icon} ${MODES[m].t}</span>`).join('')}</div>
 <div class="mp-act">${s.url?`<a href="${esc(s.url)}" target="_blank" rel="noopener">Google Maps</a>`:''}<a href="${g}" target="_blank" rel="noopener">Rute</a><a href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${s.ll[0]},${s.ll[1]}" target="_blank" rel="noopener">Street View</a></div>
 <button type="button" class="mp-zoomin" onclick="MAP103.zoomTo('${s.key}')">Perbesar ke jalan sekitar toko</button></div>`;}
function draw(list){
 if(!M.map)return;M.layer.clearLayers();M.markers.clear();
 const vis=list.filter(s=>(!M.f.brand||s.brand===M.f.brand)&&(!M.f.spv||s.spv===M.f.spv)&&(!M.f.q||(s.name+' '+s.address+' '+s.city).toUpperCase().includes(M.f.q.toUpperCase())));
 for(const s of vis){const m=L.marker(s.ll,{icon:pin(s),title:s.name,riseOnHover:true}).bindPopup(popup(s),{maxWidth:300,className:'mp-popwrap'}).bindTooltip(s.name,{direction:'top',offset:[0,-40],className:'mp-tip'});m.addTo(M.layer);M.markers.set(s.key,m);}
 /* label kota (satu per kota agar tidak bertumpuk); saat diperbesar label kota disembunyikan */
 const cities=new Map();for(const s of vis){const c=s.city.replace(/\s*\(.*\)/,'');if(!cities.has(c))cities.set(c,[]);cities.get(c).push(s);}
 const cl=[];for(const [c,arr] of cities){const ll=[arr.reduce((a,s)=>a+s.ll[0],0)/arr.length,arr.reduce((a,s)=>a+s.ll[1],0)/arr.length];const near=cl.find(k=>km(k.ll,ll)<60);if(near){near.names.push(c);near.arr.push(...arr);near.ll=[near.arr.reduce((a,s)=>a+s.ll[0],0)/near.arr.length,near.arr.reduce((a,s)=>a+s.ll[1],0)/near.arr.length];}else cl.push({names:[c],arr:[...arr],ll});}
 for(const k of cl)L.marker(k.ll,{interactive:false,keyboard:false,icon:L.divIcon({className:'mp-city',iconSize:[0,0],html:`<span>${esc(k.names.join(' & '))}${k.arr.length>1?' · '+k.arr.length+' toko':''}</span>`})}).addTo(M.layer);
 /* jalur distribusi */
 M.routes.clearLayers();for(const s of vis){if(s.dist<15)continue;for(const m of modesOf(s)){if(!M.f.modes[m])continue;const pts=routePath(s,m),md=MODES[m],d=pathKm(pts)*(m==='darat'?1.25:1),h=d/md.kmh;
  const line=L.polyline(pts,{color:md.c,weight:m==='darat'?3.5:3,opacity:.85,dashArray:md.dash||null,className:'mp-route mp-'+m}).bindTooltip(`${md.icon} ${md.t} · DC Makassar → ${esc(s.name)}<br>± ${Math.round(d).toLocaleString('id-ID')} km · ${md.note}${h>=1?' · ± '+(h>=24?Math.round(h/24*10)/10+' hari':Math.round(h)+' jam')+' perjalanan':''}`,{sticky:true,className:'mp-tip'});
  line.addTo(M.routes);const mid=pts[Math.floor(pts.length*0.55)];if(d>150)L.marker(mid,{interactive:false,keyboard:false,icon:L.divIcon({className:'mp-veh',iconSize:[22,22],iconAnchor:[11,11],html:`<span style="background:${md.c}">${md.icon}</span>`})}).addTo(M.routes);}}
 if(vis.length)M.map.fitBounds(L.latLngBounds(vis.map(s=>s.ll)).pad(0.15),{maxZoom:14,animate:true});
 return vis;}
function listPanel(host,list,vis){
 host.replaceChildren();
 const groups=[['ILHAM','Area 1 · SPV Ilham'],['ZULTAN','Area 2 · SPV Zultan'],['','Belum ada SPV']];
 for(const [k,t] of groups){const rows=vis.filter(s=>(s.spv||'')===k);if(!rows.length)continue;
  host.append(el('div',{class:'mp-gh'},t+' · '+rows.length+' toko'));
  for(const s of rows)host.append(el('button',{type:'button',class:'mp-item',onclick:()=>{const m=M.markers.get(s.key);if(!m)return;M.map.flyTo(s.ll,16,{duration:0.8});setTimeout(()=>m.openPopup(),850);}},
   el('span',{class:'mp-dot',style:'background:'+BRAND_C[s.brand]}),el('div',{},el('b',{},s.name),el('small',{},(s.address||'Alamat belum diisi').replace(/,\s*(Kota|Kabupaten|Kab)\b.*$/i,'')),el('small',{class:'mp-km'},(s.dist<1?'Kantor pusat':Math.round(s.dist).toLocaleString('id-ID')+' km')+(s.exact?'':' · titik perkiraan')))));}
}
function editCoords(list){
 if(!(typeof MASTER!=='undefined'&&MASTER.verified)){toast('Masuk sebagai Master untuk mengatur titik peta.');return;}
 const {box,modal}=opsModal('Atur titik & jalur distribusi'),ov=overrides();
 box.append(el('p',{class:'sub'},'Buka toko di Google Maps → klik kanan pada titik toko → klik angka koordinat (mis. -5.1270, 119.5030) untuk menyalin → tempel di kolomnya. Kosongkan untuk memakai titik bawaan.'));
 const inputs=list.map(s=>{const i=el('input',{type:'text',value:ov[s.key]?ov[s.key].join(', '):'',placeholder:s.ll.map(v=>v.toFixed(5)).join(', ')});const cur=modesOf(s),ms=Object.keys(MODES).map(m=>{const c=el('input',{type:'checkbox'});c.checked=cur.includes(m);c.dataset.m=m;return c;});return [s,i,ms];});
 box.append(el('div',{class:'mp-edit'},...inputs.map(([s,i,ms])=>el('div',{class:'mp-erow'},el('span',{},s.name),i,el('span',{class:'mp-emodes'},...ms.map(c=>el('label',{},c,MODES[c.dataset.m].icon+' '+MODES[c.dataset.m].t)))))));
 const err=el('p',{class:'note warn',role:'alert',hidden:''});
 const save=el('button',{class:'btn pri',onclick:async()=>{const next={},routes={};for(const [s,i,ms] of inputs){routes[s.key]=ms.filter(c=>c.checked).map(c=>c.dataset.m);const v=i.value.trim();if(!v)continue;const m=v.match(/^\s*(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*$/);if(!m||Math.abs(+m[1])>12||+m[2]<94||+m[2]>142){err.hidden=false;err.textContent='Format koordinat '+s.name+' tidak valid. Contoh: -5.1270, 119.5030';i.focus();return;}next[s.key]=[+m[1],+m[2]];}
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
   el('button',{class:'btn sm',onclick:()=>editCoords(list)},'Atur titik & jalur')),
  el('div',{class:'mp-stats'},...[['Toko',list.length],['Kota/kabupaten',cities.size],['MAMU',list.filter(s=>s.brand==='MAMU').length],['TIGALAPANKAOS',list.filter(s=>s.brand!=='MAMU').length],['Terjauh dari Makassar',far.dist?Math.round(far.dist).toLocaleString('id-ID')+' km · '+far.city:'—']].map(([k,v])=>el('div',{class:'mp-stat'},el('span',{},k),el('b',{},String(v))))),
  el('div',{class:'mp-bar'},q,sel('mp-brand',[['','Semua brand'],['MAMU','MAMU'],['TIGALAPAN','TIGALAPANKAOS']],M.f.brand,v=>{M.f.brand=v;refresh();}),sel('mp-spv',[['','Semua SPV'],['ILHAM','SPV Ilham (Area 1)'],['ZULTAN','SPV Zultan (Area 2)']],M.f.spv,v=>{M.f.spv=v;refresh();}),
   el('button',{class:'btn sm',onclick:()=>{M.f={brand:'',spv:'',q:'',modes:{darat:true,laut:true,udara:true}};show();}},'Tampilkan semua')),
  el('div',{class:'mp-modes',role:'group','aria-label':'Jalur distribusi'},el('b',{},'Jalur distribusi dari DC:'),...Object.entries(MODES).map(([k,m])=>{const c=el('input',{type:'checkbox'});c.checked=!!M.f.modes[k];c.onchange=()=>{M.f.modes[k]=c.checked;refresh();};return el('label',{class:'mp-mode'},c,el('i',{style:`--c:${m.c}`,class:'mp-mline mp-l-'+k}),m.icon+' '+m.t);})),
  el('div',{class:'mp-wrap'},mapEl,side),
  el('p',{class:'sub mp-note'},'Peta © OpenStreetMap contributors © CARTO. Titik bertanda "perkiraan" dibuat dari alamat; Master dapat menyesuaikan titik dan jalur lewat tombol Atur titik & jalur. Jalur adalah gambaran rute (bukan rute jalan sebenarnya); jarak & waktu perkiraan.'));
 let t=null;q.oninput=()=>{clearTimeout(t);t=setTimeout(()=>{M.f.q=q.value.trim();refresh();},200);};
 function refresh(){const vis=draw(list)||[];listPanel(side,list,vis);}
 try{await loadLeaflet();}catch(e){mapEl.replaceChildren(el('div',{class:'note warn',style:'margin:16px'},e.message));listPanel(side,list,list);return;}
 if(!mapEl.isConnected)return;
 if(M.map){M.map.remove();M.map=null;}
 M.map=L.map(mapEl,{zoomControl:true,scrollWheelZoom:true,attributionControl:true,worldCopyJump:false}).setView([-2.6,120.6],6);
 const bl=baseLayers();M.tiles=bl['Modern'];(bl[M.base]||M.tiles).addTo(M.map);
 L.control.layers(bl,null,{position:'topright',collapsed:false}).addTo(M.map);M.map.on('baselayerchange',e=>{M.base=e.name;});
 M.routes=L.layerGroup().addTo(M.map);M.layer=L.layerGroup().addTo(M.map);
 L.marker(DC,{icon:L.divIcon({className:'mp-pin',iconSize:[36,36],iconAnchor:[18,18],html:'<div class="mp-dc">DC</div>'}),title:'DC Makassar'}).bindTooltip('DC / gudang distribusi Makassar (titik awal semua jalur)',{className:'mp-tip',direction:'right'}).addTo(M.map);
 const zc=()=>mapEl.classList.toggle('mp-z',M.map.getZoom()>=10);M.map.on('zoomend',zc);
 refresh();zc();setTimeout(()=>M.map&&M.map.invalidateSize(),120);
 if(!M.themeObs){M.themeObs=new MutationObserver(()=>{if(M.tiles&&M.tiles.setUrl)M.tiles.setUrl(tileUrl());});M.themeObs.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});}
}
M.show=show;M.zoomTo=k=>{const m=M.markers.get(k);if(m&&M.map)M.map.flyTo(m.getLatLng(),17,{duration:1});};
document.head.append(el('style',{id:'map-v103'},`.mp-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 12px}.mp-stat{background:var(--surface);border:1px solid var(--ring);border-radius:12px;padding:10px 14px;display:flex;flex-direction:column}.mp-stat span{font-size:12px;color:var(--ink-2)}.mp-stat b{font-size:20px}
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
