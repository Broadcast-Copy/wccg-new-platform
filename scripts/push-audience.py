#!/usr/bin/env python3
"""Send audience totals to the staff "Audience growth" page (migration 124).

  python push-audience.py FILE...          show what would be sent
  python push-audience.py --send FILE...   send it

A FILE is either
  .json  {"columns": ["channel","metric","day","value"], "rows": [...]}
         (social numbers; a "grain" column of day/month is allowed)
  .csv   stream,date,sessions,unique_listeners,listening_hours,peak_concurrent
         (daily stream totals; empty cells are skipped, not sent as 0)
         A "month" column (2026-09) in place of "date" makes a row monthly,
         and "avg_listeners_per_play" is the average number of people on at a
         time. A file with no "stream" column is the main 104.5 stream.

Sending a day again replaces it, so running twice is safe. Totals only: no
listener, address or account. AIRSUITE_STATION_KEY holds the station's key; it
is never printed.
"""
import argparse
import csv
import json
import os
import re
import sys
import urllib.request

SUPABASE = "https://irjiqbmoohklagdegezz.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_w9EytFGBM7mEvefmGhsZ9w_bXbmNjQ4"  # public client key
CSV_METRICS = {"sessions": "sessions", "unique_listeners": "listeners",
               "listening_hours": "hours", "peak_concurrent": "peak",
               "avg_listeners_per_play": "average"}
STREAMS = {"stream_wccg", "stream_hot", "stream_vibe", "stream_soul", "stream_yard", "stream_mixsquad"}
SHORT = {"hot": "stream_hot", "vibe": "stream_vibe", "soul": "stream_soul", "yard": "stream_yard",
         "mixxsquadd": "stream_mixsquad"}


def read(path):
    if path.endswith(".json"):
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return [dict(zip(data["columns"], r)) for r in data["rows"]]
    rows = []
    with open(path, encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            stream = r.get("stream", "stream_wccg")
            stream = SHORT.get(stream, stream)
            if stream not in STREAMS:
                raise ValueError(f"unknown stream {stream!r}")
            grain = "month" if r.get("month") else "day"
            day = f"{r['month']}-01" if grain == "month" else r["date"]
            if not re.fullmatch(r"\d{4}-\d\d-\d\d", day):
                raise ValueError(f"bad date {day!r}")
            for column, metric in CSV_METRICS.items():
                if (r.get(column) or "").strip():
                    rows.append({"channel": stream, "metric": metric, "grain": grain,
                                 "day": day, "value": float(r[column])})
    return rows


def push(rows, station, key):
    body = json.dumps({"p_station": station, "p_key": key, "p_rows": rows}).encode()
    req = urllib.request.Request(
        f"{SUPABASE}/rest/v1/rpc/station_push_audience", data=body, method="POST",
        headers={"Content-Type": "application/json", "apikey": PUBLISHABLE_KEY})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.load(r)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+")
    ap.add_argument("--station", default="station_wccg")
    ap.add_argument("--send", action="store_true")
    args = ap.parse_args()
    rows = [r for f in args.files for r in read(f)]
    seen = {}
    for r in rows:
        n, first, last = seen.get((r["channel"], r["metric"]), (0, r["day"], r["day"]))
        seen[(r["channel"], r["metric"])] = (n + 1, min(first, r["day"]), max(last, r["day"]))
    for (channel, metric), (n, first, last) in sorted(seen.items()):
        print(f"{channel:16} {metric:10} {n:5} rows  {first} to {last}")
    if not args.send:
        print("Nothing sent. Add --send to send it.")
        return
    key = os.environ.get("AIRSUITE_STATION_KEY", "").strip()
    if not key:
        sys.exit("AIRSUITE_STATION_KEY is not set")
    sent = sum(push(rows[i:i + 5000], args.station, key) for i in range(0, len(rows), 5000))
    print(f"sent {sent} rows")


if __name__ == "__main__":
    main()
