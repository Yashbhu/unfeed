#!/bin/sh
# Opt-in Compose worker. No catch-up bursts, no retries of a failed POST.
set -eu
while true; do
  if [ -n "${MINDCASE_API_KEY:-}" ] && [ -n "${UNFEED_TOPICS:-}" ] && [ "${UNFEED_DAILY_MICROS:-0}" -gt 0 ]; then
    npm run refresh -- --scheduled || echo 'Check the sync ledger before the next slot.' >&2
  else
    echo 'Sync paused. Missing worker credentials, approved topics or positive budget.'
  fi
  sleep 21600 &
  sleeper=$!
  trap 'kill "$sleeper" 2>/dev/null || true; exit 0' INT TERM
  wait "$sleeper"
done
