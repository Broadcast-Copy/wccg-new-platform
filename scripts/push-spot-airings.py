#!/usr/bin/env python3
"""Send the station's finished days of aired spots to the advertiser portal.

Reads the SpotPlay file AirSuite writes from the on-air record (one line per
spot that really aired) and calls station_push_spot_airings (migration 122).
A day is replaced as a whole, so running twice is safe. Only cart numbers and
times are sent: no client names.

  python push-spot-airings.py                    show what would be sent
  python push-spot-airings.py --send             send the last 7 finished days
  python push-spot-airings.py --days 35 --send   catch up after an outage

AIRSUITE_STATION_KEY holds the station's key (the one the engine's heartbeat
uses). It is never printed.
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import urllib.error
import urllib.request

LIBRARY = "http://localhost:8107"
SUPABASE = "https://irjiqbmoohklagdegezz.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_w9EytFGBM7mEvefmGhsZ9w_bXbmNjQ4"  # public client key
LINE = re.compile(r"^(\d\d)-(\d\d)-(\d{4}) (\d\d:\d\d:\d\d)\s+(\d+) -.* - Played (\d+):(\d\d) \[\d{8}\]\s*$")


def parse(text, day):
    """Rows for one day. A line that does not parse is an error, not a skip."""
    rows = {}
    for n, line in enumerate(text.splitlines(), 1):
        if not line.strip():
            continue
        m = LINE.match(line)
        if not m:
            raise ValueError(f"line {n} is not a SpotPlay line")
        month, date, year, at, cart, mins, secs = m.groups()
        if f"{year}-{month}-{date}" != day:
            raise ValueError(f"line {n} belongs to another day")
        cart = int(cart)
        if 1 <= cart <= 1999:
            rows[(at, cart)] = {"aired_at": at, "cart": cart, "seconds": int(mins) * 60 + int(secs)}
    return list(rows.values())


def read_day(day):
    """The day's rows, or None when the on-air record is not there or not closed."""
    try:
        with urllib.request.urlopen(f"{LIBRARY}/api/reports/spotplay-file?date={day}", timeout=60) as r:
            if r.headers.get("X-SpotPlay-Closed") != "true":
                return None
            # An empty file is a missing record, not a day without spots.
            return parse(r.read().decode("cp1252"), day) or None
    except urllib.error.HTTPError as e:
        if e.code in (400, 404):  # before the cutover, or no on-air record
            return None
        raise


def push(day, rows, station, key):
    body = json.dumps({"p_station": station, "p_key": key, "p_date": day, "p_rows": rows}).encode()
    req = urllib.request.Request(
        f"{SUPABASE}/rest/v1/rpc/station_push_spot_airings", data=body, method="POST",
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
            rows = read_day(day)
            if rows is None:
                print(f"{day}: no finished on-air record, left alone")
            elif a.send:
                print(f"{day}: sent {push(day, rows, a.station, key)} airings")
            else:
                print(f"{day}: {len(rows)} airings ready (not sent)")
        except (OSError, ValueError) as e:
            failed = True
            print(f"{day}: FAILED, {e}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
