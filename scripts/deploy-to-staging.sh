#!/bin/bash
set -e

STAGING_SERVER="${STAGING_SERVER:-staging-server}"
STAGING_USER="${STAGING_USER:-deploy}"
STAGING_PATH="${STAGING_PATH:-/var/www/lojiq}"
STAGING_SSH_KEY="${STAGING_SSH_KEY:-$HOME/.ssh/lojiq_staging_key}"
KNOWN_HOSTS_FILE="${KNOWN_HOSTS_FILE:-$HOME/.ssh/known_hosts}"

SSH_OPTIONS="-o StrictHostKeyChecking=yes -o BatchMode=yes"
if [ -n "$STAGING_SSH_KEY" ] && [ -f "$STAGING_SSH_KEY" ]; then
  SSH_OPTIONS="$SSH_OPTIONS -i $STAGING_SSH_KEY"
fi

echo "========================================"
echo "  Lojiq AI - Deploy to Staging"
echo "========================================"
echo ""
echo "Target: ${STAGING_USER}@${STAGING_SERVER}:${STAGING_PATH}"
echo ""

if ! ssh-keygen -F "$STAGING_SERVER" -f "$KNOWN_HOSTS_FILE" >/dev/null 2>&1; then
  echo "ERROR: Server '$STAGING_SERVER' not found in known_hosts."
  echo ""
  echo "For security, you must first add the server's host key to known_hosts:"
  echo "  ssh-keyscan -H $STAGING_SERVER >> ~/.ssh/known_hosts"
  echo ""
  echo "Then verify the fingerprint matches your expected server."
  exit 1
fi

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$PROJECT_ROOT"

echo "[1/6] Building frontend..."
cd front-end
npm ci
npm run build
cd ..

echo "[2/6] Syncing frontend to staging..."
rsync -avz --delete \
  -e "ssh $SSH_OPTIONS" \
  --exclude '.git' \
  --exclude 'node_modules' \
  front-end/dist/ \
  "${STAGING_USER}@${STAGING_SERVER}:${STAGING_PATH}/frontend/dist/"

echo "[3/6] Syncing backend to staging..."
rsync -avz --delete \
  -e "ssh $SSH_OPTIONS" \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.env' \
  --exclude '.env.local' \
  --exclude 'logs' \
  --exclude '*.log' \
  back-end/ClearVoice-Backend-Server/ \
  "${STAGING_USER}@${STAGING_SERVER}:${STAGING_PATH}/backend/"

echo "[4/6] Installing backend dependencies on staging..."
ssh $SSH_OPTIONS "${STAGING_USER}@${STAGING_SERVER}" << 'EOF'
  cd /var/www/lojiq/backend
  npm ci --production
EOF

echo "[5/6] Restarting staging services..."
ssh $SSH_OPTIONS "${STAGING_USER}@${STAGING_SERVER}" << 'EOF'
  cd /var/www/lojiq
  pm2 restart lojiq-staging || pm2 start backend/index.js --name lojiq-staging
  pm2 save
EOF

echo "[6/6] Running health check..."
sleep 5
HEALTH_RESPONSE=$(curl -s -o /dev/null -w "%{http_code}" "https://api.lojiq.dev/api/v1/health" || echo "000")

if [ "$HEALTH_RESPONSE" == "200" ]; then
  echo ""
  echo "========================================"
  echo "  Deployment Successful!"
  echo "========================================"
  echo ""
  echo "Frontend: https://lojiq.dev"
  echo "Backend:  https://api.lojiq.dev"
  echo ""
else
  echo ""
  echo "========================================"
  echo "  Warning: Health check returned $HEALTH_RESPONSE"
  echo "========================================"
  echo ""
  echo "Please check the staging server logs:"
  echo "  ssh ${STAGING_USER}@${STAGING_SERVER} 'pm2 logs lojiq-staging --lines 50'"
  echo ""
fi
