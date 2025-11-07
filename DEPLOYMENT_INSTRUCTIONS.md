# Campaign Transfer Bug Fix - Deployment Instructions

## Critical Bug Fixed
Campaign calls were transferring immediately without AI conversation because `connect-action` webhook saw `transfer_mode='phone'` from campaign configuration and executed phone transfer before Ultravox AI even started.

## Solution Implemented
Added `ai_transfer_requested` boolean flag to distinguish:
- **Campaign Configuration**: `transfer_mode='phone'` (set when campaign created)
- **AI Approval**: `ai_transfer_requested=true` (set only when AI calls `initiateTransfer` tool)

Now phone transfers only execute when BOTH flags are true.

## ⚠️ CRITICAL: Deployment Order

**YOU MUST EXECUTE STEPS IN THIS EXACT ORDER:**

### Step 1: Run Database Migration (DO THIS FIRST!)
1. Open your Supabase SQL Editor
2. Copy and paste the SQL from `DATABASE_MIGRATION.sql`
3. Execute the SQL script
4. Verify the column was added:
   ```sql
   SELECT column_name, data_type, column_default 
   FROM information_schema.columns 
   WHERE table_schema = 'public' 
   AND table_name = 'calls' 
   AND column_name = 'ai_transfer_requested';
   ```
   Expected result: Should show the column with type `boolean` and default `false`

### Step 2: Deploy Code Changes
Only after confirming the database column exists, the code is already deployed since the backend automatically restarts.

### Step 3: Test Both Call Types

#### Test 1: AI Receptionist (Inbound Call)
1. Make an inbound call to your AI Receptionist
2. AI should answer and converse normally
3. When AI determines transfer is needed, it calls `initiateTransfer` tool
4. Transfer should execute successfully

**Expected Database State:**
- `transfer_mode`: 'softphone' or 'phone' (depending on phone book match)
- `ai_transfer_requested`: `true` (set by initiate-transfer webhook)
- `transfer_status`: 'in-progress' or 'completed'

#### Test 2: Campaign (Outbound Call)  
1. Launch a campaign with `transfer_mode='phone'` configured
2. Campaign makes outbound call
3. **CRITICAL**: AI should connect and converse with lead
4. Only if lead shows interest, AI calls `initiateTransfer` tool
5. Only then should phone transfer execute

**Expected Database State Before AI Approval:**
- `transfer_mode`: 'phone' (from campaign config)
- `ai_transfer_requested`: `false` or `null`
- Call connects to Ultravox AI for conversation

**Expected Database State After AI Approval:**
- `transfer_mode`: 'phone'
- `ai_transfer_requested`: `true` (set by initiate-transfer webhook)
- `transfer_status`: 'in-progress' or 'completed'
- Phone transfer executes via Twilio <Dial>

## What Changed in Code

### File: `back-end/ClearVoice-Backend-Server/index.js`

**Change 1: initiate-transfer webhook (line ~4358)**
```javascript
// Set ai_transfer_requested=true when AI calls the tool
const { error: flagError } = await supabaseServiceRole
    .from('calls')
    .update({ ai_transfer_requested: true })
    .or(`call_sid.eq.${callId},ultravox_call_id.eq.${callId}`)
    .eq('organization_id', organization_id);
```

**Change 2: connect-action webhook (line ~2458)**
```javascript
// OLD: if (transferMode === 'phone') {
// NEW: Check BOTH flags before executing phone transfer
if (transferMode === 'phone' && call.ai_transfer_requested === true) {
```

## Rollback Procedure (If Needed)

If you encounter issues and need to rollback:

1. **Revert Code Changes:**
   ```bash
   git revert <commit-hash>
   ```

2. **Remove Database Column (Optional):**
   ```sql
   ALTER TABLE calls DROP COLUMN IF EXISTS ai_transfer_requested;
   ```

## Monitoring & Verification

After deployment, monitor these log messages:

**✅ Success Indicators:**
- `✅ Set ai_transfer_requested=true for call: CA...` (in initiate-transfer webhook)
- `🔍 CONNECT-ACTION: Transfer mode check: ... ai_transfer_requested: true` (when transfer approved)
- `📱 PHONE TRANSFER DETECTED - Executing Twilio <Dial>` (only after AI approval)

**⚠️ Warning Indicators:**
- `⚠️ Failed to set ai_transfer_requested flag: ... Column may not exist yet` 
  → Run database migration immediately!

## Support

If campaign calls still transfer immediately without AI conversation:
1. Check database: Is `ai_transfer_requested` column present?
2. Check logs: Is `ai_transfer_requested` being set when AI calls tool?
3. Check logs: Is connect-action checking the flag?

Contact development team with:
- Call SID of affected call
- Campaign ID
- Logs from both `initiate-transfer` and `connect-action` webhooks
