# ClearVoice AI Subscription Billing System Architecture

## Executive Summary

This document outlines the comprehensive design for a subscription-based billing system for ClearVoice AI that integrates with the existing DID billing infrastructure while introducing campaign-based allocations and usage tracking. The system supports monthly and annual billing cycles with sophisticated rollover logic for annual plans.

## Table of Contents

1. [Current System Analysis](#current-system-analysis)
2. [Updated Pricing Structure](#updated-pricing-structure)
3. [Database Schema Design](#database-schema-design)
4. [API Endpoints Design](#api-endpoints-design)
5. [Business Logic Implementation](#business-logic-implementation)
6. [Integration Strategy](#integration-strategy)
7. [Billing Cycle Management](#billing-cycle-management)
8. [Plan Change Management](#plan-change-management)
9. [Implementation Roadmap](#implementation-roadmap)
10. [Key Benefits](#key-benefits)
11. [Technical Considerations](#technical-considerations)
12. [Security & Compliance](#security--compliance)
13. [Monitoring & Analytics](#monitoring--analytics)

## Current System Analysis

### Existing Infrastructure

Based on examination of the existing codebase, the following components are already in place:

- **[`organization_balances`](migrations/20250607_004_create_organization_balances.sql:4)** - Table for DID billing account balances
- **[`balance_transactions`](migrations/20250607_005_create_balance_transactions.sql:4)** - Table for transaction history
- **[`campaigns`](migrations/20250608_001_create_campaigns_table.sql:4)** - Table with basic campaign management
- **[`BillingService.js`](services/BillingService.js:7)** - Service handling DID billing operations
- **[`CampaignService.js`](services/CampaignService.js:9)** - Service managing campaign lifecycle

### Integration Requirements

- **Integrated Approach**: Subscription plans will include DID credits/allowances, with additional DID usage charged to subscription or account balance
- **Hybrid Plan Changes**: Upgrades take effect immediately with proration, downgrades take effect at next cycle
- **Campaign-Based Model**: Each plan includes ONE full campaign per month with specified lead count

## Updated Pricing Structure

### Monthly Plans
- **IGNITE 2K**: $479/month, 2000 leads/month, 200 inbound minutes, 10 local numbers
- **BOOST 5K**: $1199/month, 5000 leads/month, 500 inbound minutes, 25 local numbers  
- **TURBO 10K**: $2239/month, 10000 leads/month, 1200 inbound minutes, 50 local numbers
- **ENTERPRISE**: Custom pricing for 25K+ leads

### Annual Pre-Pay Options (15% savings)
- **IGNITE Annual**: $4886 (effective $407/month)
- **BOOST Annual**: $12230 (effective $1019/month)
- **TURBO Annual**: $22838 (effective $1903/month)

### Additional Pricing
- **Additional Campaign Pricing**: $0.20/lead for additional campaigns beyond the monthly included one
- **Re-blast Pricing**: $0.12/lead for re-running same campaign (1 extra attempt)

## Database Schema Design

### Core Subscription Tables

```sql
-- Subscription Plans Master Table
CREATE TABLE subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_code VARCHAR(50) NOT NULL UNIQUE, -- 'ignite_2k', 'boost_5k', etc.
    name VARCHAR(255) NOT NULL, -- 'IGNITE 2K', 'BOOST 5K', etc.
    description TEXT,
    
    -- Pricing
    monthly_price DECIMAL(12,4) NOT NULL,
    annual_price DECIMAL(12,4) NOT NULL,
    
    -- Monthly Allocations
    monthly_campaigns INTEGER NOT NULL DEFAULT 1,
    monthly_leads INTEGER NOT NULL,
    inbound_minutes INTEGER NOT NULL,
    local_numbers INTEGER NOT NULL,
    
    -- Additional Usage Pricing
    additional_lead_price DECIMAL(8,4) NOT NULL DEFAULT 0.20,
    reblast_lead_price DECIMAL(8,4) NOT NULL DEFAULT 0.12,
    
    -- Plan Features and Limits
    features JSONB DEFAULT '{}'::jsonb,
    max_concurrent_calls INTEGER,
    
    -- Plan Status
    active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Organization Subscriptions
CREATE TABLE organization_subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    subscription_plan_id UUID NOT NULL REFERENCES subscription_plans(id),
    
    -- Billing Configuration
    billing_cycle VARCHAR(20) NOT NULL CHECK (billing_cycle IN ('monthly', 'annual')),
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'suspended', 'pending')),
    
    -- Current Pricing (locked at subscription time)
    monthly_price DECIMAL(12,4) NOT NULL,
    annual_price DECIMAL(12,4) NOT NULL,
    
    -- Billing Dates
    current_period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    current_period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    next_billing_date TIMESTAMP WITH TIME ZONE NOT NULL,
    
    -- Subscription Management
    auto_renew BOOLEAN NOT NULL DEFAULT true,
    trial_end_date TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    
    -- Integration with existing billing
    stripe_subscription_id VARCHAR(255),
    
    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(organization_id) -- One active subscription per organization
);

-- Subscription Periods (Billing Cycles)
CREATE TABLE subscription_periods (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_subscription_id UUID NOT NULL REFERENCES organization_subscriptions(id) ON DELETE CASCADE,
    
    -- Period Definition
    period_start TIMESTAMP WITH TIME ZONE NOT NULL,
    period_end TIMESTAMP WITH TIME ZONE NOT NULL,
    billing_cycle VARCHAR(20) NOT NULL,
    
    -- Allocations for this period
    allocated_campaigns INTEGER NOT NULL,
    allocated_leads INTEGER NOT NULL,
    allocated_inbound_minutes INTEGER NOT NULL,
    allocated_local_numbers INTEGER NOT NULL,
    
    -- Usage tracking
    used_campaigns INTEGER NOT NULL DEFAULT 0,
    used_leads INTEGER NOT NULL DEFAULT 0,
    used_inbound_minutes INTEGER NOT NULL DEFAULT 0,
    used_local_numbers INTEGER NOT NULL DEFAULT 0,
    
    -- Rollover from previous periods (annual plans only)
    rollover_campaigns INTEGER NOT NULL DEFAULT 0,
    rollover_leads INTEGER NOT NULL DEFAULT 0,
    
    -- Period Status
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'cancelled')),
    
    -- Billing Information
    base_amount DECIMAL(12,4) NOT NULL,
    additional_charges DECIMAL(12,4) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(12,4) NOT NULL,
    paid_at TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Campaign Allocations (tracks individual campaign usage)
CREATE TABLE campaign_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_period_id UUID NOT NULL REFERENCES subscription_periods(id) ON DELETE CASCADE,
    campaign_id UUID NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    
    -- Allocation Details
    allocated_leads INTEGER NOT NULL,
    used_leads INTEGER NOT NULL DEFAULT 0,
    cost_per_lead DECIMAL(8,4) NOT NULL,
    
    -- Allocation Type
    allocation_type VARCHAR(50) NOT NULL CHECK (allocation_type IN ('included', 'additional', 'reblast')),
    
    -- Billing Information
    total_cost DECIMAL(12,4) NOT NULL DEFAULT 0.00,
    billed_at TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    UNIQUE(subscription_period_id, campaign_id, allocation_type)
);

-- Usage Records (detailed usage tracking)
CREATE TABLE subscription_usage_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_period_id UUID NOT NULL REFERENCES subscription_periods(id) ON DELETE CASCADE,
    
    -- Usage Details
    usage_type VARCHAR(50) NOT NULL, -- 'campaign_leads', 'additional_leads', 'reblast_leads', 'inbound_minutes', 'local_numbers'
    quantity INTEGER NOT NULL,
    unit_cost DECIMAL(8,4) NOT NULL,
    total_cost DECIMAL(12,4) NOT NULL,
    
    -- Description and Reference
    description TEXT NOT NULL,
    reference_type VARCHAR(50), -- 'campaign', 'did_purchase', etc.
    reference_id UUID,
    
    -- Billing Status
    billed BOOLEAN NOT NULL DEFAULT false,
    billed_at TIMESTAMP WITH TIME ZONE,
    
    -- Timestamps
    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Subscription Changes (plan upgrades/downgrades)
CREATE TABLE subscription_changes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_subscription_id UUID NOT NULL REFERENCES organization_subscriptions(id) ON DELETE CASCADE,
    
    -- Change Details
    from_plan_id UUID NOT NULL REFERENCES subscription_plans(id),
    to_plan_id UUID NOT NULL REFERENCES subscription_plans(id),
    change_type VARCHAR(50) NOT NULL CHECK (change_type IN ('upgrade', 'downgrade', 'plan_change')),
    
    -- Timing
    requested_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    effective_date TIMESTAMP WITH TIME ZONE NOT NULL,
    processed_at TIMESTAMP WITH TIME ZONE,
    
    -- Financial Impact
    proration_amount DECIMAL(12,4) DEFAULT 0.00,
    proration_description TEXT,
    
    -- Change Management
    reason TEXT,
    processed_by UUID REFERENCES users(id),
    status VARCHAR(50) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processed', 'cancelled')),
    
    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

### Indexes and Constraints

```sql
-- Subscription Plans Indexes
CREATE INDEX idx_subscription_plans_active ON subscription_plans(active, sort_order);
CREATE INDEX idx_subscription_plans_code ON subscription_plans(plan_code);

-- Organization Subscriptions Indexes
CREATE INDEX idx_org_subscriptions_org_id ON organization_subscriptions(organization_id);
CREATE INDEX idx_org_subscriptions_status ON organization_subscriptions(status);
CREATE INDEX idx_org_subscriptions_billing_date ON organization_subscriptions(next_billing_date);
CREATE INDEX idx_org_subscriptions_stripe ON organization_subscriptions(stripe_subscription_id) WHERE stripe_subscription_id IS NOT NULL;

-- Subscription Periods Indexes
CREATE INDEX idx_subscription_periods_subscription ON subscription_periods(organization_subscription_id);
CREATE INDEX idx_subscription_periods_dates ON subscription_periods(period_start, period_end);
CREATE INDEX idx_subscription_periods_status ON subscription_periods(status);

-- Campaign Allocations Indexes
CREATE INDEX idx_campaign_allocations_period ON campaign_allocations(subscription_period_id);
CREATE INDEX idx_campaign_allocations_campaign ON campaign_allocations(campaign_id);
CREATE INDEX idx_campaign_allocations_type ON campaign_allocations(allocation_type);

-- Usage Records Indexes
CREATE INDEX idx_usage_records_period ON subscription_usage_records(subscription_period_id);
CREATE INDEX idx_usage_records_type ON subscription_usage_records(usage_type);
CREATE INDEX idx_usage_records_recorded ON subscription_usage_records(recorded_at);
CREATE INDEX idx_usage_records_billed ON subscription_usage_records(billed, billed_at);

-- Subscription Changes Indexes
CREATE INDEX idx_subscription_changes_subscription ON subscription_changes(organization_subscription_id);
CREATE INDEX idx_subscription_changes_effective ON subscription_changes(effective_date);
CREATE INDEX idx_subscription_changes_status ON subscription_changes(status);
```

## API Endpoints Design

### Subscription Management Endpoints

```javascript
// Plan Management
GET    /api/v1/subscriptions/plans
// Response: { success: true, plans: [...] }

GET    /api/v1/subscriptions/plans/:plan_id
// Response: { success: true, plan: {...} }

// Organization Subscription Management  
GET    /api/v1/subscriptions/:org_id
// Response: { success: true, subscription: {...}, current_period: {...} }

POST   /api/v1/subscriptions/:org_id/subscribe
// Body: { plan_id, billing_cycle, payment_method }
// Response: { success: true, subscription: {...} }

PUT    /api/v1/subscriptions/:org_id/change-plan
// Body: { new_plan_id, change_type: 'immediate'|'next_cycle' }
// Response: { success: true, change: {...}, proration_amount: 0.00 }

POST   /api/v1/subscriptions/:org_id/cancel
// Body: { reason, cancel_at_period_end: true|false }
// Response: { success: true, cancelled_at: "2025-01-01T00:00:00Z" }

POST   /api/v1/subscriptions/:org_id/reactivate
// Response: { success: true, subscription: {...} }

// Usage and Allocations
GET    /api/v1/subscriptions/:org_id/usage
// Query: ?period_id=uuid (optional, defaults to current period)
// Response: { success: true, usage: {...}, allocations: {...} }

GET    /api/v1/subscriptions/:org_id/allocations
// Response: { success: true, current_period: {...}, allocations: [...] }

POST   /api/v1/subscriptions/:org_id/validate-usage
// Body: { usage_type, quantity, campaign_id? }
// Response: { success: true, allowed: true, additional_cost: 0.00 }

POST   /api/v1/subscriptions/:org_id/record-usage
// Body: { usage_type, quantity, description, reference_id? }
// Response: { success: true, usage_record: {...} }

// Billing Operations
GET    /api/v1/subscriptions/:org_id/billing-history
// Query: ?limit=50&offset=0&start_date=2025-01-01&end_date=2025-12-31
// Response: { success: true, periods: [...], total_count: 100 }

POST   /api/v1/subscriptions/:org_id/process-billing
// Internal endpoint for billing automation
// Response: { success: true, period: {...}, charges: [...] }

GET    /api/v1/subscriptions/:org_id/invoice/:period_id
// Response: { success: true, invoice: {...} }

GET    /api/v1/subscriptions/:org_id/upcoming-invoice
// Response: { success: true, invoice: {...}, preview: true }
```

### Campaign Integration Endpoints

```javascript
// Campaign Validation
POST   /api/v1/campaigns/validate-allocation
// Body: { organization_id, campaign_id?, lead_count }
// Response: { success: true, allowed: true, allocation_type: 'included', cost: 0.00 }

POST   /api/v1/campaigns/:campaign_id/allocate-leads
// Body: { lead_count, allocation_type: 'included'|'additional' }
// Response: { success: true, allocation: {...} }

POST   /api/v1/campaigns/:campaign_id/reblast
// Body: { lead_count }
// Response: { success: true, cost: 240.00, allocation: {...} }

GET    /api/v1/campaigns/:campaign_id/usage
// Response: { success: true, allocations: [...], total_usage: {...} }
```

## Business Logic Implementation

### Core Services Architecture

```javascript
// SubscriptionService.js - Main subscription management
class SubscriptionService {
    constructor(supabase) {
        this.supabase = supabase;
        this.billingService = new BillingService();
        this.allocationService = new AllocationService(supabase);
    }

    async subscribeOrganization(organizationId, planId, billingCycle, paymentMethod = null) {
        // 1. Validate plan and organization
        // 2. Create subscription record
        // 3. Create initial billing period
        // 4. Process initial payment
        // 5. Set up recurring billing
    }

    async changeSubscriptionPlan(organizationId, newPlanId, changeType = 'immediate') {
        // 1. Get current subscription
        // 2. Validate new plan
        // 3. Calculate proration if immediate
        // 4. Handle upgrade vs downgrade logic
        // 5. Update subscription and allocations
    }

    async processMonthlyBilling(organizationId) {
        // 1. Calculate usage charges for current period
        // 2. Process payment for base subscription + overages
        // 3. Create new billing period
        // 4. Reset monthly allocations
    }

    async processAnnualBilling(organizationId) {
        // 1. Process annual payment
        // 2. Handle rollover logic for unused campaigns/leads
        // 3. Create new annual period with rollovers
    }

    async calculateProration(subscription, newPlan, changeDate) {
        // Calculate prorated amount for plan changes
        const daysRemaining = this.getDaysRemainingInPeriod(subscription, changeDate);
        const totalDaysInPeriod = this.getTotalDaysInPeriod(subscription);
        const proratedRatio = daysRemaining / totalDaysInPeriod;
        
        const currentPlanCost = subscription.billing_cycle === 'monthly' 
            ? subscription.monthly_price 
            : subscription.annual_price / 12;
            
        const newPlanCost = subscription.billing_cycle === 'monthly'
            ? newPlan.monthly_price
            : newPlan.annual_price / 12;
            
        return (newPlanCost - currentPlanCost) * proratedRatio;
    }
}

// AllocationService.js - Campaign allocation management
class AllocationService {
    constructor(supabase) {
        this.supabase = supabase;
    }

    async allocateCampaignLeads(organizationId, campaignId, leadCount, allocationType = 'included') {
        // 1. Get current subscription period
        // 2. Check available allocations
        // 3. Determine if additional payment required
        // 4. Create allocation record
        // 5. Update usage counters
    }

    async validateCampaignAllocation(organizationId, campaignId, leadCount, allocationType = 'included') {
        // Validate if campaign allocation is allowed within current limits
    }

    async processReblastRequest(organizationId, campaignId, leadCount) {
        // Handle reblast requests with special pricing
    }

    async rolloverUnusedAllocations(subscriptionPeriodId) {
        // Handle rollover logic for annual plans
    }
}

// BillingCycleService.js - Billing cycle management
class BillingCycleService {
    constructor(supabase) {
        this.supabase = supabase;
        this.billingService = new BillingService();
    }

    async createNewBillingPeriod(organizationSubscriptionId, rolloverData = {}) {
        // Create new billing period with proper allocations
    }

    async processEndOfPeriod(subscriptionPeriodId) {
        // Handle end-of-period processing, billing, and rollover
    }

    async calculateAdditionalCharges(subscriptionPeriodId) {
        // Calculate additional charges for usage beyond included allocations
    }
}
```

## Integration Strategy

### Integration with Existing Billing System

The subscription system integrates seamlessly with the existing [`BillingService.js`](services/BillingService.js:7) and balance transaction system:

```javascript
// Enhanced BillingService integration
class BillingService {
    // ... existing methods ...

    async processSubscriptionPayment(organizationId, amount, description, metadata = {}) {
        // Use existing balance transaction system for subscription payments
        return await this.addCredit(
            organizationId,
            amount,
            description,
            'subscription_payment',
            metadata.subscriptionPeriodId || metadata.subscriptionId,
            null,
            metadata
        );
    }
    
    async chargeAdditionalUsage(organizationId, usageType, amount, metadata = {}) {
        // Charge additional usage to account balance
        return await this.deductFunds(
            organizationId,
            amount,
            `Additional ${usageType} usage`,
            'subscription_usage',
            metadata.referenceId,
            null
        );
    }
    
    async getSubscriptionBalance(organizationId) {
        // Get balance specifically for subscription-related charges
        const balance = await this.getOrganizationBalance(organizationId);
        
        // Calculate pending subscription charges
        const pendingCharges = await this.calculatePendingSubscriptionCharges(organizationId);
        
        return {
            ...balance,
            pending_subscription_charges: pendingCharges,
            available_for_additional_usage: balance.balance - pendingCharges
        };
    }
}
```

### Integration with Campaign System

Enhanced [`CampaignService.js`](services/CampaignService.js:9) integration:

```javascript
// Campaign allocation validation middleware
const validateCampaignAllocation = async (req, res, next) => {
    try {
        const { organization_id } = req;
        const { leadCount } = req.body;
        
        const validation = await allocationService.validateCampaignAllocation(
            organization_id,
            req.params.campaign_id,
            leadCount
        );
        
        if (!validation.allowed) {
            return res.status(400).json({
                success: false,
                message: validation.reason,
                additionalCost: validation.additionalCost,
                requiresPayment: validation.requiresPayment
            });
        }
        
        req.campaignAllocation = validation;
        next();
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
};

// Enhanced CampaignService
class CampaignService {
    async validateCampaignCreation(organizationId, campaignData) {
        // Check subscription limits
        const subscription = await subscriptionService.getCurrentSubscription(organizationId);
        const currentPeriod = await subscriptionService.getCurrentPeriod(organizationId);
        
        // Validate campaign allocation
        if (currentPeriod.used_campaigns >= currentPeriod.allocated_campaigns) {
            throw new Error('Campaign limit exceeded for current billing period');
        }
        
        return true;
    }
    
    async allocateLeadsToCampaign(organizationId, campaignId, leadCount) {
        const allocation = await allocationService.allocateCampaignLeads(
            organizationId, 
            campaignId, 
            leadCount
        );
        
        // If allocation exceeds included leads, calculate additional cost
        if (allocation.requiresAdditionalPayment) {
            await this.processAdditionalLeadPayment(organizationId, allocation);
        }
        
        return allocation;
    }
}
```

## Billing Cycle Management

### Monthly Billing Process

```javascript
class BillingCycleService {
    async processMonthlyBilling(organizationId) {
        const subscription = await this.getCurrentSubscription(organizationId);
        const currentPeriod = await this.getCurrentPeriod(organizationId);
        
        // 1. Calculate usage charges
        const additionalCharges = await this.calculateAdditionalCharges(currentPeriod.id);
        
        // 2. Process payment
        const totalAmount = subscription.monthly_price + additionalCharges;
        await this.billingService.processSubscriptionPayment(
            organizationId,
            totalAmount,
            `Monthly subscription - ${subscription.plan.name}`,
            { subscriptionPeriodId: currentPeriod.id }
        );
        
        // 3. Create new billing period
        await this.createNewBillingPeriod(subscription.id);
        
        // 4. Reset allocations
        await this.resetMonthlyAllocations(subscription.id);
    }
    
    async processAnnualBilling(organizationId) {
        const subscription = await this.getCurrentSubscription(organizationId);
        
        // 1. Process annual payment
        await this.billingService.processSubscriptionPayment(
            organizationId,
            subscription.annual_price,
            `Annual subscription - ${subscription.plan.name}`,
            { subscriptionId: subscription.id }
        );
        
        // 2. Handle rollover logic for unused campaigns
        await this.processAnnualRollover(subscription.id);
        
        // 3. Create new annual period
        await this.createNewAnnualPeriod(subscription.id);
    }
}
```

### Rollover Logic for Annual Plans

```javascript
async processAnnualRollover(subscriptionId) {
    const periods = await this.getPeriodsForYear(subscriptionId);
    
    let totalUnusedCampaigns = 0;
    let totalUnusedLeads = 0;
    
    for (const period of periods) {
        totalUnusedCampaigns += (period.allocated_campaigns - period.used_campaigns);
        totalUnusedLeads += (period.allocated_leads - period.used_leads);
    }
    
    // Create rollover allocation for new year
    await this.createRolloverAllocation(subscriptionId, {
        rollover_campaigns: Math.min(totalUnusedCampaigns, 12), // Max 1 year rollover
        rollover_leads: totalUnusedLeads
    });
}
```

## Plan Change Management

### Upgrade/Downgrade Logic

```javascript
class SubscriptionService {
    async changeSubscriptionPlan(organizationId, newPlanId, changeType = 'immediate') {
        const currentSubscription = await this.getCurrentSubscription(organizationId);
        const newPlan = await this.getPlan(newPlanId);
        
        if (this.isUpgrade(currentSubscription.plan, newPlan)) {
            return await this.handlePlanUpgrade(currentSubscription, newPlan);
        } else {
            return await this.handlePlanDowngrade(currentSubscription, newPlan, changeType);
        }
    }
    
    async handlePlanUpgrade(subscription, newPlan) {
        // Immediate upgrade with proration
        const prorationAmount = await this.calculateProration(subscription, newPlan, new Date());
        
        // Charge proration amount
        await this.billingService.processSubscriptionPayment(
            subscription.organization_id,
            prorationAmount,
            `Plan upgrade proration - ${newPlan.name}`,
            { changeType: 'upgrade' }
        );
        
        // Update subscription immediately
        await this.updateSubscription(subscription.id, {
            subscription_plan_id: newPlan.id,
            monthly_price: newPlan.monthly_price,
            annual_price: newPlan.annual_price
        });
        
        // Adjust current period allocations
        await this.adjustCurrentPeriodAllocations(subscription.id, newPlan);
    }
    
    async handlePlanDowngrade(subscription, newPlan, changeType) {
        if (changeType === 'immediate') {
            // Immediate downgrade with credit
            const creditAmount = await this.calculateProration(subscription, newPlan, new Date());
            
            await this.billingService.addCredit(
                subscription.organization_id,
                Math.abs(creditAmount),
                `Plan downgrade credit - ${newPlan.name}`,
                'plan_change'
            );
        }
        
        // Schedule change for next billing cycle
        await this.scheduleSubscriptionChange(subscription.id, newPlan.id, subscription.next_billing_date);
    }
}
```

## Implementation Roadmap

### Phase 1: Core Infrastructure (Week 1-2)
**Deliverables:**
- Database migrations for subscription tables
- Basic SubscriptionService implementation
- Subscription plan management API endpoints
- Plan subscription functionality

**Tasks:**
1. Create database migrations for all subscription tables
2. Implement basic SubscriptionService class
3. Create subscription management API routes
4. Add plan CRUD operations
5. Implement basic subscription creation

### Phase 2: Campaign Integration (Week 3-4)
**Deliverables:**
- AllocationService implementation
- Campaign validation with subscriptions
- Campaign allocation tracking
- Additional usage charging

**Tasks:**
1. Implement AllocationService class
2. Integrate campaign validation with subscription limits
3. Create campaign allocation tracking system
4. Implement additional usage charging logic
5. Add campaign allocation API endpoints

### Phase 3: Billing Cycles (Week 5-6)
**Deliverables:**
- BillingCycleService implementation
- Monthly/annual billing processes
- Rollover logic for annual plans
- Billing automation

**Tasks:**
1. Implement BillingCycleService class
2. Create monthly billing process
3. Create annual billing process with rollover
4. Implement billing automation and scheduling
5. Add billing history and invoice generation

### Phase 4: Plan Management (Week 7-8)
**Deliverables:**
- Plan change logic (upgrade/downgrade)
- Proration calculations
- Plan change scheduling
- Enhanced subscription management

**Tasks:**
1. Implement plan upgrade logic with immediate proration
2. Implement plan downgrade logic with next-cycle scheduling
3. Create proration calculation system
4. Add plan change scheduling and processing
5. Enhance subscription management APIs

### Phase 5: Integration & Testing (Week 9-10)
**Deliverables:**
- Full integration with existing billing system
- Comprehensive testing suite
- Performance optimization
- Documentation and deployment

**Tasks:**
1. Complete integration with existing BillingService
2. Comprehensive unit and integration testing
3. Performance optimization and caching
4. API documentation and user guides
5. Production deployment and monitoring

### Detailed Implementation Schedule

```mermaid
gantt
    title Subscription Billing System Implementation
    dateFormat  YYYY-MM-DD
    section Phase 1: Core Infrastructure
    Database Migrations           :2025-01-01, 3d
    SubscriptionService          :2025-01-04, 4d
    API Endpoints               :2025-01-08, 3d
    Plan Management             :2025-01-11, 4d
    
    section Phase 2: Campaign Integration
    AllocationService           :2025-01-15, 4d
    Campaign Validation         :2025-01-19, 3d
    Allocation Tracking         :2025-01-22, 4d
    Usage Charging             :2025-01-26, 3d
    
    section Phase 3: Billing Cycles
    BillingCycleService        :2025-01-29, 4d
    Monthly Billing            :2025-02-02, 3d
    Annual Billing & Rollover  :2025-02-05, 4d
    Billing Automation         :2025-02-09, 3d
    
    section Phase 4: Plan Management
    Upgrade Logic              :2025-02-12, 4d
    Downgrade Logic            :2025-02-16, 3d
    Proration System           :2025-02-19, 4d
    Change Scheduling          :2025-02-23, 3d
    
    section Phase 5: Integration & Testing
    System Integration         :2025-02-26, 4d
    Testing Suite              :2025-03-02, 3d
    Performance Optimization
### Detailed Implementation Schedule

```mermaid
gantt
    title Subscription Billing System Implementation
    dateFormat  YYYY-MM-DD
    section Phase 1: Core Infrastructure
    Database Migrations           :2025-01-01, 3d
    SubscriptionService          :2025-01-04, 4d
    API Endpoints               :2025-01-08, 3d
    Plan Management             :2025-01-11, 4d
    
    section Phase 2: Campaign Integration
    AllocationService           :2025-01-15, 4d
    Campaign Validation         :2025-01-19, 3d
    Allocation Tracking         :2025-01-22, 4d
    Usage Charging             :2025-01-26, 3d
    
    section Phase 3: Billing Cycles
    BillingCycleService        :2025-01-29, 4d
    Monthly Billing            :2025-02-02, 3d
    Annual Billing & Rollover  :2025-02-05, 4d
    Billing Automation         :2025-02-09, 3d
    
    section Phase 4: Plan Management
    Upgrade Logic              :2025-02-12, 4d
    Downgrade Logic            :2025-02-16, 3d
    Proration System           :2025-02-19, 4d
    Change Scheduling          :2025-02-23, 3d
    
    section Phase 5: Integration & Testing
    System Integration         :2025-02-26, 4d
    Testing Suite              :2025-03-02, 3d
    Performance Optimization   :2025-03-05, 4d
    Documentation & Deployment :2025-03-09, 3d
```

## Key Benefits

### 1. Seamless Integration
- **Builds on Existing Infrastructure**: Leverages current [`organization_balances`](migrations/20250607_004_create_organization_balances.sql:4) and [`balance_transactions`](migrations/20250607_005_create_balance_transactions.sql:4) tables
- **Minimal Disruption**: Existing DID billing continues to work while adding subscription features
- **Unified Billing**: Single system handles both subscription and usage-based billing

### 2. Flexible Billing Models
- **Multiple Billing Cycles**: Support for both monthly and annual subscriptions
- **Rollover Benefits**: Annual plans get unused campaign/lead rollover within 12-month terms
- **Usage-Based Pricing**: Additional campaigns and reblasts charged at competitive rates
- **Plan Flexibility**: Easy upgrades with immediate effect, controlled downgrades

### 3. Comprehensive Tracking
- **Detailed Usage Monitoring**: Track campaigns, leads, inbound minutes, and local numbers
- **Allocation Management**: Precise tracking of included vs. additional usage
- **Audit Trail**: Complete history of all subscription changes and billing events
- **Real-time Validation**: Prevent overages with real-time usage validation

### 4. Scalable Architecture
- **Enterprise Ready**: Designed to handle high-volume enterprise usage
- **Performance Optimized**: Efficient database design with proper indexing
- **Modular Design**: Services can be scaled independently
- **API-First**: RESTful APIs enable easy integration and future expansion

### 5. Business Intelligence
- **Revenue Tracking**: Detailed revenue analytics by plan, organization, and time period
- **Usage Analytics**: Insights into customer usage patterns and optimization opportunities
- **Churn Prevention**: Early warning systems for usage pattern changes
- **Growth Metrics**: Track plan upgrades, downgrades, and customer lifetime value

## Technical Considerations

### Performance Optimization

```javascript
// Caching Strategy
class SubscriptionCache {
    constructor() {
        this.redis = new Redis(process.env.REDIS_URL);
        this.cacheTTL = {
            subscription: 300, // 5 minutes
            currentPeriod: 60,  // 1 minute
            usage: 30          // 30 seconds
        };
    }
    
    async getCachedSubscription(organizationId) {
        const cacheKey = `subscription:${organizationId}`;
        const cached = await this.redis.get(cacheKey);
        
        if (cached) {
            return JSON.parse(cached);
        }
        
        const subscription = await this.fetchSubscriptionFromDB(organizationId);
        await this.redis.setex(cacheKey, this.cacheTTL.subscription, JSON.stringify(subscription));
        
        return subscription;
    }
}

// Database Connection Pooling
const dbConfig = {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    max: 20, // Maximum number of connections
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
};
```

### Error Handling and Resilience

```javascript
// Retry Logic for Critical Operations
class BillingOperations {
    async processPaymentWithRetry(organizationId, amount, description, maxRetries = 3) {
        let lastError;
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                return await this.processPayment(organizationId, amount, description);
            } catch (error) {
                lastError = error;
                
                if (this.isRetryableError(error) && attempt < maxRetries) {
                    const delay = Math.pow(2, attempt) * 1000; // Exponential backoff
                    await this.sleep(delay);
                    continue;
                }
                
                throw error;
            }
        }
        
        throw lastError;
    }
    
    isRetryableError(error) {
        // Define which errors are retryable (network issues, temporary DB issues, etc.)
        return error.code === 'ECONNRESET' || 
               error.code === 'ETIMEDOUT' ||
               error.message.includes('connection');
    }
}
```

### Data Consistency

```javascript
// Transaction Management for Critical Operations
class SubscriptionTransactions {
    async changeSubscriptionPlan(organizationId, newPlanId, changeType) {
        const client = await this.supabase.getClient();
        
        try {
            await client.query('BEGIN');
            
            // 1. Update subscription
            const subscription = await this.updateSubscription(client, organizationId, newPlanId);
            
            // 2. Calculate and process proration
            const proration = await this.calculateProration(client, subscription, newPlanId);
            
            // 3. Update current period allocations
            await this.updateCurrentPeriodAllocations(client, subscription.id, newPlanId);
            
            // 4. Create change record
            await this.createChangeRecord(client, subscription.id, proration);
            
            await client.query('COMMIT');
            
            return subscription;
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    }
}
```

## Security & Compliance

### Data Protection

```javascript
// PII Data Handling
class DataProtection {
    // Encrypt sensitive subscription data
    encryptSubscriptionData(data) {
        const sensitiveFields = ['stripe_customer_id', 'payment_method_id'];
        const encrypted = { ...data };
        
        sensitiveFields.forEach(field => {
            if (encrypted[field]) {
                encrypted[field] = this.encrypt(encrypted[field]);
            }
        });
        
        return encrypted;
    }
    
    // Audit logging for subscription changes
    async logSubscriptionChange(organizationId, changeType, oldData, newData, userId) {
        await this.supabase
            .from('subscription_audit_logs')
            .insert({
                organization_id: organizationId,
                change_type: changeType,
                old_data: this.sanitizeForLogging(oldData),
                new_data: this.sanitizeForLogging(newData),
                changed_by: userId,
                ip_address: this.getCurrentIP(),
                user_agent: this.getCurrentUserAgent(),
                timestamp: new Date().toISOString()
            });
    }
}
```

### Access Control

```javascript
// Role-based access control for subscription operations
const subscriptionPermissions = {
    'org_admin': ['view', 'subscribe', 'change_plan', 'cancel', 'view_billing'],
    'org_member': ['view', 'view_usage'],
    'billing_admin': ['view', 'subscribe', 'change_plan', 'cancel', 'view_billing', 'process_billing'],
    'master_admin': ['*'] // All permissions
};

const checkSubscriptionPermission = (userRole, action) => {
    const permissions = subscriptionPermissions[userRole] || [];
    return permissions.includes('*') || permissions.includes(action);
};
```

### Compliance Requirements

```javascript
// GDPR/CCPA Compliance
class ComplianceManager {
    async handleDataDeletionRequest(organizationId) {
        // 1. Anonymize subscription data
        await this.anonymizeSubscriptionData(organizationId);
        
        // 2. Retain billing records for legal requirements (7 years)
        await this.markForRetention(organizationId, '7_years');
        
        // 3. Delete non-essential data
        await this.deleteNonEssentialData(organizationId);
        
        // 4. Log compliance action
        await this.logComplianceAction('data_deletion', organizationId);
    }
    
    async generateDataExport(organizationId) {
        // Export all subscription and billing data for the organization
        const subscriptionData = await this.getSubscriptionData(organizationId);
        const billingData = await this.getBillingData(organizationId);
        const usageData = await this.getUsageData(organizationId);
        
        return {
            subscription: subscriptionData,
            billing: billingData,
            usage: usageData,
            exported_at: new Date().toISOString()
        };
    }
}
```

## Monitoring & Analytics

### System Monitoring

```javascript
// Health Check Endpoints
class HealthMonitoring {
    async checkSubscriptionSystemHealth() {
        const checks = {
            database: await this.checkDatabaseConnection(),
            billing_service: await this.checkBillingService(),
            cache: await this.checkCacheConnection(),
            external_apis: await this.checkExternalAPIs()
        };
        
        const allHealthy = Object.values(checks).every(check => check.healthy);
        
        return {
            status: allHealthy ? 'healthy' : 'unhealthy',
            checks,
            timestamp: new Date().toISOString()
        };
    }
    
    // Metrics collection
    async collectMetrics() {
        return {
            active_subscriptions: await this.countActiveSubscriptions(),
            monthly_revenue: await this.calculateMonthlyRevenue(),
            usage_by_plan: await this.getUsageByPlan(),
            churn_rate: await this.calculateChurnRate(),
            average_revenue_per_user: await this.calculateARPU()
        };
    }
}
```

### Business Analytics

```javascript
// Revenue Analytics
class RevenueAnalytics {
    async generateRevenueReport(startDate, endDate) {
        const report = {
            period: { start: startDate, end: endDate },
            total_revenue: 0,
            subscription_revenue: 0,
            usage_revenue: 0,
            by_plan: {},
            growth_metrics: {}
        };
        
        // Calculate subscription revenue
        const subscriptionRevenue = await this.calculateSubscriptionRevenue(startDate, endDate);
        
        // Calculate usage revenue (additional campaigns, reblasts)
        const usageRevenue = await this.calculateUsageRevenue(startDate, endDate);
        
        // Calculate growth metrics
        const growthMetrics = await this.calculateGrowthMetrics(startDate, endDate);
        
        return {
            ...report,
            subscription_revenue: subscriptionRevenue.total,
            usage_revenue: usageRevenue.total,
            total_revenue: subscriptionRevenue.total + usageRevenue.total,
            by_plan: subscriptionRevenue.by_plan,
            growth_metrics: growthMetrics
        };
    }
    
    async predictChurn(organizationId) {
        // Analyze usage patterns to predict churn risk
        const usageHistory = await this.getUsageHistory(organizationId, 90); // Last 90 days
        const subscriptionHistory = await this.getSubscriptionHistory(organizationId);
        
        const churnIndicators = {
            declining_usage: this.analyzeUsageTrend(usageHistory),
            support_tickets: await this.getSupportTicketCount(organizationId, 30),
            payment_failures: await this.getPaymentFailures(organizationId, 30),
            feature_adoption: await this.getFeatureAdoption(organizationId)
        };
        
        const churnScore = this.calculateChurnScore(churnIndicators);
        
        return {
            organization_id: organizationId,
            churn_score: churnScore,
            risk_level: this.getRiskLevel(churnScore),
            indicators: churnIndicators,
            recommendations: this.getRetentionRecommendations(churnIndicators)
        };
    }
}
```

### Alerting System

```javascript
// Automated Alerts
class AlertingSystem {
    async checkBillingAlerts() {
        // Check for failed payments
        const failedPayments = await this.getFailedPayments();
        if (failedPayments.length > 0) {
            await this.sendAlert('billing_failures', failedPayments);
        }
        
        // Check for high churn risk
        const highChurnRisk = await this.getHighChurnRiskOrganizations();
        if (highChurnRisk.length > 0) {
            await this.sendAlert('churn_risk', highChurnRisk);
        }
        
        // Check for usage anomalies
        const usageAnomalies = await this.detectUsageAnomalies();
        if (usageAnomalies.length > 0) {
            await this.sendAlert('usage_anomalies', usageAnomalies);
        }
    }
    
    async sendAlert(type, data) {
        const alert = {
            type,
            data,
            timestamp: new Date().toISOString(),
            severity: this.getAlertSeverity(type)
        };
        
        // Send to appropriate channels (Slack, email, PagerDuty, etc.)
        await this.notificationService.send(alert);
        
        // Log alert
        await this.logAlert(alert);
    }
}
```

---

## Conclusion

This comprehensive subscription billing system architecture provides ClearVoice AI with a robust, scalable, and flexible billing solution that:

1. **Integrates Seamlessly** with existing infrastructure while adding powerful subscription capabilities
2. **Supports Complex Billing Models** including monthly/annual cycles, rollovers, and usage-based pricing
3. **Ensures Data Integrity** through proper transaction management and audit trails
4. **Provides Business Intelligence** through comprehensive analytics and monitoring
5. **Maintains Security** with proper access controls and compliance measures
6. **Scales Efficiently** to handle enterprise-level usage and growth

The phased implementation approach ensures minimal disruption to existing operations while delivering immediate value through each phase. The system is designed to grow with the business and adapt to changing requirements while maintaining reliability and performance.

**Next Steps:**
1. Review and approve this architecture plan
2. Begin Phase 1 implementation with database migrations
3. Set up development and testing environments
4. Establish monitoring and alerting systems
5. Plan user training and documentation

This architecture positions ClearVoice AI for sustainable growth with a billing system that can handle current needs while scaling for future expansion.