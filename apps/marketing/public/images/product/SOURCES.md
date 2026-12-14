# Product images: sources and why they are safe to publish

Each image ships as a full-size WebP (<= 1600 px wide) and an `-800.webp`.
Source roots: `QA` = `C:\Users\wccg1\dev\wccg-airsuite\docs\qa\`,
`RENDERS` = `C:\Users\wccg1\dev\bc-product-animations\public\renders\`.
(wccg-airsuite was only read, never modified.)

| Image | Source PNG | Why safe / notes |
|---|---|---|
| readiness-ready | QA/format-readiness-v2-2026-11-02/everything-ready-overview-light-1920x1080.png | No credentials, no hosts. Bottom status bar (localhost address) painted over with the ground colour. |
| clocks-hour-sheet | QA/clocks-hour-sheet-2026-10-04/56pos-1920x1040-light.png | Status bar painted over. Contains demo call letters and catalog fixture text: owner to confirm. |
| clocks-week-paint | QA/clocks-week-panel-2026-10-04/week-paint-1920x1040-light.png | Status bar painted over. |
| promotions-calendar | QA/promotions-2026-09-25/production-promotions-calendar-light.png | Localhost status line and a 404 line painted over. Public holiday/promo names only. |
| imaging-calendar | QA/imaging-2026-09-25/production-imaging-calendar-light.png | Status bar painted over. Intro text mentions the retired DJB system: owner to confirm. |
| traffic-orders, traffic-avails | RENDERS/tr-orders.png, tr-avails.png | Already sanitized renders; fixture advertisers only. |
| holds-guide | RENDERS/gd-holds.png | Sanitized render. |
| deck-strip | QA/deck-strip-1340x900.png | Status bar painted over. Fixture track names; engine jargon visible. |
| manager-home | QA/manager-auto-update-2026-10-22/dashboard-auto-on-light.png | Shows WCCG station card only (no logos of other companies). |
| vt-editor | RENDERS/vt-fulllog.png | Sanitized render, fixture songs. |

The six images in `public/images/developers/` were already published and are reused.

## Rejected (not used)
Anything with FIXTURE strings or IPs (onair-live, running-log, liners), hostnames/IPs (manager-streams,
streams-ui, studio-control-live), local paths or personal names (talkset builder, log-editor 09-23),
fake test artists (library-rotation/ribbon/right-panel, pd-insights song-spins), emails (imaging-tracker,
music djplaylists), real recording-artist names (reports-pkg), blocked-state screens as hero, and the
Remotion stills (stylized, not real captures, and carry third-party names).
