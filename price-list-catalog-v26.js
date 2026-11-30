/* Catalog projection only: no copies written to Supabase. */
(function(root){'use strict';
function catalog(docs,filter={},mode='member'){
 const E=root.PRICE_ENGINE,tiers=mode==='retail'?[['1–6 pcs','RETAIL SATUAN KAOS POLOS - Price'],['>6 pcs','RETAIL >6 PCS - Price'],['>36 pcs','RETAIL >36 PCS - Price'],['Satuan MAMU','RETAIL SATUAN MAMU - Price']]:[['Member','MK-01 - Price']],families=new Map();
 for(const r of E.summary(docs,filter))for(const p of r.profiles){const {d,g}=p,label=E.norm(r.item),size=label.match(/(?:^|[ ·])((?:XXS|XS|S|M|L|[2-9]?XL)(?:\/[A-Z0-9]+)?|\d{2}(?:\/\d{2})?)$/)?.[1]||'STANDAR',side=/(?:^|[ ·])PDK(?:$|[ ·])/.test(label)?'short':/(?:^|[ ·])PJG(?:$|[ ·])/.test(label)?'long':'other',model=label.replace(/(?:^|[ ·])(PDK|PJG)(?=$|[ ·])/g,' ').replace(new RegExp('(?:^|[ ·])'+size.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$'),'').replace(/[ ·]+/g,' ').trim(),key=JSON.stringify([d.outlet,r.category,E.norm(r.brand),model]);let family=families.get(key);if(!family){family={city:d.city,outlets:[d.outlet],category:r.category,brand:r.brand,model,sizes:new Map};families.set(key,family);}if(!family.sizes.has(size))family.sizes.set(size,new Map());const sizeMap=family.sizes.get(size);for(const [tier,column]of tiers){const value=E.get(d,g,column);if(value==null)continue;if(!sizeMap.has(tier))sizeMap.set(tier,{short:new Set,long:new Set,other:new Set});sizeMap.get(tier)[side].add(value);}}
 const rows=[];for(const f of families.values())for(const [tier]of tiers){const entries=[];for(const [size,ts]of f.sizes){const set=ts.get(tier);if(!set)continue;const ambiguous=Object.values(set).some(s=>s.size>1);if(ambiguous){for(const side of ['short','long','other'])for(const price of set[side])entries.push({sizes:[size],short:null,long:null,other:null,[side]:price,ambiguous:true,big:[]});}else entries.push({sizes:[size],short:[...set.short][0]??null,long:[...set.long][0]??null,other:[...set.other][0]??null,ambiguous:false,big:[]});}
 const normal=entries.filter(e=>!/^[2-9]XL$/.test(e.sizes[0])),large=entries.filter(e=>/^[2-9]XL$/.test(e.sizes[0])),baseMap=new Map();for(const e of normal){const key=JSON.stringify([e.short,e.long,e.other,e.ambiguous]);if(!baseMap.has(key))baseMap.set(key,{...e,sizes:[]});baseMap.get(key).sizes.push(...e.sizes);}const bases=[...baseMap.values()];
 for(const big of large){const b=bases.length===1?bases[0]:null;const sides=['short','long','other'];if(b&&!b.ambiguous&&!big.ambiguous&&sides.every(s=>(b[s]===null)===(big[s]===null))&&sides.every(s=>big[s]===null||big[s]>=b[s])){b.big.push({size:big.sizes[0],short:big.short,long:big.long,other:big.other,deltas:Object.fromEntries(sides.map(s=>[s,b[s]===null?null:big[s]-b[s]]))});}else bases.push(big);}
 for(const e of bases)rows.push({...f,sizes:undefined,...e,tier});}
 /* V103: harga yang sama di beberapa cabang digabung jadi satu baris (kolom Cabang berisi daftar kota/toko). */
 const merged=new Map(),allCities=new Set(rows.map(r=>r.city));for(const r of rows){r.sizes.sort((a,b)=>['XXS','XS','S','M','L','XL'].indexOf(a)-['XXS','XS','S','M','L','XL'].indexOf(b)||a.localeCompare(b,'id',{numeric:true}));r.big.sort((a,b)=>a.size.localeCompare(b.size,'id',{numeric:true}));const key=JSON.stringify([E.norm(r.category),E.norm(r.brand),r.model,r.tier,r.sizes,r.short,r.long,r.other,r.ambiguous,r.big.map(b=>[b.size,b.short,b.long,b.other])]);if(!merged.has(key))merged.set(key,{...r,cities:[r.city],outlets:[...r.outlets]});else{const m=merged.get(key);if(!m.cities.includes(r.city))m.cities.push(r.city);m.outlets.push(...r.outlets);}}
 const out=[...merged.values()];const variants=new Map();for(const r of out){r.cities.sort((a,b)=>a.localeCompare(b,'id'));r.allCities=allCities.size>1&&r.cities.length===allCities.size;r.cityCount=allCities.size;const k=JSON.stringify([E.norm(r.category),E.norm(r.brand),r.model,r.tier,r.sizes]);variants.set(k,(variants.get(k)||0)+1);r._vk=k;}
 for(const r of out){r.priceVariants=variants.get(r._vk);delete r._vk;}
 const shown=filter.onlyDiff?out.filter(r=>r.priceVariants>1):out;
 const order=filter.sort==='item'?'model':filter.sort||'category';return shown.sort((a,b)=>String(a[order]||'').localeCompare(String(b[order]||''),'id',{numeric:true})*(filter.dir||1)||a.category.localeCompare(b.category)||a.model.localeCompare(b.model)||tiers.findIndex(t=>t[0]===a.tier)-tiers.findIndex(t=>t[0]===b.tier)||String(a.sizes).localeCompare(String(b.sizes))||b.cities.length-a.cities.length);
}
root.PRICE_CATALOG={catalog};if(typeof module!=='undefined'&&module.exports)module.exports={catalog};
})(typeof window==='undefined'?globalThis:window);
(function(root){'use strict';
/* V104: semua harga Item Library per produk & ukuran: harga utama + seluruh harga promo/program.
   Ukuran dengan harga identik digabung; cabang dengan harga identik digabung. */
const SIZE_ORDER=['XXS','XS','S','M','L','XL','XXL','2XL','3XL','4XL','5XL','6XL','7XL'];
const MAINMAP=[['dasar',/^BASIC$/],['member',/^(MK-?01|HARGA MEMBER)$/],['ecer',/^RETAIL SATUAN (KAOS POLOS|MAMU)$/],['g6',/^(RETAIL|MAMU) >6 PCS$/],['g12',/^(RETAIL|MAMU) >12 PCS$/],['g36',/^(RETAIL|MAMU) >36 PCS$/]];
function colKey(c){const n=String(c).replace(/\s*-\s*Price$/i,'').replace(/\s+/g,' ').trim().toUpperCase();for(const [k,re] of MAINMAP)if(re.test(n))return {main:k,name:n};return {main:null,name:n};}
function allPrices(docs,filter={}){
 const E=root.PRICE_ENGINE,q=E.norm(filter.query||''),fam=new Map(),cities=new Set();
 for(const d of docs){if(filter.cities?.length&&!filter.cities.includes(d.city))continue;cities.add(d.city);
  const cols=d.data.columns.map(colKey);
  for(const g of d.data.groups){if(filter.categories?.length&&!filter.categories.includes(g.category)||filter.brands?.length&&!filter.brands.includes(g.brand))continue;
   const label=E.norm(g.item),parts=label.split(/\s*·\s*/),size=(parts.length>1?parts[parts.length-1]:(label.match(/(?:^|\s)((?:XXS|XS|S|M|L|[2-9]?XL|XXL)(?:\/\S+)?|\d{2})$/)||[])[1])||'STANDAR',variant=(parts.length>1?parts.slice(0,-1).join(' · '):label.replace(size,'').trim())||'';
   if(q&&!E.norm([d.city,d.outlet,g.category,g.brand,label].join(' ')).includes(q))continue;
   const main={},promo={};(g.prices||[]).forEach((v,i)=>{if(v==null||!cols[i])return;const c=cols[i];if(c.main){if(main[c.main]==null)main[c.main]=v;}else if(v>0)promo[c.name]=v;});
   if(!Object.keys(main).length&&!Object.keys(promo).length)continue;
   const fk=JSON.stringify([d.city,g.category,g.brand,variant]);if(!fam.has(fk))fam.set(fk,{city:d.city,outlets:new Set(),category:g.category,brand:g.brand,variant,sizes:new Map()});
   const f=fam.get(fk);f.outlets.add(d.outlet);
   const vk=JSON.stringify(Object.entries(main).sort());if(!f.sizes.has(vk))f.sizes.set(vk,{main,promo:new Map(),sizes:new Set()});const e=f.sizes.get(vk);e.sizes.add(size);
   for(const [n,v] of Object.entries(promo)){if(!e.promo.has(n))e.promo.set(n,new Map());const pm=e.promo.get(n);if(!pm.has(v))pm.set(v,new Set());pm.get(v).add(d.city+'|'+size);}}}
 /* gabung ukuran (harga utama sama) lalu gabung cabang (produk, ukuran & harga utama sama) */
 const merged=new Map();
 for(const f of fam.values())for(const [vk,v] of f.sizes){const sizes=[...v.sizes].sort((a,b)=>(SIZE_ORDER.indexOf(a)+1||99)-(SIZE_ORDER.indexOf(b)+1||99)||a.localeCompare(b,'id',{numeric:true}));
  const key=JSON.stringify([f.category,f.brand,f.variant,sizes,vk]);
  if(!merged.has(key))merged.set(key,{category:f.category,brand:f.brand,variant:f.variant,sizes,main:v.main,promoRaw:new Map(),cities:[],outlets:new Set()});
  const m=merged.get(key);if(!m.cities.includes(f.city))m.cities.push(f.city);for(const o of f.outlets)m.outlets.add(o);
  for(const [n,pm] of v.promo){if(!m.promoRaw.has(n))m.promoRaw.set(n,new Map());const t=m.promoRaw.get(n);for(const [price,set] of pm){if(!t.has(price))t.set(price,new Set());for(const x of set)t.get(price).add(x);}}}
 /* promo: satu harga untuk seluruh baris → tampil polos; beberapa harga → disebut cabang/ukurannya */
 for(const m of merged.values()){const allC=new Set(m.cities),allS=new Set(m.sizes),out=[];
  for(const [n,t] of [...m.promoRaw].sort((a,b)=>a[0].localeCompare(b[0]))){const entries=[...t].sort((a,b)=>a[0]-b[0]);
   for(const [price,set] of entries){const cs=new Set([...set].map(x=>x.split('|')[0])),ss=new Set([...set].map(x=>x.split('|')[1]));
    const where=[cs.size<allC.size?[...cs].sort().join(', '):'',ss.size<allS.size?[...ss].join('/'):''].filter(Boolean).join(' · ');
    out.push({name:n,price,where,partial:!!where});}}
  m.promo=out;delete m.promoRaw;}
 const rows=[...merged.values()],nC=cities.size,vari=new Map();
 for(const r of rows){r.cities.sort();r.allCities=nC>1&&r.cities.length===nC;r.cityCount=nC;r.outlets=[...r.outlets];const k=JSON.stringify([r.category,r.brand,r.variant,r.sizes]);vari.set(k,(vari.get(k)||0)+1);r._k=k;}
 for(const r of rows){r.priceVariants=vari.get(r._k);delete r._k;}
 let out=filter.onlyDiff?rows.filter(r=>r.priceVariants>1):rows;
 if(filter.onlyPromo)out=out.filter(r=>r.promo.length);
 return out.sort((a,b)=>a.category.localeCompare(b.category,'id',{numeric:true})||a.brand.localeCompare(b.brand)||a.variant.localeCompare(b.variant)||(SIZE_ORDER.indexOf(a.sizes[0])+1||99)-(SIZE_ORDER.indexOf(b.sizes[0])+1||99)||b.cities.length-a.cities.length);
}
root.PRICE_CATALOG.allPrices=allPrices;root.PRICE_CATALOG.colKey=colKey;if(typeof module!=='undefined'&&module.exports)module.exports.allPrices=allPrices;
})(typeof window==='undefined'?globalThis:window);
