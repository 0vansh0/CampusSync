#!/usr/bin/env bash
set -euo pipefail

: "${EXPECTED_DB_NAME:?Set the exact run-owned staging database name}"
: "${PGHOST:?Set the private staging PostgreSQL host}"
: "${PGUSER:?Set the restricted read-only verification role}"
: "${PGPASSFILE:?Set an absolute private PGPASSFILE path}"
: "${PHASE_ID:?Set a synthetic staging phase ID}"
case "$PGHOST" in localhost|127.0.0.1|::1) ;; *) echo "The post-test DB assertion accepts loopback PostgreSQL only." >&2; exit 2 ;; esac

case "$EXPECTED_DB_NAME" in
  campussync|campussync_qa|campussync_staging) echo "Refusing protected or non-run-specific database name." >&2; exit 2 ;;
  campussync_staging_*) ;;
  *) echo "Expected a unique campussync_staging_<run-id> database." >&2; exit 2 ;;
esac
if [[ -n "${PGPASSWORD:-}" ]]; then echo "Use PGPASSFILE; PGPASSWORD is forbidden." >&2; exit 2; fi
if [[ ! "$PGPASSFILE" = /* || ! -f "$PGPASSFILE" ]]; then echo "PGPASSFILE must be an existing absolute file." >&2; exit 2; fi

export PGDATABASE="$EXPECTED_DB_NAME"
export PGOPTIONS='-c default_transaction_read_only=on'
actual_database="$(psql --no-psqlrc --tuples-only --no-align --command 'SELECT current_database()')"
if [[ "$actual_database" != "$EXPECTED_DB_NAME" ]]; then echo "Database identity mismatch; refusing load test." >&2; exit 2; fi

set +e
k6 run infra/k6/booking-window-spike.js
k6_status=$?
set -e

# Recheck identity and authoritative PostgreSQL state after the HTTP workload.
actual_database="$(psql --no-psqlrc --tuples-only --no-align --command 'SELECT current_database()')"
if [[ "$actual_database" != "$EXPECTED_DB_NAME" ]]; then echo "Database identity changed; refusing integrity assertion." >&2; exit 2; fi
duplicates="$(psql --no-psqlrc --tuples-only --no-align --set ON_ERROR_STOP=1 --file infra/k6/assert-no-overlapping-bed-claims.sql)"
if [[ "$duplicates" != "0" ]]; then echo "Integrity assertion failed: overlapping active bed claims=$duplicates" >&2; exit 1; fi
printf 'Post-test integrity assertion passed: zero overlapping active bed claims in %s.\n' "$EXPECTED_DB_NAME"
if [[ "$k6_status" -ne 0 ]]; then exit "$k6_status"; fi
