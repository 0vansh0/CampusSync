#!/bin/sh
set -eu

case "${QA_DB_USER:-}" in ''|*[!a-zA-Z0-9_]*) echo 'Invalid QA database role name.' >&2; exit 1 ;; esac
case "${QA_DATABASE_NAME:-}" in ''|*[!a-zA-Z0-9_]*) echo 'Invalid QA database name.' >&2; exit 1 ;; esac
case "${QA_DB_PASSWORD:-}" in ''|*[!a-f0-9]*) echo 'Invalid QA database password format.' >&2; exit 1 ;; esac

psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  --command "CREATE ROLE \"$QA_DB_USER\" LOGIN PASSWORD '$QA_DB_PASSWORD'"
psql --set ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
  --command "CREATE DATABASE \"$QA_DATABASE_NAME\" OWNER \"$QA_DB_USER\""
