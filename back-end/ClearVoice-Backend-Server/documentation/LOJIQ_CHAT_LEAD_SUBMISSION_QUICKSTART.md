# Lojiq Chatbot Lead Submission - Quick Start Guide

## ⚠️ Current Issue

The chatbot is collecting information but NOT submitting leads to the portal. This is because:

1. **Name Collection Issue**: The AI is asking for "workspace name" instead of the person's actual name
2. **Tool Not Being Called**: The AI is not calling the `create_account` tool after collecting information
3. **Urgency Not Handled**: When users show impatience, the AI doesn't expedite the process

## 🔧 How to Fix

### 1. Ensure Proper Name Collection

The prompt has been updated to explicitly ask for:
- **Personal Name** (e.g., "John Smith") - NOT workspace or company name
- **Company Name** separately

### 2. Force Tool Execution

The updated prompt now includes:
- **CRITICAL SUBMISSION RULES** that mandate calling `create_account`
- **URGENCY HANDLING** for impatient users
- Clear instructions that the conversation CANNOT end without calling the tool

### 3. Required Information

The AI must collect ALL 7 fields before submission:
1. **Email** (validated with `validate_email` tool)
2. **Name** (person's full name)
3. **Company** (company name)
4. **Phone** (phone number)
5. **Industry** (what industry they're in)
6. **Call Type** (inbound/outbound/both)
7. **Challenges** (their pain points)

## 🚀 Testing the Fix

1. Start a new chat session
2. Click "Sign Up"
3. The AI should:
   - Ask for email → validate it
   - Ask for YOUR NAME (not workspace name)
   - Ask for company name
   - Ask for phone
   - Ask for industry
   - Ask for call type
   - Ask about challenges
   - **IMMEDIATELY call create_account**
   - Confirm submission

## 📊 What Happens Behind the Scenes

When the AI calls `create_account`, it:

1. Sends data to `ToolExecutor.createAccountHandler()`
2. Creates a lead in `portal_leads` table with:
   - `organization_name`: The company name
   - `contact_name`: The person's name
   - `email`: Their email
   - `phone`: Their phone
   - `stage`: "new"
   - `priority`: "high"
   - `source`: "Lojiq Chatbot Sign-up"
   - `assigned_to`: "sales-team"
   - `notes`: Comprehensive conversation details
   - `tags`: ["chatbot-lead", "sign-up-flow", industry tag]

## 🔍 Debugging

If leads still aren't being created:

1. **Check Browser Console** for WebSocket errors
2. **Check Server Logs** for:
   - "Tool execution request" messages
   - "Creating portal lead" messages
   - Any error messages
3. **Verify Database**:
   ```sql
   SELECT * FROM portal_leads ORDER BY created_at DESC LIMIT 10;
   ```

## 🎯 Expected Behavior

### Good Conversation Flow:
```
AI: Hi and welcome! ... First, which email should I use for your account?
User: john@example.com
AI: Perfect! ✓ And what's your full name?
User: John Smith
AI: Nice to meet you, John! What company do you represent?
User: ABC Corp
[... continues collecting all fields ...]
AI: [After getting all 7 fields, IMMEDIATELY calls create_account]
AI: Perfect—I've submitted your information! 🎉 ...
```

### Urgency Handling:
```
User: Just call me ASAP
AI: Absolutely! Let me just grab [lists missing fields] and I'll get someone to call you right away.
[Collects missing fields quickly]
[IMMEDIATELY calls create_account]
AI: Perfect—I've submitted your information! Our team will call you right away.
```

## 🚨 Common Mistakes to Avoid

1. **Don't ask for "workspace name"** - ask for the person's name
2. **Don't end conversation** without calling create_account
3. **Don't continue to other topics** before submitting the lead
4. **Don't ignore urgency signals** from the user

## ✅ Success Indicators

- Lead appears in `portal_leads` table
- User receives confirmation message
- Server logs show successful tool execution
- No errors in browser console