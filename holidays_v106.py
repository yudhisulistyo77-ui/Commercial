#!/usr/bin/env python3
"""V106 · Perbarui daftar hari besar otomatis → holidays-v106.json (dibaca menu Peta Toko → Hari besar & pengingat event).

Sumber (gratis, tanpa kunci):
- Nager.Date (date.nager.at) — hari libur resmi Indonesia per tahun.
- Kalender publik Google "Hari Libur di Indonesia" (ICS) — libur nasional, cuti bersama & hari peringatan.
Mengambil tahun berjalan s.d. 2 tahun ke depan. Bila satu sumber gagal, sumber lain tetap dipakai; bila semua gagal,
file lama dipertahankan. Tidak membaca/menulis Supabase.
"""
import json, os, re, sys, urllib.request
from datetime import datetime, timezone, timedelta

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "holidays-v106.json")
UA = "Commercial-StoreOperation-HariBesar/1.0 (github.com/yudhisulistyo77-ui/commercial)"
ICS = "https://calendar.google.com/calendar/ical/id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics"


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def nager(years):
    out = []
    for y in years:
        try:
            for h in json.loads(get(f"https://date.nager.at/api/v3/PublicHolidays/{y}/ID")):
                out.append({"date": h["date"], "title": h.get("localName") or h.get("name"), "en": h.get("name"), "type": "national", "source": "Nager.Date"})
        except Exception as e:
            print("WARN nager", y, e)
    return out


def google(years):
    out = []
    try:
        txt = get(ICS)
    except Exception as e:
        print("WARN ics", e)
        return out
    txt = re.sub(r"\r?\n[ \t]", "", txt)  # unfold
    for ev in re.findall(r"BEGIN:VEVENT(.*?)END:VEVENT", txt, re.S):
        m = re.search(r"DTSTART(?:;VALUE=DATE)?:(\d{8})", ev)
        t = re.search(r"SUMMARY:(.*)", ev)
        if not m or not t:
            continue
        d = f"{m.group(1)[:4]}-{m.group(1)[4:6]}-{m.group(1)[6:]}"
        if int(d[:4]) not in years:
            continue
        desc = (re.search(r"DESCRIPTION:(.*)", ev) or [None, ""])[1]
        title = t.group(1).strip().replace("\\,", ",").replace("\\;", ";")
        typ = "joint" if re.search(r"cuti bersama", title, re.I) else ("observance" if re.search(r"peringatan|observance", desc, re.I) else "national")
        out.append({"date": d, "title": title, "type": typ, "source": "Google Calendar"})
    return out


def main():
    now = datetime.now(timezone.utc) + timedelta(hours=8)
    years = [now.year, now.year + 1, now.year + 2]
    items = nager(years) + google(years)
    if not items:
        print("Tidak ada data baru; file lama dipertahankan.")
        return 0
    seen, events = set(), []
    for it in sorted(items, key=lambda x: (x["date"], x["source"] != "Google Calendar")):
        key = (it["date"], re.sub(r"[^a-z]", "", it["title"].lower())[:14])
        if key in seen:
            continue
        seen.add(key)
        events.append(it)
    doc = {"generated": now.strftime("%Y-%m-%d %H:%M WITA"), "years": years, "events": events}
    with open(OUT, "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, indent=0)
    print(f"Tersimpan {OUT}: {len(events)} hari besar untuk {years}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
