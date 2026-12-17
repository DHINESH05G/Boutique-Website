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

# Fresh container: initialise the MySQL data directory if the image does not have one.
if [ ! -d "$MYSQL_DATADIR/mysql" ]; then
  echo "→ Initializing MySQL data directory..."
  mkdir -p "$MYSQL_DATADIR"
  chown -R mysql:mysql "$MYSQL_DATADIR"
  mysqld --initialize-insecure --user=mysql --datadir="$MYSQL_DATADIR"
fi

# Stream the MySQL error log to stdout so startup problems are visible in the
# platform log stream even if mysqld is killed before it can flush its log.
( tail -n 0 -F "$MYSQL_ERROR_LOG" 2>/dev/null | sed -u 's/^/[mysql] /' ) &

echo "→ Starting MySQL 8..."
mysqld --user=mysql --datadir="$MYSQL_DATADIR" --socket="$MYSQL_SOCKET" \
  --pid-file="$MYSQL_PID_FILE" --log-error-verbosity=3 &
MYSQL_PID=$!

mysql_root() {
  mysql --protocol=socket --socket="$MYSQL_SOCKET" -uroot "$@"
}

ready=0
for _ in $(seq 1 90); do
  if mysqladmin --protocol=socket --socket="$MYSQL_SOCKET" -uroot ping --silent >/dev/null 2>&1; then
    ready=1
    break
  fi
  if ! kill -0 "$MYSQL_PID" 2>/dev/null; then
    rc=0
    wait "$MYSQL_PID" || rc=$?
    if [ "$rc" -gt 128 ]; then
      echo "MySQL exited during startup: status ${rc} (killed by signal $((rc - 128)): $(kill -l "$((rc - 128))" 2>/dev/null || echo unknown))" >&2
    else
      echo "MySQL exited during startup with status ${rc}" >&2
    fi
    echo "Last lines of ${MYSQL_ERROR_LOG}:" >&2
    tail -n 80 "$MYSQL_ERROR_LOG" >&2 2>/dev/null || true
    exit 1
  fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  echo "MySQL did not become ready within 90s. Last lines of ${MYSQL_ERROR_LOG}:" >&2
  tail -n 80 "$MYSQL_ERROR_LOG" >&2 2>/dev/null || true
  kill "$MYSQL_PID" 2>/dev/null || true
  exit 1
fi
echo "✓ MySQL is ready"

echo "→ Preparing database '${DB_NAME}' and user '${DB_USER}'..."
mysql_root <<SQL
CREATE DATABASE IF NOT EXISTS ${DB_NAME} CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASSWORD}';
ALTER USER '${DB_USER}'@'%' IDENTIFIED BY '${DB_PASSWORD}';
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD}';
ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASSWORD}';
GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO '${DB_USER}'@'%';
GRANT ALL PRIVILEGES ON ${DB_NAME}.* TO '${DB_USER}'@'localhost';
FLUSH PRIVILEGES;
SQL

table_count="$(mysql_root -N -B -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '${DB_NAME}';")"
if [ "${table_count:-0}" -eq 0 ]; then
  echo "→ Importing schema..."
  sed "s/boutique_db/${DB_NAME}/g" /app/database/schema.sql | mysql_root
fi

product_count="$(mysql_root -N -B "${DB_NAME}" -e "SELECT COUNT(*) FROM products;")"
if [ "${product_count:-0}" -eq 0 ]; then
  echo "→ Seeding demo data (categories, products, logins, orders, coupons, reviews)..."
  (cd /app/backend && node src/scripts/seed.js)
fi

echo "→ Starting LAURAA server on port ${PORT}"
cd /app/backend
exec node src/server.js
