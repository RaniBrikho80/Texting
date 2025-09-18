# 🧠 Intelligent Billing System Documentation

## 📋 **Overview**

The ClearVoice Intelligent Billing System uses AI-powered transcript analysis to determine legitimate business calls and implement sophisticated billing models for different subscription tiers.

---

## 🎯 **Two-Tier Billing Architecture**

### **Standard Plans** (Starter, Basic, Professional)
- **Fixed monthly allowances** with call counting
- **AI legitimacy validation** for every call
- **Allowance enforcement** before call initiation
- **Intelligent overage handling**

### **Enterprise Plans**
- **Pay-per-minute billing** structure
- **Real-time balance management**
- **Advanced transcript analysis**
- **Flexible billing thresholds**

---

## 🔍 **AI Transcript Analysis Engine**

### **Core Analysis Functions**

#### **1. Inbound Call Legitimacy Detection**
```javascript
// Analyzes if inbound calls are legitimate business calls
const legitimacyResult = await analyzeInboundCallLegitimacy(transcript);

// Returns:
{
  isLegitimate: boolean,
  confidence: number,        // 0-1 confidence score
  reasoning: string,         // AI explanation
  categories: string[],      // ["business_inquiry", "spam", "personal", etc.]
  billable: boolean         // Final billing decision
}
```

**Analysis Criteria:**
- **Business Intent**: Customer inquiries, service requests, sales interest
- **Spam Detection**: Robocalls, telemarketing, irrelevant calls
- **Personal Calls**: Non-business personal conversations
- **Call Quality**: Meaningful conversation vs. hang-ups

#### **2. Outbound Call Type Classification**
```javascript
// Detects human vs voicemail for outbound campaigns
const callTypeResult = await analyzeOutboundCallType(transcript);

// Returns:
{
  type: "human" | "voicemail" | "unknown",
  confidence: number,
  reasoning: string,
  engagement_quality: "high" | "medium" | "low",
  billable: boolean
}
```

**Classification Logic:**
- **Human Interaction**: Live conversation, back-and-forth dialogue
- **Voicemail Detection**: Automated messages, beep detection
- **Engagement Quality**: Meaningful interaction vs. quick hang-ups

---

## ⚙️ **Billing Implementation by Plan Type**

### **Standard Plans - Fixed Allowance Model**

#### **Call Validation Flow**
```javascript
// 1. Pre-call allowance check
POST /api/subscriptions/validate-call-allowance
{
  "service_type": "receptionist" | "outbound"
}

// Response:
{
  "success": true,
  "data": {
    "can_make_call": boolean,
    "calls_remaining": number,
    "calls_used": number,
    "calls_allowed": number,
    "plan_tier": string,
    "billing_cycle_end": "2024-02-01T00:00:00Z"
  }
}
```

#### **Post-call Billing Process**
```javascript
// 2. After call completion with transcript
POST /api/subscriptions/process-call-billing
{
  "call_id": "uuid",
  "organization_id": "uuid", 
  "service_type": "receptionist",
  "transcript": "Full call transcript...",
  "call_duration": 180
}

// AI Analysis → Billing Decision
{
  "success": true,
  "data": {
    "billable": true,
    "legitimacy_score": 0.85,
    "reasoning": "Legitimate business inquiry about services",
    "call_type": "human",
    "charges_applied": true,
    "remaining_allowance": 45
  }
}
```

#### **Allowance Management**
```javascript
// Standard plan logic:
if (aiAnalysis.isLegitimate && aiAnalysis.confidence > 0.7) {
  // Count against monthly allowance
  deductFromMonthlyAllowance(organizationId, serviceType, 1);
  
  if (remainingAllowance <= 0) {
    // Block future calls until next billing cycle
    blockCallsUntilRenewal(organizationId, serviceType);
  }
} else {
  // Non-legitimate calls don't count against allowance
  logFreeCall(callId, "AI determined non-legitimate");
}
```

### **Enterprise Plans - Pay-per-Minute Model**

#### **Real-time Balance Management**
```javascript
// Enterprise billing - charged per minute of legitimate calls
const enterpriseBilling = {
  // Rates per minute (in cents)
  receptionist_rate: 50,  // $0.50/minute
  outbound_rate: 75,      // $0.75/minute
  
  // Minimum billing thresholds
  minimum_charge_seconds: 30,
  billing_increment: 6    // Bill in 6-second increments
};

// Real-time charging
async function processEnterpriseCallBilling(callData) {
  const analysis = await analyzeTranscript(callData.transcript);
  
  if (analysis.billable) {
    const billableMinutes = Math.ceil(callData.duration / 60);
    const costCents = billableMinutes * getEnterpriseRate(callData.service_type);
    
    await chargeOrganizationBalance(callData.organization_id, costCents);
    await logUsageRecord(callData, costCents);
  }
}
```

---

## 🤖 **OpenRouter GPT-4 Integration**

### **AI Analysis Prompts**

#### **Inbound Call Analysis**
```javascript
const INBOUND_ANALYSIS_PROMPT = `
Analyze this phone call transcript to determine if it represents a legitimate business call:

TRANSCRIPT: "${transcript}"

Consider these factors:
1. Business Intent: Is the caller seeking business services, information, or making inquiries?
2. Spam/Robocall: Does this appear to be automated, telemarketing, or spam?
3. Personal Nature: Is this a personal call unrelated to business?
4. Call Quality: Was this a meaningful conversation or just a hang-up?

Respond with JSON:
{
  "isLegitimate": boolean,
  "confidence": number (0-1),
  "reasoning": "detailed explanation",
  "categories": ["primary_category", "secondary_category"],
  "billable": boolean
}
`;
```

#### **Outbound Call Analysis**
```javascript
const OUTBOUND_ANALYSIS_PROMPT = `
Analyze this outbound call transcript to classify the interaction type:

TRANSCRIPT: "${transcript}"

Determine:
1. Human vs Voicemail: Was this answered by a live person or voicemail?
2. Engagement Quality: How meaningful was the interaction?
3. Business Value: Did this represent a valuable business contact?

Respond with JSON:
{
  "type": "human|voicemail|unknown",
  "confidence": number (0-1),
  "reasoning": "detailed explanation", 
  "engagement_quality": "high|medium|low",
  "billable": boolean
}
`;
```

### **AI Service Configuration**
```javascript
// OpenRouter API Configuration
const AI_CONFIG = {
  model: "anthropic/claude-3-sonnet",
  api_endpoint: "https://openrouter.ai/api/v1/chat/completions",
  max_tokens: 500,
  temperature: 0.1,  // Low temperature for consistent analysis
  timeout: 10000     // 10 second timeout
};
```

---

## 📊 **Usage Tracking & Analytics**

### **Call Analytics Tables**

#### **Usage Records**
```sql
-- Tracks all billable usage
CREATE TABLE usage_records (
  id UUID PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id),
  call_id UUID,
  service_type VARCHAR(50),
  plan_tier VARCHAR(50),
  call_duration INTEGER,
  ai_analysis JSONB,
  cost_cents INTEGER,
  billable BOOLEAN,
  created_at TIMESTAMP DEFAULT NOW()
);
```

#### **Daily Token Usage**
```sql
-- Tracks AI analysis costs
CREATE TABLE daily_token_usage (
  id UUID PRIMARY KEY,
  organization_id UUID REFERENCES organizations(id),
  date DATE,
  service_type VARCHAR(50),
  calls_analyzed INTEGER,
  tokens_used INTEGER,
  ai_cost_cents INTEGER
);
```

### **Analytics Endpoints**

#### **Usage Summary**
```javascript
GET /api/subscriptions/:id/usage

// Response:
{
  "success": true,
  "data": {
    "current_period": {
      "calls_made": 145,
      "calls_billable": 132,
      "calls_remaining": 455,
      "legitimacy_rate": 0.91,
      "cost_this_period": 1250
    },
    "ai_analysis": {
      "calls_analyzed": 145,
      "average_confidence": 0.87,
      "spam_calls_blocked": 8,
      "tokens_used": 15420
    }
  }
}
```

---

## 🔧 **Administrative Functions**

### **Balance Management (Enterprise)**
```javascript
// Check organization balance
GET /api/billing/balance/:organization_id

// Reload balance manually (admin)
POST /api/subscriptions/:id/reload-balance

// Auto-recharge configuration
POST /api/billing/auto-recharge
{
  "organization_id": "uuid",
  "threshold_cents": 1000,    // Recharge when balance < $10
  "recharge_amount_cents": 5000 // Add $50
}
```

### **Call Allowance Override**
```javascript
// Admin: Override call allowances
POST /api/subscriptions/override-allowance
{
  "organization_id": "uuid",
  "service_type": "receptionist",
  "additional_calls": 100,
  "reason": "Customer service credit"
}
```

---

## 🚨 **Error Handling & Fallbacks**

### **AI Analysis Failures**
```javascript
// Fallback logic when AI analysis fails
if (aiAnalysisError) {
  // Standard plans: Default to billable (conservative)
  // Enterprise plans: Apply minimum charge
  
  const fallbackBilling = {
    billable: true,
    confidence: 0.5,
    reasoning: "AI analysis failed - applied conservative billing",
    fallback: true
  };
  
  await processBillingWithFallback(callData, fallbackBilling);
}
```

### **Balance Insufficient (Enterprise)**
```javascript
// Handle insufficient balance
if (organizationBalance < estimatedCallCost) {
  // Block call initiation
  return {
    can_make_call: false,
    reason: "insufficient_balance",
    current_balance: organizationBalance,
    estimated_cost: estimatedCallCost,
    recharge_required: true
  };
}
```

---

## 📈 **Performance Optimization**

### **Caching Strategy**
```javascript
// Cache frequent AI analysis results
const ANALYSIS_CACHE = {
  // Cache identical transcripts for 24 hours
  transcript_cache_ttl: 86400,
  
  // Cache organization billing settings
  billing_settings_cache_ttl: 3600,
  
  // Cache call allowance status
  allowance_cache_ttl: 300
};
```

### **Batch Processing**
```javascript
// Process call billing in batches for efficiency
async function processBatchCallBilling(calls) {
  const batches = chunk(calls, 10);
  
  for (const batch of batches) {
    await Promise.all(
      batch.map(call => processCallBilling(call))
    );
  }
}
```

---

## ✅ **Testing & Validation**

### **AI Analysis Testing**
```javascript
// Test legitimate business call
const testTranscript1 = "Hi, I'd like to schedule an appointment for next week...";
// Expected: { isLegitimate: true, billable: true }

// Test spam call
const testTranscript2 = "This is an automated message about your car warranty...";
// Expected: { isLegitimate: false, billable: false }

// Test voicemail
const testTranscript3 = "You've reached John's voicemail, please leave a message...";
// Expected: { type: "voicemail", billable: false }
```

### **Billing Accuracy Validation**
```javascript
// Validate billing calculations
async function validateBillingAccuracy(organizationId, period) {
  const calls = await getCallsForPeriod(organizationId, period);
  const expectedBilling = calculateExpectedBilling(calls);
  const actualBilling = await getBillingRecords(organizationId, period);
  
  return compareAndReport(expectedBilling, actualBilling);
}
```

---

## 🎯 **Key Benefits**

1. **Cost Optimization**: Only bill for legitimate business interactions
2. **Fraud Prevention**: Automatic spam and robocall detection
3. **Usage Transparency**: Detailed analytics and reasoning for all billing decisions
4. **Flexible Billing**: Support for both fixed allowance and pay-per-use models
5. **AI-Powered Accuracy**: Sophisticated transcript analysis for fair billing
6. **Enterprise Scalability**: Real-time balance management for high-volume users

---

## 🔮 **Future Enhancements**

- **Machine Learning Model Training**: Improve analysis accuracy over time
- **Custom Billing Rules**: Organization-specific legitimacy criteria
- **Advanced Analytics**: Predictive usage and cost forecasting
- **Real-time Dashboards**: Live billing and usage monitoring
- **API Rate Limiting**: Protect against usage spikes
- **Multi-language Support**: Transcript analysis in multiple languages

---

The Intelligent Billing System ensures fair, accurate, and transparent billing while providing the flexibility needed for different business models and usage patterns.