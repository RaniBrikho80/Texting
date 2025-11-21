# Vicidial Integration Guide

## Overview

The Vicidial integration automatically sends complete lead data to your client's Vicidial CRM system when a campaign call is transferred. This ensures the lead is created in Vicidial **immediately** during the transfer, so all lead information is available when the human agent picks up the call.

## How It Works

### 1. Enable Integration (Organization Admin)

1. Navigate to **Organization Admin** → **Integrations** tab
2. Find the **Vicidial** integration card
3. Click **Configure Vicidial**
4. Enter your Vicidial webhook endpoint URL (provided by your Vicidial administrator)
5. Click **Enable**

The integration will now automatically send lead data on every campaign call transfer.

### 2. Upload Leads with Full Data

To ensure all required fields are sent to Vicidial, upload leads using the **new 11-field format**:

```
first_name:last_name:phone_number:email:property_address:city:state:postal_code:credit_score:ssn:annual_income
```

**Example:**
```
John:Doe:+15551234567:john.doe@example.com:123 Maple Ln:Detroit:MI:48201:650:123-45-6789:75000
```

#### Field Descriptions

| Field | Description | Required | Format |
|-------|-------------|----------|--------|
| `first_name` | Lead's first name | Yes | Text (up to 100 chars) |
| `last_name` | Lead's last name | Yes | Text (up to 100 chars) |
| `phone_number` | Lead's phone number | Yes | E.164 format with + (e.g., +15551234567) |
| `email` | Lead's email address | Optional | Valid email or `NO_EMAIL` |
| `property_address` | Street address | Optional | Text or `NO_ADDRESS` |
| `city` | City name | Optional | Text or `NO_CITY` |
| `state` | State abbreviation | Optional | 2-letter code (e.g., MI, CA) or `NO_STATE` |
| `postal_code` | ZIP/postal code | Optional | Text or `NO_POSTAL_CODE` |
| `credit_score` | Credit score | Optional | Number (300-850) or `NO_CREDIT` |
| `ssn` | Social Security Number | Optional | Format: 123-45-6789 or `NO_SSN` |
| `annual_income` | Annual income | Optional | Number or `NO_INCOME` |

### 3. Backward Compatibility

The system **also supports** the old 6-field format for campaigns that don't need Vicidial integration:

```
full_name:phone_number:credit_score:email_address:property_address:annual_income
```

**Note:** If using the 6-field format with Vicidial integration enabled, some fields (city, state, postal_code, ssn) will be empty in the webhook payload.

### 4. Webhook Trigger Flow

When a campaign call is transferred:

1. ✅ System checks if this is a campaign call (has `campaign_id` and `lead_id`)
2. ✅ System checks if Vicidial integration is **enabled** for this organization
3. ✅ System fetches complete lead data from database (all 11 fields)
4. ✅ System sends POST request to configured Vicidial webhook endpoint **immediately during transfer**
5. ✅ Lead is created in Vicidial CRM before human agent picks up
6. ✅ Transfer continues normally (webhook failures don't block transfers)

### 5. Webhook Payload Format

The webhook sends a JSON payload matching this exact format:

```json
{
  "first_name": "John",
  "last_name": "Doe",
  "phone_number": "+15551234567",
  "email": "john.doe@example.com",
  "property_address": "123 Maple Ln",
  "city": "Detroit",
  "state": "MI",
  "postal_code": "48201",
  "credit_score": "650",
  "ssn": "123-45-6789",
  "ai_summary": "Client called regarding mortgage refinancing options. Discussed current property value, credit score range, and timeline for completion. Client is interested in reducing monthly payments and potentially accessing home equity. Follow-up scheduled for next week to review pre-qualification documents."
}
```

## Monitoring & Troubleshooting

### View Webhook Logs

To view recent webhook delivery logs:

```bash
GET /api/v1/integrations/vicidial/webhook-logs?organization_id=<org_id>&limit=50
```

### Common Issues

**Issue: Webhook shows failed status**
- Check that the endpoint URL is correct and accessible
- Verify your Vicidial system is configured to accept webhooks
- Check webhook logs for specific HTTP error codes

**Issue: Some fields are empty in Vicidial**
- Ensure leads are uploaded using the **11-field format**
- Old 6-field format leads will have missing city, state, postal_code, and SSN fields

**Issue: Webhook not triggering**
- Verify Vicidial integration is **enabled** (check integration status endpoint)
- Confirm this is a **campaign call** with a lead attached
- Check that transfer is happening during a campaign call (not receptionist call)

## Database Schema

### Migration

Run this migration to add Vicidial fields to your leads table:

```bash
# Execute the migration SQL file in your Supabase SQL Editor
database_migrations/20250121_expand_leads_for_vicidial.sql
```

### New Columns Added

```sql
ALTER TABLE leads 
ADD COLUMN IF NOT EXISTS first_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS last_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS city VARCHAR(100),
ADD COLUMN IF NOT EXISTS state VARCHAR(2),
ADD COLUMN IF NOT EXISTS postal_code VARCHAR(10),
ADD COLUMN IF NOT EXISTS ssn VARCHAR(11);
```

## Security Considerations

**⚠️ Important:** The SSN field contains sensitive PII data. In production environments:

1. Ensure your database connection uses SSL/TLS encryption
2. Implement database-level encryption for the `ssn` column
3. Restrict access to webhook logs containing SSN data
4. Ensure Vicidial webhook endpoint uses HTTPS
5. Implement audit logging for all SSN field access

## Testing

### Test Webhook Endpoint

You can test the webhook endpoint manually:

```bash
curl -X POST https://your-vicidial-endpoint.com/webhook \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "Test",
    "last_name": "Lead",
    "phone_number": "+15551234567",
    "email": "test@example.com",
    "property_address": "123 Test St",
    "city": "Test City",
    "state": "CA",
    "postal_code": "90210",
    "credit_score": "700",
    "ssn": "123-45-6789",
    "ai_summary": "Test lead for webhook verification"
  }'
```

Expected response: `200 OK`

---

## Support

For questions or issues with the Vicidial integration, contact your system administrator or check the webhook logs for detailed error messages.
