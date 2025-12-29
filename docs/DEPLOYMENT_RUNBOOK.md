# Lojiq AI - Deployment Runbook

## Quick Reference

| Environment | Domain | Status URL | Logs Command |
|-------------|--------|------------|--------------|
| Development | Replit | N/A | Replit console |
| Staging | lojiq.dev | https://api.lojiq.dev/api/v1/health | `pm2 logs lojiq-staging` |
| Production | lojiq.ai | https://api.lojiq.ai/api/v1/health | `pm2 logs lojiq-production` |

## Deployment Workflow

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│   Replit    │────▶│   Staging   │────▶│ Production  │
│   (dev)     │     │ (lojiq.dev) │     │ (lojiq.ai)  │
└─────────────┘     └─────────────┘     └─────────────┘
       │                   │                   │
       ▼                   ▼                   ▼
   git push           Manual or           Manual only
   to main           CI/CD trigger        (requires approval)
```

## Pre-Deployment Checklist

### Before Staging Deployment
- [ ] All code changes committed and pushed
- [ ] No console errors in Replit development
- [ ] Critical features manually tested in development
- [ ] Database migrations documented (if any)
- [ ] Environment variables updated in staging `.env`

### Before Production Deployment
- [ ] Staging deployment successful
- [ ] Staging tested for at least 24 hours (for major changes)
- [ ] All critical paths tested on staging:
  - [ ] User authentication (login/register)
  - [ ] Voice calls (inbound/outbound)
  - [ ] SMS messaging
  - [ ] Payment processing
  - [ ] Real-time features (Socket.IO)
- [ ] Database migrations applied to staging successfully
- [ ] Rollback plan documented
- [ ] Team notified of deployment window

## Deployment Methods

### Method 1: Manual Deployment (Scripts)

#### Deploy to Staging
```bash
# From project root
./scripts/deploy-to-staging.sh
```

#### Deploy to Production
```bash
# From project root
./scripts/deploy-to-production.sh
```

### Method 2: CI/CD (GitHub Actions)

#### Staging (Automatic)
Push to the `staging` branch to trigger automatic deployment:
```bash
git checkout staging
git merge main
git push origin staging
```

#### Production (Manual Trigger)
1. Go to GitHub Actions
2. Select "Deploy to Production" workflow
3. Click "Run workflow"
4. Type `DEPLOY` in the confirmation field
5. Click "Run workflow"

### Method 3: Direct Server Deployment

#### SSH to Staging
```bash
ssh deploy@staging-server
cd /var/www/lojiq
```

#### SSH to Production
```bash
ssh deploy@production-server
cd /var/www/lojiq
```

## Database Migrations

### Supabase Migrations

1. **Create migration file:**
   ```sql
   -- database_migrations/YYYYMMDD_description.sql
   -- Add your SQL here
   ```

2. **Apply to staging first:**
   - Go to Supabase Dashboard (staging project)
   - SQL Editor > Run migration

3. **Verify on staging:**
   - Test affected features
   - Check for errors in logs

4. **Apply to production:**
   - Go to Supabase Dashboard (production project)
   - SQL Editor > Run migration

### Drizzle ORM Migrations

```bash
# Generate migration
npm run db:generate

# Apply migration (run on each environment)
npm run db:push
```

## Monitoring & Health Checks

### Health Check Endpoints

```bash
# Development (Replit)
curl http://localhost:6000/api/v1/health

# Staging
curl https://api.lojiq.dev/api/v1/health

# Production
curl https://api.lojiq.ai/api/v1/health
```

Expected response:
```json
{
  "status": "healthy",
  "environment": "staging",
  "version": "1.0.0",
  "timestamp": "2024-01-15T10:30:00Z"
}
```

### Log Monitoring

```bash
# View logs (staging)
ssh deploy@staging-server 'pm2 logs lojiq-staging --lines 100'

# View logs (production)
ssh deploy@production-server 'pm2 logs lojiq-production --lines 100'

# Follow logs in real-time
ssh deploy@staging-server 'pm2 logs lojiq-staging -f'
```

### Process Status

```bash
# Check PM2 status
ssh deploy@staging-server 'pm2 status'

# Restart service
ssh deploy@staging-server 'pm2 restart lojiq-staging'

# Stop service
ssh deploy@staging-server 'pm2 stop lojiq-staging'
```

## Rollback Procedures

### Quick Rollback (PM2 Restart)
If the issue is a runtime error that a restart might fix:
```bash
ssh deploy@staging-server 'pm2 restart lojiq-staging'
```

### Code Rollback (From Backup)
```bash
# SSH to server
ssh deploy@staging-server

# List available backups
ls -la /var/www/lojiq/backups/

# Restore from backup
cd /var/www/lojiq
BACKUP_DIR="/var/www/lojiq/backups/20240115_103000"
cp -r ${BACKUP_DIR}/frontend_dist/* frontend/dist/
cp -r ${BACKUP_DIR}/backend/* backend/
cd backend && npm ci --production
pm2 restart lojiq-staging
```

### Database Rollback (Supabase)
1. Go to Supabase Dashboard
2. Navigate to Database > Backups
3. Select point-in-time recovery
4. Restore to before the problematic migration

## Troubleshooting

### Common Issues

#### 1. Deployment fails with SSH error
```
Error: Permission denied (publickey)
```
**Solution:**
- Ensure SSH key is properly configured
- Check `~/.ssh/config` for correct host settings
- Verify server allows your IP

#### 2. Health check fails after deployment
**Steps:**
1. Check PM2 status: `pm2 status`
2. Check logs: `pm2 logs lojiq-staging --lines 100`
3. Verify environment variables: `cat /var/www/lojiq/backend/.env`
4. Check port binding: `netstat -tlnp | grep 6000`

#### 3. Frontend shows old version
**Solution:**
- Clear CDN cache (if using Cloudflare)
- Clear browser cache
- Verify build artifacts were deployed

#### 4. Database connection errors
**Steps:**
1. Verify `DATABASE_URL` in `.env`
2. Check Supabase project status
3. Verify IP allowlist in Supabase

#### 5. Twilio webhooks failing
**Steps:**
1. Check Twilio Console > Debugger
2. Verify webhook URLs point to correct environment
3. Check SSL certificate validity
4. Verify auth token matches environment

### Emergency Contacts

| Role | Contact | When to Escalate |
|------|---------|------------------|
| On-Call Engineer | [TBD] | Staging issues, minor prod issues |
| Team Lead | [TBD] | Major prod issues, data loss risk |
| Supabase Support | support@supabase.io | Database emergencies |
| Twilio Support | Twilio Console | Voice/SMS emergencies |

## Post-Deployment Verification

### Smoke Tests

After each deployment, verify these critical paths:

1. **Authentication**
   - [ ] Login with existing user
   - [ ] New user registration (staging only)

2. **Voice**
   - [ ] Inbound call handling
   - [ ] Outbound call initiation
   - [ ] Call transfer works

3. **SMS**
   - [ ] Send SMS
   - [ ] Receive SMS (check webhooks)

4. **Payments** (staging only)
   - [ ] View billing page
   - [ ] Process test payment

5. **Real-time**
   - [ ] Socket.IO connection established
   - [ ] Live updates working

### Automated Monitoring
Set up alerts for:
- Health check failures (every 1 minute)
- Error rate > 1% (log monitoring)
- Response time > 2 seconds (p95)
- PM2 process restarts

## Environment Variables Reference

See `docs/STAGING_ENVIRONMENT_SETUP.md` for complete environment variable documentation.

### Critical Variables to Verify After Deployment

| Variable | Purpose | Check |
|----------|---------|-------|
| `APP_ENVIRONMENT` | Identifies environment | Should match: development/staging/production |
| `DATABASE_URL` | Database connection | Should point to correct Supabase project |
| `TWILIO_ACCOUNT_SID` | Twilio account | Should match environment's sub-account |
| `STRIPE_SECRET_KEY` | Stripe payments | Should be `sk_test_*` for non-prod, `sk_live_*` for prod |

## Appendix

### Server Access Setup

```bash
# Add to ~/.ssh/config
Host staging-server
    HostName [staging-ip]
    User deploy
    IdentityFile ~/.ssh/lojiq_staging_key

Host production-server
    HostName [production-ip]
    User deploy
    IdentityFile ~/.ssh/lojiq_production_key
```

### Useful Aliases

```bash
# Add to ~/.bashrc or ~/.zshrc
alias lojiq-staging-logs='ssh deploy@staging-server "pm2 logs lojiq-staging -f"'
alias lojiq-prod-logs='ssh deploy@production-server "pm2 logs lojiq-production -f"'
alias lojiq-staging-restart='ssh deploy@staging-server "pm2 restart lojiq-staging"'
alias lojiq-prod-restart='ssh deploy@production-server "pm2 restart lojiq-production"'
```
