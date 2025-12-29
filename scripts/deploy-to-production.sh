#!/bin/bash
set -e

PROD_SERVER="${PROD_SERVER:-production-server}"
PROD_USER="${PROD_USER:-deploy}"
PROD_PATH="${PROD_PATH:-/var/www/lojiq}"
PROD_SSH_KEY="${PROD_SSH_KEY:-$HOME/.ssh/lojiq_production_key}"
KNOWN_HOSTS_FILE="${KNOWN_HOSTS_FILE:-$HOME/.ssh/known_hosts}"

SSH_OPTIONS="-o StrictHostKeyChecking=yes -o BatchMode=yes"
if [ -n "$PROD_SSH_KEY" ] && [ -f "$PROD_SSH_KEY" ]; then
  SSH_OPTIONS="$SSH_OPTIONS -i $PROD_SSH_KEY"
fi

echo "========================================"
echo "  Lojiq AI - Deploy to PRODUCTION"
echo "========================================"
echo ""
echo "  WARNING: This will deploy to PRODUCTION!"
echo ""
echo "Target: ${PROD_USER}@${PROD_SERVER}:${PROD_PATH}"
echo ""

if ! ssh-keygen -F "$PROD_SERVER" -f "$KNOWN_HOSTS_FILE" >/dev/null 2>&1; then
  echo "ERROR: Server '$PROD_SERVER' not found in known_hosts."
  echo ""
  echo "For security, you must first add the server's host key to known_hosts:"
  echo "  ssh-keyscan -H $PROD_SERVER >> ~/.ssh/known_hosts"
  echo ""
  echo "Then verify the fingerprint matches your expected server."
  exit 1
fi

read -p "Are you sure you want to deploy to PRODUCTION? (yes/no): " confirm
if [ "$confirm" != "yes" ]; then
  echo "Deployment cancelled."
  exit 0
fi

echo ""
read -p "Have you tested this on STAGING first? (yes/no): " tested
if [ "$tested" != "yes" ]; then
  echo ""
  echo "Please test on staging first before deploying to production."
  echo "Run: ./scripts/deploy-to-staging.sh"
  echo ""
  exit 1
fi

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_DIR="${PROD_PATH}/backups/${TIMESTAMP}"

echo "[1/8] Creating backup on production server..."
ssh $SSH_OPTIONS "${PROD_USER}@${PROD_SERVER}" << EOF
  mkdir -p ${BACKUP_DIR}
  cp -r ${PROD_PATH}/frontend/dist ${BACKUP_DIR}/frontend_dist 2>/dev/null || true
  cp -r ${PROD_PATH}/backend ${BACKUP_DIR}/backend 2>/dev/null || true
  echo "Backup created at ${BACKUP_DIR}"
EOF

echo "[2/8] Building frontend for production..."
cd front-end
npm ci
NODE_ENV=production npm run build
cd ..

echo "[3/8] Syncing frontend to production..."
rsync -avz --delete \
  -e "ssh $SSH_OPTIONS" \
  --exclude '.git' \
  --exclude 'node_modules' \
  front-end/dist/ \
  "${PROD_USER}@${PROD_SERVER}:${PROD_PATH}/frontend/dist/"

echo "[4/8] Syncing backend to production..."
rsync -avz --delete \
  -e "ssh $SSH_OPTIONS" \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.env' \
  --exclude '.env.local' \
  --exclude 'logs' \
  --exclude '*.log' \
  back-end/ClearVoice-Backend-Server/ \
  "${PROD_USER}@${PROD_SERVER}:${PROD_PATH}/backend/"

echo "[5/8] Installing backend dependencies on production..."
ssh $SSH_OPTIONS "${PROD_USER}@${PROD_SERVER}" << 'EOF'
  cd /var/www/lojiq/backend
  npm ci --production
EOF

echo "[6/8] Restarting production services..."
ssh $SSH_OPTIONS "${PROD_USER}@${PROD_SERVER}" << 'EOF'
  cd /var/www/lojiq
  pm2 restart lojiq-production || pm2 start backend/index.js --name lojiq-production
  pm2 save
EOF

echo "[7/8] Running health check..."
sleep 5
HEALTH_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "https://api.lojiq.ai/api/v1/health" || echo "000")

if [ "$HEALTH_RESPONSE" == "200" ]; then
  echo ""
  echo "[8/8] Cleaning up old backups (keeping last 5)..."
  ssh $SSH_OPTIONS "${PROD_USER}@${PROD_SERVER}" << 'EOF'
    cd /var/www/lojiq/backups
    ls -dt */ | tail -n +6 | xargs rm -rf 2>/dev/null || true
EOF
  
  echo ""
  echo "========================================"
  echo "  Production Deployment Successful!"
  echo "========================================"
  echo ""
  echo "Frontend: https://app.lojiq.ai"
  echo "Backend:  https://api.lojiq.ai"
  echo ""
  echo "Backup:   ${BACKUP_DIR}"
  echo ""
else
  echo ""
  echo "========================================"
  echo "  DEPLOYMENT FAILED - Health check returned $HEALTH_RESPONSE"
  echo "========================================"
  echo ""
  echo "To rollback, run:"
  echo "  ssh ${PROD_USER}@${PROD_SERVER} 'cd ${PROD_PATH} && ./scripts/rollback.sh ${TIMESTAMP}'"
  echo ""
  echo "Check production logs:"
  echo "  ssh ${PROD_USER}@${PROD_SERVER} 'pm2 logs lojiq-production --lines 100'"
  echo ""
  exit 1
fi
