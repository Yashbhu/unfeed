#!/bin/sh
# Opt in via the sync profile. Compose restarts a lost PostgreSQL listener.
set -eu
exec npm run refresh -- --watch
