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
const W={MERAH:'#d32f2f',PUTIH:'#f7f7f5',HITAM:'#161616',HIJAU:'#2e7d32','HIJAU BOTOL':'#1b4d2e',ARMY:'#4b5320',SAGE:'#9caf88',CREAM:'#efe3c8',MOCCA:'#8b6a4f',COKLAT:'#6d4c41',NAVY:'#1f2a44',MAROON:'#7b1e2b',KUNING:'#f2c230',GOLD:'#c9a227',UNGU:'#6a3d9a','BIRU':'#1e63c4',PINK:'#e88aa8',ABU:'#8b9099','BIRU MUDA':'#7fb3e0',ORANGE:'#ef7d22',TOSCA:'#0f9b8e',KHAKI:'#b9a77a'};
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
 ['12-29','Hari Jadi Polewali Mandar',['POLMAN'],'hutdaerah'],
 /* V105 · ulang tahun instansi (kaos jalan sehat, fun run, porseni & seragam panitia — warna mengikuti logo/seragam instansi) */
 ['01-03','Hari Amal Bakti Kementerian Agama',['*'],'instansi',{w:['PUTIH','HIJAU'],why:'Jalan sehat & porseni ASN Kemenag, madrasah dan KUA.'}],
 ['03-01','HUT Pemadam Kebakaran (Damkar)',['*'],'instansi',{w:['MERAH','ORANGE','NAVY'],why:'Kaos komunitas/peringatan Damkar.'}],
 ['03-03','HUT Satpol PP',['*'],'instansi',{w:['NAVY','KHAKI','PUTIH'],why:'Kaos kegiatan & olahraga Satpol PP.'}],
 ['03-17','Hari Perawat Nasional (HUT PPNI)',['*'],'instansi',{w:['PUTIH','BIRU MUDA','TOSCA'],why:'Kegiatan perawat di RS & puskesmas.'}],
 ['04-09','HUT TNI Angkatan Udara',['*'],'instansi',{w:['BIRU','BIRU MUDA','PUTIH'],why:'Kaos olahraga & kegiatan Lanud.'}],
 ['05-02','Hari Pendidikan Nasional',['*'],'instansi',{w:['PUTIH','NAVY'],why:'Upacara & lomba sekolah/kampus.'}],
 ['05-20','Hari Kebangkitan Nasional',['*'],'instansi',{w:['MERAH','PUTIH'],why:'Upacara instansi & sekolah.'}],
 ['06-24','Hari Bidan Nasional (HUT IBI)',['*'],'instansi',{w:['PINK','UNGU','PUTIH'],why:'Kegiatan bidan & organisasi IBI.'}],
 ['07-01','Hari Bhayangkara (HUT Polri)',['*'],'instansi',{w:['HITAM','COKLAT','PUTIH'],why:'Fun run, lomba & kaos kegiatan Polres/Polsek.'}],
 ['07-05','HUT Bank BNI',['*'],'instansi',{w:['ORANGE','TOSCA'],why:'Kaos fun run/kegiatan karyawan BNI.'}],
 ['07-22','Hari Bhakti Adhyaksa (Kejaksaan)',['*'],'instansi',{w:['HIJAU','PUTIH'],why:'Kegiatan & olahraga Kejaksaan.'}],
 ['07-23','Hari Anak Nasional',['*'],'instansi',{w:['KUNING','BIRU MUDA','PINK','ORANGE'],why:'Acara sekolah/PAUD & komunitas anak: warna cerah, ukuran anak.'}],
 ['08-14','Hari Pramuka',['*'],'instansi',{w:['COKLAT','MOCCA','CREAM'],why:'Kegiatan Pramuka sekolah & kwartir.'}],
 ['09-09','Hari Olahraga Nasional',['*'],'porseni',{w:['PUTIH','MERAH','BIRU','HITAM'],why:'Jalan sehat & porseni instansi/sekolah: pesanan kaos seragam dalam jumlah besar.'}],
 ['09-10','HUT TNI Angkatan Laut',['*'],'instansi',{w:['NAVY','PUTIH'],why:'Kegiatan Lantamal/Lanal.'}],
 ['09-17','HUT Palang Merah Indonesia (PMI)',['*'],'instansi',{w:['MERAH','PUTIH'],why:'Kegiatan PMI & donor darah, relawan.'}],
 ['09-17','Hari Perhubungan Nasional',['*'],'instansi',{w:['NAVY','PUTIH','BIRU MUDA'],why:'Kegiatan Dishub, bandara & pelabuhan.'}],
 ['09-27','Hari Bakti Postel (Pos Indonesia & Telkom)',['*'],'instansi',{w:['ORANGE','MERAH','PUTIH'],why:'Kegiatan karyawan Pos & Telkom.'}],
 ['10-02','HUT Bank Mandiri',['*'],'instansi',{w:['NAVY','KUNING'],why:'Kaos fun run/kegiatan karyawan Mandiri.'}],
 ['10-05','HUT TNI',['*'],'instansi',{w:['ARMY','HIJAU','HITAM'],why:'Kegiatan Kodim/Korem, lomba & jalan sehat.'}],
 ['10-24','HUT Ikatan Dokter Indonesia (IDI)',['*'],'instansi',{w:['PUTIH','HIJAU'],why:'Kegiatan dokter & fakultas kedokteran.'}],
 ['10-27','Hari Listrik Nasional (HUT PLN)',['*'],'instansi',{w:['BIRU','KUNING'],why:'Fun run & kegiatan karyawan PLN.'}],
 ['11-12','Hari Kesehatan Nasional',['*'],'instansi',{w:['PUTIH','TOSCA','HIJAU'],why:'Jalan sehat Dinkes, RS & puskesmas.'}],
 ['11-29','HUT KORPRI & porseni ASN',['*'],'porseni',{w:['BIRU','PUTIH'],why:'Porseni & jalan sehat ASN se-kabupaten/kota — pesanan kaos seragam besar; warna biru KORPRI.'}],
 ['12-03','Hari Bakti Pekerjaan Umum',['*'],'instansi',{w:['KUNING','BIRU'],why:'Kegiatan Dinas PUPR & Balai.'}],
 ['12-10','HUT Pertamina',['*'],'instansi',{w:['MERAH','BIRU','HIJAU'],why:'Kegiatan karyawan & mitra Pertamina.'}],
 ['12-15','Hari Juang TNI AD (Hari Juang Kartika)',['*'],'instansi',{w:['ARMY','HIJAU'],why:'Kegiatan Kodam/Kodim.'}],
 ['12-16','HUT Bank BRI',['*'],'instansi',{w:['BIRU','ORANGE'],why:'Kaos fun run/kegiatan karyawan BRI.'}],
 /* porseni & class meeting (perkiraan — tanggal tiap sekolah/instansi bisa berbeda) */
 ['06-08','Class meeting & porseni sekolah (perkiraan, akhir tahun ajaran)',['*'],'porseni',{w:['PUTIH','HITAM','MERAH','BIRU','KUNING'],why:'Selesai ujian kenaikan kelas: kaos kelas/tim warna cerah + putih/hitam untuk sablon.'}],
 ['12-07','Class meeting & porseni sekolah (perkiraan, akhir semester ganjil)',['*'],'porseni',{w:['PUTIH','HITAM','MERAH','BIRU','KUNING'],why:'Selesai ujian semester: kaos kelas/tim & lomba antarkelas.'}],
 ['08-25','PKKMB / ospek mahasiswa baru (perkiraan)',['*'],'sekolah',{w:['PUTIH','HITAM'],why:'Kaos polos putih/hitam & kaos angkatan kampus.'}]];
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
 guru:{w:['PUTIH','NAVY','MERAH'],why:'Hari Guru & HUT PGRI: upacara, lomba & porseni guru (kaos seragam PGRI/sekolah).',lead:21,rel:{mus:2,mix:2,kr:2}},
 toraja:{w:['HITAM','MERAH','PUTIH'],why:'Desember ramai wisata & pulang kampung; hitam juga dipakai di upacara adat (Rambu Solo\').',lead:21,rel:{mus:2,mix:2,kr:3}},
 ibu:{w:['PINK','MAROON','PUTIH'],why:'Hadiah & acara keluarga.',lead:7,rel:{mus:1,mix:1,kr:1}},
 instansi:{w:['PUTIH','HITAM'],why:'Kaos kegiatan instansi (jalan sehat, fun run, panitia).',lead:21,rel:{mus:2,mix:2,kr:2}},
 porseni:{w:['PUTIH','HITAM','MERAH','BIRU'],why:'Porseni: pesanan kaos seragam tim dalam jumlah besar.',lead:28,rel:{mus:3,mix:3,kr:3}},
 custom:{w:['PUTIH','HITAM'],why:'',lead:14,rel:{mus:2,mix:2,kr:2}},
 auto:{w:['PUTIH','HITAM'],why:'Hari besar dari pembaruan otomatis kalender resmi.',lead:14,rel:{mus:2,mix:2,kr:2}}};
const pad=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
function todayW(){const d=new Date(Date.now()+8*3600e3);return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));}
const asD=s=>new Date(s+'T00:00:00Z'),days=(a,b)=>Math.round((b-a)/864e5);
const LBL=['Min','Sen','Sel','Rab','Kam','Jum','Sab'],MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const fmt=d=>LBL[d.getUTCDay()]+', '+d.getUTCDate()+' '+MON[d.getUTCMonth()]+' '+d.getUTCFullYear();
const EKEY='events_v105';
function customs(){try{const v=JSON.parse(S.settings?.[EKEY]||'[]');return Array.isArray(v)?v:[];}catch{return [];}}
const ruleOf=e=>{const r={...(RULE[e.kind]||RULE.custom)};for(const [k,v] of Object.entries(e.rule||{}))if(v!==undefined)r[k]=v;return r;};
function events(from,n){const to=new Date(from.getTime()+n*864e5),out=[];
 for(const c of customs()){const yrs=c.yearly?[from.getUTCFullYear(),from.getUTCFullYear()+1]:[null];for(const y of yrs){const x=asD(y?y+c.date.slice(4):c.date);if(x>=from&&x<=to)out.push({date:x,title:c.title,kind:c.kind||'custom',tags:c.stores&&c.stores.length?['#']:['*'],storeKeys:c.stores||[],rule:{w:c.colors&&c.colors.length?c.colors:undefined,why:c.note||undefined,lead:c.lead!=null?+c.lead:undefined},custom:c});}}
 for(const [d,t,k] of NAT){const x=asD(d);if(x>=from&&x<=to)out.push({date:x,title:t,kind:k,tags:RULE[k].tags||['*'],nat:true});}
 /* V106: hari besar dari pembaruan otomatis — hanya yang belum ada di daftar bawaan */
 for(const a of (H.auto||[])){const x=asD(a.date);if(x<from||x>to)continue;const k=autoKind(a);
  const dup=out.some(e=>Math.abs(days(e.date,x))<=1&&(e.kind===k||simT(e.title)===simT(a.title)))||YEARLY.some(([md,t])=>a.date.slice(5)===md&&simT(t).slice(0,6)===simT(a.title).slice(0,6))||NAT.some(([d,t,kk])=>Math.abs(days(asD(d),x))<=2&&kk===k&&k!=='auto');
  if(dup)continue;out.push({date:x,title:a.title+(a.type==='joint'&&!/cuti/i.test(a.title)?' (cuti bersama)':''),kind:k,tags:RULE[k]&&RULE[k].tags||['*'],nat:a.type!=='observance',auto:a.source||true});}
 for(let y=from.getUTCFullYear();y<=to.getUTCFullYear();y++)for(const [md,t,tg,k,ov] of YEARLY){const x=asD(y+'-'+md);if(x>=from&&x<=to)out.push({date:x,title:t,kind:k,tags:tg,nat:false,rule:ov});}
 /* gabungkan acara yang berurutan & sejenis (mis. cuti bersama + hari H) */
 out.sort((a,b)=>a.date-b.date);const merged=[];for(const e of out){const p=merged[merged.length-1];if(p&&!p.rule&&!e.rule&&RULE[p.kind]===RULE[e.kind]&&days(p.end||p.date,e.date)<=1&&p.tags.join()===e.tags.join()){p.end=e.date;p.title=p.title.includes(e.title)?p.title:(e.kind===p.kind&&/Cuti bersama/.test(p.title)?e.title+' (+ cuti bersama)':p.title);continue;}merged.push({...e});} return merged;}
const simT=t=>String(t||'').toLowerCase().replace(/hari raya|hari|tahun|nasional|peringatan|libur|cuti bersama|\(.*?\)/g,'').replace(/[^a-z]/g,'');
const AUTO_MAP=[[/natal|christmas/i,'natal'],[/idul ?fitri|lebaran|eid al-fitr/i,'lebaran'],[/idul ?adha|eid al-adha/i,'adha'],[/isra|mi.?raj/i,'islam'],[/imlek|chinese new year|lunar new year/i,'imlek'],[/nyepi/i,'nyepi'],[/paskah|easter/i,'paskah'],[/jumat agung|wafat (isa|yesus)|good friday/i,'jumatagung'],[/kenaikan|ascension/i,'kenaikan'],[/waisak|vesak/i,'waisak'],[/maulid/i,'maulid'],[/tahun baru islam|muharram|hijri/i,'muharram'],[/kemerdekaan|independence/i,'ri'],[/pancasila/i,'pancasila'],[/buruh|labou?r/i,'buruh'],[/tahun baru|new year/i,'newyear'],[/ramadan|ramadhan/i,'ramadan'],[/kartini/i,'kartini'],[/guru/i,'guru'],[/santri/i,'santri'],[/ibu\b|mother/i,'ibu'],[/pemuda/i,'pemuda'],[/pendidikan/i,'instansi'],[/kebangkitan/i,'instansi']];
function autoKind(a){const t=a.title+' '+(a.en||'');for(const [rx,k] of AUTO_MAP)if(rx.test(t))return k;return 'auto';}
async function loadAuto(){if(H.autoP)return H.autoP;H.autoP=(async()=>{let list=[];
  try{const j=await fetch('holidays-v106.json?d='+new Date().toISOString().slice(0,10),{cache:'no-cache'}).then(r=>r.ok?r.json():null);if(j&&Array.isArray(j.events)){list=j.events;H.autoInfo='diperbarui otomatis '+String(j.generated||'').slice(0,10);}}catch(e){}
  /* cadangan: ambil langsung dari Nager.Date untuk tahun yang belum ada di file / daftar bawaan */
  const y=todayW().getUTCFullYear(),have=new Set(list.map(e=>+e.date.slice(0,4))),need=[y,y+1].filter(v=>!have.has(v)&&v>2027);
  for(const yy of need){try{const k='hd106:'+yy;let v=null;try{v=JSON.parse(localStorage.getItem(k)||'null');}catch(e){}if(!v||Date.now()-v.t>7*864e5){const j=await fetch('https://date.nager.at/api/v3/PublicHolidays/'+yy+'/ID').then(r=>r.ok?r.json():[]);v={t:Date.now(),d:j.map(h=>({date:h.date,title:h.localName||h.name,en:h.name,type:'national',source:'Nager.Date'}))};try{localStorage.setItem(k,JSON.stringify(v));}catch(e){}}list.push(...v.d);if(!H.autoInfo)H.autoInfo='libur resmi dari Nager.Date';}catch(e){}}
  H.auto=list;return list;})();return H.autoP;}
function storesFor(e,list){if(e.storeKeys&&e.storeKeys.length)return list.filter(s=>e.storeKeys.includes(s.key));return list.filter(s=>{const a=areaOf(s.name);return e.tags.includes('*')||e.tags.some(t=>a.tags.includes(t));});}
function relevance(e,stores){const r=ruleOf(e);if(!stores.length)return 0;return Math.max(...stores.map(s=>r.rel[areaOf(s.name).rel]||1));}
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
function card(e,list){const st=storesFor(e,list),rel=relevance(e,st),r=ruleOf(e),t0=todayW(),dd=days(t0,e.date),prep=new Date(e.date.getTime()-r.lead*864e5),prepLate=r.lead&&days(t0,prep)<0;
 const data=el('div',{class:'hd-data'},el('small',{class:'sub'},'Memuat data penjualan tahun lalu…'));
 const c=el('div',{class:'hd-card rel'+rel},
  el('div',{class:'hd-date'},el('b',{},String(e.date.getUTCDate())),el('span',{},MON[e.date.getUTCMonth()]+' '+String(e.date.getUTCFullYear()).slice(2)),el('small',{},dd===0?'hari ini':dd>0?dd+' hari lagi':'')),
  el('div',{class:'hd-body'},
   el('div',{class:'hd-t'},el('b',{},e.title),el('span',{class:'hd-rel'},'Relevansi '+REL_T[rel]),e.nat?el('span',{class:'hd-tag'},'Libur nasional / cuti bersama'):'',e.kind==='instansi'?el('span',{class:'hd-tag'},'HUT instansi'):'',e.kind==='porseni'?el('span',{class:'hd-tag hd-por'},'Porseni'):'',e.custom?el('span',{class:'hd-tag hd-cus'},'Tambahan Master'):'',e.auto?el('span',{class:'hd-tag'},'Kalender otomatis'):'',e.custom&&isM()?el('button',{class:'btn sm hd-ed',type:'button',onclick:()=>eventForm(e.custom)},'Edit'):''),
   el('small',{class:'sub'},fmt(e.date)+(e.end?' – '+fmt(e.end):'')+' · '+(e.tags.includes('*')?'semua toko':st.map(s=>s.name).join(', ')||'—')),
   r.lead?el('small',{class:'hd-prep'+(prepLate?' late':'')},'Siapkan stok mulai '+fmt(prep)+(prepLate?' (sudah lewat — prioritaskan kirim)':'')):'',
   el('div',{class:'hd-cols'},el('div',{},el('div',{class:'hd-h'},'Warna yang dibutuhkan (kebiasaan acara)'),el('div',{class:'hd-sws'},...r.w.map(x=>sw(x))),r.why?el('small',{class:'sub'},r.why):''),data)));
 colorData(e,st).then(d=>{if(!d){data.replaceChildren(el('small',{class:'sub'},'Data penjualan per warna belum tersedia untuk toko ini.'));return;}if(d.err){data.replaceChildren(el('small',{class:'sub'},'Data penjualan belum terbaca: '+d.err));return;}
  if(!d.rows.length){data.replaceChildren(el('div',{class:'hd-h'},'Data penjualan '+MON[d.m1-1]+(d.m1!==d.m?'–'+MON[d.m-1]:'')+' '+d.y),el('small',{class:'sub'},'Belum ada penjualan tercatat pada periode itu.'));return;}
  data.replaceChildren(el('div',{class:'hd-h'},'Terlaris di area ini · '+MON[d.m1-1]+(d.m1!==d.m?'–'+MON[d.m-1]:'')+' '+d.y),el('div',{class:'hd-sws'},...d.rows.slice(0,6).map(x=>sw(x.k,el('em',{class:x.lift>=1.15?'up':x.lift&&x.lift<=0.87?'down':''},' '+Math.round(x.share*100)+'%'+(x.lift?(x.lift>=1.15?' ▲':x.lift<=0.87?' ▼':''):''))))),
   el('small',{class:'sub'},'% = pangsa qty warna pada periode itu. ▲/▼ = lebih tinggi/rendah dari rata-rata setahun → indikasi kebutuhan khusus acara.'));});
 return c;}
function render(host,list){const sel=el('select',{'aria-label':'Toko'},el('option',{value:''},'Semua toko'),...list.map(s=>el('option',{value:s.key,selected:s.key===H.store?'':null},s.name))),rng=el('select',{'aria-label':'Rentang'},...[[60,'60 hari ke depan'],[120,'4 bulan ke depan'],[365,'12 bulan ke depan']].map(([v,t])=>el('option',{value:v,selected:v===H.days?'':null},t)));
 const kindSel=el('select',{'aria-label':'Jenis acara'},...[['','Semua jenis acara'],['libur','Libur nasional & keagamaan'],['daerah','Hari jadi daerah'],['instansi','HUT instansi'],['porseni','Porseni & sekolah'],['custom','Tambahan Master']].map(([v,t])=>el('option',{value:v,selected:v===(H.kind||'')?'':null},t)));kindSel.onchange=()=>{H.kind=kindSel.value;render(host,list);};
 const minRel=el('select',{'aria-label':'Relevansi'},...[[1,'Semua relevansi'],[2,'Sedang & tinggi'],[3,'Tinggi saja']].map(([v,t])=>el('option',{value:v,selected:v===(H.minRel||1)?'':null},t)));
 sel.onchange=()=>{H.store=sel.value;render(host,list);};rng.onchange=()=>{H.days=+rng.value;render(host,list);};minRel.onchange=()=>{H.minRel=+minRel.value;render(host,list);};
 const scope=H.store?list.filter(s=>s.key===H.store):list,ev=events(todayW(),H.days).filter(e=>storesFor(e,scope).length).filter(e=>relevance(e,storesFor(e,scope))>=(H.minRel||1)).filter(e=>!H.kind||kindOf(e)===H.kind);
 const bodyEl=el('div',{class:'hd-list'});let shown=0;for(const e of ev){if(shown>=(H.more?200:12))break;bodyEl.append(card(e,scope));shown++;}
 host.replaceChildren(el('div',{class:'hd-head'},el('div',{},el('h2',{},'📅 Hari besar di area toko & estimasi warna'),el('p',{class:'sub'},'Daftar bergerak otomatis mengikuti tanggal hari ini (WITA). Libur nasional sesuai SKB 3 Menteri 2026 & 2027 + pembaruan otomatis dari kalender resmi'+(H.autoInfo?' ('+H.autoInfo+')':'')+'; hari jadi daerah & HUT instansi berulang tiap tahun. Tanggal hari besar Islam dapat bergeser sesuai sidang isbat Kemenag.')),
   el('div',{class:'hd-f'},sel,rng,kindSel,minRel,isM()?el('button',{class:'btn sm pri',type:'button',onclick:()=>eventForm()},'＋ Tambah acara'):'')),ev.length?bodyEl:el('p',{class:'sub'},'Tidak ada hari besar pada rentang ini.'),ev.length>shown?el('button',{class:'btn sm',type:'button',onclick:()=>{H.more=true;render(host,list);}},'Tampilkan semua '+ev.length):'');}
function kindOf(e){if(e.custom)return 'custom';if(e.auto&&e.kind==='auto')return 'libur';if(e.kind==='instansi')return 'instansi';if(e.kind==='porseni'||e.kind==='sekolah'||e.kind==='guru'||e.kind==='santri')return 'porseni';if(/^hut/.test(e.kind)||e.kind==='toraja')return 'daerah';return 'libur';}
const isM=()=>typeof MASTER!=='undefined'&&MASTER.verified;
/* acara tambahan (Master): HUT instansi lokal, porseni, event kampus, festival, dll. Disimpan di app_settings events_v105 */
function eventForm(row){if(!isM()){toast('Masuk sebagai Master untuk menambah acara.');return;}const list=(window.MAP103&&MAP103.list)||[],editing=!!row;row=row||{};
 const {box,modal}=opsModal(editing?'Ubah acara':'Tambah acara / HUT instansi / porseni');
 const t=el('input',{type:'text',value:row.title||'',maxlength:120,placeholder:'mis. Porseni KORPRI Kota Palu / HUT Universitas Hasanuddin'}),d=el('input',{type:'date',value:row.date||''}),yr=el('input',{type:'checkbox'});yr.checked=!!row.yearly;
 const kind=el('select',{},...[['instansi','HUT instansi / perusahaan'],['porseni','Porseni / class meeting / lomba'],['sekolah','Sekolah & kampus'],['hutdaerah','Acara daerah / festival'],['custom','Lainnya']].map(([v,x])=>el('option',{value:v,selected:(row.kind||'instansi')===v?'':null},x)));
 const stBox=el('div',{class:'hd-stores'},...list.map(s=>{const c=el('input',{type:'checkbox',value:s.key});c.checked=(row.stores||[]).includes(s.key);return el('label',{},c,' '+s.name);}));
 const cols=el('div',{class:'hd-sws'},...Object.keys(W).map(k=>{const c=el('input',{type:'checkbox',value:k});c.checked=(row.colors||[]).includes(k);return el('label',{class:'hd-sw hd-pick'},c,el('i',{style:'background:'+W[k]}),k.charAt(0)+k.slice(1).toLowerCase());}));
 const lead=el('input',{type:'number',min:0,max:120,value:row.lead!=null?row.lead:21,style:'width:90px'}),note=el('input',{type:'text',value:row.note||'',maxlength:200,placeholder:'mis. ± 400 pcs kaos panitia, logo sablon depan'}),err=el('p',{class:'note warn',hidden:''});
 box.append(el('label',{class:'fld'},'Nama acara *',t),el('div',{class:'grid g2'},el('label',{class:'fld'},'Tanggal *',d),el('label',{class:'fld'},'Jenis',kind)),el('label',{class:'rowline',style:'gap:6px'},yr,' Berulang tiap tahun (ulang tahun instansi, dll.)'),
  el('div',{class:'fld'},el('span',{},'Toko yang terdampak (kosongkan = semua toko)'),stBox),el('div',{class:'fld'},el('span',{},'Warna yang dibutuhkan'),cols),
  el('div',{class:'grid g2'},el('label',{class:'fld'},'Siapkan stok (hari sebelum)',lead),el('label',{class:'fld'},'Catatan',note)),err,
  el('div',{class:'rowline',style:'justify-content:space-between;margin-top:12px'},editing?el('button',{class:'btn',type:'button',onclick:async()=>{if(!confirm('Hapus acara '+row.title+'?'))return;try{await saveCustoms(customs().filter(x=>x.id!==row.id));modal.remove();refreshAll();}catch(e){err.hidden=false;err.textContent=e.message;}}},'Hapus'):el('span'),
   el('button',{class:'btn pri',type:'button',onclick:async()=>{if(!t.value.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(d.value)){err.hidden=false;err.textContent='Nama acara dan tanggal wajib diisi.';return;}
    const rec={id:row.id||Date.now(),title:t.value.trim(),date:d.value,yearly:yr.checked,kind:kind.value,stores:[...stBox.querySelectorAll('input:checked')].map(x=>x.value),colors:[...cols.querySelectorAll('input:checked')].map(x=>x.value),lead:Math.max(0,Math.min(120,+lead.value||0)),note:note.value.trim()};
    try{await saveCustoms(editing?customs().map(x=>x.id===row.id?rec:x):[...customs(),rec]);modal.remove();toast('Acara disimpan.');refreshAll();}catch(e){err.hidden=false;err.textContent=e.message;}}},editing?'Simpan perubahan':'Tambah acara')));}
async function saveCustoms(v){const value=JSON.stringify(v);await DB.write('app_settings',[{key:EKEY,value}],'key');S.settings[EKEY]=value;}
function refreshAll(){if(H.host&&H.list)render(H.host,H.list);}
H.mount=(page,list)=>{if(!page)return;let host=page.querySelector('#hd-v104');if(!host){host=el('section',{id:'hd-v104',class:'card hd-v104'});const note=page.querySelector('.mp-note');(note?note.after(host):page.append(host));}H.host=host;H.list=list;render(host,list);if(!H.auto)loadAuto().then(()=>{if(H.host===host&&host.isConnected)render(host,list);});};
H.events=events;
/* ===== V106 · Pengingat event 30 hari (lonceng di bilah atas, pita pengingat harian, popup) ===== */
const nkS=n=>String(n||'').toUpperCase().replace(/TIGALAPAN\s+KAOS/,'TIGALAPANKAOS').replace(/[^A-Z0-9]/g,'');
function storeList(){const m=window.MAP103&&MAP103.list;if(m&&m.length)return m;const src=typeof reviewAllStores==='function'?reviewAllStores().filter(s=>s.active!==false):(S.stores||[]);return src.map(s=>({key:nkS(s.name),name:s.name,store_id:s.id}));}
function upcoming(n=30){const list=storeList(),t0=todayW();return events(t0,n).map(e=>{const st=storesFor(e,list),r=ruleOf(e);return {...e,st,rel:relevance(e,st),r,dd:days(t0,e.date),prep:new Date(e.date.getTime()-(r.lead||0)*864e5)};}).filter(e=>e.st.length&&e.rel>=1);}
H.upcoming=upcoming;H.loadAuto=loadAuto;
const urgent=e=>e.dd<=7||(e.rel>=3&&e.dd<=14)||(e.r.lead&&days(todayW(),e.prep)<=0);
function alarmRow(e){const late=e.r.lead&&days(todayW(),e.prep)<0;
 return el('div',{class:'hd-al-row'+(urgent(e)?' hot':'')},el('div',{class:'hd-al-d'},el('b',{},String(e.date.getUTCDate())),el('span',{},MON[e.date.getUTCMonth()]),el('small',{},e.dd===0?'hari ini':e.dd+' hari')),
  el('div',{class:'hd-al-b'},el('b',{},e.title),el('small',{class:'sub'},(e.tags.includes('*')?'Semua toko':e.st.map(s=>s.name).join(', '))+' · relevansi '+REL_T[e.rel].toLowerCase()),
   el('div',{class:'hd-sws'},...e.r.w.slice(0,5).map(x=>sw(x))),e.r.lead?el('small',{class:'hd-prep'+(late?' late':'')},(late?'⚠ Persiapan stok seharusnya mulai ':'Siapkan stok mulai ')+fmt(e.prep)):''));}
function openAlarm(){const ev=upcoming(30),{box}=opsModal('⏰ Pengingat event 30 hari ke depan');
 const g=[['≤ 7 hari',e=>e.dd<=7],['8 – 14 hari',e=>e.dd>7&&e.dd<=14],['15 – 30 hari',e=>e.dd>14]];
 box.append(el('p',{class:'sub'},'Hari besar, HUT instansi, porseni & acara tambahan yang menyangkut toko. Merah = segera siapkan stok/warna. Data '+(H.autoInfo||'bawaan SKB 2026–2027')+'.'));
 if(!ev.length)box.append(el('p',{},'Tidak ada event dalam 30 hari ke depan.'));
 for(const [t,f] of g){const a=ev.filter(f);if(!a.length)continue;box.append(el('h3',{class:'hd-al-h'},t+' · '+a.length+' event'),...a.map(alarmRow));}
 box.append(el('div',{class:'rowline',style:'justify-content:flex-end;gap:8px;margin-top:12px'},el('button',{class:'btn sm',type:'button',onclick:()=>{box.closest('.modal')?.remove();try{go('peta');}catch(e){}setTimeout(()=>document.getElementById('hd-v104')?.scrollIntoView({behavior:'smooth'}),900);}},'Buka kalender lengkap (Peta Toko)'),el('button',{class:'btn sm',type:'button',onclick:()=>{box.closest('.modal')?.remove();try{go('office');}catch(e){}}},'Ke Pengelola Event (Kantor Virtual)')));}
H.openAlarm=openAlarm;
function paintBell(){if(!S||!S.key)return;const ev=upcoming(30),hot=ev.filter(urgent);let b=document.getElementById('hd-bell');
 const host=document.getElementById('v28-bar')||document.getElementById('conn');if(!host)return;
 if(!b){b=el('button',{id:'hd-bell',type:'button',class:'btn sm hd-bell',onclick:openAlarm});host.parentElement.insertBefore(b,host);}
 b.replaceChildren(el('span',{'aria-hidden':'true'},'🔔'),' Event 30 hari',el('i',{class:'hd-bell-n'+(hot.length?' hot':'')},String(ev.length)));b.title=ev.length?ev.length+' event dalam 30 hari ('+hot.length+' perlu segera disiapkan). Klik untuk melihat.':'Tidak ada event dalam 30 hari';
 b.classList.toggle('ring',hot.length>0);
 /* pita pengingat sekali per hari */
 const key='hd106-dismiss:'+iso(todayW());let dismissed=false;try{dismissed=localStorage.getItem(key)==='1';}catch(e){}
 let strip=document.getElementById('hd-strip');
 if(!hot.length||dismissed){strip&&strip.remove();return;}
 const main=document.getElementById('main');if(!main)return;
 if(!strip||strip.parentElement!==main){strip&&strip.remove();strip=el('div',{id:'hd-strip',class:'hd-strip',role:'status'});main.prepend(strip);}
 const first=hot.slice(0,3).map(e=>e.title+' ('+(e.dd===0?'hari ini':e.dd+' hari lagi')+')').join(' · ');
 strip.replaceChildren(el('span',{class:'hd-strip-ic'},'⏰'),el('span',{},el('b',{},hot.length+' event perlu disiapkan: '),first+(hot.length>3?' · +'+(hot.length-3)+' lainnya':'')),el('button',{class:'btn sm',type:'button',onclick:openAlarm},'Lihat'),el('button',{class:'btn sm hd-x',type:'button','aria-label':'Tutup pengingat hari ini',onclick:()=>{try{localStorage.setItem(key,'1');}catch(e){}strip.remove();}},'✕'));}
H.paintBell=paintBell;
function bellLoop(){try{paintBell();}catch(e){}}
loadAuto().then(bellLoop);for(const t of [1500,4000,9000,16000])setTimeout(bellLoop,t);setInterval(bellLoop,30000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)bellLoop();});
document.head.append(el('style',{id:'holiday-v104'},`.hd-v104{margin-top:14px;padding:16px}.hd-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-end;margin-bottom:10px}.hd-head h2{margin:0;font-size:17px}.hd-head p{margin:4px 0 0;font-size:12px;max-width:760px}
.hd-f{display:flex;gap:6px;flex-wrap:wrap}.hd-list{display:grid;gap:8px}
.hd-card{display:grid;grid-template-columns:64px 1fr;gap:12px;border:1px solid var(--ring);border-radius:14px;padding:10px 12px;background:var(--surface)}.hd-card.rel3{border-left:4px solid #dc2626}.hd-card.rel2{border-left:4px solid #f59e0b}.hd-card.rel1{border-left:4px solid var(--ring)}
.hd-date{display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:12px;background:var(--surface-2);padding:6px 4px;text-align:center}.hd-date b{font-size:22px;line-height:1}.hd-date span{font-size:11px;font-weight:600}.hd-date small{font-size:10px;color:var(--ink-2);margin-top:2px}
.hd-t{display:flex;gap:6px;align-items:center;flex-wrap:wrap}.hd-t b{font-size:14px}.hd-rel,.hd-tag{font-size:10.5px;border-radius:999px;padding:1px 8px;background:var(--surface-2)}.rel3 .hd-rel{background:#fee2e2;color:#991b1b}.rel2 .hd-rel{background:#fef3c7;color:#92400e}
.hd-prep{display:block;font-size:11.5px;color:#0f766e;margin-top:2px}.hd-prep.late{color:#b45309}
.hd-cols{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:6px}.hd-h{font-size:11px;font-weight:700;color:var(--ink-2);margin-bottom:4px}.hd-sws{display:flex;flex-wrap:wrap;gap:4px;margin-bottom:3px}
.hd-sw{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;border:1px solid var(--ring);border-radius:999px;padding:2px 8px 2px 3px;background:var(--surface)}.hd-sw i{width:14px;height:14px;border-radius:50%;border:1px solid rgba(0,0,0,.25)}.hd-sw em{font-style:normal;color:var(--ink-2)}.hd-sw em.up{color:#15803d;font-weight:700}.hd-sw em.down{color:#b91c1c}
.hd-data small,.hd-cols small{font-size:11px}.hd-bell{position:relative;gap:6px;border-color:#f59e0b55}.hd-bell-n{font-style:normal;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--surface-2);display:inline-grid;place-items:center;font-size:11px;font-weight:700}.hd-bell-n.hot{background:#dc2626;color:#fff}.hd-bell.ring span{display:inline-block;animation:hdring 2.4s ease-in-out infinite;transform-origin:50% 0}@keyframes hdring{0%,80%,100%{transform:rotate(0)}84%{transform:rotate(16deg)}88%{transform:rotate(-14deg)}92%{transform:rotate(10deg)}96%{transform:rotate(-6deg)}}@media (prefers-reduced-motion:reduce){.hd-bell.ring span{animation:none}}
.hd-strip{display:flex;gap:10px;align-items:center;margin:0 0 12px;padding:8px 12px;border-radius:12px;background:linear-gradient(90deg,#fef3c7,#fee2e2);color:#7c2d12;font-size:13px;border:1px solid #fcd34d}.hd-strip>span:nth-child(2){flex:1}.hd-strip-ic{font-size:18px}[data-theme=dark] .hd-strip{background:linear-gradient(90deg,#422006,#450a0a);color:#fde68a;border-color:#92400e}
.hd-al-h{font-size:13px;margin:14px 0 6px;color:var(--ink-2)}.hd-al-row{display:grid;grid-template-columns:58px 1fr;gap:10px;padding:8px;border:1px solid var(--ring);border-radius:12px;margin-bottom:6px}.hd-al-row.hot{border-left:4px solid #dc2626}.hd-al-d{display:flex;flex-direction:column;align-items:center;background:var(--surface-2);border-radius:10px;padding:4px}.hd-al-d b{font-size:20px;line-height:1}.hd-al-d span{font-size:11px;font-weight:600}.hd-al-d small{font-size:10px}.hd-al-b{display:flex;flex-direction:column;gap:3px}.hd-al-b>b{font-size:13.5px}.hd-por{background:#ede9fe!important;color:#5b21b6}.hd-cus{background:#dcfce7!important;color:#166534}.hd-ed{margin-left:auto}.hd-stores{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:4px;max-height:160px;overflow:auto;font-size:12px;border:1px solid var(--ring);border-radius:10px;padding:6px}.hd-pick{cursor:pointer}.hd-pick input{margin:0}
@media(max-width:760px){.hd-cols{grid-template-columns:1fr}.hd-card{grid-template-columns:52px 1fr}}`));
})();
