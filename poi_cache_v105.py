#!/usr/bin/env python3
"""V105 · Bangun poi-cache-v105.json untuk menu Peta Toko → "Sekitar toko".

Mengambil data OpenStreetMap (Overpass API, gratis) radius 10 km di sekitar setiap toko:
bank, ekspedisi & pos, kantor pemerintah, toko pakaian (kompetitor), pusat belanja/pasar,
sablon/percetakan/penjahit, kampus & sekolah. Hasil disimpan sebagai file statis di repo
(GitHub Pages) sehingga aplikasi bisa menampilkannya seketika tanpa menunggu server Overpass.

Data toko & titik dibaca dari Supabase (read-only): stores, app_settings
(store_map_v103 = titik yang disimpan Master, google_review_v1_stores = toko Google Review,
map_extra_stores_v105 = toko tambahan dari Peta Toko). Titik bawaan dibaca dari map-v103.js.
Tidak ada data pelanggan/member di file ini (file repo bersifat publik).

Env: SUPABASE_URL, SUPABASE_KEY (service key dari GitHub Secrets). Opsional: POI_RADIUS (m), POI_ONLY (nama toko).
"""
import functools, json, math, os, re, sys, time, urllib.error, urllib.parse, urllib.request
print = functools.partial(print, flush=True)  # log langsung tampil di GitHub Actions (tidak terlihat "macet")
START = time.time()
POI_BUDGET = int(os.environ.get("POI_BUDGET_MIN", "18")) * 60     # batas waktu ambil data OSM
TOTAL_BUDGET = int(os.environ.get("TOTAL_BUDGET_MIN", "35")) * 60  # batas total (termasuk rute)
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "poi-cache-v105.json")
RADIUS = int(os.environ.get("POI_RADIUS", "10000"))
OVERPASS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
UA = "Commercial-StoreOperation-PetaToko/1.0 (github.com/yudhisulistyo77-ui/commercial)"

GROUPS = [
    ("instansi", lambda a: f'nwr{a}["amenity"~"^(bank|post_office|townhall)$"];nwr{a}["office"~"^(government|courier|logistics)$"];nwr{a}["shop"="courier"];'),
    ("toko", lambda a: f'nwr{a}["shop"~"^(clothes|fashion|boutique|department_store|mall)$"];nwr{a}["amenity"="marketplace"];'),
    ("sablon", lambda a: f'nwr{a}["shop"~"^(tailor|copyshop|printing|sewing)$"];nwr{a}["craft"~"^(tailor|printer|dressmaker|sewing|screen_printer)$"];'),
    ("edu", lambda a: f'nwr{a}["amenity"~"^(university|college|school)$"];'),
    ("nama", lambda a: f'nwr{a}[~"^(shop|craft|office|amenity)$"~"."]["name"~"sablon|konveksi|konfeksi|screen print|digital print|percetakan|bordir|JNE|J&T|SiCepat|Ninja Xpress|Lion Parcel|AnterAja|TIKI|Wahana|ID Express|SPX",i];'),
]
COURIER = re.compile(r"jne|j\s*&\s*t|sicepat|ninja|lion ?parcel|anteraja|tiki|wahana|id ?express|spx|shopee ?express|pos ?indonesia|kantor pos|dakota|indah ?cargo|jnt", re.I)
SABLON_N = re.compile(r"sablon|konveksi|konfeksi|screen ?print|digital ?print|percetakan|printing|dtf|bordir|jahit|tailor|garmen", re.I)


def classify(t):
    """Sama persis dengan classify() di map-poi-v104.js."""
    n = t.get("name") or t.get("brand") or ""
    sh, am, of, cr = t.get("shop", ""), t.get("amenity", ""), t.get("office", ""), t.get("craft", "")
    if SABLON_N.search(n) or re.fullmatch(r"tailor|copyshop|printing|sewing", sh) or cr:
        return "sablon"
    if COURIER.search(n) or sh == "courier" or re.fullmatch(r"courier|logistics", of) or am == "post_office":
        return "eksp"
    if am == "bank":
        return "bank"
    if re.fullmatch(r"university|college|school", am):
        return "edu"
    if of == "government" or am == "townhall":
        return "gov"
    if sh in ("mall", "department_store") or am == "marketplace":
        return "mall"
    if re.fullmatch(r"clothes|fashion|boutique", sh):
        return "komp"
    return None


def nk(name):
    s = re.sub(r"TIGALAPAN\s+KAOS", "TIGALAPANKAOS", str(name or "").upper(), count=1)
    return re.sub(r"[^A-Z0-9]", "", s)


def http(url, data=None, headers=None, timeout=60):
    req = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8"))


def sb(path):
    base = os.environ.get("SUPABASE_URL", "").rstrip("/")
    key = os.environ.get("SUPABASE_KEY", "")
    if not base or not key:
        return None
    if not base.endswith("/rest/v1"):
        base += "/rest/v1"
    return http(f"{base}/{path}", headers={"apikey": key, "Authorization": f"Bearer {key}"})


def ll_from_url(u):
    t = urllib.parse.unquote(str(u or ""))
    m = (re.search(r"!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)", t)
         or re.search(r"[?&](?:q|query|ll|destination|viewpoint|cbll)=(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)", t)
         or re.search(r"@(-?\d+\.\d+),(-?\d+\.\d+)", t))
    if not m:
        return None
    a, b = float(m.group(1)), float(m.group(2))
    return [a, b] if abs(a) <= 12 and 94 <= b <= 142 else None


def base_coords():
    src = open(os.path.join(ROOT, "map-v103.js"), encoding="utf-8").read()
    block = re.search(r"const BASE=\{(.*?)\};", src, re.S).group(1)
    return {nk(k): [float(a), float(b)] for k, a, b in re.findall(r"'([^']+)':\[(-?\d+\.?\d*),(-?\d+\.?\d*)\]", block)}


def num(v):
    try:
        f = float(v)
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


def store_points():
    base = base_coords()
    settings = {}
    try:
        rows = sb("app_settings?select=key,value&key=in.(store_map_v103,google_review_v1_stores,map_extra_stores_v105)") or []
        settings = {r["key"]: r["value"] for r in rows}
    except Exception as e:  # tanpa Supabase tetap jalan dengan titik bawaan
        print("WARN app_settings:", e)
    def js(key, default):
        try:
            v = json.loads(settings.get(key) or "null")
            return v if v is not None else default
        except Exception:
            return default
    ov, profiles, extras = js("store_map_v103", {}), js("google_review_v1_stores", []), js("map_extra_stores_v105", [])
    names = {}
    try:
        for s in sb("stores?select=id,name,is_active") or []:
            if nk(s["name"]) in ("MAMUTSM", "DCTIGALAPAN", "MARKETPLACE") or s.get("is_active") is False:
                continue
            names[nk(s["name"])] = {"name": s["name"]}
    except Exception as e:
        print("WARN stores:", e)
    for p in profiles if isinstance(profiles, list) else []:
        if p.get("active") is False:
            continue
        names.setdefault(nk(p.get("name")), {}).update({k: p.get(k) for k in ("name", "lat", "lng", "maps_url")})
    for x in extras if isinstance(extras, list) else []:
        names.setdefault(nk(x.get("name")), {}).update({k: x.get(k) for k in ("name", "lat", "lng", "maps_url")})
    for k in base:
        names.setdefault(k, {"name": k})
    out = {}
    for k, r in names.items():
        o = ov.get(k) if isinstance(ov, dict) else None
        lat, lng = num(r.get("lat")), num(r.get("lng"))
        ll = ([o[0], o[1]] if o else None) or ([lat, lng] if lat is not None and lng is not None else None) or ll_from_url(r.get("maps_url")) or base.get(k)
        if ll:
            out[k] = {"name": r.get("name") or k, "ll": [round(ll[0], 6), round(ll[1], 6)]}
    return out


_op_down = [0]


def overpass(query, start, timeout=100):
    """Satu kali coba per server (4 server), jeda singkat. Tidak lagi menunggu berlipat-lipat."""
    if _op_down[0] >= 3:
        raise RuntimeError("Overpass dilewati (3x gagal berturut-turut)")
    last = None
    for attempt in range(len(OVERPASS)):
        url = OVERPASS[(start + attempt) % len(OVERPASS)]
        t0 = time.time()
        try:
            j = http(url, data=urllib.parse.urlencode({"data": query}).encode(), headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=timeout)
            if j.get("remark") and re.search(r"runtime error|timed out|out of memory", j["remark"], re.I) and not j.get("elements"):
                raise RuntimeError(j["remark"][:120])
            print(f"    {url.split('/')[2]}: {len(j.get('elements') or [])} objek, {time.time()-t0:.1f} dtk")
            _op_down[0] = 0
            return j.get("elements") or []
        except Exception as e:
            last = e
            print(f"    {url.split('/')[2]} gagal ({time.time()-t0:.0f} dtk): {str(e)[:100]}")
            time.sleep(5)
    _op_down[0] += 1
    raise RuntimeError(f"Overpass gagal: {last}")


def bbox(ll, r):
    """Kotak batas (lebih cepat diproses Overpass daripada 'around'); jarak disaring ulang di Python."""
    dlat = r / 111320
    dlon = r / (111320 * max(0.2, math.cos(math.radians(ll[0]))))
    return f"({ll[0]-dlat:.5f},{ll[1]-dlon:.5f},{ll[0]+dlat:.5f},{ll[1]+dlon:.5f})"


NOMINATIM = "https://nominatim.openstreetmap.org/search"
NOMI_Q = ["bank", "atm bank", "kantor pos", "kantor pemerintah", "kantor bupati", "kantor walikota", "sekolah", "SMA", "SMK", "universitas",
          "toko pakaian", "butik", "distro", "mall", "pasar", "sablon", "konveksi", "percetakan", "digital printing", "bordir", "penjahit",
          "JNE", "J&T", "SiCepat", "Ninja Xpress", "Lion Parcel", "AnterAja", "TIKI", "ID Express", "SPX"]
_last_nomi = [0.0]


def nominatim(q, ll, r, limit=50):
    """Cadangan bila Overpass gagal: pencarian Nominatim dibatasi kotak sekitar toko (maks 1 permintaan/detik)."""
    dlat = r / 111320
    dlon = r / (111320 * max(0.2, math.cos(math.radians(ll[0]))))
    wait = 1.1 - (time.time() - _last_nomi[0])
    if wait > 0:
        time.sleep(wait)
    _last_nomi[0] = time.time()
    qs = urllib.parse.urlencode({"q": q, "format": "jsonv2", "limit": limit, "bounded": 1, "countrycodes": "id",
                                 "viewbox": f"{ll[1]-dlon:.5f},{ll[0]+dlat:.5f},{ll[1]+dlon:.5f},{ll[0]-dlat:.5f}", "accept-language": "id"})
    return http(NOMINATIM + "?" + qs, timeout=30) or []


def nomi_elements(rows):
    """Ubah hasil Nominatim ke bentuk elemen Overpass supaya bisa diproses classify() yang sama."""
    out = []
    for x in rows:
        try:
            t = {x.get("category") or x.get("class") or "": x.get("type") or "", "name": x.get("name") or (x.get("display_name") or "").split(",")[0]}
            out.append({"type": x.get("osm_type") or "node", "id": x.get("osm_id"), "lat": float(x["lat"]), "lon": float(x["lon"]), "tags": t})
        except Exception:
            continue
    return out


def elements_to_items(els, ll, seen):
    for e in els:
        t = e.get("tags") or {}
        cat = classify(t)
        if not cat:
            continue
        if e["type"] == "node" or e.get("lat") is not None:
            p = [e.get("lat"), e.get("lon")]
        elif e.get("center"):
            p = [e["center"]["lat"], e["center"]["lon"]]
        else:
            continue
        if km(ll, p) * 1000 > RADIUS:
            continue
        iid = e["type"][0] + str(e["id"])
        if iid in seen:
            continue
        addr = " ".join(x for x in (t.get("addr:street"), t.get("addr:housenumber")) if x)
        seen[iid] = [iid, cat, t.get("name") or t.get("brand") or t.get("operator") or "", round(p[0], 6), round(p[1], 6), addr]


def fetch_store(ll):
    b = bbox(ll, RADIUS)
    seen = {}
    # 1 query gabungan per toko (cepat); bila gagal/timeout baru dipecah per kelompok
    union = "".join(f(b) for _, f in GROUPS)
    try:
        elements_to_items(overpass(f"[out:json][timeout:90][maxsize:268435456];({union});out center tags qt;", 0), ll, seen)
    except Exception as e:
        print("   query gabungan gagal, dipecah per kelompok:", str(e)[:80])
        for i, (gid, f) in enumerate(GROUPS):
            try:
                elements_to_items(overpass(f"[out:json][timeout:60];({f(b)});out center tags qt;", i + 1, timeout=75), ll, seen)
            except Exception as e2:
                print(f"   kelompok {gid} dilewati:", str(e2)[:80])
            time.sleep(2)
    if not seen:
        print("   Overpass tidak memberi data — pakai cadangan Nominatim")
        ok = 0
        for q in NOMI_Q:
            try:
                elements_to_items(nomi_elements(nominatim(q, ll, RADIUS)), ll, seen)
                ok += 1
            except Exception as e3:
                print(f"   nominatim '{q}' gagal:", str(e3)[:80])
            if time.time() - START > POI_BUDGET:
                break
        if not ok:
            raise RuntimeError("Overpass & Nominatim gagal")
    return sorted(seen.values(), key=lambda x: (x[1], x[2]))


# ---------- V107: terminal bus & pelabuhan di sekitar toko (OpenStreetMap) ----------
HUB_R = {"bus": 40000, "port": 70000}
BUS_PREF = ["regional daya", "malengkeri", "mamboro", "puwatu", "malalayang", "karombasan", "paal 2", "sungai kunjang", "samarinda seberang",
            "lempake", "dangerakko", "bolu", "petta ponggawae", "pekkabata", "sungguminasa", "pallangga"]
PORT_PREF = ["soekarno", "paotere", "pantoloan", "taipa", "bungkutoko", "nusantara kendari", "kendari", "manado", "bitung", "samarinda", "palaran",
             "tanjung ringgit", "bajoe", "kolaka", "majene", "polewali", "bone", "makassar new port"]


def hub_query(b):
    return (f'nwr{b}["amenity"="bus_station"];nwr{b}["public_transport"="station"]["bus"="yes"];'
            f'nwr{b}["amenity"="ferry_terminal"];nwr{b}["landuse"="port"]["name"];nwr{b}["industrial"="port"]["name"];'
            f'nwr{b}["harbour"]["name"];nwr{b}["seamark:type"="harbour"]["name"];nwr{b}["name"~"^(Pelabuhan|Dermaga|Terminal Penumpang)",i];')


def hub_kind(t):
    n = (t.get("name") or "").lower()
    if t.get("aeroway") or "bandara" in n or "airport" in n:
        return None
    if t.get("amenity") == "ferry_terminal" or t.get("landuse") == "port" or t.get("industrial") == "port" or t.get("harbour") \
            or t.get("seamark:type") == "harbour" or re.match(r"^(pelabuhan|dermaga|terminal penumpang)", n):
        return "port"
    if t.get("amenity") == "bus_station" or (t.get("public_transport") == "station" and t.get("bus") == "yes"):
        return "bus"
    return None


def fetch_hubs(stores):
    """Kumpulkan terminal bus & pelabuhan sekali per wilayah (gabungan kotak semua toko yang berdekatan)."""
    hubs = {"bus": {}, "port": {}}
    done = []
    for v in stores:
        if any(km(v["ll"], d) < 25 for d in done):
            continue
        done.append(v["ll"])
        b = bbox(v["ll"], HUB_R["port"])
        try:
            els = overpass(f"[out:json][timeout:90];({hub_query(b)});out center tags qt;", 1)
        except Exception as e:
            print("   hub Overpass gagal, pakai Nominatim:", str(e)[:80])
            els = []
            for q in ("pelabuhan", "dermaga", "ferry terminal", "terminal bus", "terminal"):
                try:
                    els += nomi_elements(nominatim(q, v["ll"], HUB_R["port"]))
                except Exception as e4:
                    print(f"   nominatim '{q}' gagal:", str(e4)[:80])
            for e in els:  # Nominatim: tag dari nama bila jenis objek tidak jelas
                t = e["tags"]
                nm = (t.get("name") or "").lower()
                if t.get("amenity") not in ("bus_station", "ferry_terminal") and not t.get("harbour") and t.get("landuse") != "port":
                    if re.match(r"^(pelabuhan|dermaga|terminal penumpang|ferry)", nm):
                        t["harbour"] = "yes"
                    elif re.match(r"^terminal", nm) and not re.search(r"bandara|airport|peti ?kemas|petikemas|bbm|pertamina|cargo|kargo", nm):
                        t["amenity"] = "bus_station"
        for e in els:
            t = e.get("tags") or {}
            k = hub_kind(t)
            name = (t.get("name") or "").strip()
            if not k or not name:
                continue
            p = [e.get("lat"), e.get("lon")] if (e["type"] == "node" or e.get("lat") is not None) else ([e["center"]["lat"], e["center"]["lon"]] if e.get("center") else None)
            if not p:
                continue
            # gabungkan objek bernama sama yang berdekatan (gedung + area pelabuhan)
            dup = next((h for h in hubs[k].values() if h["name"].lower() == name.lower() and km(h["ll"], p) < 2), None)
            if dup:
                if e["type"] != "node" and dup.get("node"):
                    dup.update({"ll": [round(p[0], 6), round(p[1], 6)], "node": False})
                continue
            sub = "Penyeberangan (ferry)" if t.get("amenity") == "ferry_terminal" or t.get("ferry") == "yes" else ("Pelabuhan" if k == "port" else "Terminal bus")
            hubs[k][e["type"][0] + str(e["id"])] = {"id": e["type"][0] + str(e["id"]), "name": name, "ll": [round(p[0], 6), round(p[1], 6)], "sub": sub, "node": e["type"] == "node"}
        time.sleep(3)
    out = {k: [{x: h[x] for x in ("id", "name", "ll", "sub")} for h in v.values()] for k, v in hubs.items()}
    print(f"  terminal bus: {len(out['bus'])}, pelabuhan: {len(out['port'])}")
    return out


def pick_hubs(hubs, ll, kind, n=3):
    pref = BUS_PREF if kind == "bus" else PORT_PREF
    cand = [h for h in hubs.get(kind, []) if km(h["ll"], ll) * 1000 <= HUB_R[kind]]
    def score(h):
        nm = h["name"].lower()
        bonus = -30 if any(p in nm for p in pref) else 0
        bonus += -8 if (kind == "bus" and "terminal" in nm) or (kind == "port" and ("pelabuhan" in nm or "port" in nm)) else 0
        return km(h["ll"], ll) + bonus
    return sorted(cand, key=score)[:n]


OSRMS = ["https://router.project-osrm.org", "https://routing.openstreetmap.de/routed-car"]


def airports():
    src = open(os.path.join(ROOT, "map-v103.js"), encoding="utf-8").read()
    block = re.search(r"const AIRPORTS=\[(.*?)\];", src, re.S).group(1)
    return [{"code": c, "ll": [float(a), float(b)]} for c, a, b in re.findall(r"code:'([A-Z]+)'.*?ll:\[(-?\d+\.?\d*),(-?\d+\.?\d*)\]", block)]


def terminal(a):
    q = (f'[out:json][timeout:25];(way["aeroway"="terminal"](around:5000,{a["ll"][0]},{a["ll"][1]});'
         f'relation["aeroway"="terminal"](around:5000,{a["ll"][0]},{a["ll"][1]}););out center bb;')
    els = overpass(q, 0)
    best = None
    for e in els:
        if not e.get("center"):
            continue
        b = e.get("bounds") or {}
        area = (b.get("maxlat", 0) - b.get("minlat", 0)) * (b.get("maxlon", 0) - b.get("minlon", 0))
        if best is None or area > best[0]:
            best = (area, [round(e["center"]["lat"], 6), round(e["center"]["lon"], 6)])
    return best[1] if best else None


def km(a, b):
    r = math.pi / 180
    h = math.sin((b[0] - a[0]) * r / 2) ** 2 + math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin((b[1] - a[1]) * r / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def k5(p):
    return ",".join(f"{v:.5f}" for v in p)


def osrm_route(a, b):
    """Ringkasan rute sama dengan road() di map-v103.js (rute tercepat, nama jalan utama, ferry, alternatif)."""
    path = f"/route/v1/driving/{a[1]},{a[0]};{b[1]},{b[0]}?overview=simplified&geometries=geojson&steps=true&alternatives=true"
    last = None
    for attempt in range(4):
        base = OSRMS[attempt % len(OSRMS)]
        try:
            j = http(base + path, timeout=60)
            if j.get("code") == "NoRoute":
                return None
            if j.get("code") != "Ok" or not j.get("routes"):
                raise RuntimeError(j.get("code"))
            routes = sorted(j["routes"], key=lambda x: x["duration"])
            r = routes[0]
            roads, ferry = {}, 0.0
            for leg in r["legs"]:
                for st in leg["steps"]:
                    if st.get("mode") == "ferry":
                        ferry += st["distance"]
                        continue
                    n = " · ".join(x for x in (st.get("ref"), st.get("name")) if x).strip()
                    if n:
                        roads[n] = roads.get(n, 0) + st["distance"]
            alts = sorted((x for x in j["routes"] if x is not r), key=lambda x: x["distance"])
            alt = alts[0] if alts else None
            wps = j.get("waypoints") or [{}, {}]
            return {"km": round(r["distance"] / 1000, 3), "min": round(r["duration"] / 60, 2),
                    "line": [[round(c[1], 5), round(c[0], 5)] for c in r["geometry"]["coordinates"]],
                    "roads": [n for n, _ in sorted(roads.items(), key=lambda x: -x[1])[:5]], "ferryKm": round(ferry / 1000, 2),
                    "snapA": round(wps[0].get("distance", 0)), "snapB": round(wps[-1].get("distance", 0)),
                    "altKm": round(alt["distance"] / 1000, 3) if alt and alt["distance"] < r["distance"] * 0.93 else None,
                    "altMin": round(alt["duration"] / 60, 2) if alt else None}
        except Exception as e:
            last = e
            time.sleep(3 + attempt * 3)
    raise RuntimeError(f"OSRM gagal: {last}")


def rev(r):
    if not r:
        return r
    x = dict(r)
    x["line"] = list(reversed(r["line"]))
    x["snapA"], x["snapB"] = r.get("snapB", 0), r.get("snapA", 0)
    return x


def build_routes(pts, hubs=None):
    """Rute jalan antar semua toko + toko ↔ bandara terdekat (dari terminal penumpang)."""
    terms, routes = {}, {}
    aps = airports()
    for a in aps:
        try:
            t = terminal(a)
        except Exception as e:
            print("  terminal", a["code"], "gagal:", e)
            t = None
        if t:
            terms[a["code"]] = t
        time.sleep(2)
    stores = sorted(pts.values(), key=lambda v: v["name"])
    pairs = []
    for i, s1 in enumerate(stores):
        for s2 in stores[i + 1:]:
            pairs.append((s1["ll"], s2["ll"]))
        near = sorted(aps, key=lambda a: km(a["ll"], s1["ll"]))
        pick = [a for i2, a in enumerate(near) if i2 < 2 or a["code"] == "UPG"][:3]
        for a in pick:
            pairs.append((terms.get(a["code"], a["ll"]), s1["ll"]))
        for kind in ("bus", "port"):
            for h in pick_hubs(hubs or {}, s1["ll"], kind):
                pairs.append((h["ll"], s1["ll"]))
    print(f"  menghitung {len(pairs)} rute…")
    for n, (a, b) in enumerate(pairs):
        if time.time() - START > TOTAL_BUDGET:
            print(f"  batas waktu tercapai, {len(pairs)-n} rute dilewati (dihitung langsung di aplikasi)")
            break
        if n and n % 20 == 0:
            print(f"  {n}/{len(pairs)} rute")
        key = k5(a) + "|" + k5(b)
        if key in routes:
            continue
        try:
            r = osrm_route(a, b)
        except Exception as e:
            print("  rute gagal", key, e)
            continue
        routes[key] = r
        routes[k5(b) + "|" + k5(a)] = rev(r)
        time.sleep(1.1)
    print(f"Rute tersimpan: {len(routes)} arah, terminal: {list(terms)}")
    return terms, routes


def main():
    pts = store_points()
    only = os.environ.get("POI_ONLY", "").strip()
    if only:
        pts = {k: v for k, v in pts.items() if k == nk(only)}
    old = {}
    if os.path.exists(OUT):
        try:
            old = json.load(open(OUT, encoding="utf-8")).get("stores", {})
        except Exception:
            old = {}
    stores, failed = {}, []
    for n, (k, v) in enumerate(sorted(pts.items())):
        print(f"[{n+1}/{len(pts)}] {v['name']} {v['ll']}")
        if time.time() - START > POI_BUDGET:
            print("  batas waktu ambil data tercapai — pakai data lama untuk toko ini")
            if k in old:
                stores[k] = old[k]
            failed.append(v["name"])
            continue
        try:
            items = fetch_store(v["ll"])
            stores[k] = {"name": v["name"], "ll": v["ll"], "items": items}
            print(f"  {len(items)} tempat")
        except Exception as e:
            failed.append(v["name"])
            print("  GAGAL:", e)
            if k in old and old[k].get("ll") == v["ll"]:
                stores[k] = old[k]  # pakai data minggu lalu bila server sedang gangguan
    if only:
        merged = dict(old)
        merged.update(stores)
        stores = merged
    if not stores:
        print("PERINGATAN: data sekitar toko belum didapat (server OpenStreetMap gagal). Terminal, pelabuhan & rute tetap disimpan.")
        stores = dict(old)
    wita = datetime.now(timezone.utc) + timedelta(hours=8)
    terms, routes, hubs = ({}, {}, {})
    prev = {}
    if os.path.exists(OUT):
        try:
            prev = json.load(open(OUT, encoding="utf-8"))
        except Exception:
            prev = {}
    if not only:
        print("Terminal bus & pelabuhan…")
        try:
            hubs = fetch_hubs(list(pts.values()))
        except Exception as e:
            print("WARN hub:", e)
        if not hubs.get("bus") and not hubs.get("port"):
            hubs = prev.get("hubs", {})
    if not only and os.environ.get("POI_ROUTES", "1") != "0":
        print("Rute jalan (OSRM)…")
        try:
            terms, routes = build_routes(pts, hubs)
        except Exception as e:
            print("WARN rute:", e)
    if prev:
        # rute lama tetap dipakai untuk pasangan yang belum sempat dihitung
        for k_, v_ in (prev.get("routes") or {}).items():
            routes.setdefault(k_, v_)
        for k_, v_ in (prev.get("terminals") or {}).items():
            terms.setdefault(k_, v_)
        if only:
            hubs = prev.get("hubs", {})
    doc = {"generated": wita.strftime("%Y-%m-%d %H:%M WITA"), "radius": RADIUS,
           "source": "© OpenStreetMap contributors (ODbL) via Overpass API/Nominatim; rute: OSRM", "stores": stores,
           "terminals": terms, "routes": routes, "hubs": hubs}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"Selesai dalam {(time.time()-START)/60:.1f} menit.")
    print(f"Tersimpan {OUT}: {len(stores)} toko, {sum(len(s['items']) for s in stores.values())} tempat. Gagal: {failed or '-'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
