# Mike Morse Salesforce Integration Setup

## Quick Start (3 Steps)

### Step 1: Run Database Configuration (Supabase SQL Editor)

Execute the SQL in `salesforce-integration-setup.sql` in your Supabase SQL Editor. This will:
- Enable Salesforce integration for Kyle and Megan
- Configure field mappings from intake data → Salesforce Lead fields
- Add the `submitIntakeToSalesforce` tool to both agents

### Step 2: Add to Your AI Agent Prompts

Add these instructions to Kyle and Megan's system prompts:

```
## INTAKE COLLECTION FOR SALESFORCE

Your primary goal is to gather essential intake information from callers and submit it to Salesforce automatically.

### ESSENTIAL INFORMATION TO COLLECT (Minimum Required):

1. **Full Legal Name** - Get their complete name
2. **Phone Number** - Confirm the best number to reach them
3. **Case Type** - What kind of legal matter (Auto Accident, Slip and Fall, Medical Malpractice, Workers Compensation, etc.)
4. **Incident Date** - When did it happen?
5. **Incident Summary** - Brief description of what happened
6. **Injured** - Were they injured? (Yes/No)

### ADDITIONAL INFORMATION (Collect if possible):

- **Email Address** - For follow-up communication
- **Text Permissions** - "Is it okay if we send you text updates about your case?"
- **Medical Treatment** - What treatment have they received? (ER visit, doctor visits, physical therapy, etc.)
- **Police Report Number** - If they filed a report
- **Lead Source** - How did they hear about us? (Google, TV ad, referral, etc.)

### HOW TO SUBMIT TO SALESFORCE:

After collecting the essential information above, use the **submitIntakeToSalesforce** tool to send the data to Salesforce immediately.

Example tool call:
```json
{
  "intakeData": {
    "full_legal_name": "John Smith",
    "phone_number": "313-555-1234",
    "email_address": "john.smith@email.com",
    "text_permissions": true,
    "case_type": "Auto Accident",
    "incident_date": "2025-10-15",
    "incident_summary": "Rear-ended at intersection of Main and Oak, other driver ran red light",
    "injured": true,
    "treatment": "ER visit same day, ongoing physical therapy twice per week",
    "lead_source": "Google Search",
    "police_report_number": "PR-2025-12345"
  }
}
```

### CONVERSATION FLOW:

1. **Greet the caller** naturally
2. **Ask why they're calling** - This reveals the case type
3. **Collect essential info** conversationally (not like a form)
   - "Can I get your full name?"
   - "What's the best phone number to reach you?"
   - "When did this happen?"
   - "Can you tell me what happened?"
   - "Were you injured?"
4. **Submit to Salesforce** using the tool once you have minimum info
5. **Continue the conversation** - Transfer if they want to speak with someone, or provide next steps

### IMPORTANT NOTES:

- Make it conversational, not interrogative
- You don't need ALL fields to submit - get what you can naturally
- Submit as soon as you have: name, phone, case type, incident date/summary, injured status
- The tool call happens silently - the caller won't know you submitted it
- After submitting, continue helping them (transfer to intake team, schedule callback, etc.)
```

### Step 3: Restart Backend & Test

After running the SQL and updating prompts, restart the Backend workflow to load the new tool definitions.

---

## How It Works

1. **During Call**: AI agent collects intake info conversationally
2. **Tool Call**: Agent calls `submitIntakeToSalesforce` with collected data
3. **Salesforce Submission**: System creates a Lead in Salesforce with:
   - Contact info (name, phone, email)
   - Case details (type, date, summary)
   - Injury/treatment info
   - Lead source tracking
4. **Success**: Data is in Salesforce for your intake team to follow up

---

## Field Mappings (Already Configured)

The SQL script maps AI-collected data to Salesforce fields:

| AI Field | Salesforce Field | Notes |
|----------|------------------|-------|
| `full_legal_name` | `LastName` | Standard Lead field |
| `phone_number` | `Phone` | Standard Lead field |
| `email_address` | `Email` | Standard Lead field |
| `case_type` | `Case_Type__c` | Custom field (may need to create) |
| `incident_date` | `Incident_Date__c` | Custom field (may need to create) |
| `incident_summary` | `Description` | Standard Lead field |
| `injured` | `Injured__c` | Custom boolean field (may need to create) |
| `treatment` | `Treatment__c` | Custom text field (may need to create) |
| `police_report_number` | `Police_Report_Number__c` | Custom field (may need to create) |
| `kluiq_id` | `Kluiq_ID__c` | Custom field for internal tracking |
| `lead_source` | `LeadSource` | Standard Lead field - captures how caller found the firm |
| `text_permissions` | `Text_Permission__c` | Custom boolean field (may need to create) |

**Note**: Some custom fields may need to be created in your Salesforce Lead object if they don't exist yet.

---

## Testing

1. Call one of the AI receptionists
2. Provide intake information when asked
3. Check Salesforce Leads - a new Lead should be created with the info
4. View submission history at: `GET /api/v1/salesforce/submissions`

---

## Troubleshooting

### No data appearing in Salesforce?
- Check backend logs for submission errors
- Verify custom fields exist in Salesforce
- Ensure OAuth connection is still active (refresh token valid)

### Tool not available to AI agent?
- Verify SQL Step 3 ran successfully (adds tool to ai_agents.tools array)
- Restart Backend workflow
- Check that `enable_real_time_submission` is `true` in `salesforce_integrations` table

### Field mapping errors?
- Log into Salesforce → Setup → Object Manager → Lead → Fields & Relationships
- Check the "API Name" column for each field
- Update field_mappings in the SQL if needed
