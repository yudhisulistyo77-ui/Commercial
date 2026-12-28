(function(){
 'use strict';
 const X=window.V38={brandFacts:null};
 const oldClear=masterClear;masterClear=function(){oldClear.apply(this,arguments);if(window.COMMERCIAL_LOGIN_REQUIRED_V38){S.dash=[];S.dashAll=[];S.trx=[];S.trxAll=[];S.logs=[];S.settings={};S.rollCache.clear();for(const k of ['pdca','pica','entries','mkt','kpiWeekly','people'])S[k]=[];X.brandFacts=null;if(typeof PL24!=='undefined')PL24.docs=null;document.querySelectorAll('.page').forEach(p=>p.replaceChildren());requestAnimationFrame(()=>login())}};
 priceSeedV24=async function(){if(!PL24.seed){const response=await fetch('price-colors-v24.json?v=26');if(response.ok)PRICE_ENGINE.setColors(await response.json());PL24.seed={schema:24,docs:[]}}return PL24.seed};
 const oldHeaders=DB.h;DB.h=function(extra={}){const h=oldHeaders.call(this,extra);if(!window.AUTH58&&MASTER.session?.access_token)h['x-commercial-pin-session']=MASTER.session.access_token;return h};
 const oldBrands=canonicalProductBrand;canonicalProductBrand=function(value){const k=String(value||'').toUpperCase().replace(/[^A-Z0-9]/g,'');return k==='MYNO'?'MYNO':k==='DEFECT'?'DEFECT':oldBrands(value)};
 // Resize geometry only; never override the user's number display mode.
 for(const name of ['groupedBars','comboBarsLine','lineChart']){
  const original=window[name];if(typeof original!=='function')continue;
  window[name]=function(...args){const index=name==='comboBarsLine'?3:2,opts=args[index]||{},viewport=document.documentElement.clientWidth||1024;args[index]={...opts,w:opts.w??Math.max(300,Math.min(900,viewport-(viewport>900?320:60)))};return original.apply(this,args);};
 }
 let width=window.innerWidth,resizeTimer;window.addEventListener('resize',()=>{if(window.innerWidth===width)return;width=window.innerWidth;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(S.ready||S.demo)render()},220)});
 // Index the monthly facts once per fetched array, avoiding full scans per row.
 let factsIdentity=null;const factsByPeriod=new Map();
 function periodFacts(sid,year,month){if(factsIdentity!==X.brandFacts){factsIdentity=X.brandFacts;factsByPeriod.clear();for(const r of X.brandFacts||[]){const key=Number(r.store_id)+'|'+Number(r.year)+'|'+Number(r.month);if(!factsByPeriod.has(key))factsByPeriod.set(key,[]);factsByPeriod.get(key).push(r);}}return factsByPeriod.get(Number(sid)+'|'+Number(year)+'|'+Number(month))||[];}
 // V114: brand dari RPC dinormalkan (mis. "Tigalapan" dari Item Library = "TIGALAPAN" di filter).
 const factBrand=r=>r&&r.brand?canonicalProductBrand(r.brand):null;
 const oldStoreBrand=storeHasProductBrand;storeHasProductBrand=function(sid,brands){return (X.brandFacts||[]).some(r=>Number(r.store_id)===Number(sid)&&brands.includes(factBrand(r)))||oldStoreBrand(sid,brands)};
 const oldRow=brandSalesRow;brandSalesRow=function(input){
  const brands=activeProductBrands();if(!brands.length||!X.brandFacts)return oldRow(input);
  const r=input._source||input,rows=periodFacts(r.store_id,r.year,r.month);
  // V114: toko-bulan TANPA penjualan (DC, bulan mendatang, toko belum buka) = Rp0, bukan "tidak tersedia".
  // Sebelumnya satu baris seperti ini membuat total seluruh dashboard kosong saat filter brand dipakai.
  if(!rows.length&&Math.abs(N(r.total_sales))>0.5)return {...oldRow(input),total_sales:null,sales_komersial:null,sales_user:null,_brandMissing:true};
  const selected=rows.filter(x=>brands.includes(factBrand(x))),sales=selected.reduce((s,x)=>s+Number(x.sales||0),0),targets=scopedRowTargets(r,brands);
  return {...r,_source:r,total_sales:sales,sales_komersial:null,sales_user:null,sales_komersial_tigalapan:null,sales_user_tigalapan:null,sales_user_mamu:null,target_komersial:targets.kom,target_user:targets.user,target_total:targets.total,gap_sales:targets.total==null?null:sales-targets.total,achiev_total:targets.total>0?sales/targets.total:null};
 };
 const oldAgg=agg;agg=function(rows,...args){const result=oldAgg(rows,...args);if(activeProductBrands().length&&X.brandFacts){for(const key of ['sales_komersial','sales_user','sales_komersial_tigalapan','sales_user_tigalapan','sales_user_mamu','achiev_komersial','achiev_user'])result[key]=null;const missing=rows.filter(r=>brandSalesRow(r)._brandMissing);if(missing.length){result.brand_missing=missing.length;if(missing.length===rows.length){result.total_sales=null}result.gap_sales=null;result.achiev_total=null}}return result};
 // V114: daftar toko-bulan yang punya Sales Type tetapi belum punya Item Sales → ditampilkan sebagai peringatan,
 // total brand tetap tampil dari data yang tersedia (achievement/gap dikosongkan karena belum lengkap).
 function missingBrandRows(){try{return scope(dashAllRows()).filter(r=>r._brandMissing)}catch(e){return []}}
 brandMetricNote=function(){return 'Filter brand memakai Item Sales × brand Item Library terverifikasi. Target harus tersedia pada scope brand. Rincian Komersial/User tidak diestimasi dari Item Sales.'};
 const brandPages=['dash','sales','h2h','brand','top','item','program','mkt','pdca'];
 async function readBrandFacts(){const page=S.page;X.brandFacts=await masterRpc('commercial_brand_monthly_v38',{p_menu:page,p_stores:null});for(const row of X.brandFacts)if(row.brand&&!S.brandStores.some(r=>Number(r.store_id)===Number(row.store_id)&&canonicalProductBrand(r.brand)===row.brand))S.brandStores.push({store_id:row.store_id,brand:row.brand});if(S.page===page)fillFilters()}
 const oldLoad=loadAll;loadAll=async function(){X.brandLoading=true;X.brandError=null;try{const result=await oldLoad.apply(this,arguments);X.brandFacts=null;if(S.key&&!S.demo&&MASTER.verified&&brandPages.includes(S.page)&&activeProductBrands().length){try{await readBrandFacts()}catch(e){X.brandError=e.message}}return result}finally{X.brandLoading=false;render()}};
 const oldRender=render;render=function(){if(S.ready&&S.key&&!S.demo&&MASTER.verified&&brandPages.includes(S.page)&&activeProductBrands().length&&X.brandFacts===null&&!X.brandLoading&&!X.brandError){const brandPage=S.page;X.brandLoading=true;readBrandFacts().catch(e=>X.brandError=e.message).finally(()=>{X.brandLoading=false;if(S.page===brandPage)render()})}if(window.COMMERCIAL_LOGIN_REQUIRED_V38&&!MASTER.verified){login();return}const result=oldRender.apply(this,arguments);requestAnimationFrame(()=>{
  const page=document.querySelector('.page.on');if(!page)return;
  if(activeProductBrands().length&&['dash','sales','h2h','brand','top','item'].includes(S.page)&&!page.querySelector('[data-brand-source-v38]')){
   const unknown=(X.brandFacts||[]).filter(r=>!r.brand&&Number(r.year)===Number(S.year)).reduce((s,r)=>s+Number(r.rows_count||0),0);
   const missing=X.brandFacts?missingBrandRows():[],missTxt=missing.length?' Item Sales belum ada untuk '+int(missing.length)+' toko-bulan ('+[...new Set(missing.map(r=>(S.stores.find(s=>Number(s.id)===Number(r.store_id))?.name||r.store_id)+' '+MONTHS[Number(r.month)-1]))].slice(0,8).join(', ')+(missing.length>8?', …':'')+'); total brand belum termasuk toko-bulan tsb, achievement dikosongkan. Upload/sinkron Item Sales periode itu.':'';
   page.querySelector('.phead')?.after(el('p',{class:'note'+(unknown||missing.length||!X.brandFacts?' warn':''),'data-brand-source-v38':''},X.brandFacts?'Filter brand produk memakai Item Sales yang dicocokkan ke brand Item Library per SKU/nama unik. Total tanpa filter tetap sumber Sales Type.'+(unknown?' '+int(unknown)+' baris item belum memiliki brand terverifikasi; hasil filter belum lengkap.':'')+missTxt:'Data brand belum tersedia: '+(X.brandError||'muat ulang setelah sinkron library')));
  }
 });return result};
 const labelDone=new WeakSet();
 function responsiveLabels(root){for(const table of root.matches?.('table')?[root]:root.querySelectorAll('table')){if(labelDone.has(table))continue;labelDone.add(table);const heads=[...(table.tHead?.rows[0]?.cells||[])].map(h=>h.textContent.trim());table.dataset.mobileCards='true';for(const body of [...table.tBodies,...(table.tFoot?[table.tFoot]:[])])for(const row of body.rows)for(const [i,cell]of [...row.cells].entries())if(cell.colSpan===1){const label=heads[i]||'';if(cell.dataset.label!==label)cell.dataset.label=label;}
 const wrap=table.closest('.tw');if(wrap&&!wrap.querySelector('[data-mobile-sort-v38]')){const select=opsSelect(heads.map((h,i)=>[i,h]),0,{'aria-label':'Kolom urutan tabel'}),button=el('button',{type:'button',class:'btn sm',onclick:()=>{const th=table.tHead?.rows[0]?.cells[+select.value];const control=th?.querySelector('button');if(control)control.click();else th?.click()}},'Urutkan ↕');wrap.prepend(el('div',{'data-mobile-sort-v38':'','data-export-control':'',class:'mobile-sort-v38'},select,button));}
 }}
 let labelFrame=null;const dirtyLabels=new Set();const labelObserver=new MutationObserver(records=>{for(const r of records){const target=r.target.nodeType===1?r.target:r.target.parentElement,table=target?.closest('table');if(table){labelDone.delete(table);dirtyLabels.add(table);}for(const n of r.addedNodes)if(n.nodeType===1){if(n.matches('table'))dirtyLabels.add(n);n.querySelectorAll('table').forEach(t=>dirtyLabels.add(t));}}if(!dirtyLabels.size||labelFrame)return;labelFrame=requestAnimationFrame(()=>{labelFrame=null;for(const t of dirtyLabels)if(t.isConnected&&(t.closest('.page.on')||t.closest('.modal')))responsiveLabels(t);dirtyLabels.clear();});});labelObserver.observe(document.body,{subtree:true,childList:true});
 const oldEnhance=enhanceAll;enhanceAll=function(){oldEnhance.apply(this,arguments);const page=document.querySelector('.page.on');if(page)responsiveLabels(page)};
 // Keep monthly transactions as the main member dataset, and retain historical
 // profiling only as an explicit reference; no name-based customer joins.
 renderMembersV27=async function(){
  parkFilters();MEM27.view='monthly';const p=$('#p-members');p.replaceChildren(el('div',{class:'phead'},el('div',{},el('h1',{},'Member'),el('p',{},'Analisis Member · tren bulanan/tahunan · repeat · cabang · detail Customer List'))));
  const actions=el('div',{class:'rowline',style:'margin-bottom:12px'}),host=el('div');p.append(actions);if(typeof memberDataGuideV49==='function')p.append(memberDataGuideV49(host));p.append(host);
  actions.append(el('button',{class:'btn',onclick:()=>renderMembersV27()},'Muat ulang'),el('button',{class:'btn','data-export-control':'',onclick:e=>copyNodeAsImage(p,e.currentTarget,host)},'Salin PNG analisis')); 

  if(!MASTER.verified){host.append(masterLoginForm(async()=>renderMembersV27()).node);return}await V28.renderMemberTransactions(host);
 };
 async function login(){
  if(!window.COMMERCIAL_LOGIN_REQUIRED_V38)return;
  // The retired PIN curtain has a higher z-index than the Auth form.
  document.querySelector('#v28-gate')?.remove();
  if(document.querySelector('#login-v38'))return;
  async function boot(){document.querySelector('#v28-gate')?.remove();document.querySelector('#login-v38')?.remove();await loadAll();googleResume()}
  const form=masterLoginForm(boot),status=el('p',{class:'note',role:'status'});form.node.append(status);const gate=el('div',{id:'login-v38',class:'v28-gate'},el('div',{class:'card'},el('h1',{},'Masuk Operation Departemen'),el('p',{},'Gunakan email dan password akun dari Master.'),form.node));
  document.body.append(gate);
  const epoch=window.AUTH58?.epoch;
  try{await masterResume();if(epoch===window.AUTH58?.epoch&&MASTER.verified&&gate.isConnected)await boot()}
  catch(e){if(gate.isConnected&&!MASTER.verified)status.textContent='Sesi sebelumnya belum dapat digunakan. Anda dapat masuk kembali dengan email dan password.';}
 }
 document.head.append(el('style',{id:'responsive-v38'},`
 .mobile-sort-v38{display:none;gap:10px;align-items:center;margin:8px 0}.mobile-sort-v38 select{min-width:0;max-width:70%}
 .pagefilters,.product-filter-grid,.member-filters-v27{gap:12px!important;align-items:end}.pagefilters>.fld{flex:1 1 150px;max-width:280px}
 .page .card{min-width:0;box-sizing:border-box}.page .phead{flex-wrap:wrap;gap:12px}.page .grid{gap:14px}
 .page .chart{max-width:100%;min-width:0}.page .chart svg{max-width:100%;height:auto}.page .tile{min-width:0;overflow-wrap:anywhere}
 .page .tile .v{font-size:clamp(20px,1.8vw,30px)}.page .tw{max-width:100%}
 @media(max-width:1100px){.grid.g4{grid-template-columns:repeat(2,minmax(0,1fr))!important}.v28-two-col{grid-template-columns:1fr!important}.pagefilters>.fld{max-width:none;flex-basis:180px}}
 @media(max-width:600px){.mobile-sort-v38{display:flex}.grid.g4,.grid.g3,.grid.g2{grid-template-columns:1fr!important}.page .card{padding:14px}.pagefilters{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px!important}.pagefilters>.fld{max-width:100%;width:100%}.page .tw{max-height:none!important;overflow:visible!important}
 }
 @media(max-width:1100px){.mobile-sort-v38{display:flex}.page .tw{max-height:none!important;overflow:visible!important}
 :root table[data-mobile-cards=true],:root table[data-mobile-cards=true] tbody,:root table[data-mobile-cards=true] tfoot,:root table[data-mobile-cards=true] tr{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important}
 :root table[data-mobile-cards=true] colgroup,:root table[data-mobile-cards=true] thead{display:none!important}:root table[data-mobile-cards=true] tr{margin:10px 0;border:1px solid var(--line);border-radius:10px;padding:8px}
 :root table[data-mobile-cards=true] td{display:grid!important;grid-template-columns:minmax(85px,.8fr) minmax(0,1.2fr);gap:10px;font-size:12px!important;line-height:1.45;width:auto!important;min-width:0!important;max-width:none!important;text-align:right!important;white-space:normal!important;overflow-wrap:anywhere!important;position:static!important;box-sizing:border-box}
 :root table[data-mobile-cards=true] td:before{content:attr(data-label);font-weight:600;text-align:left;color:var(--muted);font-size:11px}:root table[data-mobile-cards=true] td[colspan]{display:block!important}:root table[data-mobile-cards=true] td *{max-width:100%;white-space:normal!important;overflow-wrap:anywhere!important;word-break:break-word}.v28-access-row{grid-template-columns:1fr!important}
 }
 `));
 login();
})();
