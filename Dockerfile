# syntax=docker/dockerfile:1

# ------------------------------------------------------------
# Stage 1 — build the React storefront (Vite)
# ------------------------------------------------------------
FROM node:22-bookworm-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ------------------------------------------------------------
# Stage 2 — runtime: Node 22 + Express API + MySQL 8 + built SPA
#
# Designed for a free Render web service (512 MB RAM, ephemeral disk).
# The database lives inside the container: it is initialised, seeded and
# served from the same origin as the API and storefront.
# ------------------------------------------------------------
FROM ubuntu:24.04

ENV DEBIAN_FRONTEND=noninteractive

# MySQL 8 (Ubuntu 24.04 ships 8.0) + Node.js 22 (NodeSource)
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg mysql-server \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - \
 && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*

# MySQL settings tuned to fit Render's free instance (512 MB RAM / 0.1 CPU)
COPY docker/mysql-render.cnf /etc/mysql/mysql.conf.d/zz-render.cnf

WORKDIR /app

# Backend dependencies first (better layer caching)
COPY backend/package.json backend/package-lock.json ./backend/
RUN cd backend && npm ci --omit=dev

# Application code, database schema, built frontend, entrypoint
COPY backend/ ./backend/
COPY database/ ./database/
COPY --from=frontend-build /app/frontend/dist ./frontend/dist
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
COPY docker/prepare-db.mjs ./backend/prepare-db.mjs
RUN chmod +x /usr/local/bin/entrypoint.sh \
 && mkdir -p /app/backend/uploads/products /app/backend/uploads/categories /var/run/mysqld /var/log/mysql \
 && chown -R mysql:mysql /var/run/mysqld /var/log/mysql /var/lib/mysql

ENV NODE_ENV=production
ENV PORT=10000
EXPOSE 10000

CMD ["/usr/local/bin/entrypoint.sh"]
