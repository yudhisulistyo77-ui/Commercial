/* V112 · Mapping MPP (Man Power Planning) per toko.
   - MPP plan setahun penuh: Store Head, Ass. Store Head, Staff (pramuniaga), CS (kasir/customer service), DM (display/visual merchandiser), Runner.
   - Komposisi Low Season & High Season sampai ke shifting (Pagi / Middle / Siang), hari biasa vs akhir pekan.
   Sumber data: sales bulanan per toko (indeks musim) + transaksi per jam Moka (moka_hourly, RPC commercial_heatmap_v1).
   Pengaturan disimpan di app_settings key mpp_plan_v112. Tidak mengubah data penjualan. */
(function(){'use strict';
if(window.MPP112)return;
const KEY='mpp_plan_v112';
const ROLES=[['sh','Store Head'],['ash','Ass. Store Head'],['staff','Staff'],['cs','CS / Kasir'],['dm','DM'],['runner','Runner']];
const SEASON_LBL={low:'Low',normal:'Normal',high:'High'};
const SEASON_CLR={low:'#0ea5e9',normal:'#94a3b8',high:'#f97316'};
const DEF={open:'10:00',close:'22:00',shifts:{P:['09:30','17:30'],M:['12:00','20:00'],S:['14:00','22:00']},middle:{low:false,normal:false,high:true},
  workdays:6,absence:5,growth:0,csCap:20,staffRatio:8,minStaff:{low:2,normal:2,high:3},minCs:1,upt:2.2,runnerItems:450,runnerMin:{low:0,normal:1,high:1},
  dm:{low:1,normal:1,high:1},ashMode:'auto',ashThreshold:250000000,highIdx:1.10,lowIdx:0.92,months:{},stores:{},actual:{}};
const M={tab:'plan',store:null,season:'high',planYear:null,cache:new Map(),epoch:0};
const $$=(s,r=document)=>r.querySelector(s);
const clone=o=>JSON.parse(JSON.stringify(o));
function cfg(){let v={};try{v=JSON.parse(S.settings?.[KEY]||'{}')||{};}catch{}const c=Object.assign(clone(DEF),v);for(const k of ['shifts','middle','minStaff','runnerMin','dm'])c[k]=Object.assign(clone(DEF[k]),v[k]||{});c.months=v.months||{};c.stores=v.stores||{};c.actual=v.actual||{};c.ov=v.ov||{};c.rosterOv=v.rosterOv||{};c.shiftOv=v.shiftOv||{};return c;}
async function saveCfg(c){const value=JSON.stringify(c);await DB.write('app_settings',[{key:KEY,value}],'key');S.settings=S.settings||{};S.settings[KEY]=value;}
const hm=t=>{const [h,m]=String(t||'0:0').split(':').map(Number);return (h||0)+(m||0)/60;};
const fmtH=h=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.round((h%1)*60)).padStart(2,'0');
const stores=()=>(S.stores||[]).filter(s=>s.is_active!==false&&!/\bDC\b|GUDANG|WAREHOUSE/i.test(s.name||''));
const storeName=id=>(S.stores||[]).find(s=>Number(s.id)===Number(id))?.name||('Toko '+id);
const daysIn=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();
function dowCounts(y,m){const c=[0,0,0,0,0,0,0,0];for(let d=1;d<=daysIn(y,m);d++){const w=new Date(Date.UTC(y,m-1,d)).getUTCDay();c[w===0?7:w]++;}return c;}

/* ---------- musim: indeks sales bulanan (rata-rata 2 tahun data terakhir) ---------- */
function salesBy(sid){const by=new Map();for(const r of S.dashAll||S.dash||[]){if(sid!=null&&Number(r.store_id)!==Number(sid))continue;const k=r.year+'-'+r.month;by.set(k,(by.get(k)||0)+N(r.total_sales));}return by;}
function seasonIndex(c,refYear){const by=salesBy(null),ys=[refYear,refYear-1].filter(y=>[...Array(12)].some((_,i)=>by.get(y+'-'+(i+1))>0));
  const idx=[...Array(12)].map((_,i)=>{const v=ys.map(y=>{const tot=[...Array(12)].reduce((a,_,j)=>a+(by.get(y+'-'+(j+1))||0),0);const n=[...Array(12)].filter((_,j)=>by.get(y+'-'+(j+1))>0).length;return tot&&n&&by.get(y+'-'+(i+1))>0?by.get(y+'-'+(i+1))/(tot/n):null;}).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null;});
  const season=idx.map((v,i)=>c.months[i+1]||(v==null?'normal':v>=c.highIdx?'high':v<=c.lowIdx?'low':'normal'));return {idx,season,years:ys};}

/* ---------- profil transaksi per jam per toko per bulan (tahun acuan) ---------- */
async function loadHourly(refYear,ids){const key=refYear+'|'+ids.join(',');if(M.cache.has(key))return M.cache.get(key);
  const pr=(async()=>{const out={};if(S.demo||!S.key)return out;
    const months=await Promise.all([...Array(12)].map((_,i)=>{const m=i+1,from=`${refYear}-${String(m).padStart(2,'0')}-01`,to=`${refYear}-${String(m).padStart(2,'0')}-${daysIn(refYear,m)}`;
      return DB.rpc('commercial_heatmap_v1',{p_from:from,p_to:to,p_stores:ids}).then(rows=>[m,rows||[]]).catch(()=>[m,[]]);}));
    for(const [m,rows] of months)for(const r of rows){const s=(out[r.store_id]=out[r.store_id]||{});const mm=(s[m]=s[m]||{});const k=r.dow+'|'+r.hour;const o=(mm[k]=mm[k]||{trx:0,items:0});o.trx+=N(r.trx);o.items+=N(r.items);}
    return out;})();
  M.cache.set(key,pr);pr.catch(()=>M.cache.delete(key));return pr;}
/* kurva bawaan bila data per jam belum ada: porsi transaksi per jam (toko fashion mall) */
const CURVE={10:.04,11:.05,12:.07,13:.08,14:.08,15:.08,16:.09,17:.1,18:.11,19:.12,20:.1,21:.08};
function trxMonth(sid,y,m){const r=(typeof manualTrxRows==='function'?manualTrxRows():[]).find(x=>Number(x.store_id)===Number(sid)&&x.year===y&&x.month===m);if(r?.jumlah_transaksi>0)return N(r.jumlah_transaksi);
  const s=(S.dashAll||S.dash||[]).filter(x=>Number(x.store_id)===Number(sid)&&x.year===y&&x.month===m).reduce((a,x)=>a+N(x.total_sales),0);return s>0?s/250000:0;}

/* profil per musim & jenis hari: avg trx & items per jam */
function profile(c,sid,season,seasonArr,refYear,hourly){const open=Math.floor(hm(storeCfg(c,sid).open)),close=Math.ceil(hm(storeCfg(c,sid).close));
  const ms=seasonArr.map((s,i)=>s===season?i+1:null).filter(Boolean);const months=ms.length?ms:[1,2,3,4,5,6,7,8,9,10,11,12];
  const g=1+(Number(c.growth)||0)/100,res={weekday:{},weekend:{},source:'moka'};const H=hourly?.[sid];
  const have=H&&months.some(m=>H[m]&&Object.keys(H[m]).length);
  for(let h=open;h<close;h++)for(const [dt,dows] of [['weekday',[1,2,3,4]],['weekend',[5,6,7]]]){let trx=0,items=0,days=0;
    for(const m of months){const dc=dowCounts(refYear,m);
      if(have){if(!H[m])continue;for(const d of dows){const o=H[m][d+'|'+h];trx+=o?.trx||0;items+=o?.items||0;days+=dc[d];}}
      else{const t=trxMonth(sid,refYear,m)||trxMonth(sid,refYear+1,m);const perDay=t/daysIn(refYear,m),f=dt==='weekend'?1.35:0.85;for(const d of dows){trx+=perDay*f*(CURVE[h]||0.03)*dc[d];items+=perDay*f*(CURVE[h]||0.03)*dc[d]*c.upt;days+=dc[d];}}}
    res[dt][h]={trx:days?trx/days*g:0,items:days?items/days*g:0};}
  if(!have)res.source='estimasi';return {res,open,close,months};}
function storeCfg(c,sid){return Object.assign({open:c.open,close:c.close,ash:null,dm:null,runner:null},c.stores[sid]||{});}
function avgMonthlySales(sid,refYear){const by=salesBy(sid),v=[...Array(12)].map((_,i)=>by.get(refYear+'-'+(i+1))||0).filter(x=>x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0;}

/* ---------- penyusunan shift ---------- */
/* V114: jam shift & pemakaian Middle bisa diatur per toko per musim (c.shiftOv[toko][musim]) */
function shiftCfg(c,sid,season){const o=c.shiftOv?.[sid]?.[season]||{};return {P:o.P||c.shifts.P,M:o.M||c.shifts.M,S:o.S||c.shifts.S,middle:o.middle!=null?!!o.middle:!!c.middle[season]};}
function shiftList(c,season,sid){const f=shiftCfg(c,sid,season),out=[['P','Pagi',...f.P.map(hm)]];if(f.middle)out.push(['M','Middle',...f.M.map(hm)]);out.push(['S','Siang',...f.S.map(hm)]);return out;}
function covers(sh,h){return sh[2]<=h&&sh[3]>=h+1;}
function solve(need,shifts){const n=Object.fromEntries(shifts.map(s=>[s[0],0]));const hours=Object.keys(need).map(Number);
  const only=(code)=>hours.filter(h=>{const cov=shifts.filter(s=>covers(s,h));return cov.length===1&&cov[0][0]===code;});
  for(const s of shifts)if(s[0]!=='M')n[s[0]]=Math.max(0,...only(s[0]).map(h=>need[h]));
  const deficit=h=>need[h]-shifts.filter(s=>covers(s,h)).reduce((a,s)=>a+n[s[0]],0);
  const mid=shifts.find(s=>s[0]==='M');if(mid)n.M=Math.max(0,...hours.filter(h=>covers(mid,h)).map(deficit));
  for(const h of hours){const d=deficit(h);if(d>0){const cov=shifts.filter(s=>covers(s,h));const t=cov.find(s=>s[0]==='M')||cov.find(s=>s[0]==='S')||cov[0];if(t)n[t[0]]+=d;}}
  return n;}
function compose(c,sid,season,seasonArr,refYear,hourly){const pf=profile(c,sid,season,seasonArr,refYear,hourly),sc=storeCfg(c,sid),shifts=shiftList(c,season,sid);
  const avgS=avgMonthlySales(sid,refYear),ash=sc.ash!=null&&sc.ash!==''?Number(sc.ash):c.ashMode==='always'?1:c.ashMode==='never'?0:(avgS>=c.ashThreshold?1:0);
  const dm=sc.dm!=null&&sc.dm!==''?Number(sc.dm):Number(c.dm[season]||0);
  const out={season,source:pf.res.source,months:pf.months,shifts,days:{},hc:{},avgSales:avgS};
  for(const dt of ['weekday','weekend']){const P=pf.res[dt],csNeed={},stNeed={};let items=0,trx=0,peak=0;
    for(const h in P){const t=P[h].trx;trx+=t;items+=P[h].items;peak=Math.max(peak,t);csNeed[h]=Math.max(c.minCs,Math.ceil(t/c.csCap-1e-9));stNeed[h]=Math.max(Number(c.minStaff[season]||1),Math.ceil(t/c.staffRatio-1e-9));}
    const cs=solve(csNeed,shifts),st=solve(stNeed,shifts);
    const runnerN=sc.runner!=null&&sc.runner!==''?Number(sc.runner):Math.max(Number(c.runnerMin[season]||0),Math.ceil(items/c.runnerItems-0.15));
    const roster={};for(const s of shifts)roster[s[0]]={sh:0,ash:0,staff:st[s[0]]||0,cs:cs[s[0]]||0,dm:0,runner:0};
    roster.P.sh=1;if(ash)roster.S.ash=1;roster.P.dm=dm;
    for(let i=0;i<runnerN;i++){const order=[shifts.find(s=>s[0]==='M')?'M':'S','P','S'];roster[order[i%order.length]].runner++;}
    /* V114: jumlah per shift yang diedit manual (c.rosterOv[toko][musim][jenis hari][shift][jabatan]) */
    const ro=c.rosterOv?.[sid]?.[season]?.[dt]||{};const auto=JSON.parse(JSON.stringify(roster));for(const sc0 of Object.keys(roster))for(const [k] of ROLES){const v=ro[sc0]?.[k];if(v!=null&&v!=='')roster[sc0][k]=Math.max(0,Number(v)||0);}
    out.days[dt]={profile:P,csNeed,stNeed,roster,auto,trx,items,peak};}
  /* headcount: man-day per minggu ÷ hari kerja, + cadangan absen */
  const wk=(dt,role)=>Object.values(out.days[dt].roster).reduce((a,r)=>a+r[role],0);
  for(const [role] of ROLES){const manDays=4*wk('weekday',role)+3*wk('weekend',role),peakDay=Math.max(wk('weekday',role),wk('weekend',role));
    out.hc[role]=['sh','ash','dm'].includes(role)?peakDay:Math.max(peakDay,Math.ceil(manDays/c.workdays*(1+c.absence/100)-1e-9));}
  out.hc.total=ROLES.reduce((a,[r])=>a+out.hc[r],0);out.ash=ash;return out;}

/* ---------- UI ---------- */
function tabs(){return el('div',{class:'mpp-tabs',role:'tablist'},...[['plan','MPP Plan Setahun'],['low','Low Season'],['high','High Season'],['set','Pengaturan']].map(([k,t])=>el('button',{type:'button',role:'tab','aria-selected':String(M.tab===k),class:'mpp-tab'+(M.tab===k?' on':''),onclick:()=>{M.tab=k;show();}},t)));}
function seasonChip(s){return el('span',{class:'mpp-chip',style:`background:${SEASON_CLR[s]}22;color:color-mix(in srgb,${SEASON_CLR[s]} 55%,var(--ink));border-color:${SEASON_CLR[s]}66`},SEASON_LBL[s]);}
async function show(){const p=$$('#p-mpp');if(!p)return;const epoch=++M.epoch;parkFilters();
  const c=cfg(),nowY=new Date(Date.now()+8*3600e3).getUTCFullYear(),nowM=new Date(Date.now()+8*3600e3).getUTCMonth()+1;
  if(!M.planYear)M.planYear=nowM>=10?nowY+1:nowY;const refYear=M.planYear-1;
  const list=stores();
  if(M.store!=='all'&&(M.store==null||!list.some(s=>Number(s.id)===Number(M.store))))M.store='all';
  const yearSel=opsSelect([nowY-1,nowY,nowY+1].map(y=>[y,'Plan '+y]),M.planYear,{'aria-label':'Tahun plan MPP'});yearSel.onchange=()=>{M.planYear=Number(yearSel.value);show();};
  const storeSel=opsSelect([['all','Semua toko'],...list.map(s=>[s.id,s.name])],M.store,{'aria-label':'Filter toko MPP'});storeSel.onchange=()=>{M.store=storeSel.value==='all'?'all':Number(storeSel.value);show();};
  p.replaceChildren(el('div',{class:'phead'},el('div',{},el('h1',{},'Mapping MPP'),el('p',{},'Man Power Planning per toko · acuan data '+refYear+' · Store Head, Ass. Store Head, Staff, CS, DM, Runner')),
    el('div',{class:'mpp-filters'},opsField('Toko',storeSel),opsField('Tahun plan',yearSel),
      M.tab==='set'?null:el('button',{type:'button',class:'btn '+(M.edit?'pri':''),'aria-pressed':String(!!M.edit),title:M.edit?'Kunci tabel kembali':'Buka kunci supaya angka MPP & shifting bisa diubah',onclick:()=>{if(M.edit&&document.querySelector('#p-mpp input.dirty')&&!confirm('Ada perubahan yang belum disimpan. Tutup mode edit dan buang perubahan?'))return;M.edit=!M.edit;show();}},M.edit?'✓ Selesai edit':'✎ Edit MPP'))),
    M.edit?el('p',{class:'note mpp-editnote'},'Mode edit aktif — ubah angka di tabel lalu klik Simpan pada tabel tersebut. Semua tab MPP langsung memakai angka terbaru.'):null,tabs());
  const body=el('div',{class:'mpp-body'},el('p',{class:'sub'},'Menghitung kebutuhan karyawan…'));p.append(body);
  if(!list.length){body.replaceChildren(el('div',{class:'empty'},el('b',{},'Belum ada data toko'),'Muat data terlebih dahulu.'));return;}
  if(M.tab==='set'){body.replaceChildren(settingsView(c,list));return;}
  let hourly={};try{hourly=await loadHourly(refYear,list.map(s=>s.id));}catch{}
  if(epoch!==M.epoch||!p.isConnected)return;
  const si=seasonIndex(c,refYear);M.lastSi=si;
  const comp={};for(const s of list){comp[s.id]={};for(const se of ['low','normal','high'])comp[s.id][se]=compose(c,s.id,se,si.season,refYear,hourly);}
  const scope=M.store==='all'?list:list.filter(s=>Number(s.id)===Number(M.store));
  body.replaceChildren(M.tab==='plan'?planView(c,scope,si,comp,refYear):seasonView(c,scope,list,si,comp,M.tab,refYear));}

/* nilai efektif = hasil hitung otomatis, ditimpa angka yang diedit manual (c.ov[toko][bulan][jabatan]) */
function autoHc(comp,si,sid,i){return comp[sid][si.season[i]].hc;}
function effHc(c,comp,si,sid,i){const a=autoHc(comp,si,sid,i),o=c.ov?.[sid]?.[i+1]||{},r={total:0};for(const [k] of ROLES){r[k]=o[k]!=null&&o[k]!==''?Number(o[k]):a[k];r.total+=r[k];}r.edited=ROLES.some(([k])=>o[k]!=null&&o[k]!=='');return r;}
async function saveOv(mut){const c=cfg();c.ov=c.ov||{};mut(c.ov);for(const sid of Object.keys(c.ov)){for(const m of Object.keys(c.ov[sid])){for(const k of Object.keys(c.ov[sid][m]))if(c.ov[sid][m][k]==null||c.ov[sid][m][k]==='')delete c.ov[sid][m][k];if(!Object.keys(c.ov[sid][m]).length)delete c.ov[sid][m];}if(!Object.keys(c.ov[sid]).length)delete c.ov[sid];}await saveCfg(c);}

/* tabel edit: baris toko × jabatan, kolom Jan–Des; angka bisa diketik langsung */
function editGrid(c,scope,si,comp){const wrap=el('div',{class:'mpp-gridwrap'}),tbl=el('table',{class:'mpp-grid','data-enh':'1'}),pending=new Map();
  const head=el('tr',{},el('th',{},'TOKO'),el('th',{},'JABATAN'),...MON3.map((m,i)=>el('th',{title:SEASON_LBL[si.season[i]]+' season'},m,el('i',{class:'mpp-sd',style:`background:${SEASON_CLR[si.season[i]]}`}))),el('th',{},'RATA²'));
  const tb=el('tbody');tbl.append(el('thead',{},head),tb);
  const status=el('span',{class:'sub'}),save=el('button',{class:'btn pri',type:'button',disabled:''},'Simpan perubahan'),undo=el('button',{class:'btn',type:'button',disabled:''},'Batalkan');
  const refresh=()=>{save.disabled=undo.disabled=!pending.size;status.textContent=pending.size?pending.size+' sel diubah — belum disimpan':'Ketik angka langsung di sel. Sel oranye = diedit manual; kosongkan sel untuk kembali ke hitungan otomatis.';};
  for(const s of scope){const totRow=el('tr',{class:'mpp-sub'});const totCells=[...Array(12)].map(()=>el('td',{class:'num'}));
    const recalc=()=>{let sum=0;totCells.forEach((td,i)=>{let t=0;for(const [k] of ROLES){const inp=tb.querySelector(`input[data-sid="${s.id}"][data-m="${i+1}"][data-k="${k}"]`);t+=Number(inp.value===''?inp.placeholder:inp.value)||0;}td.textContent=t;sum+=t;});totRow.lastChild.textContent=(sum/12).toFixed(1);};
    ROLES.forEach(([k,l],ri)=>{const tr=el('tr',{});if(ri===0)tr.append(el('td',{rowspan:String(ROLES.length+1),class:'mpp-store'},s.name));tr.append(el('td',{},l));let sum=0;
      for(let i=0;i<12;i++){const a=autoHc(comp,si,s.id,i)[k],ov=c.ov?.[s.id]?.[i+1]?.[k],v=ov!=null&&ov!==''?Number(ov):a;sum+=v;
        const inp=el('input',{type:'number',min:'0',step:'1',value:ov!=null&&ov!==''?String(ov):'',placeholder:String(a),title:'Otomatis: '+a,'aria-label':s.name+' '+l+' '+MONTHS[i],'data-sid':String(s.id),'data-m':String(i+1),'data-k':k,class:ov!=null&&ov!==''?'ov':'',disabled:M.edit?null:''});
        inp.oninput=()=>{const key=s.id+'|'+(i+1)+'|'+k,val=inp.value.trim();const orig=ov!=null&&ov!==''?String(ov):'';if(val===orig)pending.delete(key);else pending.set(key,{sid:s.id,m:i+1,k,v:val===''?null:Math.max(0,Math.round(Number(val)))});inp.classList.toggle('ov',val!==''&&Number(val)!==a);inp.classList.toggle('dirty',pending.has(key));recalc();refresh();};
        tr.append(el('td',{},inp));}
      tr.append(el('td',{class:'num'},(sum/12).toFixed(1)));tb.append(tr);});
    totRow.append(el('td',{},el('b',{},'Total')),...totCells,el('td',{class:'num'}));tb.append(totRow);recalc();}
  save.onclick=async()=>{save.disabled=true;try{await saveOv(ov=>{for(const x of pending.values()){const a=(ov[x.sid]=ov[x.sid]||{}),b=(a[x.m]=a[x.m]||{});b[x.k]=x.v;}});pending.clear();toast('MPP tersimpan.');show();}catch(e){toast('Gagal simpan: '+e.message);save.disabled=false;}};
  undo.onclick=()=>show();
  const resetAll=el('button',{class:'btn',type:'button'},'Hapus semua edit manual'+(scope.length===1?' toko ini':''));
  resetAll.onclick=async()=>{if(!confirm('Kembalikan MPP '+(scope.length===1?scope[0].name:'semua toko')+' ke hitungan otomatis?'))return;try{await saveOv(ov=>{for(const s of scope)delete ov[s.id];});toast('Edit manual dihapus.');show();}catch(e){toast('Gagal: '+e.message);}};
  wrap.append(tbl);refresh();
  return card('MPP per bulan · '+(scope.length===1?scope[0].name:'semua toko'),M.edit?'mode edit · ketik angka lalu Simpan · titik warna di bulan = musim':'terkunci · klik ✎ Edit MPP di kanan atas untuk mengubah · sel oranye = diedit manual',wrap,M.edit?el('div',{class:'rowline mpp-actions'},save,undo,resetAll,status):null);}

function planView(c,scope,si,comp,refYear){const box=el('div',{class:'mpp-body'});
  const est=scope.filter(s=>comp[s.id].high.source!=='moka').map(s=>s.name);
  box.append(card('Musim per bulan · '+M.planYear,'indeks = sales bulan ÷ rata-rata bulanan '+(si.years.join(' & ')||'—')+' · High ≥ '+c.highIdx+' · Low ≤ '+c.lowIdx+' · klik untuk ubah manual',
    el('div',{class:'mpp-months'},...MON3.map((m,i)=>el('button',{type:'button',class:'mpp-mon',title:'Klik untuk ganti musim bulan '+MONTHS[i],style:`border-color:${SEASON_CLR[si.season[i]]}`,onclick:async()=>{const order=['low','normal','high'],cur=si.season[i],nx=order[(order.indexOf(cur)+1)%3];const c2=cfg();c2.months[i+1]=nx;try{await saveCfg(c2);show();}catch(e){toast('Gagal simpan: '+e.message);}}},
      el('b',{},m),seasonChip(si.season[i]),el('small',{},si.idx[i]!=null?'indeks '+si.idx[i].toFixed(2):'—'),c.months[i+1]?el('small',{class:'mpp-man'},'manual'):null)))));
  if(est.length)box.append(el('p',{class:'note warn'},'Data transaksi per jam tahun '+refYear+' belum ada untuk: '+est.join(', ')+'. Kebutuhan toko ini memakai estimasi dari transaksi bulanan × kurva jam bawaan.'));
  const tot=[...Array(12)].map((_,i)=>{const o={total:0};for(const [r] of ROLES){o[r]=scope.reduce((a,s)=>a+effHc(c,comp,si,s.id,i)[r],0);o.total+=o[r];}return o;});
  const mxT=Math.max(1,...tot.map(t=>t.total)),pk=tot.findIndex(t=>t.total===mxT),lowT=Math.min(...tot.map(t=>t.total)),edited=scope.reduce((a,s)=>a+Object.values(c.ov?.[s.id]||{}).reduce((x,m)=>x+Object.keys(m).length,0),0);
  box.append(el('div',{class:'grid g4 gauto'},tile('Toko',int(scope.length),scope.length===1?scope[0].name:'toko aktif (DC tidak dihitung)',null),tile('MPP terendah',int(lowT),'bulan '+MON3[tot.findIndex(t=>t.total===lowT)],null),
    tile('MPP tertinggi',int(mxT),'bulan '+MON3[pk],null),tile('Edit manual',int(edited),edited?'sel yang diubah dari hitungan otomatis':'semua angka hasil hitung otomatis',null)));
  box.append(chartCard('Total MPP per bulan · '+(scope.length===1?scope[0].name:'semua toko'),'warna batang = musim (biru Low · abu Normal · oranye High)',el('div',{class:'mpp-bars'},...tot.map((t,i)=>el('div',{class:'mpp-bar',title:MONTHS[i]+': '+t.total+' orang ('+SEASON_LBL[si.season[i]]+')'},el('b',{},String(t.total)),el('span',{style:`height:${(t.total/mxT*100).toFixed(1)}%;background:${SEASON_CLR[si.season[i]]}`}),el('small',{},MON3[i]))))));
  box.append(editGrid(c,scope,si,comp));
  box.append(card('MPP per jabatan per bulan · '+(scope.length===1?scope[0].name:'semua toko'),'total headcount (termasuk edit manual)',mkTable([H('JABATAN',{s:1}),...MON3.map(m=>H(m.toUpperCase(),{r:1})),H('RATA²',{r:1})],
    ROLES.map(([r,l])=>[l,...tot.map(t=>int(t[r])),(tot.reduce((a,t)=>a+t[r],0)/12).toFixed(1)]))));
  box.append(card('Low vs High per toko','headcount otomatis per musim · aktual dari tab Pengaturan',mkTable([H('TOKO',{s:1}),...ROLES.map(([,l])=>H(l.toUpperCase()+' L/H',{r:1})),H('TOTAL LOW',{r:1}),H('TOTAL HIGH',{r:1}),H('AKTUAL',{r:1}),H('GAP vs HIGH',{r:1})],
    scope.map(s=>{const L=comp[s.id].low.hc,Hh=comp[s.id].high.hc,act=c.actual[s.id]||{},a=ROLES.reduce((x,[r])=>x+N(act[r]),0);return [el('a',{href:'#',onclick:e=>{e.preventDefault();M.store=s.id;M.tab='high';show();}},s.name),...ROLES.map(([r])=>L[r]+' / '+Hh[r]),String(L.total),String(Hh.total),a?String(a):'—',a?el('span',{class:a>=Hh.total?'pos':'neg'},(a-Hh.total>=0?'+':'')+(a-Hh.total)):'—'];}))));
  box.append(el('p',{class:'note'},'Cara hitung otomatis: kebutuhan per jam dari rata-rata transaksi Moka '+refYear+' (bulan sesuai musim; Sen–Kam vs Jum–Min) × growth '+c.growth+'%. CS = transaksi/jam ÷ '+c.csCap+'; Staff = transaksi/jam ÷ '+c.staffRatio+' (min '+c.minStaff.low+'/'+c.minStaff.high+' per jam low/high); Runner = item/hari ÷ '+c.runnerItems+'. Headcount Staff/CS/Runner = man-day per minggu ÷ '+c.workdays+' hari kerja + cadangan absen '+c.absence+'%. Angka yang diedit di tabel menggantikan hasil otomatis untuk bulan itu.'));
  return box;}

/* V114: tabel shifting — terkunci; di mode edit jumlah per shift × jabatan, jam shift & shift Middle bisa diubah */
function rosterCard(c,sid,season,o,dt,lbl,eff){const d=o.days[dt],sf=shiftCfg(c,sid,season);
  const sub=Math.round(d.trx).toLocaleString('id-ID')+' transaksi/hari · ±'+Math.round(d.items).toLocaleString('id-ID')+' item/hari · puncak '+Math.round(d.peak)+' trx/jam';
  const fromShift=k=>Object.values(d.roster).reduce((a,r)=>a+r[k],0);
  if(!M.edit){const rows=o.shifts.map(s=>{const r=d.roster[s[0]],a=d.auto[s[0]];const tot=ROLES.reduce((x,[k])=>x+r[k],0);return [el('b',{},s[1]),fmtH(s[2])+'–'+fmtH(s[3]),...ROLES.map(([k])=>el('span',{class:r[k]!==a[k]?'mpp-ovtxt':''},r[k]?String(r[k]):'—')),el('b',{},String(tot))];});
    return card('Shifting · '+lbl,sub,mkTable([H('SHIFT',{s:1}),H('JAM'),...ROLES.map(([,l])=>H(l.toUpperCase(),{r:1})),H('TOTAL',{r:1})],rows),el('p',{class:'sub',style:'margin:6px 0 0'},'Baris TOTAL = orang on duty per hari. Angka oranye = diedit manual. Istirahat 1 jam diatur bergantian.'));}
  const pending={roster:{},shift:{}};let dirty=false;const tbl=el('table',{class:'mpp-grid','data-enh':'1'}),tb=el('tbody'),foot=el('tr',{class:'mpp-sub'});
  tbl.append(el('thead',{},el('tr',{},el('th',{},'SHIFT'),el('th',{},'MULAI'),el('th',{},'SELESAI'),...ROLES.map(([,l])=>el('th',{},l.toUpperCase())),el('th',{},'TOTAL'))),tb,el('tfoot',{},foot));
  const save=el('button',{class:'btn pri',type:'button',disabled:''},'Simpan shifting'),status=el('span',{class:'sub'},'Ubah jumlah orang per shift atau jam shift, lalu Simpan. Headcount MPP ikut dihitung ulang.');
  const mark=()=>{dirty=true;save.disabled=false;status.textContent='Ada perubahan — belum disimpan';};
  const recalc=()=>{const sums=ROLES.map(([k])=>[...tb.querySelectorAll(`input[data-k="${k}"]`)].reduce((a,i)=>a+(Number(i.value)||0),0));foot.replaceChildren(el('td',{},'On duty / hari'),el('td'),el('td'),...sums.map(v=>el('td',{},String(v))),el('td',{},String(sums.reduce((a,b)=>a+b,0))));
    for(const tr of tb.rows){const t=[...tr.querySelectorAll('input[data-k]')].reduce((a,i)=>a+(Number(i.value)||0),0);tr.lastChild.textContent=t;}};
  const allShifts=[['P','Pagi'],['M','Middle'],['S','Siang']];
  for(const [code,name] of allShifts){const on=o.shifts.find(x=>x[0]===code);if(!on&&code!=='M')continue;
    const tr=el('tr',{class:on?'':'mpp-off'});const times=sf[code];
    const t0=el('input',{type:'time',value:times[0],'aria-label':name+' mulai',class:'mpp-time'}),t1=el('input',{type:'time',value:times[1],'aria-label':name+' selesai',class:'mpp-time'});
    for(const t of [t0,t1])t.oninput=()=>{pending.shift[code]=[t0.value,t1.value];t.classList.add('dirty');mark();};
    let label=el('b',{},name);
    if(code==='M'){const cb=el('input',{type:'checkbox'});cb.checked=!!on;cb.onchange=()=>{pending.shift.middle=cb.checked;mark();status.textContent='Shift Middle '+(cb.checked?'dipakai':'tidak dipakai')+' — simpan untuk menghitung ulang';};label=el('label',{class:'rowline',style:'gap:6px'},cb,el('b',{},'Middle'));}
    tr.append(el('td',{},label),el('td',{},t0),el('td',{},t1));
    for(const [k,l] of ROLES){const v=on?d.roster[code][k]:0,a=on?d.auto[code][k]:0;const inp=el('input',{type:'number',min:'0',step:'1',value:String(v),title:'Otomatis: '+a,'aria-label':name+' '+l,'data-k':k,class:v!==a?'ov':'',disabled:on?null:''});
      inp.oninput=()=>{((pending.roster[code]=pending.roster[code]||{})[k])=inp.value===''?null:Math.max(0,Math.round(Number(inp.value)));inp.classList.add('dirty');mark();recalc();};tr.append(el('td',{},inp));}
    tr.append(el('td',{class:'num'}));tb.append(tr);}
  recalc();
  save.onclick=async()=>{save.disabled=true;try{const c2=cfg();
    if(Object.keys(pending.roster).length){const r=(((c2.rosterOv[sid]=c2.rosterOv[sid]||{})[season]=c2.rosterOv[sid][season]||{})[dt]=c2.rosterOv[sid][season][dt]||{});
      for(const [code,obj] of Object.entries(pending.roster)){r[code]=r[code]||{};for(const [k,v] of Object.entries(obj)){const a=d.auto[code]?.[k];if(v==null||v===a)delete r[code][k];else r[code][k]=v;}if(!Object.keys(r[code]).length)delete r[code];}}
    if(Object.keys(pending.shift).length){const so=((c2.shiftOv[sid]=c2.shiftOv[sid]||{})[season]=c2.shiftOv[sid][season]||{});Object.assign(so,pending.shift);}
    /* agar sinkron: angka MPP bulanan hasil edit manual untuk musim ini dihapus sehingga headcount mengikuti shifting baru */
    const months=(M.lastSi?.season||[]).map((x,i)=>x===season?i+1:null).filter(Boolean);for(const m of months)if(c2.ov?.[sid]?.[m])delete c2.ov[sid][m];
    await saveCfg(c2);toast('Shifting tersimpan · MPP '+SEASON_LBL[season]+' season dihitung ulang.');show();}catch(e){toast('Gagal simpan: '+e.message);save.disabled=false;}};
  const reset=el('button',{class:'btn',type:'button'},'Kembalikan otomatis');reset.onclick=async()=>{try{const c2=cfg();if(c2.rosterOv?.[sid]?.[season])delete c2.rosterOv[sid][season][dt];if(c2.shiftOv?.[sid])delete c2.shiftOv[sid][season];await saveCfg(c2);toast('Shifting kembali ke hitungan otomatis.');show();}catch(e){toast('Gagal: '+e.message);}};
  return card('Shifting · '+lbl+' · edit',sub,el('div',{class:'mpp-gridwrap'},tbl),el('div',{class:'rowline mpp-actions'},save,el('button',{class:'btn',type:'button',onclick:()=>show()},'Batalkan'),reset,status),
    el('p',{class:'sub',style:'margin:6px 0 0'},'Jam shift & pemakaian Middle berlaku untuk toko ini di '+SEASON_LBL[season]+' season (hari biasa & akhir pekan). Headcount = man-day per minggu ÷ '+c.workdays+' hari kerja + cadangan '+c.absence+'%.'));}
function seasonView(c,scope,list,si,comp,season,refYear){const box=el('div',{class:'mpp-body'});
  const mIdx=si.season.map((s,i)=>s===season?i:null).filter(x=>x!=null);
  box.append(el('div',{class:'sub'},'Bulan '+SEASON_LBL[season]+' season: '+(mIdx.length?mIdx.map(i=>MON3[i]).join(', '):'(tidak ada bulan — memakai rata-rata setahun)')));
  /* tabel komposisi yang bisa diedit: berlaku untuk semua bulan musim ini */
  const pending=new Map(),tbl=el('table',{class:'mpp-grid','data-enh':'1'}),tb=el('tbody');
  tbl.append(el('thead',{},el('tr',{},el('th',{},'TOKO'),...ROLES.map(([,l])=>el('th',{},l.toUpperCase())),el('th',{},'TOTAL'),el('th',{},'TRX/HARI BIASA'),el('th',{},'TRX/AKHIR PEKAN'),el('th',{},'JAM PUNCAK'))),tb);
  const save=el('button',{class:'btn pri',type:'button',disabled:''},'Simpan perubahan'),status=el('span',{class:'sub'},'Ketik angka langsung. Perubahan berlaku untuk semua bulan '+SEASON_LBL[season]+' season.');
  const ref=mIdx.length?mIdx[0]:0;
  for(const s of scope){const o=comp[s.id][season],tr=el('tr'),totTd=el('td',{class:'num'}),pkh=Object.entries(o.days.weekend.profile).sort((a,b)=>b[1].trx-a[1].trx)[0];
    tr.append(el('td',{},el('a',{href:'#',onclick:e=>{e.preventDefault();M.store=s.id;show();}},s.name)));
    const recalc=()=>{totTd.textContent=[...tr.querySelectorAll('input')].reduce((a,i)=>a+(Number(i.value===''?i.placeholder:i.value)||0),0);};
    for(const [k,l] of ROLES){const a=o.hc[k],ovs=mIdx.map(i=>c.ov?.[s.id]?.[i+1]?.[k]).filter(v=>v!=null&&v!==''),same=ovs.length===mIdx.length&&ovs.every(v=>Number(v)===Number(ovs[0])),cur=ovs.length?(same?String(ovs[0]):''):'';
      const inp=el('input',{type:'number',min:'0',step:'1',value:cur,placeholder:String(a),title:'Otomatis: '+a+(ovs.length&&!same?' · ada edit berbeda per bulan':''),'aria-label':s.name+' '+l,class:ovs.length?'ov':'',disabled:M.edit?null:''});
      inp.oninput=()=>{const key=s.id+'|'+k;pending.set(key,{sid:s.id,k,v:inp.value.trim()===''?null:Math.max(0,Math.round(Number(inp.value)))});inp.classList.add('dirty');save.disabled=false;status.textContent=pending.size+' sel diubah — belum disimpan';recalc();};
      tr.append(el('td',{},inp));}
    tr.append(totTd,el('td',{class:'num'},Math.round(o.days.weekday.trx).toLocaleString('id-ID')),el('td',{class:'num'},Math.round(o.days.weekend.trx).toLocaleString('id-ID')),el('td',{},pkh?fmtH(+pkh[0])+'–'+fmtH(+pkh[0]+1):'—'));tb.append(tr);recalc();}
  save.onclick=async()=>{save.disabled=true;try{await saveOv(ov=>{for(const x of pending.values())for(const i of (mIdx.length?mIdx:[...Array(12).keys()])){const a=(ov[x.sid]=ov[x.sid]||{}),b=(a[i+1]=a[i+1]||{});b[x.k]=x.v;}});toast('MPP '+SEASON_LBL[season]+' season tersimpan.');show();}catch(e){toast('Gagal simpan: '+e.message);save.disabled=false;}};
  box.append(card('Komposisi '+SEASON_LBL[season]+' season · '+(scope.length===1?scope[0].name:'semua toko'),'angka abu-abu = hitungan otomatis · ketik untuk mengubah · klik nama toko untuk rincian shift',el('div',{class:'mpp-gridwrap'},tbl),M.edit?el('div',{class:'rowline mpp-actions'},save,el('button',{class:'btn',type:'button',onclick:()=>show()},'Batalkan'),status):null));
  if(scope.length!==1){box.append(el('p',{class:'note'},'Pilih satu toko pada filter Toko (atau klik nama toko) untuk melihat rincian shifting Pagi / Middle / Siang dan kebutuhan per jam.'));return box;}
  const sid=scope[0].id,o=comp[sid][season],sc=storeCfg(c,sid),eff=effHc(c,comp,si,sid,ref);
  box.append(el('h2',{class:'sec-v110'},storeName(sid)+' · '+SEASON_LBL[season]+' season'),
    el('div',{class:'grid g4 gauto'},...ROLES.map(([r,l])=>tile(l,int(eff[r]),eff[r]!==o.hc[r]?'diedit (otomatis '+o.hc[r]+')':r==='staff'||r==='cs'||r==='runner'?'termasuk cadangan libur & absen':'1 orang per posisi',null)),tile('Total MPP',int(eff.total),'jam toko '+sc.open+'–'+sc.close,null)));
  if(eff.edited)box.append(el('p',{class:'note'},'Ada angka MPP yang diedit manual. Rincian shift di bawah tetap memperlihatkan kebutuhan hasil hitung (dasar penempatan); sesuaikan jumlah per shift dengan angka MPP yang diedit.'));
  if(o.source!=='moka')box.append(el('p',{class:'note warn'},'Data transaksi per jam '+refYear+' toko ini belum ada; kebutuhan memakai estimasi.'));
  for(const [dt,lbl] of [['weekday','Hari biasa (Senin–Kamis)'],['weekend','Akhir pekan & Jumat (Jumat–Minggu)']]){const d=o.days[dt];
    box.append(rosterCard(c,sid,season,o,dt,lbl,eff));
    const hrs=Object.keys(d.profile).map(Number).sort((a,b)=>a-b),mx=Math.max(1,...hrs.map(h=>d.profile[h].trx));
    box.append(card('Kebutuhan per jam · '+lbl,'jumlah orang on duty per jam vs kebutuhan',mkTable([H('JAM',{s:1}),H('TRX/JAM',{r:1}),H('BUTUH CS',{r:1}),H('BUTUH STAFF',{r:1}),...o.shifts.map(s=>H(s[1].toUpperCase(),{r:1})),H('CS ON DUTY',{r:1}),H('STAFF ON DUTY',{r:1}),H('STATUS')],
      hrs.map(h=>{const on=o.shifts.filter(s=>covers(s,h)),cs=on.reduce((a,s)=>a+d.roster[s[0]].cs,0),st=on.reduce((a,s)=>a+d.roster[s[0]].staff,0),ok=cs>=d.csNeed[h]&&st>=d.stNeed[h];
        return [fmtH(h)+'–'+fmtH(h+1),magCell(d.profile[h].trx,mx,d.profile[h].trx.toFixed(1)),String(d.csNeed[h]),String(d.stNeed[h]),...o.shifts.map(s=>covers(s,h)?'●':''),String(cs),String(st),el('span',{class:ok?'pos':'neg'},ok?'✓ cukup':'✗ kurang')];}))));}
  const offs=n=>{const per=[0,0,0,0];for(let i=0;i<n;i++)per[i%4]++;return per;};
  box.append(card('Pola libur mingguan','libur diatur di Senin–Kamis (hari sepi) supaya Jumat–Minggu penuh · 1 hari libur per orang per minggu',mkTable([H('JABATAN',{s:1}),H('HEADCOUNT',{r:1}),H('LIBUR SENIN',{r:1}),H('LIBUR SELASA',{r:1}),H('LIBUR RABU',{r:1}),H('LIBUR KAMIS',{r:1})],
    ROLES.map(([r,l])=>{const n=eff[r],p=offs(n);return [l,String(n),...p.map(v=>v?String(v):'—')];}))),
    el('p',{class:'note'},(o.ash?'Store Head memimpin shift Pagi, Ass. Store Head memimpin shift Siang; saat salah satu libur, yang lain mengambil shift Middle/tengah.':'Toko ini tanpa Ass. Store Head (sales rata-rata di bawah batas '+compact(c.ashThreshold)+'/bulan); shift Siang dipimpin Staff senior yang ditunjuk.')+' DM bekerja shift Pagi (display sebelum jam ramai). Runner ditempatkan di shift Middle/Siang saat arus barang paling tinggi.'));
  return box;}

function settingsView(c,list){const box=el('div');const f={};
  const num=(k,v,attrs={})=>{const i=opsInput(v,'number',{step:'any',...attrs});f[k]=i;return i;};
  const time=(k,v)=>{const i=opsInput(v,'time');f[k]=i;return i;};
  box.append(card('Jam & shift','jam operasional bawaan semua toko (bisa diubah per toko di bawah)',el('div',{class:'mpp-form'},
    opsField('Buka',time('open',c.open)),opsField('Tutup',time('close',c.close)),
    opsField('Shift Pagi mulai',time('P0',c.shifts.P[0])),opsField('Shift Pagi selesai',time('P1',c.shifts.P[1])),
    opsField('Shift Middle mulai',time('M0',c.shifts.M[0])),opsField('Shift Middle selesai',time('M1',c.shifts.M[1])),
    opsField('Shift Siang mulai',time('S0',c.shifts.S[0])),opsField('Shift Siang selesai',time('S1',c.shifts.S[1])),
    opsField('Middle saat Low',(()=>{const s=opsSelect([['0','Tidak'],['1','Ya']],c.middle.low?'1':'0');f.midLow=s;return s;})()),
    opsField('Middle saat High',(()=>{const s=opsSelect([['0','Tidak'],['1','Ya']],c.middle.high?'1':'0');f.midHigh=s;return s;})()))));
  box.append(card('Standar produktivitas','dasar perhitungan kebutuhan orang',el('div',{class:'mpp-form'},
    opsField('CS: transaksi per jam per kasir',num('csCap',c.csCap,{min:1})),opsField('Staff: 1 orang per … transaksi/jam',num('staffRatio',c.staffRatio,{min:1})),
    opsField('Staff minimal per jam · Low',num('minLow',c.minStaff.low,{min:0})),opsField('Staff minimal per jam · High',num('minHigh',c.minStaff.high,{min:0})),
    opsField('CS minimal per jam',num('minCs',c.minCs,{min:0})),opsField('Runner: item per hari per orang',num('runnerItems',c.runnerItems,{min:1})),
    opsField('Runner minimal · Low',num('rLow',c.runnerMin.low,{min:0})),opsField('Runner minimal · High',num('rHigh',c.runnerMin.high,{min:0})),
    opsField('DM per toko · Low',num('dmLow',c.dm.low,{min:0})),opsField('DM per toko · High',num('dmHigh',c.dm.high,{min:0})),
    opsField('Ass. Store Head',(()=>{const s=opsSelect([['auto','Otomatis (sales ≥ batas)'],['always','Selalu ada'],['never','Tidak ada']],c.ashMode);f.ashMode=s;return s;})()),
    opsField('Batas sales/bulan untuk ASH (Rp)',num('ashThreshold',c.ashThreshold,{min:0})),
    opsField('Hari kerja per minggu',num('workdays',c.workdays,{min:4,max:7})),opsField('Cadangan absen/cuti (%)',num('absence',c.absence,{min:0,max:50})),
    opsField('Asumsi growth transaksi vs tahun acuan (%)',num('growth',c.growth)),opsField('Item per transaksi (estimasi)',num('upt',c.upt,{min:0.5})),
    opsField('Indeks High season ≥',num('highIdx',c.highIdx,{min:1})),opsField('Indeks Low season ≤',num('lowIdx',c.lowIdx,{max:1})))));
  /* per toko + aktual */
  const rowsT=list.map(s=>{const sc=storeCfg(c,s.id),act=c.actual[s.id]||{};const inp=(k,v,t='number')=>{const i=opsInput(v??'',t,{style:'width:'+(t==='time'?'92px':'62px'),'aria-label':s.name+' '+k});i.dataset.k=k;i.dataset.sid=s.id;return i;};
    return [s.name,inp('open',sc.open,'time'),inp('close',sc.close,'time'),inp('ash',sc.ash),inp('dm',sc.dm),inp('runner',sc.runner),...ROLES.map(([r])=>{const i=inp('act_'+r,act[r]);return i;})];});
  const tbl=mkTable([H('TOKO',{s:1}),H('BUKA'),H('TUTUP'),H('ASH (0/1)'),H('DM'),H('RUNNER'),...ROLES.map(([,l])=>H('AKTUAL '+l.toUpperCase()))],rowsT);
  box.append(card('Per toko','kosongkan = ikut aturan umum · kolom AKTUAL = jumlah karyawan saat ini (untuk melihat gap)',tbl));
  const err=el('p',{class:'note warn',role:'alert'}),btn=el('button',{class:'btn pri',type:'button'},'Simpan pengaturan MPP'),reset=el('button',{class:'btn',type:'button'},'Kembalikan bawaan');
  btn.onclick=async()=>{btn.disabled=true;err.textContent='';try{const n=cfg(),v=k=>f[k].value,nv=k=>{const x=Number(f[k].value);if(!isFinite(x))throw Error('Isi angka yang valid.');return x;};
    n.open=v('open');n.close=v('close');n.shifts={P:[v('P0'),v('P1')],M:[v('M0'),v('M1')],S:[v('S0'),v('S1')]};n.middle={low:f.midLow.value==='1',normal:f.midLow.value==='1',high:f.midHigh.value==='1'};
    n.csCap=nv('csCap');n.staffRatio=nv('staffRatio');n.minStaff={low:nv('minLow'),normal:Math.round((nv('minLow')+nv('minHigh'))/2),high:nv('minHigh')};n.minCs=nv('minCs');n.runnerItems=nv('runnerItems');
    n.runnerMin={low:nv('rLow'),normal:nv('rLow'),high:nv('rHigh')};n.dm={low:nv('dmLow'),normal:nv('dmLow'),high:nv('dmHigh')};n.ashMode=f.ashMode.value;n.ashThreshold=nv('ashThreshold');
    n.workdays=nv('workdays');n.absence=nv('absence');n.growth=nv('growth');n.upt=nv('upt');n.highIdx=nv('highIdx');n.lowIdx=nv('lowIdx');
    if(n.csCap<=0||n.staffRatio<=0||n.runnerItems<=0||n.workdays<1||n.workdays>7)throw Error('Standar produktivitas & hari kerja harus lebih dari 0 (hari kerja 1–7).');
    n.stores={};n.actual={};for(const i of tbl.querySelectorAll('input[data-sid]')){const sid=i.dataset.sid,k=i.dataset.k,val=i.value.trim();if(val==='')continue;
      if(k.startsWith('act_')){(n.actual[sid]=n.actual[sid]||{})[k.slice(4)]=Number(val);}else (n.stores[sid]=n.stores[sid]||{})[k]=['open','close'].includes(k)?val:Number(val);}
    await saveCfg(n);M.cache.clear();toast('Pengaturan MPP tersimpan.');M.tab='plan';show();}catch(e){err.textContent=e.message;}finally{btn.disabled=false;}};
  reset.onclick=async()=>{if(!confirm('Kembalikan semua standar MPP ke bawaan? Data aktual per toko dan semua edit MPP manual ikut terhapus.'))return;try{await saveCfg(clone(DEF));toast('Kembali ke bawaan.');show();}catch(e){err.textContent=e.message;}};
  box.append(err,el('div',{class:'rowline'},btn,reset));return box;}

window.MPP112={show,compose,solve,cfg};
const css=document.createElement('style');css.textContent=`.mpp-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}.mpp-tab{border:1px solid var(--ring);background:var(--surface);border-radius:999px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer;color:var(--ink)}.mpp-tab.on{background:var(--accent,#4f46e5);border-color:var(--accent,#4f46e5);color:#fff}
.mpp-body{display:flex;flex-direction:column;gap:14px}.mpp-months{display:grid;grid-template-columns:repeat(12,minmax(70px,1fr));gap:6px;overflow-x:auto}.mpp-mon{display:flex;flex-direction:column;align-items:center;gap:4px;border:2px solid var(--ring);border-radius:12px;padding:8px 4px;background:var(--surface);cursor:pointer;font:inherit;color:var(--ink)}.mpp-mon small{font-size:10.5px;color:var(--muted)}.mpp-man{color:#b45309!important;font-weight:700}
.mpp-bars{display:grid;grid-template-columns:repeat(12,1fr);gap:8px;align-items:end;height:220px;padding-top:8px}.mpp-bar{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px}.mpp-bar span{width:70%;min-height:3px;border-radius:6px 6px 0 0}.mpp-bar b{font-size:12px}.mpp-bar small{font-size:11px;color:var(--muted)}.mpp-filters{display:flex;gap:10px;align-items:end;flex-wrap:wrap}.mpp-filters select{min-width:200px}.mpp-gridwrap{border:1px solid var(--ring);border-radius:12px}.mpp-gridwrap .tw{margin:0}.mpp-grid{border-collapse:separate;border-spacing:0;width:100%;font-size:12.5px}.mpp-grid th{position:sticky;top:0;z-index:2;background:var(--surface-2);padding:7px 6px;text-align:center;font-size:11px;white-space:nowrap;border-bottom:1px solid var(--ring)}.mpp-grid td{padding:3px 4px;border-bottom:1px solid var(--ring);text-align:center;white-space:nowrap}.mpp-grid td:first-child,.mpp-grid th:first-child{text-align:left}.mpp-grid .mpp-store{font-weight:700;vertical-align:top;background:var(--surface);min-width:150px;white-space:normal}.mpp-grid input{width:52px;padding:4px 5px;text-align:center;border:1px solid var(--ring);border-radius:7px;background:var(--surface);font:inherit;color:var(--ink)}.mpp-grid input::placeholder{color:var(--ink);opacity:.75}.mpp-grid input.ov{background:#fff7ed;border-color:#fb923c;color:#9a3412;font-weight:700}.mpp-grid input.dirty{box-shadow:0 0 0 2px #fdba74}.mpp-grid .mpp-sub td{background:var(--surface-2);font-weight:700}.mpp-sd{display:block;width:6px;height:6px;border-radius:50%;margin:3px auto 0}.mpp-actions{margin-top:10px;gap:8px;flex-wrap:wrap;align-items:center}.mpp-editnote{margin:0 0 10px}.mpp-ovtxt{color:#c2410c;font-weight:800}.mpp-grid input:disabled{background:transparent;border-color:transparent;opacity:1;color:var(--ink)}.mpp-grid input.ov:disabled{color:#c2410c;font-weight:800;background:transparent}.mpp-grid input.mpp-time{width:118px}.mpp-grid tfoot td{background:var(--surface-2);font-weight:700;position:sticky;bottom:0}.mpp-off td{opacity:.55}.mpp-chip{display:inline-block;border:1px solid;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700}.mpp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px 14px}
@media(max-width:900px){.mpp-months{grid-template-columns:repeat(6,minmax(64px,1fr))}}`;document.head.append(css);
})();
