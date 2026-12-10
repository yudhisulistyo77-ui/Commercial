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
function cfg(){let v={};try{v=JSON.parse(S.settings?.[KEY]||'{}')||{};}catch{}const c=Object.assign(clone(DEF),v);for(const k of ['shifts','middle','minStaff','runnerMin','dm'])c[k]=Object.assign(clone(DEF[k]),v[k]||{});c.months=v.months||{};c.stores=v.stores||{};c.actual=v.actual||{};return c;}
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
function shiftList(c,season,close){const out=[['P','Pagi',...c.shifts.P.map(hm)]];if(c.middle[season])out.push(['M','Middle',...c.shifts.M.map(hm)]);out.push(['S','Siang',...c.shifts.S.map(hm)]);return out;}
function covers(sh,h){return sh[2]<=h&&sh[3]>=h+1;}
function solve(need,shifts){const n=Object.fromEntries(shifts.map(s=>[s[0],0]));const hours=Object.keys(need).map(Number);
  const only=(code)=>hours.filter(h=>{const cov=shifts.filter(s=>covers(s,h));return cov.length===1&&cov[0][0]===code;});
  for(const s of shifts)if(s[0]!=='M')n[s[0]]=Math.max(0,...only(s[0]).map(h=>need[h]));
  const deficit=h=>need[h]-shifts.filter(s=>covers(s,h)).reduce((a,s)=>a+n[s[0]],0);
  const mid=shifts.find(s=>s[0]==='M');if(mid)n.M=Math.max(0,...hours.filter(h=>covers(mid,h)).map(deficit));
  for(const h of hours){const d=deficit(h);if(d>0){const cov=shifts.filter(s=>covers(s,h));const t=cov.find(s=>s[0]==='M')||cov.find(s=>s[0]==='S')||cov[0];if(t)n[t[0]]+=d;}}
  return n;}
function compose(c,sid,season,seasonArr,refYear,hourly){const pf=profile(c,sid,season,seasonArr,refYear,hourly),sc=storeCfg(c,sid),shifts=shiftList(c,season);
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
    out.days[dt]={profile:P,csNeed,stNeed,roster,trx,items,peak};}
  /* headcount: man-day per minggu ÷ hari kerja, + cadangan absen */
  const wk=(dt,role)=>Object.values(out.days[dt].roster).reduce((a,r)=>a+r[role],0);
  for(const [role] of ROLES){const manDays=4*wk('weekday',role)+3*wk('weekend',role),peakDay=Math.max(wk('weekday',role),wk('weekend',role));
    out.hc[role]=['sh','ash','dm'].includes(role)?peakDay:Math.max(peakDay,Math.ceil(manDays/c.workdays*(1+c.absence/100)-1e-9));}
  out.hc.total=ROLES.reduce((a,[r])=>a+out.hc[r],0);out.ash=ash;return out;}

/* ---------- UI ---------- */
function tabs(){return el('div',{class:'mpp-tabs',role:'tablist'},...[['plan','MPP Plan Setahun'],['low','Low Season'],['high','High Season'],['set','Pengaturan']].map(([k,t])=>el('button',{type:'button',role:'tab','aria-selected':String(M.tab===k),class:'mpp-tab'+(M.tab===k?' on':''),onclick:()=>{M.tab=k;show();}},t)));}
function seasonChip(s){return el('span',{class:'mpp-chip',style:`background:${SEASON_CLR[s]}22;color:${SEASON_CLR[s]};border-color:${SEASON_CLR[s]}66`},SEASON_LBL[s]);}
async function show(){const p=$$('#p-mpp');if(!p)return;const epoch=++M.epoch;parkFilters();
  const c=cfg(),nowY=new Date(Date.now()+8*3600e3).getUTCFullYear(),nowM=new Date(Date.now()+8*3600e3).getUTCMonth()+1;
  if(!M.planYear)M.planYear=nowM>=10?nowY+1:nowY;const refYear=M.planYear-1;
  const yearSel=opsSelect([nowY-1,nowY,nowY+1].map(y=>[y,'Plan '+y]),M.planYear,{'aria-label':'Tahun plan MPP'});yearSel.onchange=()=>{M.planYear=Number(yearSel.value);show();};
  p.replaceChildren(el('div',{class:'phead'},el('div',{},el('h1',{},'Mapping MPP'),el('p',{},'Man Power Planning per toko · acuan data '+refYear+' · Store Head, Ass. Store Head, Staff, CS, DM, Runner')),el('div',{class:'rowline'},yearSel)),tabs());
  const body=el('div',{class:'mpp-body'},el('p',{class:'sub'},'Menghitung kebutuhan karyawan…'));p.append(body);
  const list=stores();if(!list.length){body.replaceChildren(el('div',{class:'empty'},el('b',{},'Belum ada data toko'),'Muat data terlebih dahulu.'));return;}
  if(M.store==null||!list.some(s=>Number(s.id)===Number(M.store)))M.store=list[0].id;
  if(M.tab==='set'){body.replaceChildren(settingsView(c,list));return;}
  let hourly={};try{hourly=await loadHourly(refYear,list.map(s=>s.id));}catch{}
  if(epoch!==M.epoch||!p.isConnected)return;
  const si=seasonIndex(c,refYear);
  const comp={};for(const s of list){comp[s.id]={};for(const se of ['low','normal','high'])comp[s.id][se]=compose(c,s.id,se,si.season,refYear,hourly);}
  body.replaceChildren(M.tab==='plan'?planView(c,list,si,comp,refYear):seasonView(c,list,si,comp,M.tab,refYear));}

function planView(c,list,si,comp,refYear){const box=el('div');
  const est=list.filter(s=>comp[s.id].high.source!=='moka').map(s=>s.name);
  box.append(card('Musim per bulan · '+M.planYear,'indeks = sales bulan ÷ rata-rata bulanan '+(si.years.join(' & ')||'—')+' · High ≥ '+c.highIdx+' · Low ≤ '+c.lowIdx+' · klik untuk ubah manual',
    el('div',{class:'mpp-months'},...MON3.map((m,i)=>el('button',{type:'button',class:'mpp-mon',title:'Klik untuk ganti musim bulan '+MONTHS[i],style:`border-color:${SEASON_CLR[si.season[i]]}`,onclick:async()=>{const order=['low','normal','high'],cur=si.season[i],nx=order[(order.indexOf(cur)+1)%3];const c2=cfg();c2.months[i+1]=nx;try{await saveCfg(c2);show();}catch(e){toast('Gagal simpan: '+e.message);}}},
      el('b',{},m),seasonChip(si.season[i]),el('small',{},si.idx[i]!=null?'indeks '+si.idx[i].toFixed(2):'—'),c.months[i+1]?el('small',{class:'mpp-man'},'manual'):null)))));
  if(est.length)box.append(el('p',{class:'note warn'},'Data transaksi per jam tahun '+refYear+' belum ada untuk: '+est.join(', ')+'. Kebutuhan toko ini memakai estimasi dari transaksi bulanan × kurva jam bawaan.'));
  /* total perusahaan per bulan per role */
  const monthHc=(sid,i)=>comp[sid][si.season[i]].hc;
  const tot=[...Array(12)].map((_,i)=>{const o={total:0};for(const [r] of ROLES){o[r]=list.reduce((a,s)=>a+monthHc(s.id,i)[r],0);o.total+=o[r];}return o;});
  box.append(el('div',{class:'grid g4 gauto'},tile('Toko',int(list.length),'toko aktif (DC tidak dihitung)',null),tile('MPP Low Season',int(list.reduce((a,s)=>a+comp[s.id].low.hc.total,0)),'total karyawan semua toko',null),
    tile('MPP High Season',int(list.reduce((a,s)=>a+comp[s.id].high.hc.total,0)),'total karyawan semua toko',null),tile('Puncak MPP',int(Math.max(...tot.map(t=>t.total))),'bulan '+MON3[tot.findIndex(t=>t.total===Math.max(...tot.map(x=>x.total)))],null)));
  const mxT=Math.max(1,...tot.map(t=>t.total));
  box.append(chartCard('Total MPP per bulan · semua toko','warna batang = musim (biru Low · abu Normal · oranye High)',el('div',{class:'mpp-bars'},...tot.map((t,i)=>el('div',{class:'mpp-bar',title:MONTHS[i]+': '+t.total+' orang ('+SEASON_LBL[si.season[i]]+')'},el('b',{},String(t.total)),el('span',{style:`height:${(t.total/mxT*100).toFixed(1)}%;background:${SEASON_CLR[si.season[i]]}`}),el('small',{},MON3[i]))))));
  box.append(card('MPP per jabatan per bulan · semua toko','total headcount yang dibutuhkan',mkTable([H('JABATAN',{s:1}),...MON3.map((m,i)=>H(m.toUpperCase(),{r:1})),H('RATA²',{r:1})],
    [...ROLES.map(([r,l])=>[l,...tot.map(t=>int(t[r])),(tot.reduce((a,t)=>a+t[r],0)/12).toFixed(1)]),[el('b',{},'TOTAL'),...tot.map(t=>el('b',{},String(int(t.total)))),(tot.reduce((a,t)=>a+t.total,0)/12).toFixed(1)],
     ['Musim',...si.season.map(s=>seasonChip(s)),'']])));
  /* per toko per bulan */
  box.append(card('MPP plan per toko · '+M.planYear,'total headcount per bulan · klik nama toko untuk rincian shift',mkTable([H('TOKO',{s:1}),...MON3.map(m=>H(m.toUpperCase(),{r:1})),H('LOW',{r:1}),H('HIGH',{r:1}),H('AKTUAL',{r:1}),H('GAP HIGH',{r:1})],
    list.map(s=>{const act=c.actual[s.id]||{},a=ROLES.reduce((x,[r])=>x+N(act[r]),0),hi=comp[s.id].high.hc.total;return [el('a',{href:'#',onclick:e=>{e.preventDefault();M.store=s.id;M.tab='high';show();}},s.name),...[...Array(12)].map((_,i)=>String(monthHc(s.id,i).total)),String(comp[s.id].low.hc.total),String(hi),a?String(a):'—',a?el('span',{class:a>=hi?'pos':'neg'},(a-hi>=0?'+':'')+(a-hi)):'—'];}))));
  /* rincian jabatan per toko */
  box.append(card('Rincian jabatan per toko · Low vs High','SH · ASH · Staff · CS · DM · Runner',mkTable([H('TOKO',{s:1}),...ROLES.map(([,l])=>H(l.toUpperCase()+' L/H',{r:1})),H('TOTAL L/H',{r:1}),H('AKTUAL',{r:1})],
    list.map(s=>{const L=comp[s.id].low.hc,Hh=comp[s.id].high.hc,act=c.actual[s.id]||{};return [s.name,...ROLES.map(([r])=>L[r]+' / '+Hh[r]),L.total+' / '+Hh.total,ROLES.some(([r])=>act[r]!=null&&act[r]!=='')?ROLES.map(([r])=>N(act[r])).join('·'):'—'];}))));
  box.append(el('p',{class:'note'},'Cara hitung: kebutuhan per jam dari rata-rata transaksi Moka '+refYear+' (bulan sesuai musim, hari biasa Sen–Kam vs akhir pekan Jum–Min) × growth '+c.growth+'%. CS = transaksi/jam ÷ '+c.csCap+'; Staff = transaksi/jam ÷ '+c.staffRatio+' (min '+c.minStaff.low+'/'+c.minStaff.high+' per jam low/high); Runner = item/hari ÷ '+c.runnerItems+'. Headcount Staff/CS/Runner = man-day per minggu ÷ '+c.workdays+' hari kerja + cadangan absen '+c.absence+'%. Ubah standar di tab Pengaturan.'));
  return box;}

function seasonView(c,list,si,comp,season,refYear){const box=el('div');
  const sel=opsSelect(list.map(s=>[s.id,s.name]),M.store,{'aria-label':'Pilih toko'});sel.onchange=()=>{M.store=Number(sel.value);show();};
  const months=si.season.map((s,i)=>s===season?MON3[i]:null).filter(Boolean);
  box.append(el('div',{class:'rowline',style:'gap:10px;flex-wrap:wrap;margin:6px 0 10px'},opsField('Toko',sel),el('div',{class:'sub'},'Bulan '+SEASON_LBL[season]+' season: ',months.length?months.join(', '):'(tidak ada bulan — memakai rata-rata setahun)')));
  /* ringkasan semua toko */
  box.append(card('Komposisi '+SEASON_LBL[season]+' season · semua toko','headcount per jabatan · klik nama toko untuk rincian shift',mkTable([H('TOKO',{s:1}),...ROLES.map(([,l])=>H(l.toUpperCase(),{r:1})),H('TOTAL',{r:1}),H('TRX/HARI BIASA',{r:1}),H('TRX/AKHIR PEKAN',{r:1}),H('JAM PUNCAK',{r:1})],
    list.map(s=>{const o=comp[s.id][season],pk=Object.entries(o.days.weekend.profile).sort((a,b)=>b[1].trx-a[1].trx)[0];return [el('a',{href:'#',onclick:e=>{e.preventDefault();M.store=s.id;show();}},s.name),...ROLES.map(([r])=>String(o.hc[r])),el('b',{},String(o.hc.total)),Math.round(o.days.weekday.trx).toLocaleString('id-ID'),Math.round(o.days.weekend.trx).toLocaleString('id-ID'),pk?fmtH(+pk[0])+'–'+fmtH(+pk[0]+1):'—'];}))));
  const o=comp[M.store][season],sc=storeCfg(c,M.store);
  box.append(el('h2',{class:'sec-v110'},storeName(M.store)+' · '+SEASON_LBL[season]+' season'),
    el('div',{class:'grid g4 gauto'},...ROLES.map(([r,l])=>tile(l,int(o.hc[r]),r==='staff'||r==='cs'||r==='runner'?'termasuk cadangan libur & absen':'1 orang per posisi',null)),tile('Total MPP',int(o.hc.total),'jam toko '+sc.open+'–'+sc.close,null)));
  if(o.source!=='moka')box.append(el('p',{class:'note warn'},'Data transaksi per jam '+refYear+' toko ini belum ada; kebutuhan memakai estimasi.'));
  /* shifting */
  for(const [dt,lbl] of [['weekday','Hari biasa (Senin–Kamis)'],['weekend','Akhir pekan & Jumat (Jumat–Minggu)']]){const d=o.days[dt];
    const rows=o.shifts.map(s=>{const r=d.roster[s[0]];const tot=ROLES.reduce((a,[k])=>a+r[k],0);return [el('b',{},s[1]),fmtH(s[2])+'–'+fmtH(s[3]),...ROLES.map(([k])=>r[k]?String(r[k]):'—'),el('b',{},String(tot))];});
    box.append(card('Shifting · '+lbl,Math.round(d.trx).toLocaleString('id-ID')+' transaksi/hari · ±'+Math.round(d.items).toLocaleString('id-ID')+' item/hari · puncak '+Math.round(d.peak)+' trx/jam',mkTable([H('SHIFT',{s:1}),H('JAM'),...ROLES.map(([,l])=>H(l.toUpperCase(),{r:1})),H('TOTAL',{r:1})],rows)),el('p',{class:'sub',style:'margin:-6px 0 0'},'Baris TOTAL = jumlah orang on duty per hari. Istirahat 1 jam diatur bergantian supaya lantai & kasir tidak kosong.'));
    /* kebutuhan per jam */
    const hrs=Object.keys(d.profile).map(Number).sort((a,b)=>a-b),mx=Math.max(1,...hrs.map(h=>d.profile[h].trx));
    box.append(card('Kebutuhan per jam · '+lbl,'jumlah orang on duty per jam vs kebutuhan',mkTable([H('JAM',{s:1}),H('TRX/JAM',{r:1}),H('BUTUH CS',{r:1}),H('BUTUH STAFF',{r:1}),...o.shifts.map(s=>H(s[1].toUpperCase(),{r:1})),H('CS ON DUTY',{r:1}),H('STAFF ON DUTY',{r:1}),H('STATUS')],
      hrs.map(h=>{const on=o.shifts.filter(s=>covers(s,h)),cs=on.reduce((a,s)=>a+d.roster[s[0]].cs,0),st=on.reduce((a,s)=>a+d.roster[s[0]].staff,0),ok=cs>=d.csNeed[h]&&st>=d.stNeed[h];
        return [fmtH(h)+'–'+fmtH(h+1),magCell(d.profile[h].trx,mx,d.profile[h].trx.toFixed(1)),String(d.csNeed[h]),String(d.stNeed[h]),...o.shifts.map(s=>covers(s,h)?'●':''),String(cs),String(st),el('span',{class:ok?'pos':'neg'},ok?'✓ cukup':'✗ kurang')];}))));}
  /* pola libur */
  const st=o.hc.staff,cs=o.hc.cs,offs=n=>{const per=[0,0,0,0];for(let i=0;i<n;i++)per[i%4]++;return per;};
  box.append(card('Pola libur mingguan','libur diatur di Senin–Kamis (hari sepi) supaya Jumat–Minggu penuh · 1 hari libur per orang per minggu',mkTable([H('JABATAN',{s:1}),H('HEADCOUNT',{r:1}),H('LIBUR SENIN',{r:1}),H('LIBUR SELASA',{r:1}),H('LIBUR RABU',{r:1}),H('LIBUR KAMIS',{r:1})],
    ROLES.map(([r,l])=>{const n=o.hc[r],p=offs(r==='sh'||r==='ash'?n:Math.max(0,n));return [l,String(n),...p.map(v=>v?String(v):'—')];}))),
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
  reset.onclick=async()=>{if(!confirm('Kembalikan semua standar MPP ke bawaan? Data aktual per toko ikut terhapus.'))return;try{await saveCfg(clone(DEF));toast('Kembali ke bawaan.');show();}catch(e){err.textContent=e.message;}};
  box.append(err,el('div',{class:'rowline'},btn,reset));return box;}

window.MPP112={show,compose,solve,cfg};
const css=document.createElement('style');css.textContent=`.mpp-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}.mpp-tab{border:1px solid var(--ring);background:var(--surface);border-radius:999px;padding:7px 14px;font:inherit;font-weight:600;cursor:pointer;color:var(--ink)}.mpp-tab.on{background:var(--accent,#4f46e5);border-color:var(--accent,#4f46e5);color:#fff}
.mpp-body{display:flex;flex-direction:column;gap:14px}.mpp-months{display:grid;grid-template-columns:repeat(12,minmax(70px,1fr));gap:6px;overflow-x:auto}.mpp-mon{display:flex;flex-direction:column;align-items:center;gap:4px;border:2px solid var(--ring);border-radius:12px;padding:8px 4px;background:var(--surface);cursor:pointer;font:inherit;color:var(--ink)}.mpp-mon small{font-size:10.5px;color:var(--muted)}.mpp-man{color:#b45309!important;font-weight:700}
.mpp-bars{display:grid;grid-template-columns:repeat(12,1fr);gap:8px;align-items:end;height:220px;padding-top:8px}.mpp-bar{display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%;gap:4px}.mpp-bar span{width:70%;min-height:3px;border-radius:6px 6px 0 0}.mpp-bar b{font-size:12px}.mpp-bar small{font-size:11px;color:var(--muted)}.mpp-chip{display:inline-block;border:1px solid;border-radius:999px;padding:1px 8px;font-size:11px;font-weight:700}.mpp-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px 14px}
@media(max-width:900px){.mpp-months{grid-template-columns:repeat(6,minmax(64px,1fr))}}`;document.head.append(css);
})();
