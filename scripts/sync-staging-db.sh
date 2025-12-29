#!/bin/bash
set -e

echo "========================================"
echo "  Lojiq AI - Sync Staging Database"
echo "========================================"
echo ""
echo "This script syncs the staging database from production."
echo "WARNING: This will OVERWRITE all staging data!"
echo ""

read -p "Continue? (yes/no): " confirm
if [ "$confirm" != "yes" ]; then
  echo "Cancelled."
  exit 0
fi

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DUMP_FILE="/tmp/lojiq_prod_${TIMESTAMP}.sql"

PROD_DB_HOST="${PROD_DB_HOST:-db.YOUR_PROD_PROJECT_REF.supabase.co}"
PROD_DB_USER="${PROD_DB_USER:-postgres}"
PROD_DB_NAME="${PROD_DB_NAME:-postgres}"

STAGING_DB_HOST="${STAGING_DB_HOST:-db.YOUR_STAGING_PROJECT_REF.supabase.co}"
STAGING_DB_USER="${STAGING_DB_USER:-postgres}"
STAGING_DB_NAME="${STAGING_DB_NAME:-postgres}"

echo "[1/5] Exporting production database..."
echo "Host: ${PROD_DB_HOST}"
PGPASSWORD="${PROD_DB_PASSWORD}" pg_dump \
  -h "${PROD_DB_HOST}" \
  -U "${PROD_DB_USER}" \
  -d "${PROD_DB_NAME}" \
  --no-owner \
  --no-acl \
  --exclude-table-data='auth.*' \
  --exclude-table-data='storage.*' \
  -f "${DUMP_FILE}"

echo "[2/5] Sanitizing sensitive data..."
sed -i 's/@[a-zA-Z0-9.-]*\.[a-zA-Z]*/@example.com/g' "${DUMP_FILE}"

echo "[3/5] Creating staging backup..."
STAGING_BACKUP="/tmp/lojiq_staging_backup_${TIMESTAMP}.sql"
PGPASSWORD="${STAGING_DB_PASSWORD}" pg_dump \
  -h "${STAGING_DB_HOST}" \
  -U "${STAGING_DB_USER}" \
  -d "${STAGING_DB_NAME}" \
  --no-owner \
  --no-acl \
  -f "${STAGING_BACKUP}" || true

echo "[4/5] Importing to staging database..."
PGPASSWORD="${STAGING_DB_PASSWORD}" psql \
  -h "${STAGING_DB_HOST}" \
  -U "${STAGING_DB_USER}" \
  -d "${STAGING_DB_NAME}" \
  -c "DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;" || true

PGPASSWORD="${STAGING_DB_PASSWORD}" psql \
  -h "${STAGING_DB_HOST}" \
  -U "${STAGING_DB_USER}" \
  -d "${STAGING_DB_NAME}" \
  -f "${DUMP_FILE}"

echo "[5/5] Cleaning up..."
rm -f "${DUMP_FILE}"
echo "Staging backup preserved at: ${STAGING_BACKUP}"

echo ""
echo "========================================"
echo "  Database Sync Complete!"
echo "========================================"
echo ""
echo "Notes:"
echo "- Email addresses have been sanitized to @example.com"
echo "- Auth tables were excluded (users need to re-register on staging)"
echo "- Storage tables were excluded"
echo ""
