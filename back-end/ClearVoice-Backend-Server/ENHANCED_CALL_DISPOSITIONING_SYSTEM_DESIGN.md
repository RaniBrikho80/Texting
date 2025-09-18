# Enhanced Call Dispositioning System Design

## Executive Summary

This document outlines the design for an enhanced call dispositioning system that will power interactive analytics dashboards for ClearVoice AI voice agent receptionists. The system provides robust call outcome categorization, real-time analytics, and customizable disposition categories for different business contexts.

## Current State Analysis

### Infrastructure Strengths
- **Strong Analytics Foundation**: [`OrganizationalAnalyticsService.js`](src/domains/analytics/services/OrganizationalAnalyticsService.js) provides comprehensive analytics capabilities
- **Robust Call Management**: [`CallHistoryService.js`](src/domains/telephony/services/CallHistoryService.js) handles call data with good filtering and search
- **Established API Patterns**: Consistent authentication, validation, and error handling across routes
- **Database Integration**: Supabase with good RLS and service layer architecture

### Current Limitations
- **Basic Disposition Tracking**: [`calls`](calls) table has a `disposition` field but inconsistently populated
- **Limited Campaign Disposition Support**: [`campaign_dispositions`](campaign_dispositions) table exists only for campaign calls
- **Manual Categorization**: No automated disposition detection or standardized categories
- **Fragmented Analytics**: Disposition analysis is minimal in current analytics service
- **API Inconsistency**: Mixed URL structures (`/api/analytics` vs `/api/telephony`)

## System Requirements

### Core Requirements
1. **Robust Call Dispositioning**: Every call must have a clear, categorized disposition
2. **Real-time Updates**: Dispositions update as calls complete with webhook integration
3. **Customizable Categories**: Organizations can define custom disposition categories
4. **Analytics Integration**: Seamless integration with existing analytics infrastructure
5. **API Consistency**: Unified `/api/v1` prefix structure
6. **Interactive Dashboard Support**: Power pie charts and disposition analytics

### Business Context Requirements
- Support for law firms, medical offices, dispensaries, and general business types
- Industry-specific disposition categories
- Configurable disposition rules per organization
- Compliance and audit trail requirements

## Database Schema Design

### Enhanced Disposition Tables

#### 1. `call_disposition_categories` Table
```sql
CREATE TABLE call_disposition_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    display_name VARCHAR(100) NOT NULL,
    description TEXT,
    color_hex VARCHAR(7) DEFAULT '#6B7280', -- For UI visualization
    icon VARCHAR(50), -- Icon identifier for UI
    is_success BOOLEAN DEFAULT false, -- Whether this disposition indicates success
    is_active BOOLEAN DEFAULT true,
    sort_order INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    UNIQUE(organization_id, name),
    CONSTRAINT valid_color_hex CHECK (color_hex ~ '^#[0-9A-Fa-f]{6}$')
);

-- RLS Policies
ALTER TABLE call_disposition_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their organization's disposition categories"
ON call_disposition_categories FOR SELECT
USING (organization_id IN (
    SELECT organization_id FROM user_roles 
    WHERE user_id = auth.uid()
));

CREATE POLICY "Admins can manage disposition categories"
ON call_disposition_categories FOR ALL
USING (organization_id IN (
    SELECT ur.organization_id FROM user_roles ur
    JOIN role_permissions rp ON ur.role_id = rp.role_id
    WHERE ur.user_id = auth.uid() 
    AND rp.permission_slug IN ('calls:admin', 'organization:admin')
));
```

#### 2. `call_disposition_rules` Table
```sql
CREATE TABLE call_disposition_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    category_id UUID NOT NULL REFERENCES call_disposition_categories(id) ON DELETE CASCADE,
    rule_name VARCHAR(100) NOT NULL,
    rule_type VARCHAR(50) NOT NULL, -- 'duration', 'transfer_status', 'keywords', 'ai_analysis', 'manual'
    conditions JSONB NOT NULL, -- Rule conditions in JSON format
    priority INTEGER DEFAULT 0, -- Higher priority rules run first
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_rule_type CHECK (rule_type IN ('duration', 'transfer_status', 'keywords', 'ai_analysis', 'manual'))
);

-- RLS Policies
ALTER TABLE call_disposition_rules ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their organization's disposition rules"
ON call_disposition_rules FOR SELECT
USING (organization_id IN (
    SELECT organization_id FROM user_roles 
    WHERE user_id = auth.uid()
));

CREATE POLICY "Admins can manage disposition rules"
ON call_disposition_rules FOR ALL
USING (organization_id IN (
    SELECT ur.organization_id FROM user_roles ur
    JOIN role_permissions rp ON ur.role_id = rp.role_id
    WHERE ur.user_id = auth.uid() 
    AND rp.permission_slug IN ('calls:admin', 'organization:admin')
));
```

#### 3. Enhanced `calls` Table Modifications
```sql
-- Add enhanced disposition fields to existing calls table
ALTER TABLE calls ADD COLUMN IF NOT EXISTS disposition_category_id UUID REFERENCES call_disposition_categories(id);
ALTER TABLE calls ADD COLUMN IF NOT EXISTS disposition_confidence DECIMAL(3,2); -- 0.00 to 1.00
ALTER TABLE calls ADD COLUMN IF NOT EXISTS disposition_method VARCHAR(50); -- 'automatic', 'manual', 'ai_analysis'
ALTER TABLE calls ADD COLUMN IF NOT EXISTS disposition_timestamp TIMESTAMP WITH TIME ZONE;
ALTER TABLE calls ADD COLUMN IF NOT EXISTS disposition_notes TEXT;
ALTER TABLE calls ADD COLUMN IF NOT EXISTS disposition_metadata JSONB;

-- Create index for disposition analytics
CREATE INDEX IF NOT EXISTS idx_calls_disposition_category ON calls(organization_id, disposition_category_id, created_at);
CREATE INDEX IF NOT EXISTS idx_calls_disposition_analytics ON calls(organization_id, disposition_category_id, created_at, status) WHERE disposition_category_id IS NOT NULL;
```

#### 4. `call_disposition_history` Table
```sql
CREATE TABLE call_disposition_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    call_id UUID NOT NULL REFERENCES calls(id) ON DELETE CASCADE,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    previous_category_id UUID REFERENCES call_disposition_categories(id),
    new_category_id UUID REFERENCES call_disposition_categories(id),
    changed_by_user_id UUID REFERENCES auth.users(id),
    change_method VARCHAR(50) NOT NULL, -- 'automatic', 'manual', 'ai_analysis', 'rule_engine'
    change_reason TEXT,
    confidence_score DECIMAL(3,2),
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    CONSTRAINT valid_change_method CHECK (change_method IN ('automatic', 'manual', 'ai_analysis', 'rule_engine'))
);

-- RLS Policies
ALTER TABLE call_disposition_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their organization's disposition history"
ON call_disposition_history FOR SELECT
USING (organization_id IN (
    SELECT organization_id FROM user_roles 
    WHERE user_id = auth.uid()
));
```

### Database Indexes for Performance
```sql
-- Analytics performance indexes
CREATE INDEX idx_calls_disposition_created_at ON calls(disposition_category_id, created_at) WHERE disposition_category_id IS NOT NULL;
CREATE INDEX idx_calls_org_disposition_status ON calls(organization_id, disposition_category_id, status);

-- Rule processing indexes
CREATE INDEX idx_disposition_rules_active ON call_disposition_rules(organization_id, priority, is_active) WHERE is_active = true;
CREATE INDEX idx_disposition_categories_active ON call_disposition_categories(organization_id, sort_order, is_active) WHERE is_active = true;
```

## Standard Disposition Categories

### Universal Categories (All Business Types)
```javascript
const UNIVERSAL_DISPOSITION_CATEGORIES = [
    {
        name: 'appointment_scheduled',
        displayName: 'Appointment Scheduled',
        description: 'Customer successfully scheduled an appointment',
        colorHex: '#10B981', // Green
        icon: 'calendar-check',
        isSuccess: true,
        sortOrder: 1
    },
    {
        name: 'information_provided',
        displayName: 'Information Provided',
        description: 'Caller received requested information',
        colorHex: '#3B82F6', // Blue
        icon: 'info-circle',
        isSuccess: true,
        sortOrder: 2
    },
    {
        name: 'transferred_successfully',
        displayName: 'Transferred Successfully',
        description: 'Call transferred to appropriate person/department',
        colorHex: '#8B5CF6', // Purple
        icon: 'phone-forwarded',
        isSuccess: true,
        sortOrder: 3
    },
    {
        name: 'message_taken',
        displayName: 'Message Taken',
        description: 'Message recorded for callback',
        colorHex: '#06B6D4', // Cyan
        icon: 'message-square',
        isSuccess: true,
        sortOrder: 4
    },
    {
        name: 'voicemail_left',
        displayName: 'Voicemail Left',
        description: 'Caller left voicemail',
        colorHex: '#84CC16', // Lime
        icon: 'voicemail',
        isSuccess: false,
        sortOrder: 5
    },
    {
        name: 'inquiry_general',
        displayName: 'General Inquiry',
        description: 'General business inquiry handled',
        colorHex: '#6B7280', // Gray
        icon: 'help-circle',
        isSuccess: true,
        sortOrder: 6
    },
    {
        name: 'no_response',
        displayName: 'No Response',
        description: 'Caller did not respond or hung up quickly',
        colorHex: '#EF4444', // Red
        icon: 'phone-x',
        isSuccess: false,
        sortOrder: 7
    },
    {
        name: 'wrong_number',
        displayName: 'Wrong Number',
        description: 'Caller dialed wrong number',
        colorHex: '#F59E0B', // Yellow
        icon: 'phone-missed',
        isSuccess: false,
        sortOrder: 8
    },
    {
        name: 'spam_robocall',
        displayName: 'Spam/Robocall',
        description: 'Identified as spam or robocall',
        colorHex: '#DC2626', // Dark Red
        icon: 'shield-x',
        isSuccess: false,
        sortOrder: 9
    },
    {
        name: 'technical_issue',
        displayName: 'Technical Issue',
        description: 'Call ended due to technical problems',
        colorHex: '#7C2D12', // Brown
        icon: 'alert-triangle',
        isSuccess: false,
        sortOrder: 10
    }
];
```

### Industry-Specific Categories

#### Law Firm Categories
```javascript
const LAW_FIRM_CATEGORIES = [
    {
        name: 'consultation_scheduled',
        displayName: 'Consultation Scheduled',
        description: 'Initial consultation appointment scheduled',
        colorHex: '#059669',
        icon: 'scale',
        isSuccess: true
    },
    {
        name: 'case_inquiry',
        displayName: 'Case Inquiry',
        description: 'Potential client inquiring about legal services',
        colorHex: '#0D9488',
        icon: 'briefcase',
        isSuccess: true
    },
    {
        name: 'existing_client_call',
        displayName: 'Existing Client Call',
        description: 'Call from existing client regarding their case',
        colorHex: '#0891B2',
        icon: 'user-check',
        isSuccess: true
    },
    {
        name: 'document_request',
        displayName: 'Document Request',
        description: 'Client requesting legal documents',
        colorHex: '#7C3AED',
        icon: 'file-text',
        isSuccess: true
    },
    {
        name: 'billing_inquiry',
        displayName: 'Billing Inquiry',
        description: 'Questions about legal fees or billing',
        colorHex: '#DB2777',
        icon: 'credit-card',
        isSuccess: true
    }
];
```

#### Medical Office Categories
```javascript
const MEDICAL_OFFICE_CATEGORIES = [
    {
        name: 'appointment_scheduled',
        displayName: 'Appointment Scheduled',
        description: 'Patient scheduled medical appointment',
        colorHex: '#10B981',
        icon: 'calendar-heart',
        isSuccess: true
    },
    {
        name: 'prescription_refill',
        displayName: 'Prescription Refill',
        description: 'Patient requesting prescription refill',
        colorHex: '#F59E0B',
        icon: 'pill',
        isSuccess: true
    },
    {
        name: 'test_results_inquiry',
        displayName: 'Test Results Inquiry',
        description: 'Patient calling about test results',
        colorHex: '#3B82F6',
        icon: 'clipboard-list',
        isSuccess: true
    },
    {
        name: 'insurance_verification',
        displayName: 'Insurance Verification',
        description: 'Insurance-related inquiry',
        colorHex: '#8B5CF6',
        icon: 'shield-check',
        isSuccess: true
    },
    {
        name: 'emergency_call',
        displayName: 'Emergency Call',
        description: 'Medical emergency requiring immediate attention',
        colorHex: '#DC2626',
        icon: 'alert-circle',
        isSuccess: true
    }
];
```

#### Cannabis Dispensary Categories
```javascript
const DISPENSARY_CATEGORIES = [
    {
        name: 'product_inquiry',
        displayName: 'Product Inquiry',
        description: 'Customer asking about available products',
        colorHex: '#059669',
        icon: 'leaf',
        isSuccess: true
    },
    {
        name: 'order_status',
        displayName: 'Order Status',
        description: 'Customer checking on their order',
        colorHex: '#0891B2',
        icon: 'package',
        isSuccess: true
    },
    {
        name: 'delivery_inquiry',
        displayName: 'Delivery Inquiry',
        description: 'Questions about delivery options',
        colorHex: '#7C3AED',
        icon: 'truck',
        isSuccess: true
    },
    {
        name: 'compliance_question',
        displayName: 'Compliance Question',
        description: 'Legal or compliance-related inquiry',
        colorHex: '#DC2626',
        icon: 'shield',
        isSuccess: true
    },
    {
        name: 'hours_location',
        displayName: 'Hours & Location',
        description: 'Asking about store hours or location',
        colorHex: '#6B7280',
        icon: 'map-pin',
        isSuccess: true
    }
];
```

## Service Architecture Design

### Core Service: `CallDispositionService`

```javascript
// src/domains/analytics/services/CallDispositionService.js
import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

class CallDispositionService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            {
                auth: {
                    autoRefreshToken: false,
                    persistSession: false
                }
            }
        );
    }

    /**
     * Automatically determine call disposition based on rules
     * @param {string} callId - Call ID
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Object>} Disposition result
     */
    async determineCallDisposition(callId, organizationId) {
        try {
            const call = await this.getCallDetails(callId, organizationId);
            if (!call) {
                throw new Error('Call not found');
            }

            const rules = await this.getActiveDispositionRules(organizationId);
            const disposition = await this.applyDispositionRules(call, rules);

            if (disposition) {
                await this.updateCallDisposition(callId, disposition.categoryId, {
                    method: 'automatic',
                    confidence: disposition.confidence,
                    notes: disposition.reason,
                    metadata: disposition.metadata
                });
            }

            return disposition;
        } catch (error) {
            logError('CallDispositionService', 'Error determining call disposition:', error);
            throw error;
        }
    }

    /**
     * Apply disposition rules to determine category
     * @param {Object} call - Call data
     * @param {Array} rules - Disposition rules
     * @returns {Promise<Object>} Best matching disposition
     */
    async applyDispositionRules(call, rules) {
        const sortedRules = rules.sort((a, b) => b.priority - a.priority);
        
        for (const rule of sortedRules) {
            const match = await this.evaluateRule(call, rule);
            if (match) {
                return {
                    categoryId: rule.category_id,
                    confidence: match.confidence,
                    reason: match.reason,
                    metadata: match.metadata
                };
            }
        }

        return null;
    }

    /**
     * Evaluate a single disposition rule against call data
     * @param {Object} call - Call data
     * @param {Object} rule - Disposition rule
     * @returns {Promise<Object|null>} Match result
     */
    async evaluateRule(call, rule) {
        const { rule_type, conditions } = rule;

        switch (rule_type) {
            case 'duration':
                return this.evaluateDurationRule(call, conditions);
            case 'transfer_status':
                return this.evaluateTransferRule(call, conditions);
            case 'keywords':
                return await this.evaluateKeywordRule(call, conditions);
            case 'ai_analysis':
                return await this.evaluateAIAnalysisRule(call, conditions);
            default:
                return null;
        }
    }

    /**
     * Get disposition analytics for pie chart
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range filter
     * @returns {Promise<Object>} Analytics data
     */
    async getDispositionAnalytics(organizationId, dateRange) {
        try {
            const { data: dispositionData, error } = await this.supabase
                .from('calls')
                .select(`
                    disposition_category_id,
                    call_disposition_categories!inner(
                        name,
                        display_name,
                        color_hex,
                        icon,
                        is_success
                    )
                `)
                .eq('organization_id', organizationId)
                .not('disposition_category_id', 'is', null)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end);

            if (error) throw error;

            return this.aggregateDispositionData(dispositionData);
        } catch (error) {
            logError('CallDispositionService', 'Error getting disposition analytics:', error);
            throw error;
        }
    }

    /**
     * Get organization's disposition categories
     * @param {string} organizationId - Organization ID
     * @returns {Promise<Array>} Disposition categories
     */
    async getDispositionCategories(organizationId) {
        const { data, error } = await this.supabase
            .from('call_disposition_categories')
            .select('*')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .order('sort_order');

        if (error) throw error;
        return data;
    }

    /**
     * Create new disposition category
     * @param {string} organizationId - Organization ID
     * @param {Object} categoryData - Category data
     * @returns {Promise<Object>} Created category
     */
    async createDispositionCategory(organizationId, categoryData) {
        const { data, error } = await this.supabase
            .from('call_disposition_categories')
            .insert({
                organization_id: organizationId,
                ...categoryData
            })
            .select()
            .single();

        if (error) throw error;
        return data;
    }

    /**
     * Update call disposition
     * @param {string} callId - Call ID
     * @param {string} categoryId - Disposition category ID
     * @param {Object} options - Update options
     * @returns {Promise<Object>} Update result
     */
    async updateCallDisposition(callId, categoryId, options = {}) {
        const {
            method = 'manual',
            confidence = null,
            notes = null,
            metadata = null,
            userId = null
        } = options;

        // Get current disposition for history
        const { data: currentCall } = await this.supabase
            .from('calls')
            .select('disposition_category_id, organization_id')
            .eq('id', callId)
            .single();

        // Update call disposition
        const { data: updatedCall, error } = await this.supabase
            .from('calls')
            .update({
                disposition_category_id: categoryId,
                disposition_confidence: confidence,
                disposition_method: method,
                disposition_timestamp: new Date().toISOString(),
                disposition_notes: notes,
                disposition_metadata: metadata
            })
            .eq('id', callId)
            .select()
            .single();

        if (error) throw error;

        // Record history
        if (currentCall && currentCall.disposition_category_id !== categoryId) {
            await this.recordDispositionHistory(
                callId,
                currentCall.organization_id,
                currentCall.disposition_category_id,
                categoryId,
                method,
                userId,
                notes,
                confidence,
                metadata
            );
        }

        return updatedCall;
    }

    // ... Additional helper methods
}

export default CallDispositionService;
```

### Enhanced Analytics Integration

```javascript
// Enhance existing OrganizationalAnalyticsService.js with disposition analytics

/**
 * Get enhanced disposition analytics for interactive dashboard
 */
async getEnhancedDispositionAnalytics(organizationId, dateRange) {
    const dispositionService = new CallDispositionService();
    
    const [dispositionData, trendsData, comparisonData] = await Promise.all([
        dispositionService.getDispositionAnalytics(organizationId, dateRange),
        this.getDispositionTrends(organizationId, dateRange),
        this.getDispositionComparison(organizationId, dateRange)
    ]);

    return {
        pie_chart_data: dispositionData.chartData,
        summary_stats: dispositionData.summary,
        trends: trendsData,
        period_comparison: comparisonData,
        success_rate: dispositionData.successRate,
        top_categories: dispositionData.topCategories
    };
}
```

## API Endpoint Design

### RESTful API Structure with `/api/v1` Prefix

#### Disposition Categories Management

```javascript
// GET /api/v1/organizations/{orgId}/disposition-categories
// Get all disposition categories for organization

// POST /api/v1/organizations/{orgId}/disposition-categories  
// Create new disposition category

// PUT /api/v1/organizations/{orgId}/disposition-categories/{categoryId}
// Update disposition category

// DELETE /api/v1/organizations/{orgId}/disposition-categories/{categoryId}
// Delete disposition category
```

#### Disposition Rules Management

```javascript
// GET /api/v1/organizations/{orgId}/disposition-rules
// Get all disposition rules

// POST /api/v1/organizations/{orgId}/disposition-rules
// Create new disposition rule

// PUT /api/v1/organizations/{orgId}/disposition-rules/{ruleId}
// Update disposition rule

// DELETE /api/v1/organizations/{orgId}/disposition-rules/{ruleId}
// Delete disposition rule
```

#### Call Disposition Operations

```javascript
// GET /api/v1/organizations/{orgId}/calls/{callId}/disposition
// Get call disposition details

// PUT /api/v1/organizations/{orgId}/calls/{callId}/disposition
// Update call disposition manually

// POST /api/v1/organizations/{orgId}/calls/{callId}/disposition/auto-determine
// Trigger automatic disposition determination

// GET /api/v1/organizations/{orgId}/calls/{callId}/disposition/history
// Get disposition change history
```

#### Analytics Endpoints

```javascript
// GET /api/v1/organizations/{orgId}/analytics/dispositions
// Get disposition analytics for pie chart

// GET /api/v1/organizations/{orgId}/analytics/dispositions/trends
// Get disposition trends over time

// GET /api/v1/organizations/{orgId}/analytics/dispositions/comparison
// Get period-over-period comparison

// GET /api/v1/organizations/{orgId}/analytics/dispositions/summary
// Get disposition summary statistics
```

### Example API Route Implementation

```javascript
// src/domains/analytics/routes/disposition-routes.js
import express from 'express';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { validateOrganizationAccess } from '../../../shared/middleware/organization.js';
import { body, param, query, validationResult } from 'express-validator';
import CallDispositionService from '../services/CallDispositionService.js';

const router = express.Router();
const dispositionService = new CallDispositionService();

/**
 * @route GET /api/v1/organizations/:orgId/analytics/dispositions
 * @desc Get disposition analytics for interactive pie chart
 * @access Private
 */
router.get('/:orgId/analytics/dispositions',
    authenticateToken,
    validateOrganizationAccess(),
    [
        param('orgId').isUUID().withMessage('Valid organization ID required'),
        query('range').optional().isIn(['7days', '30days', '3months', '1year']),
        query('startDate').optional().isISO8601(),
        query('endDate').optional().isISO8601()
    ],
    async (req, res) => {
        try {
            const { orgId } = req.params;
            const { range = '30days', startDate, endDate } = req.query;
            
            const dateRange = startDate && endDate 
                ? { start: startDate, end: endDate }
                : parseDateRange(range);
                
            const analytics = await dispositionService.getDispositionAnalytics(orgId, dateRange);
            
            res.json({
                success: true,
                data: analytics
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: 'Failed to get disposition analytics'
            });
        }
    }
);

/**
 * @route PUT /api/v1/organizations/:orgId/calls/:callId/disposition
 * @desc Update call disposition manually
 * @access Private
 */
router.put('/:orgId/calls/:callId/disposition',
    authenticateToken,
    validateOrganizationAccess(),
    [
        param('orgId').isUUID(),
        param('callId').isUUID(),
        body('categoryId').isUUID().withMessage('Valid category ID required'),
        body('notes').optional().isString(),
        body('confidence').optional().isFloat({ min: 0, max: 1 })
    ],
    async (req, res) => {
        try {
            const { orgId, callId } = req.params;
            const { categoryId, notes, confidence } = req.body;
            
            const result = await dispositionService.updateCallDisposition(callId, categoryId, {
                method: 'manual',
                notes,
                confidence,
                userId: req.user.id
            });
            
            res.json({
                success: true,
                data: result
            });
        } catch (error) {
            res.status(500).json({
                success: false,
                error: 'Failed to update call disposition'
            });
        }
    }
);

export default router;
```

## Real-time Update Mechanisms

### Webhook Integration for Call Completion

```javascript
// src/domains/telephony/webhooks/call-completion-webhook.js
import CallDispositionService from '../../analytics/services/CallDispositionService.js';

class CallCompletionWebhook {
    constructor() {
        this.dispositionService = new CallDispositionService();
    }

    /**
     * Handle call completion webhook from Ultravox/Twilio
     * @param {Object} webhookData - Webhook payload
     */
    async handleCallCompletion(webhookData) {
        try {
            const { callId, organizationId, status } = this.parseWebhookData(webhookData);
            
            if (status === 'completed') {
                // Automatically determine disposition
                await this.dispositionService.determineCallDisposition(callId, organizationId);
                
                // Trigger real-time update to frontend
                await this.broadcastDispositionUpdate(organizationId, callId);
            }
        } catch (error) {
            logError('CallCompletionWebhook', 'Error processing call completion:', error);
        }
    }

    /**
     * Broadcast disposition update to connected clients
     * @param {string} organizationId - Organization ID
     * @param {string} callId - Call ID
     */
    async broadcastDispositionUpdate(organizationId, callId) {
        const socketManager = require('../../../shared/websocket/SocketManager');
        
        // Get updated analytics data
        const analytics = await this.dispositionService.getDispositionAnalytics(
            organizationId, 
            this.getRecentDateRange()
        );
        
        // Broadcast to organization room
        socketManager.io.to(`org_${organizationId}`).emit('disposition_updated', {
            callId,
            analytics: analytics.chartData,
            timestamp: new Date().toISOString()
        });
    }
}
```

### WebSocket Updates for Dashboard

```javascript
// Frontend WebSocket listener for real-time pie chart updates
socket.on('disposition_updated', (data) => {
    // Update pie chart with new disposition data
    updateDispositionPieChart(data.analytics);
    
    // Show notification of new call disposition
    showNotification(`Call ${data.callId} disposition updated`);
    
    // Refresh analytics if currently viewing
    if (isAnalyticsDashboardActive()) {
        refreshAnalyticsDashboard();
    }
});
```

## Migration Strategy

### Phase 1: Database Schema Migration

```sql
-- Migration: 049_create_enhanced_call_disposition_system.sql

-- Step 1: Create new disposition tables
-- (Tables created as defined in Database Schema Design section)

-- Step 2: Migrate existing disposition data
INSERT INTO call_disposition_categories (organization_id, name, display_name, description, color_hex, is_success, sort_order)
SELECT DISTINCT 
    o.id as organization_id,
    COALESCE(c.disposition, 'unknown') as name,
    CASE 
        WHEN c.disposition = 'completed' THEN 'Call Completed'
        WHEN c.disposition = 'transferred' THEN 'Transferred Successfully'
        WHEN c.disposition = 'voicemail' THEN 'Voicemail Left'
        WHEN c.disposition = 'no-answer' THEN 'No Response'
        ELSE 'Unknown'
    END as display_name,
    'Migrated from legacy disposition field' as description,
    CASE 
        WHEN c.disposition IN ('completed', 'transferred') THEN '#10B981'
        WHEN c.disposition = 'voicemail' THEN '#F59E0B'
        ELSE '#6B7280'
    END as color_hex,
    CASE 
        WHEN c.disposition IN ('completed', 'transferred') THEN true
        ELSE false
    END as is_success,
    row_number() OVER (PARTITION BY o.id ORDER BY c.disposition) as sort_order
FROM calls c
JOIN organizations o ON c.organization_id = o.id
WHERE c.disposition IS NOT NULL
GROUP BY o.id, c.disposition;

-- Step 3: Update calls table with new disposition category references
UPDATE calls 
SET disposition_category_id = cdc.id,
    disposition_method = 'migrated',
    disposition_timestamp = created_at
FROM call_disposition_categories cdc 
WHERE calls.organization_id = cdc.organization_id 
    AND COALESCE(calls.disposition, 'unknown') = cdc.name
    AND calls.disposition_category_id IS NULL;

-- Step 4: Create default universal categories for all organizations
INSERT INTO call_disposition_categories (organization_id, name, display_name, description, color_hex, icon, is_success, sort_order)
SELECT 
    o.id as organization_id,
    unnest(ARRAY['appointment_scheduled', 'information_provided', 'transferred_successfully', 'message_taken', 'voicemail_left', 'inquiry_general', 'no_response', 'wrong_number', 'spam_robocall', 'technical_issue']) as name,
    unnest(ARRAY['Appointment Scheduled', 'Information Provided', 'Transferred Successfully', 'Message Taken', 'Voicemail Left', 'General Inquiry', 'No Response', 'Wrong Number', 'Spam/Robocall', 'Technical Issue']) as display_name,
    unnest(ARRAY['Customer successfully scheduled an appointment', 'Caller received requested information', 'Call transferred to appropriate person/department', 'Message recorded for callback', 'Caller left voicemail', 'General business inquiry handled', 'Caller did not respond or hung up quickly', 'Caller dialed wrong number', 'Identified as spam or robocall', 'Call ended due to technical problems']) as description,
    unnest(ARRAY['#10B981', '#3B82F6', '#8B5CF6', '#06B6D4', '#84CC16', '#6B7280', '#EF4444', '#F59E0B', '#DC2626', '#7C2D12']) as color_hex,
    unnest(ARRAY['calendar-check', 'info-circle', 'phone-forwarded', 'message-square', 'voicemail', 'help-circle', 'phone-x', 'phone-missed', 'shield-x', 'alert-triangle']) as icon,
    unnest(ARRAY[true, true, true, true, false, true, false, false, false, false]) as is_success,
    unnest(ARRAY[1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) as sort_order
FROM organizations o
WHERE NOT EXISTS (
    SELECT 1 FROM call_disposition_categories cdc 
    WHERE cdc.organization_id = o.id 
    AND cdc.name = 'appointment_scheduled'
);
```

### Phase 2: Service Layer Implementation

1. **Deploy `CallDispositionService`** with backward compatibility
2. **Update existing analytics services** to use new disposition data
3. **Implement webhook handlers** for automatic disposition detection
4. **Deploy API routes** with proper versioning

### Phase 3: Frontend Integration

1. **Update analytics dashboard** to use new disposition endpoints
2. **Implement interactive pie chart** component
3. **Add real-time WebSocket updates**
4. **Create disposition management UI** for administrators

### Phase 4: Data Cleanup and Optimization

1. **Remove legacy disposition field** after migration verification
2. **Optimize database indexes** based on usage patterns
3. **Implement archival strategy** for old disposition history
4. **Performance testing and tuning**

## Integration with Existing Analytics

### Enhanced OrganizationalAnalyticsService Integration

```javascript
// Add to existing analyzeCallData method in OrganizationalAnalyticsService.js

analyzeCallData(calls) {
    // ... existing code ...
    
    // Enhanced disposition analysis with new categorized data
    const enhancedDispositions = this.analyzeEnhancedDispositions(calls);
    
    return {
        // ... existing return data ...
        quality: {
            dispositions: enhancedDispositions.categories,
            disposition_summary: enhancedDispositions.summary,
            success_rate_by_category: enhancedDispositions.successRates,
            avg_campaign_confidence: this.calculateAvgCampaignConfidence(calls),
            quality_score: this.calculateQualityScore(successRate, transferRate, avgDuration)
        }
    };
}

analyzeEnhancedDispositions(calls) {
    const categorizedCalls = calls.filter(c => c.disposition_category_id);
    const categories = {};
    
    categorizedCalls.forEach(call => {
        const categoryId = call.disposition_category_id;
        if (!categories[categoryId]) {
            categories[categoryId] = {
                id: categoryId,
                name: call.disposition_category?.display_name || 'Unknown',
                color: call.disposition_category?.color_hex || '#6B7280',
                count: 0,
                successful: 0,
                total_duration: 0
            };
        }
        categories[categoryId].count++;
        if (call.disposition_category?.is_success) {
            categories[categoryId].successful++;
        }
        categories[categoryId].total_duration += (call.duration || 0);
    });

    const totalCategorized = categorizedCalls.length;
    
    return {
        categories: Object.values(categories).map(cat => ({
            ...cat,
            percentage: totalCategorized > 0 ? (cat.count / totalCategorized) * 100 : 0,
            avg_duration: cat.count > 0 ? cat.total_duration / cat.count : 0,
            success_rate: cat.count > 0 ? (cat.successful / cat.count) * 100 : 0
        })),
        summary: {
            total_categorized: totalCategorized,
            categorization_rate: calls.length > 0 ? (totalCategorized / calls.length) * 100 : 0,
            most_common_category: this.findMostCommonCategory(categories),
            overall_success_rate: this.calculateOverallSuccessRate(categories)
        },
        successRates: this.calculateSuccessRatesByCategory(categories)
    };
}
```

## Performance Considerations

### Database Optimization
- **Partitioning**: Consider partitioning `call_disposition_history` by month for large datasets
- **Indexing Strategy**: Implement covering indexes for common analytics queries
- **Caching**: Use Redis for frequently accessed disposition categories and rules

### API Performance
- **Rate Limiting**: Implement rate limiting on disposition update endpoints
- **Bulk Operations**: Support bulk disposition updates for campaign calls
- **Pagination**: Implement cursor-based pagination for large disposition datasets

### Real-time Updates
- **WebSocket Scaling**: Use Redis adapter for multi-instance WebSocket support
- **Debouncing**: Debounce rapid disposition updates to prevent frontend spam
- **Selective Updates**: Only broadcast to clients viewing relevant data

## Security and Compliance

### Data Protection
- **Audit Trail**: Complete audit trail through `call_disposition_history` table
- **Access Control**: Role-based permissions for disposition management
- **Data Retention**: Configurable retention policies for disposition history

### Privacy Considerations
- **PII Handling**: Ensure disposition notes don't contain sensitive information
- **Export Controls**: Secure disposition data in exports and API responses
- **Compliance**: Support HIPAA, GDPR requirements for disposition data

## Testing Strategy

### Unit Tests
- **Service Layer**: Comprehensive testing of `CallDispositionService` methods
- **Rule Engine**: Test disposition rule evaluation logic
- **Analytics**: Test disposition analytics calculations

### Integration Tests
- **API Endpoints**: Test all disposition-related API endpoints
- **Database**: Test database operations and RLS policies
- **Webhooks**: Test real-time disposition updates

### Performance Tests
- **Load Testing**: Test disposition processing under high call volumes
- **Analytics Performance**: Test dashboard performance with large datasets
- **Real-time Updates**: Test WebSocket performance with many concurrent users

## Monitoring and Alerting

### Key Metrics
- **Disposition Coverage**: Percentage of calls with assigned dispositions
- **Rule Performance**: Accuracy of automatic disposition assignment
- **API Performance**: Response times for disposition endpoints
- **Real-time Latency**: WebSocket update delivery times

### Alerts
- **Low Disposition Coverage**: Alert when too many calls lack dispositions
- **Rule Failures**: Alert when disposition rules consistently fail
- **Performance Degradation**: Alert on slow disposition processing
- **Data Quality Issues**: Alert on unexpected disposition patterns

## Future Enhancements

### AI-Powered Disposition Detection
- **NLP Integration**: Use natural language processing on call transcripts
- **Machine Learning**: Train models on historical disposition data
- **Confidence Scoring**: Improve confidence scoring for automatic dispositions

### Advanced Analytics
- **Predictive Analytics**: Predict call dispositions based on caller data
- **Sentiment Analysis**: Include sentiment scores in disposition data
- **Custom Metrics**: Allow organizations to define custom disposition metrics

### Integration Capabilities
- **CRM Integration**: Sync dispositions with external CRM systems
- **Reporting Tools**: Export disposition data to BI tools
- **API Webhooks**: Allow external systems to receive disposition updates

## Conclusion

This enhanced call dispositioning system provides a robust foundation for interactive analytics dashboards while maintaining backward compatibility and supporting future growth. The system's modular design allows for incremental implementation and easy customization per organization's needs.

Key benefits include:
- **Standardized Categorization**: Consistent disposition categories across all calls
- **Real-time Analytics**: Live updates for interactive dashboards
- **Flexible Configuration**: Customizable categories and rules per organization
- **Audit Trail**: Complete tracking of disposition changes
- **Performance Optimized**: Designed for high-volume call processing
- **Future-Ready**: Extensible architecture for AI and advanced analytics

The implementation plan ensures minimal disruption to existing systems while providing immediate value through enhanced analytics capabilities.