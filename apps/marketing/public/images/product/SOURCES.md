# Product images: sources and why they are safe to publish

Every image on the site is a CROP of one feature region at native resolution (so its text reads at its real
size), exported by script from the source PNG. Where a whole-window capture is clean it is kept as
`<name>-full.webp` behind a click ("Open the full window"). Crops are at most 1200 px wide; an `-800.webp` exists
for crops wider than 800 px.

`QA` = `C:\Users\wccg1\dev\wccg-airsuite\docs\qa\`  `RENDERS` = `C:\Users\wccg1\dev\bc-product-animations\public\renders\`
(wccg-airsuite and bc-product-animations were only read). Crop rectangles are [x, y, w, h] in source pixels.

| Image | Source | Crop | Full window? | Notes |
|---|---|---|---|---|
| readiness-ready | QA/format-readiness-v2-2026-11-02/everything-ready-overview-light-1920x1080.png | 224,62,956,228 | yes (status bar painted over) | READY banner and week strip. |
| readiness-checked | same | 380,600,630,230 | same full | "What was checked" list. |
| clocks-hour-sheet | QA/clocks-hour-sheet-2026-10-04/56pos-1920x1040-light.png | 1145,183,705,392 | no | Right column, positions 29-45, chosen to exclude the "DJB DEMO MUSIC" rows, the DJB notes field and the DJB side panel. Shows demo call letters (WXOPEN, WXTAG): owner to confirm. |
| clocks-week-paint | QA/clocks-week-panel-2026-10-04/week-paint-1920x1040-light.png | 225,190,297,610 | no | Paint grid only; header with "(DJB)" excluded. |
| promotions-calendar | QA/promotions-2026-09-25/production-promotions-calendar-light.png | 235,425,945,520 | yes (localhost status line painted over) | February 2027 grid, Sunday to Thursday. |
| imaging-calendar | QA/imaging-2026-09-25/production-imaging-calendar-light.png | 15,155,985,395 | no | Occasion table only; intro text and "DJB plan" button excluded. |
| traffic-orders, traffic-avails, traffic-staged-week | RENDERS/tr-orders.png, tr-avails.png, tr-stage.png | 225,285,1095,415 / 415 / 525 | yes | Already sanitized renders (blurred names); fixture advertisers. |
| holds-guide | RENDERS/gd-holds.png | 225,190,985,325 | yes | Release form. |
| deck-strip | QA/deck-strip-1340x900.png | 225,265,1015,335 | yes (status bar painted over) | Fixture track names. |
| manager-home | QA/manager-auto-update-2026-10-22/dashboard-auto-on-light.png | 15,60,1250,190 | no | Station card + update bar; the Plant block (mentions DJB) excluded. |
| manager-updates | earlier-published `public/images/developers/manager-updates.webp` | 55,145,995,330 | no | Panel cut out of its background; source PNG not available. |
| vt-editor | RENDERS/vt-fulllog.png | 15,765,1440,245 | yes | Waveforms only. |
| log-validation-gate | RENDERS/tl-published.png | 225,110,1097,300 | yes | Sanitized render. |
| log-change-record | RENDERS/le-changes.png | 395,295,1190,290 | yes | Sanitized; fixture songs. |
| ai-drafts-advisory | RENDERS/img-drafts.png | 15,360,820,485 | yes | Sanitized render. |
| guide-panel | RENDERS/gd-log.png | 1223,75,360,600 | yes | Sanitized render. |

Full windows are offered only for sanitized renders and for QA captures with the status bar painted over; no full
window is offered where the whole screen carries DJB text (hour sheet, week paint, imaging, manager).

## Rejected (not used, unchanged from the first pass)
Anything with FIXTURE strings or IPs (onair-live, running-log, liners), hostnames/IPs (manager-streams, streams-ui,
studio-control-live), local paths or personal names (talkset builder, log-editor 09-23), fake test artists
(library-rotation/ribbon/right-panel, pd-insights song-spins), emails (imaging-tracker, music djplaylists), real
recording-artist names (reports-pkg), blocked-state screens as hero, and the Remotion stills.
