#!/usr/bin/env bash
# Starts MySQL 8 inside the same container as the Express app, prepares the
# database (schema + demo seed on the first boot of a fresh container), then
# starts the API server (which also serves the built React storefront).
#
# Render free web services have an ephemeral filesystem and spin down after
# 15 idle minutes, so the embedded database is re-created and re-seeded from
# the demo data on every fresh start. For persistent data, point DB_HOST /
# DB_USER / DB_PASSWORD / DB_NAME at an external MySQL and skip the embedded one.
set -euo pipefail

export DB_HOST="${DB_HOST:-127.0.0.1}"
export DB_PORT="${DB_PORT:-3306}"
export DB_NAME="${DB_NAME:-boutique_db}"
export DB_USER="${DB_USER:-boutique}"
export DB_PASSWORD="${DB_PASSWORD:-boutique_demo_password}"
export JWT_SECRET="${JWT_SECRET:-$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')}"
export PORT="${PORT:-10000}"

if ! [[ "$DB_NAME" =~ ^[A-Za-z0-9_]+$ ]] || ! [[ "$DB_USER" =~ ^[A-Za-z0-9_]+$ ]]; then
  echo "DB_NAME and DB_USER may only contain letters, digits and underscores." >&2
  exit 1
fi
if [[ "$DB_PASSWORD" == *"'"* || "$DB_PASSWORD" == *'\'* ]]; then
  echo "DB_PASSWORD must not contain quotes or backslashes." >&2
  exit 1
fi

MYSQL_DATADIR=/var/lib/mysql
MYSQL_SOCKET=/var/run/mysqld/mysqld.sock
MYSQL_PID_FILE=/var/run/mysqld/mysqld.pid
MYSQL_ERROR_LOG=/var/log/mysql/error.log

mkdir -p /var/run/mysqld /var/log/mysql
chown -R mysql:mysql /var/run/mysqld /var/log/mysql
touch "$MYSQL_ERROR_LOG"
chown mysql:mysql "$MYSQL_ERROR_LOG"

# Stream the MySQL error log to stdout so startup problems are visible in the
# platform log stream even if mysqld is killed before it can flush its log.
( tail -n 0 -F "$MYSQL_ERROR_LOG" 2>/dev/null | sed -u 's/^/[mysql] /' ) &

# First boot on this filesystem: initialise a clean MySQL data directory with
# an empty-password root account (Ubuntu's packaged datadir uses auth_socket,
# which cannot be used over TCP by the Node prep script).
if [ ! -f "$MYSQL_DATADIR/.lauraa-initialized" ]; then
  echo "→ Initializing MySQL data directory..."
  rm -rf "$MYSQL_DATADIR"
  mkdir -p "$MYSQL_DATADIR"
  chown -R mysql:mysql "$MYSQL_DATADIR"
  if ! mysqld --initialize-insecure --user=mysql --datadir="$MYSQL_DATADIR"; then
    echo "MySQL data directory initialization failed. Last lines of ${MYSQL_ERROR_LOG}:" >&2
    tail -n 80 "$MYSQL_ERROR_LOG" >&2 2>/dev/null || true
    exit 1
  fi
  touch "$MYSQL_DATADIR/.lauraa-initialized"
  chown mysql:mysql "$MYSQL_DATADIR/.lauraa-initialized"
fi

echo "→ Starting MySQL 8..."
mysqld --user=mysql --datadir="$MYSQL_DATADIR" --socket="$MYSQL_SOCKET" --pid-file="$MYSQL_PID_FILE" &
MYSQL_PID=$!

report_failure_and_exit() {
  rc=0
  if ! kill -0 "$MYSQL_PID" 2>/dev/null; then
    wait "$MYSQL_PID" || rc=$?
    if [ "$rc" -gt 128 ]; then
      echo "MySQL exited during startup: status ${rc} (killed by signal $((rc - 128)))" >&2
    else
      echo "MySQL exited during startup with status ${rc}" >&2
    fi
  fi
  echo "Last lines of ${MYSQL_ERROR_LOG}:" >&2
  tail -n 80 "$MYSQL_ERROR_LOG" >&2 2>/dev/null || true
  exit 1
}

echo "→ Waiting for MySQL and preparing database '${DB_NAME}'..."
rm -f /tmp/seed-required
if ! (cd /app/backend && node prepare-db.mjs); then
  report_failure_and_exit
fi

if [ -f /tmp/seed-required ]; then
  echo "→ Seeding demo data (categories, products, logins, orders, coupons, reviews)..."
  if ! (cd /app/backend && node src/scripts/seed.js); then
    report_failure_and_exit
  fi
fi

echo "→ Starting LAURAA server on port ${PORT}"
cd /app/backend
exec node src/server.js
