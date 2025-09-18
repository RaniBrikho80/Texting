# 🔔 Notification Types & Service Integration Points

## 📋 Overview

This document defines the complete notification type taxonomy and specific integration points with existing ClearVoice services, based on the comprehensive service analysis performed.

## 🏷️ Notification Type Definitions

### **1. Billing Notifications (`billing`)**

#### **Low Balance (`low_balance`)**
- **Trigger**: Organization balance falls below configured threshold
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: [`BillingService.getOrganizationBalance()`](src/domains/billing/services/BillingService.js)
- **Metadata**:
  ```typescript
  {
    current_balance: number;
    threshold: number;
    currency: string;
    organization_name: string;
    recommended_action: "add_funds" | "enable_auto_recharge";
  }
  ```
- **Action**: `add_balance` → `/billing/add-funds`
- **Template Variables**: `{{current_balance}}`, `{{threshold}}`, `{{organization_name}}`

#### **Balance Exhausted (`balance_exhausted`)**
- **Trigger**: Organization balance reaches $0.00
- **Severity**: `critical`
- **Scope**: Organization-wide
- **Integration Point**: [`BillingService.addBalance()`](src/domains/billing/services/BillingService.js) when balance hits zero
- **Metadata**:
  ```typescript
  {
    organization_name: string;
    last_transaction_amount: number;
    services_affected: string[];
    auto_recharge_enabled: boolean;
  }
  ```
- **Action**: `add_balance` → `/billing/add-funds`

#### **Payment Failed (`payment_failed`)**
- **Trigger**: Stripe payment intent fails or auto-recharge fails
- **Severity**: `critical`
- **Scope**: Organization-wide
- **Integration Point**: [`StripeService.processSuccessfulPayment()`](src/domains/billing/services/StripeService.js) error handling
- **Metadata**:
  ```typescript
  {
    payment_intent_id: string;
    amount: number;
    payment_method_last4: string;
    error_code: string;
    error_message: string;
    retry_suggested: boolean;
  }
  ```
- **Action**: `update_payment_method` → `/billing/payment-methods`

#### **Auto-recharge Success (`auto_recharge_success`)**
- **Trigger**: Successful automatic balance reload
- **Severity**: `success`
- **Scope**: Organization-wide
- **Integration Point**: [`StripeService.chargeForAutoRecharge()`](src/domains/billing/services/StripeService.js)
- **Metadata**:
  ```typescript
  {
    amount_added: number;
    new_balance: number;
    payment_method_last4: string;
    transaction_id: string;
  }
  ```
- **Action**: `view_balance` → `/billing/overview`

#### **Subscription Renewal Failed (`subscription_renewal_failed`)**
- **Trigger**: Monthly subscription billing fails
- **Severity**: `critical`
- **Scope**: Organization-wide
- **Integration Point**: [`SubscriptionService.processMonthlyRenewals()`](src/domains/billing/services/SubscriptionService.js)
- **Metadata**:
  ```typescript
  {
    subscription_id: string;
    plan_name: string;
    amount_due: number;
    failure_reason: string;
    grace_period_expires: string;
  }
  ```
- **Action**: `update_billing` → `/billing/subscriptions`

### **2. Campaign Notifications (`campaign`)**

#### **Campaign Complete (`campaign_complete`)**
- **Trigger**: Campaign status changes to 'completed'
- **Severity**: `success`
- **Scope**: Organization-wide
- **Integration Point**: [`CampaignService.completeCampaign()`](src/domains/campaigns/services/CampaignService.js)
- **Metadata**:
  ```typescript
  {
    campaign_id: string;
    campaign_name: string;
    total_calls: number;
    successful_calls: number;
    success_rate: number;
    duration_minutes: number;
    leads_contacted: number;
  }
  ```
- **Action**: `view_campaign` → `/campaigns/{{campaign_id}}/analytics`

#### **Campaign Paused (`campaign_paused`)**
- **Trigger**: Campaign status changes to 'paused' (manual or automatic)
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: [`CampaignService.pauseCampaign()`](src/domains/campaigns/services/CampaignService.js) and autodialer error handling
- **Metadata**:
  ```typescript
  {
    campaign_id: string;
    campaign_name: string;
    reason: "manual" | "insufficient_balance" | "api_limit" | "error";
    calls_made_before_pause: number;
    can_resume: boolean;
  }
  ```
- **Action**: `view_campaign` → `/campaigns/{{campaign_id}}`

#### **Low Success Rate (`low_success_rate`)**
- **Trigger**: Campaign success rate falls below threshold (e.g., <5% after 100+ calls)
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: [`CampaignService.updateCampaignAnalyticsWithSuccessRate()`](src/domains/campaigns/services/CampaignService.js)
- **Metadata**:
  ```typescript
  {
    campaign_id: string;
    campaign_name: string;
    current_success_rate: number;
    expected_minimum: number;
    total_calls_made: number;
    suggested_actions: string[];
  }
  ```
- **Action**: `optimize_campaign` → `/campaigns/{{campaign_id}}/settings`

#### **Lead Upload Complete (`lead_upload_complete`)**
- **Trigger**: Bulk lead upload finishes processing
- **Severity**: `info`
- **Scope**: User-specific (uploader)
- **Integration Point**: Campaign lead upload processing (routes)
- **Metadata**:
  ```typescript
  {
    campaign_id: string;
    campaign_name: string;
    leads_uploaded: number;
    leads_valid: number;
    leads_invalid: number;
    validation_errors: string[];
  }
  ```
- **Action**: `view_campaign` → `/campaigns/{{campaign_id}}/leads`

#### **Quota Exhausted (`quota_exhausted`)**
- **Trigger**: Campaign reaches allocated lead limits
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: [`AllocationService.allocateCampaignLeads()`](src/domains/billing/services/AllocationService.js)
- **Metadata**:
  ```typescript
  {
    campaign_id: string;
    campaign_name: string;
    quota_type: "monthly_leads" | "total_leads" | "reblast_leads";
    quota_used: number;
    quota_limit: number;
    renewal_date?: string;
  }
  ```
- **Action**: `upgrade_plan` → `/billing/subscriptions`

### **3. Quality Alerts (`quality`)**

#### **High Failure Rate (`high_failure_rate`)**
- **Trigger**: Call failure rate exceeds threshold across organization
- **Severity**: `critical`
- **Scope**: Organization-wide
- **Integration Point**: [`UnifiedConcurrencyManager.stats`](src/domains/telephony/services/UnifiedConcurrencyManager.js) monitoring
- **Metadata**:
  ```typescript
  {
    service: "twilio" | "ultravox" | "autodialer";
    failure_rate: number;
    threshold: number;
    time_period: string;
    total_attempts: number;
    failed_attempts: number;
    suggested_actions: string[];
  }
  ```
- **Action**: `view_diagnostics` → `/diagnostics/call-quality`

#### **API Rate Limit (`api_rate_limit`)**
- **Trigger**: 429 responses from Twilio/Ultravox APIs
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: [`UnifiedConcurrencyManager.handleUltravox429Error()`](src/domains/telephony/services/UnifiedConcurrencyManager.js)
- **Metadata**:
  ```typescript
  {
    service: "twilio" | "ultravox";
    retry_after_seconds: number;
    concurrent_calls_at_limit: number;
    rate_limit_type: "api_calls" | "concurrent_calls";
    auto_retry_enabled: boolean;
  }
  ```
- **Action**: `view_settings` → `/settings/call-limits`

#### **Call Quality Degraded (`call_quality_degraded`)**
- **Trigger**: Audio quality metrics below threshold
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: Call quality monitoring in telephony services
- **Metadata**:
  ```typescript
  {
    average_duration: number;
    connection_success_rate: number;
    audio_quality_score: number;
    affected_dids: string[];
    time_period: string;
    trend: "improving" | "stable" | "declining";
  }
  ```
- **Action**: `view_diagnostics` → `/diagnostics/call-quality`

#### **DID Allocation Failed (`did_allocation_failed`)**
- **Trigger**: Failure to acquire DIDs for area codes
- **Severity**: `critical`
- **Scope**: Organization-wide
- **Integration Point**: [`dids.js` DID provisioning functions](src/domains/telephony/services/dids.js)
- **Metadata**:
  ```typescript
  {
    area_code: string;
    error_type: "insufficient_inventory" | "billing_error" | "api_error";
    error_message: string;
    retry_possible: boolean;
    alternative_area_codes: string[];
  }
  ```
- **Action**: `manage_dids` → `/telephony/dids`

### **4. System Notifications (`system`)**

#### **Service Outage (`service_outage`)**
- **Trigger**: Major service component failure
- **Severity**: `critical`
- **Scope**: System-wide (all users)
- **Integration Point**: Health check monitoring and error tracking
- **Metadata**:
  ```typescript
  {
    service: string;
    outage_type: "partial" | "complete";
    started_at: string;
    estimated_recovery: string;
    affected_features: string[];
    workaround_available: boolean;
  }
  ```
- **Action**: `view_status` → `/status`

#### **Maintenance Scheduled (`maintenance_scheduled`)**
- **Trigger**: Planned maintenance windows
- **Severity**: `info`
- **Scope**: System-wide (all users)
- **Integration Point**: Maintenance scheduling system
- **Metadata**:
  ```typescript
  {
    maintenance_type: "database" | "api" | "infrastructure";
    start_time: string;
    estimated_duration: string;
    affected_services: string[];
    expected_downtime: boolean;
  }
  ```
- **Action**: null

#### **Feature Update (`feature_update`)**
- **Trigger**: New feature releases or significant updates
- **Severity**: `info`
- **Scope**: System-wide (all users)
- **Integration Point**: Release management system
- **Metadata**:
  ```typescript
  {
    feature_name: string;
    version: string;
    description: string;
    changelog_url: string;
    training_available: boolean;
  }
  ```
- **Action**: `view_changelog` → `/changelog`

#### **Usage Threshold (`usage_threshold`)**
- **Trigger**: Organization approaching service limits
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: Usage monitoring across all services
- **Metadata**:
  ```typescript
  {
    service: "api_calls" | "storage" | "concurrent_calls" | "monthly_minutes";
    current_usage: number;
    limit: number;
    usage_percentage: number;
    reset_date?: string;
  }
  ```
- **Action**: `view_usage` → `/analytics/usage`

### **5. Transfer Notifications (`transfer`)**

#### **Transfer Failed (`transfer_failed`)**
- **Trigger**: Call transfer cannot be completed
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: [`transfers.js` transfer processing](src/domains/telephony/services/transfers.js)
- **Metadata**:
  ```typescript
  {
    call_id: string;
    from_agent: string;
    to_agent: string;
    transfer_type: "warm" | "cold" | "queue";
    failure_reason: string;
    call_duration_before_transfer: number;
    retry_possible: boolean;
  }
  ```
- **Action**: `view_call` → `/calls/{{call_id}}`

#### **Queue Overflow (`queue_overflow`)**
- **Trigger**: Transfer queue exceeds capacity
- **Severity**: `critical`
- **Scope**: Organization-wide
- **Integration Point**: [`transfers.js` queue management](src/domains/telephony/services/transfers.js)
- **Metadata**:
  ```typescript
  {
    queue_name: string;
    max_capacity: number;
    current_size: number;
    overflow_count: number;
    average_wait_time: number;
    agents_available: number;
  }
  ```
- **Action**: `manage_queue` → `/transfers/queue-management`

#### **Agent Offline (`agent_offline`)**
- **Trigger**: Agent goes offline with pending transfers
- **Severity**: `warning`
- **Scope**: Organization-wide
- **Integration Point**: Agent status monitoring in softphone extensions
- **Metadata**:
  ```typescript
  {
    agent_id: string;
    agent_name: string;
    pending_transfers: number;
    last_seen: string;
    auto_reassign_enabled: boolean;
    backup_agents_available: string[];
  }
  ```
- **Action**: `manage_agents` → `/agents/status`

## 🔗 Service Integration Implementation

### **Integration Patterns**

#### **1. Event-Driven Triggers**
```typescript
// Billing Service Integration
class BillingService {
  async checkBalanceThreshold(organizationId: string): Promise<void> {
    const balance = await this.getOrganizationBalance(organizationId);
    const threshold = await this.getBalanceThreshold(organizationId);
    
    if (balance <= threshold) {
      await NotificationIntegrationService.onLowBalance(organizationId, balance, threshold);
    }
    
    if (balance <= 0) {
      await NotificationIntegrationService.onBalanceExhausted(organizationId);
    }
  }
}

// Campaign Service Integration
class CampaignService {
  async completeCampaign(organizationId: string, campaignId: string): Promise<Campaign> {
    const campaign = await this.updateCampaignStatus(campaignId, 'completed');
    const stats = await this.getCampaignStats(organizationId, campaignId);
    
    await NotificationIntegrationService.onCampaignComplete(organizationId, {
      campaign_id: campaignId,
      campaign_name: campaign.name,
      total_calls: stats.calls.total,
      success_rate: stats.successRate,
      // ... other stats
    });
    
    return campaign;
  }
}
```

#### **2. Middleware Hooks**
```typescript
// API Error Handler Integration
export const apiErrorHandler = (error: Error, req: Request, res: Response, next: NextFunction) => {
  // Existing error handling...
  
  // Notification integration for API rate limits
  if (error.status === 429) {
    const organizationId = req.headers['x-organization-id'] as string;
    if (organizationId) {
      NotificationIntegrationService.onAPIRateLimit(
        organizationId,
        error.service || 'api',
        error.retryAfter || 60
      );
    }
  }
  
  next(error);
};
```

#### **3. Background Job Integration**
```typescript
// Monitoring Jobs
class NotificationMonitoringJobs {
  // Run every 5 minutes
  async checkCampaignPerformance(): Promise<void> {
    const activeCampaigns = await CampaignService.getActiveCampaigns();
    
    for (const campaign of activeCampaigns) {
      const stats = await CampaignService.getCampaignStats(campaign.organization_id, campaign.id);
      
      if (stats.calls.total >= 100 && stats.successRate < 5.0) {
        await NotificationIntegrationService.onLowSuccessRate(
          campaign.organization_id,
          campaign.id,
          stats.successRate
        );
      }
    }
  }
  
  // Run every 15 minutes
  async checkServiceHealth(): Promise<void> {
    const healthMetrics = await SystemHealthService.getMetrics();
    
    for (const [service, metrics] of Object.entries(healthMetrics)) {
      if (metrics.error_rate > 0.15) { // 15% error rate threshold
        await NotificationIntegrationService.onHighFailureRate(
          service,
          metrics.error_rate,
          0.15
        );
      }
    }
  }
}
```

### **Specific Integration Points**

#### **Billing Service Hooks**
- **File**: `src/domains/billing/services/BillingService.js`
- **Methods**:
  - `addBalance()` - Check for balance exhausted → low balance transitions
  - `processUsage()` - Monitor usage thresholds
  - `checkAutoRecharge()` - Auto-recharge success/failure notifications

#### **Campaign Service Hooks**
- **File**: `src/domains/campaigns/services/CampaignService.js`
- **Methods**:
  - `completeCampaign()` - Campaign completion notifications
  - `pauseCampaign()` - Campaign paused notifications
  - `updateCampaignAnalyticsWithSuccessRate()` - Performance monitoring

#### **Autodialer Service Hooks**
- **File**: `src/domains/campaigns/services/autodialer.js`
- **Integration Points**:
  - Error handling in `_initiateCall()` - API rate limit detection
  - `_masterDialLoop()` - Performance monitoring
  - Queue management - Overflow detection

#### **Concurrency Manager Hooks**
- **File**: `src/domains/telephony/services/UnifiedConcurrencyManager.js`
- **Methods**:
  - `handleUltravox429Error()` - Rate limit notifications
  - `getStats()` - Performance monitoring integration
  - Error tracking in call processing

#### **Transfer Service Hooks**
- **File**: `src/domains/telephony/services/transfers.js`
- **Integration Points**:
  - `processTransfer()` - Transfer failure detection
  - Queue monitoring - Overflow detection
  - Agent status changes - Offline notifications

#### **DID Service Hooks**
- **File**: `src/domains/telephony/services/dids.js`
- **Methods**:
  - `purchaseNumber()` - DID allocation failure notifications
  - `autoProvisionDIDs()` - Provisioning error notifications
  - Coverage monitoring - Missing area code alerts

## 📊 Notification Prioritization Matrix

| Type | Subtype | User Impact | Business Impact | Frequency | Priority |
|------|---------|-------------|-----------------|-----------|----------|
| billing | balance_exhausted | High | Critical | Low | P0 |
| billing | payment_failed | High | Critical | Low | P0 |
| quality | high_failure_rate | High | High | Medium | P0 |
| transfer | queue_overflow | High | High | Low | P0 |
| campaign | campaign_complete | Medium | Medium | Medium | P1 |
| billing | low_balance | Medium | High | Medium | P1 |
| quality | api_rate_limit | Medium | Medium | Medium | P1 |
| campaign | low_success_rate | Medium | High | Low | P1 |
| system | service_outage | High | Critical | Very Low | P1 |
| transfer | transfer_failed | Medium | Medium | Medium | P2 |
| billing | auto_recharge_success | Low | Low | Low | P2 |
| campaign | lead_upload_complete | Low | Low | Medium | P2 |
| system | feature_update | Low | Low | Low | P3 |

## 🎯 Implementation Phases

### **Phase 1: Critical Notifications (P0)**
- Balance exhausted
- Payment failed
- High failure rate
- Queue overflow

### **Phase 2: High-Value Notifications (P1)**
- Campaign complete
- Low balance
- API rate limits
- Low success rate
- Service outage

### **Phase 3: Operational Notifications (P2)**
- Transfer failed
- Auto-recharge success
- Lead upload complete
- Agent offline

### **Phase 4: Informational Notifications (P3)**
- Feature updates
- Maintenance scheduled
- Usage threshold warnings
- System health metrics

This comprehensive notification type definition provides the foundation for implementing a robust, actionable notification system that enhances user experience and operational efficiency across the ClearVoice platform.