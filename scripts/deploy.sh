#!/usr/bin/env bash
set -euo pipefail

echo "=== Hedonist Solutions — Odoo Community Upgrader Deploy ==="

if [ ! -f .env ]; then
  cp .env.example .env
  SECRET="$(openssl rand -hex 32)"
  sed -i.bak "s|replace-this-with-a-random-64-char-secret-before-deploy|${SECRET}|" .env
  sed -i.bak 's|CORS_ORIGINS=.*|CORS_ORIGINS=["https://odoo.hedonistsolutions.in"]|' .env
  sed -i.bak 's|DATABASE_URL=.*|DATABASE_URL=postgresql://odoo:odoo@postgres:5432/postgres|' .env
  rm -f .env.bak
  echo "[OK] Created .env with a fresh random SECRET_KEY and PostgreSQL DATABASE_URL."
fi

echo "Building & starting containers with automatic HTTPS for odoo.hedonistsolutions.in..."
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build

echo "Waiting for health check..."
sleep 5
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
echo ""
echo "Live URL: https://odoo.hedonistsolutions.in"
echo "Health:   https://odoo.hedonistsolutions.in/api/health"
