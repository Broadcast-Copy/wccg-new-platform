# Agency orders: what the station side has to do

The website takes orders and shows schedules. It never writes a log. A job at the
station fetches the work, books it, and reports back. Rules live in
`supabase/migrations/126_agency_portal.sql`; tests in `supabase/tests/agency_portal.test.mjs`.

All three calls are Supabase RPCs with the station's id and key (`p_station`, `p_key`),
the same key the advertiser portal's airplay feed uses.

| Call | When | What it does |
| --- | --- | --- |
| `station_push_avails(p_rows)` | A few times a day | Sends open spots by hour: `[{date, hour, open_spots}]`. Counts older than 26 hours are ignored, and orders then wait for a person. |
| `station_agency_work()` | Every few minutes | Returns accepted orders with spots to `book` and spots to `remove`. A spot appears only once its commercial has a cart number. |
| `station_agency_report(p_rows)` | After each write | Reports `[{id, state, time, cart}]`. `state` is `booked`, `no_room` or `cancelled`. Safe to send twice. |

What aired comes from the existing airplay feed, matched by cart, day and time.

## Rules for the job

1. Book inside `from_hour` to `to_hour`, spread out, at most two spots an hour for one order.
2. Keep the website's spot `id` next to every line written. Before booking, check it: a retry must never book a spot twice.
3. Report `booked` only after reading the saved log back.
4. No room in the window means `no_room`. Do not place it elsewhere. A booked spot that lost its place and cannot go back in is also reported as `no_room`, up to the end of its air date.
5. Leave a spot alone while its week has no log yet. The agency sees it as not booked yet.
6. When a spot moves later, report it again as `booked` with the new time.
7. If traffic sends a week again and the lines are gone, put them back from the job's own record.
8. Remove only lines the job itself wrote.
9. Make no changes close to the nightly log build. The website stops handing out next-day spots at 7:30 PM Eastern.
10. Start in report-only mode on copies of the logs, and compare with a person's work before turning writing on.
