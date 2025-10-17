# Webhook Timeout Prevention Guide

## The Problem

Twilio webhooks have strict timeout requirements:
- **TCP Connection Timeout**: 10 seconds to establish a TCP connection
- **HTTP Response Timeout**: 15 seconds total to receive a complete HTTP response
- **Error Code**: 11205 (Request timed out)
- **HTTP Status**: 502

When these timeouts occur:
1. Twilio logs the error but the call may continue
2. Your backend never receives the webhook
3. Call state becomes inconsistent (e.g., stuck in "waiting" status)
4. Transfer requests fail silently

## Root Cause: Cold Start Problem

Replit deployments and serverless environments can "sleep" when inactive. When Twilio tries to reach your webhook:
1. Server is asleep/cold
2. Takes 10-20+ seconds to wake up and initialize
3. Twilio times out before the server is ready
4. Webhook is never processed

## Solutions

### Option 1: Keep Backend Warm (Recommended for Dev)

Add a cron job or external service to ping your backend every 5 minutes:

```bash
# Using cron-job.org or similar service
GET https://lojiq-rbrikho.replit.app/api/v1/webhook-warmup
```

The `/api/v1/webhook-warmup` endpoint is ultra-lightweight and responds immediately.

### Option 2: Use Reserved VM Deployment

Replit Reserved VMs stay running 24/7 and don't have cold start issues:
1. Open your Replit project
2. Click "Deploy" → "Reserved VM"
3. Your backend will stay warm permanently

**Note**: This is already done for production (`app.lojiq.ai`)

### Option 3: Optimize Cold Start Time

Reduce initialization time:
- Lazy-load heavy dependencies
- Move database connections to when first needed
- Reduce startup operations

### Option 4: Webhook Retry Logic (Already Implemented)

Twilio automatically retries failed webhooks, but there are limits. Our backend handles retries gracefully.

## Monitoring

Check for timeout errors in Twilio Console:
1. Go to Monitor → Logs → Errors
2. Look for error code 11205
3. Check the Request Inspector for detailed timing

## Current Setup

### Production (app.lojiq.ai)
- ✅ Reserved VM deployment (always warm)
- ✅ No cold start issues
- ✅ Webhooks respond in <100ms

### Development (lojiq-rbrikho.replit.app)
- ⚠️ May sleep when inactive
- ⚠️ Cold starts can take 15-30 seconds
- ⚠️ Twilio timeouts possible during cold start
- ✅ Webhook warmup endpoint available

## How to Prevent Timeouts in Development

1. **Keep a browser tab open** with the frontend running
2. **Use the warmup endpoint**: Set up a ping service to hit `/api/v1/webhook-warmup` every 5 minutes
3. **Test during active development**: The server stays warm while you're actively working
4. **Use production routing**: Your dev org already routes through production, which stays warm

## Dev Webhook Routing Architecture

```
Twilio → Production (app.lojiq.ai) → Dev Backend (lojiq-rbrikho.replit.app)
         ↑                            ↑
         Always warm                  May be cold
         Receives webhook first       Gets forwarded request
```

**Why this helps**: Production backend is always warm, so it receives the webhook quickly. It then forwards to dev backend, giving more time for dev to wake up.

## Troubleshooting

### Symptom: Calls get stuck in "waiting" transfer status
**Cause**: Webhook timeout prevented transfer processing
**Solution**: Keep backend warm or check Twilio logs for 11205 errors

### Symptom: Calls created but no AMD/call-status updates
**Cause**: Webhook timeouts on subsequent requests
**Solution**: Ensure backend stays warm for the duration of testing

### Symptom: Frontend shows call as "connecting" indefinitely
**Cause**: Initial voice webhook timed out
**Solution**: Warm up backend before making test calls

## Quick Fix for Immediate Testing

Before making test calls, warm up the backend:
```bash
curl https://lojiq-rbrikho.replit.app/api/v1/webhook-warmup
```

Then make your test call within the next few minutes while the server is still warm.
