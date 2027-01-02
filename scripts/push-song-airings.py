#!/usr/bin/env python3
"""Send the songs that aired on each finished day, for the artist pages.

Reads the Library's as-run report (one row per thing that really aired) and calls
station_push_song_airings (migration 131). A day is replaced as a whole, so
running twice is safe. Spots, sweepers, shows, games and DJ mixes are left out.

  python push-song-airings.py                     show what would be sent
  python push-song-airings.py --send              send the last 7 finished days
  python push-song-airings.py --days 140 --send   first run: everything on record

AIRSUITE_STATION_KEY holds the station's key (the one the engine's heartbeat
uses). It is never printed.
"""
import argparse
import csv
import datetime as dt
import io
import json
import os
import sys
import urllib.error
import urllib.request

LIBRARY = "http://localhost:8107"
SUPABASE = "https://irjiqbmoohklagdegezz.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_w9EytFGBM7mEvefmGhsZ9w_bXbmNjQ4"  # public client key
# Spots live under 2000 too, so the type decides; above 49999 are parts of shows.
MUSIC_CARTS = range(1000, 50000)
CLOSED = {"complete": False, "gaps-named": True}  # day_status: does the record have holes?


def parse(text, day):
    """(rows, has_gaps) for one day, or None when the day is open or has no record."""
    rows, status = {}, None
    for n, r in enumerate(csv.DictReader(io.StringIO(text)), 2):
        status = r["day_status"]
        if status not in CLOSED:
            return None
        if r["date"] != day:
            raise ValueError(f"line {n} belongs to another day")
        if r["type"] != "MUSIC" or r["on_air"] != "YES" or not r["cart"].isdigit():
            continue
        cart = int(r["cart"])
        if cart not in MUSIC_CARTS:
            continue
        seconds = min(3600, int(float(r["length_sec"]))) if r["length_sec"] else None
        rows[(r["time"], cart)] = {"aired_at": r["time"], "cart": cart, "artist": r["artist_or_advertiser"],
                                   "title": r["title"], "seconds": seconds}
    return (list(rows.values()), CLOSED[status]) if rows else None


def read_day(day):
    try:
        with urllib.request.urlopen(f"{LIBRARY}/api/reports/export.csv?kind=onair-asrun&date={day}", timeout=60) as r:
            return parse(r.read().decode("utf-8-sig"), day)
    except urllib.error.HTTPError as e:
        if e.code in (400, 404):
            return None
        raise


def push(day, rows, gaps, station, key):
    body = json.dumps({"p_station": station, "p_key": key, "p_date": day, "p_rows": rows, "p_gaps": gaps}).encode()
    req = urllib.request.Request(
        f"{SUPABASE}/rest/v1/rpc/station_push_song_airings", data=body, method="POST",
        headers={"Content-Type": "application/json", "apikey": PUBLISHABLE_KEY})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--days", type=int, default=7)
    ap.add_argument("--station", default="station_wccg")
    ap.add_argument("--send", action="store_true")
    a = ap.parse_args()
    key = os.environ.get("AIRSUITE_STATION_KEY", "")
    if a.send and not key:
        sys.exit("AIRSUITE_STATION_KEY is not set")
    failed = False
    for back in range(a.days, 0, -1):
        day = (dt.date.today() - dt.timedelta(days=back)).isoformat()
        try:
            found = read_day(day)
            if found is None:
                print(f"{day}: no finished on-air record, left alone")
                continue
            rows, gaps = found
            note = ", record has gaps" if gaps else ""
            if a.send:
                print(f"{day}: sent {push(day, rows, gaps, a.station, key)} songs{note}")
            else:
                print(f"{day}: {len(rows)} songs ready (not sent){note}")
        except (OSError, ValueError, KeyError) as e:
            failed = True
            print(f"{day}: FAILED, {e!r}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
