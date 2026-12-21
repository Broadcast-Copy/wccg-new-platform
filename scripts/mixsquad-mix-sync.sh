#!/bin/bash
# =============================================================================
# MixxSquadd Radio — keep every published DJ mix in the station's AutoDJ library.
#
# WHAT: copies every published DJ mix (dj_drops, status=published, mp3, already
# aired) from the public Supabase `dj-drops` bucket into the MixxSquadd Centova
# account's media folder, so the AutoDJ rotation always holds ALL mixes. New
# weekly drops are picked up on the next run. Nothing is ever deleted.
# Newest mixes first; files are re-encoded to the station bitrate when ffmpeg
# is installed; non-MP3 files are skipped; it stops MIN_FREE_GB above empty.
#
# RUNS ON: the Centova server (67.222.26.128) as root, NOT the Windows PC.
#
# INSTALL:
#   1. Copy to /usr/local/sbin/mixsquad-mix-sync.sh ; chmod 700
#   2. Put the site's PUBLIC Supabase publishable key (the one shipped in the
#      website bundle; it is not a secret) in a root-only file:
#        printf '%s' 'sb_publishable_...' > /usr/local/centovacast/etc/.wccg-supabase-key
#        chmod 600 /usr/local/centovacast/etc/.wccg-supabase-key
#   3. Check MEDIA_DIR below matches the mixsquad1045fm account's media folder.
#   4. Run once by hand, then reindex the account's media in Centova and point
#      its AutoDJ "General Rotation" playlist (shuffle on) at the mixes folder.
#   5. Cron (hourly is plenty):
#        17 * * * * /usr/local/sbin/mixsquad-mix-sync.sh
# =============================================================================
set -u

SUPABASE_URL="${SUPABASE_URL:-https://irjiqbmoohklagdegezz.supabase.co}"
KEYFILE="${KEYFILE:-/usr/local/centovacast/etc/.wccg-supabase-key}"
MEDIA_DIR="${MEDIA_DIR:-/home/centovacast/vhosts/mixsquad1045fm/media/mixes}"
OWNER="${OWNER:-centovacast:centovacast}"
LOG="${LOG:-/var/log/mixsquad-mix-sync.log}"
MIN_FREE_GB="${MIN_FREE_GB:-8}"   # this disk also runs the live stations + site
BITRATE="${BITRATE:-128k}"         # the station's bitrate; re-encode to save space

ts() { date '+%Y-%m-%d %H:%M:%S'; }
log() { echo "$(ts) $*" >> "$LOG"; }

KEY="${SUPABASE_KEY:-}"
[ -z "$KEY" ] && [ -r "$KEYFILE" ] && KEY="$(cat "$KEYFILE")"
[ -n "$KEY" ] || { log "ERROR no Supabase key (set SUPABASE_KEY or $KEYFILE)"; exit 1; }

mkdir -p "$MEDIA_DIR" || exit 1
LIST="$(mktemp)"; trap 'rm -f "$LIST"' EXIT

# Page through published, already-aired drops (newest first, so if the disk
# fills up the newest mixes are the ones in rotation).
now="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
offset=0; page=500
while :; do
  body=$(curl -sS -m 30 -G "$SUPABASE_URL/rest/v1/dj_drops" \
    -H "apikey: $KEY" -H "Authorization: Bearer $KEY" \
    --data-urlencode "select=storage_path" \
    --data-urlencode "status=eq.published" \
    --data-urlencode "format=eq.mp3" \
    --data-urlencode "storage_path=not.is.null" \
    --data-urlencode "or=(airs_at.is.null,airs_at.lte.$now)" \
    --data-urlencode "order=week_of.desc" \
    --data-urlencode "limit=$page" --data-urlencode "offset=$offset") \
    || { log "ERROR listing drops"; exit 1; }
  paths=$(printf '%s' "$body" | grep -o '"storage_path":"[^"]*"' | cut -d'"' -f4)
  [ -n "$paths" ] || break
  printf '%s\n' "$paths" >> "$LIST"
  n=$(printf '%s\n' "$paths" | wc -l)
  [ "$n" -lt "$page" ] && break
  offset=$((offset + page))
done

total=$(wc -l < "$LIST"); added=0; failed=0
[ "$total" -gt 0 ] || { log "WARN 0 mixes listed — nothing to do"; exit 0; }

while IFS= read -r path; do
  # dj-wolf/2026-09-28/DJB_76071.mp3 -> dj-wolf__2026-09-28__DJB_76071.mp3
  name="$(printf '%s' "$path" | sed 's#/#__#g; s#[^A-Za-z0-9._-]#_#g')"
  dest="$MEDIA_DIR/$name"
  case "$name" in *.mp3|*.MP3) ;; *) continue ;; esac   # some "mp3" drops are WAV/AIFF/ZIP
  [ -s "$dest" ] && continue
  free_gb=$(df -P "$MEDIA_DIR" | awk 'NR==2{print int($4/1048576)}')
  if [ "$free_gb" -lt "$MIN_FREE_GB" ]; then log "STOP disk low (${free_gb}GB free)"; break; fi
  url="$SUPABASE_URL/storage/v1/object/public/dj-drops/$(printf '%s' "$path" | sed 's/ /%20/g')"
  if curl -sS -f -m 900 -o "$dest.part" "$url"; then
    # Only real MP3 audio goes into rotation (a mislabelled WAV/ZIP would play as noise).
    if ! file -b "$dest.part" | grep -qiE 'MPEG ADTS|Audio file with ID3'; then
      rm -f "$dest.part"; log "SKIP not mp3 audio: $path"; continue
    fi
    if command -v ffmpeg >/dev/null 2>&1; then
      if ffmpeg -nostdin -loglevel error -y -i "$dest.part" -vn -map_metadata 0 \
           -codec:a libmp3lame -b:a "$BITRATE" -f mp3 "$dest.enc"; then
        mv "$dest.enc" "$dest.part"
      else
        rm -f "$dest.enc"; log "WARN re-encode failed, keeping original: $path"
      fi
    fi
    mv "$dest.part" "$dest" && chown "$OWNER" "$dest" && added=$((added + 1))
  else
    rm -f "$dest.part"; failed=$((failed + 1)); log "FAIL $path"
  fi
done < "$LIST"

[ "$added" -gt 0 ] || [ "$failed" -gt 0 ] && log "synced: $total published, $added new, $failed failed"
exit 0
