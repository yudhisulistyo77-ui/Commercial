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
import json, math, os, re, sys, time, urllib.error, urllib.parse, urllib.request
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
    ("nama", lambda a: f'nwr{a}["name"~"sablon|konveksi|konfeksi|screen print|digital print|percetakan|bordir|JNE|J&T|SiCepat|Ninja Xpress|Lion Parcel|AnterAja|TIKI|Wahana|ID Express|SPX",i];'),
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


def overpass(query, start):
    last = None
    for attempt in range(len(OVERPASS) * 2):
        url = OVERPASS[(start + attempt) % len(OVERPASS)]
        try:
            j = http(url, data=urllib.parse.urlencode({"data": query}).encode(), headers={"Content-Type": "application/x-www-form-urlencoded"}, timeout=120)
            if j.get("remark") and re.search(r"runtime error|timed out", j["remark"], re.I) and not j.get("elements"):
                raise RuntimeError(j["remark"][:120])
            return j.get("elements") or []
        except Exception as e:
            last = e
            print(f"  retry {url}: {e}")
            time.sleep(8 + attempt * 6)
    raise RuntimeError(f"Overpass gagal: {last}")


def fetch_store(ll):
    a = f"(around:{RADIUS},{ll[0]},{ll[1]})"
    seen = {}
    for i, (gid, f) in enumerate(GROUPS):
        els = overpass(f"[out:json][timeout:90];({f(a)});out center tags;", i)
        for e in els:
            t = e.get("tags") or {}
            cat = classify(t)
            if not cat:
                continue
            if e["type"] == "node":
                p = [e.get("lat"), e.get("lon")]
            elif e.get("center"):
                p = [e["center"]["lat"], e["center"]["lon"]]
            else:
                continue
            iid = e["type"][0] + str(e["id"])
            if iid in seen:
                continue
            addr = " ".join(x for x in (t.get("addr:street"), t.get("addr:housenumber")) if x)
            seen[iid] = [iid, cat, t.get("name") or t.get("brand") or t.get("operator") or "", round(p[0], 6), round(p[1], 6), addr]
        time.sleep(4)
    return sorted(seen.values(), key=lambda x: (x[1], x[2]))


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
    for k, v in sorted(pts.items()):
        print(f"{v['name']} {v['ll']}")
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
        print("Tidak ada data yang bisa disimpan.")
        return 1
    wita = datetime.now(timezone.utc) + timedelta(hours=8)
    doc = {"generated": wita.strftime("%Y-%m-%d %H:%M WITA"), "radius": RADIUS,
           "source": "© OpenStreetMap contributors (ODbL) via Overpass API", "stores": stores}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"Tersimpan {OUT}: {len(stores)} toko, {sum(len(s['items']) for s in stores.values())} tempat. Gagal: {failed or '-'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
