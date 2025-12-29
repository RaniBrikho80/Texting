# Lojiq AI - Staging Environment Setup Guide

## Overview

This document outlines the complete staging environment setup for the Lojiq AI platform. The staging environment sits between development (Replit) and production, allowing thorough testing of features before they reach production users.

## Environment Hierarchy

```
┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
│   Development   │ ──▶  │     Staging     │ ──▶  │   Production    │
│    (Replit)     │      │   (lojiq.dev)   │      │   (lojiq.ai)    │
└─────────────────┘      └─────────────────┘      └─────────────────┘
```

| Environment | Domain | Purpose | Database |
|-------------|--------|---------|----------|
| Development | Replit preview URL | Active development, quick iteration | Supabase Dev Project |
| Staging | lojiq.dev | Pre-production testing, QA, client demos | Supabase Branch or Staging Project |
| Production | lojiq.ai / app.lojiq.ai | Live user traffic | Supabase Production Project |

## Architecture Components

### 1. Infrastructure

| Component | Development | Staging | Production |
|-----------|-------------|---------|------------|
| Hosting | Replit | Dedicated Server / Cloud Run | Dedicated Server / Cloud Run |
| Domain | *.replit.dev | lojiq.dev | lojiq.ai |
| SSL | Automatic (Replit) | Let's Encrypt / Cloudflare | Let's Encrypt / Cloudflare |
| CDN | None | Optional (Cloudflare) | Cloudflare |

### 2. Database (Supabase)

**Recommended: Supabase Branching** (if available on your plan)
- Creates isolated branch from production
- Schema stays synchronized
- Data can be seeded from production (with scrubbing)

**Alternative: Separate Supabase Project**
- Completely isolated
- Requires manual schema sync
- More control over data

### 3. External Services

| Service | Development | Staging | Production |
|---------|-------------|---------|------------|
| Twilio | Dev Sub-account | Staging Sub-account | Production Account |
| Stripe | Test Mode (pk_test_*) | Test Mode (pk_test_*) | Live Mode (pk_live_*) |
| SendGrid | Sandbox/Test | Test (Verified Sender) | Production |
| Ultravox | Dev API Key | Staging API Key | Production API Key |
| OpenRouter | Same key (rate limited) | Same key | Production quota |

## Environment Variables

### Backend Environment Variables

```bash
# Core Configuration
NODE_ENV=staging
APP_ENVIRONMENT=staging
PORT=6000

# Domain Configuration
APP_BASE_URL=https://lojiq.dev
FRONTEND_URL=https://lojiq.dev
BACKEND_URL=https://api.lojiq.dev

# Database (Supabase Staging)
DATABASE_URL=postgresql://postgres:[password]@[staging-host].supabase.co:5432/postgres
SUPABASE_URL=https://[staging-project-ref].supabase.co
SUPABASE_ANON_KEY=[staging-anon-key]
SUPABASE_SERVICE_ROLE_KEY=[staging-service-role-key]

# PostgreSQL Direct Connection
PGHOST=[staging-host].supabase.co
PGPORT=5432
PGUSER=postgres
PGPASSWORD=[staging-password]
PGDATABASE=postgres

# Twilio (Staging Sub-account)
TWILIO_ACCOUNT_SID=AC[staging-sid]
TWILIO_AUTH_TOKEN=[staging-auth-token]
TWILIO_API_KEY_SID=SK[staging-key]
TWILIO_API_KEY_SECRET=[staging-secret]
TWILIO_TWIML_APP_SID=AP[staging-app-sid]
TWILIO_MASTER_ACCOUNT_SID=AC[master-sid]
TWILIO_MASTER_AUTH_TOKEN=[master-auth-token]
TWILIO_MASTER_API_KEY=SK[master-key]
TWILIO_MASTER_API_SECRET=[master-secret]

# Staging-specific Twilio (for EnvironmentService)
TWILIO_STAGING_ACCOUNT_SID=AC[staging-sid]
TWILIO_STAGING_API_KEY=SK[staging-key]
TWILIO_STAGING_API_SECRET=[staging-secret]
TWILIO_STAGING_AUTH_TOKEN=[staging-auth-token]

# Stripe (Test Mode)
STRIPE_SECRET_KEY=sk_test_[staging-key]
STRIPE_WEBHOOK_SECRET=whsec_[staging-webhook]
VITE_STRIPE_PUBLIC_KEY=pk_test_[staging-public]

# SendGrid
SENDGRID_API_KEY=[staging-sendgrid-key]

# Ultravox
ULTRAVOX_API_KEY=[staging-ultravox-key]
ULTRAVOX_WEBHOOK_SECRET=[staging-webhook-secret]

# AI Services
OPENROUTER_API_KEY=[openrouter-key]
PERPLEXITY_API_KEY=[perplexity-key]

# Security
SESSION_SECRET=[staging-session-secret]
SALESFORCE_ENCRYPTION_KEY=[staging-sf-key]

# Feature Flags
DISABLE_EMAILS=false
DEV_MODE=false

# Webhook Configuration
DEV_WEBHOOK_BASE_URL=https://api.lojiq.dev
PROD_WEBHOOK_BASE_URL=https://api.lojiq.ai
STAGING_WEBHOOK_BASE_URL=https://api.lojiq.dev
```

### Frontend Environment Variables (Vite)

```bash
# API Configuration
VITE_API_BASE_URL=https://api.lojiq.dev

# Supabase (Staging)
VITE_SUPABASE_URL=https://[staging-project-ref].supabase.co
VITE_SUPABASE_ANON_KEY=[staging-anon-key]

# Stripe (Test Mode)
VITE_STRIPE_PUBLISHABLE_KEY=pk_test_[staging-public]

# Feature Flags
VITE_ENVIRONMENT=staging
```

## Supabase Staging Setup

### Option A: Supabase Branching (Recommended)

1. **Enable Branching** (requires Pro plan or higher)
   ```bash
   # In Supabase Dashboard > Project Settings > Branching
   # Enable branching feature
   ```

2. **Create Staging Branch**
   ```bash
   # Create branch from production
   supabase branches create staging --from-ref main
   ```

3. **Get Branch Credentials**
   - Navigate to branch settings
   - Copy connection string and API keys
   - Use these in staging environment

4. **Sync Schedule**
   - Set up weekly sync from production to refresh staging data
   - Implement data scrubbing for sensitive information

### Option B: Separate Supabase Project

1. **Create New Project**
   - Go to Supabase Dashboard
   - Create new project named "lojiq-staging"

2. **Sync Schema**
   ```bash
   # Export production schema
   pg_dump --schema-only -h [prod-host] -U postgres -d postgres > schema.sql
   
   # Import to staging
   psql -h [staging-host] -U postgres -d postgres < schema.sql
   ```

3. **Apply RLS Policies**
   - Ensure all RLS policies are replicated
   - Review `database_migrations/` folder
   - Apply all migrations to staging

4. **Seed Test Data**
   ```bash
   # Create sanitized production data export
   pg_dump --data-only --exclude-table-data='*.auth_*' \
     -h [prod-host] -U postgres -d postgres > data.sql
   
   # Sanitize sensitive data (emails, phones, etc.)
   # Import to staging
   psql -h [staging-host] -U postgres -d postgres < data.sql
   ```

## Twilio Staging Setup

### Create Staging Sub-account

1. **In Twilio Console:**
   - Navigate to Account > Subaccounts
   - Create new subaccount: "Lojiq Staging"

2. **Configure Webhook URLs:**
   ```
   Voice URL: https://api.lojiq.dev/api/v1/twilio/voice
   SMS URL: https://api.lojiq.dev/api/v1/twilio/sms
   Status Callback: https://api.lojiq.dev/api/v1/twilio/status
   ```

3. **Provision Test Numbers:**
   - Purchase 2-3 phone numbers for staging testing
   - Configure with staging webhooks

4. **Create TwiML App:**
   - Create new TwiML app for staging
   - Set voice/SMS request URLs

## Stripe Staging Setup

Stripe Test Mode provides isolated testing environment:

1. **Use Test API Keys:**
   - Dashboard > Developers > API Keys
   - Use test mode keys (pk_test_*, sk_test_*)

2. **Configure Webhook Endpoint:**
   ```
   Endpoint URL: https://api.lojiq.dev/api/v1/billing/webhook
   Events: All payment and subscription events
   ```

3. **Test Cards:**
   - `4242 4242 4242 4242` - Successful payment
   - `4000 0000 0000 0002` - Declined
   - `4000 0000 0000 3220` - 3D Secure required

## Domain & SSL Configuration

### DNS Configuration (lojiq.dev)

```dns
# A Records
@       A       [staging-server-ip]
api     A       [staging-server-ip]
www     CNAME   lojiq.dev.

# Or using Cloudflare (recommended)
@       A       [server-ip]    (Proxied)
api     A       [server-ip]    (Proxied)
```

### Nginx Configuration

```nginx
# /etc/nginx/sites-available/lojiq-staging

# Frontend
server {
    listen 80;
    server_name lojiq.dev www.lojiq.dev;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name lojiq.dev www.lojiq.dev;

    ssl_certificate /etc/letsencrypt/live/lojiq.dev/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/lojiq.dev/privkey.pem;

    root /var/www/lojiq/frontend/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1d;
        add_header Cache-Control "public, immutable";
    }
}

# Backend API
server {
    listen 443 ssl http2;
    server_name api.lojiq.dev;

    ssl_certificate /etc/letsencrypt/live/lojiq.dev/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/lojiq.dev/privkey.pem;

    location / {
        proxy_pass http://localhost:6000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        proxy_read_timeout 300s;
        proxy_connect_timeout 75s;
    }

    # WebSocket support for Socket.IO
    location /socket.io/ {
        proxy_pass http://localhost:6000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```

### SSL with Let's Encrypt

```bash
# Install certbot
sudo apt install certbot python3-certbot-nginx

# Obtain certificates
sudo certbot --nginx -d lojiq.dev -d www.lojiq.dev -d api.lojiq.dev

# Auto-renewal (added automatically)
sudo certbot renew --dry-run
```

## Access Controls for Staging

### Option 1: Basic Authentication (Nginx)

```nginx
# Add to server block
auth_basic "Staging Environment";
auth_basic_user_file /etc/nginx/.htpasswd;
```

```bash
# Create password file
sudo htpasswd -c /etc/nginx/.htpasswd staging_user
```

### Option 2: IP Allowlist

```nginx
# In server block
allow 1.2.3.4;      # Office IP
allow 5.6.7.8;      # Developer IP
deny all;
```

### Option 3: Cloudflare Access

- Set up Cloudflare Access policy
- Require authentication for staging domain
- Use email-based or SSO authentication

## Deployment Workflow

### From Replit to Staging

```bash
#!/bin/bash
# scripts/deploy-to-staging.sh

set -e

echo "🚀 Deploying to Staging..."

# 1. Build frontend
cd front-end
npm run build

# 2. Sync to staging server
rsync -avz --delete dist/ staging-server:/var/www/lojiq/frontend/dist/

# 3. Sync backend
cd ../back-end/ClearVoice-Backend-Server
rsync -avz --exclude node_modules --exclude .env \
  ./ staging-server:/var/www/lojiq/backend/

# 4. Install dependencies and restart
ssh staging-server << 'EOF'
  cd /var/www/lojiq/backend
  npm install --production
  pm2 restart lojiq-staging
EOF

echo "✅ Staging deployment complete!"
```

### From Staging to Production

```bash
#!/bin/bash
# scripts/deploy-to-production.sh

set -e

echo "🚀 Deploying to Production..."
echo "⚠️  This will deploy to PRODUCTION. Continue? (y/n)"
read -r confirm
if [ "$confirm" != "y" ]; then
    echo "Deployment cancelled."
    exit 0
fi

# Similar to staging but with production server
# ...
```

## Monitoring & Logging

### Log Locations

```
/var/log/lojiq/
├── backend/
│   ├── app.log
│   ├── error.log
│   └── access.log
├── nginx/
│   ├── access.log
│   └── error.log
└── pm2/
    └── pm2.log
```

### Health Checks

```bash
# Backend health check endpoint
curl https://api.lojiq.dev/api/v1/health

# Expected response
{"status":"healthy","environment":"staging","version":"1.0.0"}
```

## Checklist: Staging Environment Setup

- [ ] **Infrastructure**
  - [ ] Provision staging server
  - [ ] Configure DNS for lojiq.dev
  - [ ] Set up SSL certificates
  - [ ] Configure nginx reverse proxy

- [ ] **Database**
  - [ ] Create Supabase staging branch/project
  - [ ] Sync schema from production
  - [ ] Apply all migrations
  - [ ] Seed with test data

- [ ] **External Services**
  - [ ] Create Twilio staging sub-account
  - [ ] Configure Twilio webhooks
  - [ ] Set up Stripe test mode webhook
  - [ ] Configure SendGrid for staging
  - [ ] Set up Ultravox staging credentials

- [ ] **Application**
  - [ ] Create `.env.staging` configuration
  - [ ] Update EnvironmentService.js for staging
  - [ ] Deploy frontend build
  - [ ] Deploy backend
  - [ ] Configure PM2 process manager

- [ ] **Security**
  - [ ] Set up basic auth or IP allowlist
  - [ ] Verify CORS settings
  - [ ] Test webhook signature validation

- [ ] **Testing**
  - [ ] Test user authentication flow
  - [ ] Test Twilio voice/SMS
  - [ ] Test Stripe payment flow
  - [ ] Test real-time features (Socket.IO)
  - [ ] Run full regression test

## Troubleshooting

### Common Issues

1. **CORS Errors**
   - Check `APP_BASE_URL` matches actual domain
   - Verify backend CORS configuration includes staging domain

2. **Supabase Auth Issues**
   - Ensure staging domain is in Supabase auth settings
   - Check redirect URLs include staging domain

3. **Twilio Webhooks Not Working**
   - Verify webhook URLs are publicly accessible
   - Check SSL certificate is valid
   - Review Twilio debugger for errors

4. **Socket.IO Connection Issues**
   - Ensure nginx WebSocket configuration is correct
   - Check CORS settings for Socket.IO

## Next Steps

1. Complete infrastructure setup
2. Create and populate staging database
3. Configure all external service credentials
4. Deploy initial staging build
5. Run full QA test suite
6. Document any environment-specific configurations
