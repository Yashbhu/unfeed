#!/bin/sh
# Use an isolated schema per test file. No provider credentials are required.
set -eu
export UNFEED_ANALYTICS=on MINDCASE_API_KEY="" UNFEED_DAILY_MICROS=250000
for suite in tests/*.test.ts; do
  schema="unfeed_test_$$_$(date +%s)"
  export PGOPTIONS="-c search_path=$schema"
  node --env-file-if-exists=.env.local -r tsx/cjs -e 'const {db}=require("./lib/db");db.query("create schema "+process.argv[1]).finally(()=>db.end())' "$schema"
  npm run setup -- --samples
  TEST_DB=1 node --env-file-if-exists=.env.local --import tsx --test "$suite"
  node --env-file-if-exists=.env.local -r tsx/cjs -e 'const {db}=require("./lib/db");db.query("drop schema "+process.argv[1]+" cascade").finally(()=>db.end())' "$schema"
done
