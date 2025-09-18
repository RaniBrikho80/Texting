# Enhanced Reporting System - Implementation Plan

## Executive Summary

This document provides a step-by-step implementation plan to transform the current basic reporting system into an intelligent, account-lifecycle-aware analytics platform that provides meaningful insights for both new and established accounts.

## Phase 1: Foundation (Weeks 1-4) - IMMEDIATE START

### 1.1 Database Schema Enhancements

#### Migration 045: Create Enhanced Analytics Tables

```sql
-- migrations/045_create_enhanced_analytics_system.sql

-- Real-time event tracking for granular analytics
CREATE TABLE reporting_events (
    id BIGSERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    event_type VARCHAR(50) NOT NULL,
    event_category VARCHAR(30) NOT NULL, -- call, campaign, setup, user_action
    event_data JSONB NOT NULL,
    event_timestamp TIMESTAMPTZ DEFAULT NOW(),
    user_id UUID REFERENCES users(id),
    session_id VARCHAR(255),
    phone_number VARCHAR(20),
    campaign_id UUID REFERENCES campaigns(id),
    ai_agent_id UUID REFERENCES ai_agents(agent_id)
);

-- Indexes for performance
CREATE INDEX idx_reporting_events_org_time ON reporting_events(organization_id, event_timestamp);
CREATE INDEX idx_reporting_events_type ON reporting_events(event_type, organization_id);
CREATE INDEX idx_reporting_events_category ON reporting_events(event_category, event_timestamp);

-- Pre-computed daily metrics for ultra-fast dashboard loading
CREATE TABLE daily_organization_metrics (
    id BIGSERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    metric_date DATE NOT NULL,
    
    -- Core Call Metrics
    total_calls INT DEFAULT 0,
    successful_calls INT DEFAULT 0,
    failed_calls INT DEFAULT 0,
    total_talk_time_seconds INT DEFAULT 0,
    avg_call_duration_seconds DECIMAL(8,2) DEFAULT 0,
    
    -- Business Impact Metrics
    leads_generated INT DEFAULT 0,
    deals_closed INT DEFAULT 0,
    revenue_attributed DECIMAL(12,2) DEFAULT 0,
    cost_per_call DECIMAL(6,2) DEFAULT 0,
    
    -- Efficiency Metrics
    ai_agent_utilization_pct DECIMAL(5,2) DEFAULT 0,
    transfer_success_rate_pct DECIMAL(5,2) DEFAULT 0,
    first_call_resolution_pct DECIMAL(5,2) DEFAULT 0,
    
    -- Growth Indicators
    new_phone_numbers_added INT DEFAULT 0,
    campaigns_launched INT DEFAULT 0,
    features_adopted INT DEFAULT 0,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Unique constraint and indexes
ALTER TABLE daily_organization_metrics ADD CONSTRAINT unique_org_date UNIQUE(organization_id, metric_date);
CREATE INDEX idx_daily_metrics_org_date ON daily_organization_metrics(organization_id, metric_date);

-- Account lifecycle tracking
CREATE TABLE organization_lifecycle (
    organization_id UUID PRIMARY KEY REFERENCES organizations(id),
    account_created_at TIMESTAMPTZ NOT NULL,
    first_call_at TIMESTAMPTZ,
    first_successful_call_at TIMESTAMPTZ,
    first_campaign_created_at TIMESTAMPTZ,
    setup_completion_score INT DEFAULT 0,
    lifecycle_stage VARCHAR(20) DEFAULT 'new', -- new, growing, established, power_user
    last_activity_at TIMESTAMPTZ DEFAULT NOW(),
    
    -- Setup milestones
    ai_agents_configured BOOLEAN DEFAULT false,
    phone_numbers_active BOOLEAN DEFAULT false,
    campaigns_created BOOLEAN DEFAULT false,
    integrations_setup BOOLEAN DEFAULT false,
    
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Actionable insights and recommendations
CREATE TABLE organization_insights (
    id BIGSERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    insight_type VARCHAR(50) NOT NULL, -- optimization, growth, warning, success, setup
    insight_category VARCHAR(30) NOT NULL, -- performance, cost, setup, feature, usage
    
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    impact_score INT NOT NULL CHECK (impact_score BETWEEN 1 AND 10),
    effort_required VARCHAR(20) NOT NULL CHECK (effort_required IN ('low', 'medium', 'high')),
    
    -- Actionability
    recommended_actions JSONB,
    expected_improvement VARCHAR(255),
    implementation_timeline VARCHAR(100),
    
    -- Metadata
    confidence_score DECIMAL(5,2) DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT true,
    user_dismissed BOOLEAN DEFAULT false,
    user_completed BOOLEAN DEFAULT false
);

CREATE INDEX idx_insights_org_active ON organization_insights(organization_id, is_active, created_at);
CREATE INDEX idx_insights_type ON organization_insights(insight_type, organization_id);
```

### 1.2 Enhanced Reporting Service

#### Create `src/domains/analytics/services/EnhancedReportingService.js`

```javascript
import { createClient } from '@supabase/supabase-js';
import { businessIntelligenceLog } from '../../../shared/logging-config.js';

class EnhancedReportingService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY,
            { auth: { autoRefreshToken: false, persistSession: false } }
        );
    }

    // Main entry point - account lifecycle-aware metrics
    async getEnhancedReportingSummary(organizationId, range = '7days') {
        const lifecycle = await this.getOrganizationLifecycle(organizationId);
        const accountAge = this.calculateAccountAge(lifecycle.account_created_at);
        
        if (accountAge <= 30) {
            return this.getNewAccountDashboard(organizationId, lifecycle);
        } else {
            return this.getEstablishedAccountDashboard(organizationId, range);
        }
    }

    // New account focused dashboard (0-30 days)
    async getNewAccountDashboard(organizationId, lifecycle) {
        const [setupProgress, earlyMetrics, insights] = await Promise.all([
            this.calculateSetupProgress(organizationId, lifecycle),
            this.getEarlyPerformanceMetrics(organizationId),
            this.getSetupInsights(organizationId)
        ]);

        return {
            account_type: 'new',
            setup_progress: setupProgress,
            early_performance: earlyMetrics,
            next_steps: insights.filter(i => i.insight_category === 'setup'),
            learning_curve: await this.analyzeLearningCurve(organizationId),
            encouragement_message: this.generateEncouragementMessage(setupProgress, earlyMetrics)
        };
    }

    // Established account advanced dashboard (30+ days)
    async getEstablishedAccountDashboard(organizationId, range) {
        const [performance, trends, benchmarks, insights] = await Promise.all([
            this.getAdvancedPerformanceMetrics(organizationId, range),
            this.getTrendAnalysis(organizationId, range),
            this.getBenchmarkComparison(organizationId),
            this.getOptimizationInsights(organizationId)
        ]);

        return {
            account_type: 'established',
            performance_metrics: performance,
            trend_analysis: trends,
            benchmark_comparison: benchmarks,
            optimization_opportunities: insights,
            roi_analysis: await this.calculateROI(organizationId, range)
        };
    }

    // Setup progress calculation for new accounts
    async calculateSetupProgress(organizationId, lifecycle) {
        const checks = [
            { 
                key: 'ai_agents_configured',
                name: 'AI Agents Configured', 
                weight: 25,
                completed: lifecycle.ai_agents_configured
            },
            { 
                key: 'phone_numbers_active',
                name: 'Phone Numbers Active', 
                weight: 25,
                completed: lifecycle.phone_numbers_active
            },
            { 
                key: 'first_successful_call',
                name: 'First Successful Call', 
                weight: 25,
                completed: !!lifecycle.first_successful_call_at
            },
            { 
                key: 'campaigns_created',
                name: 'Campaign Created', 
                weight: 25,
                completed: lifecycle.campaigns_created
            }
        ];

        const completedChecks = checks.filter(c => c.completed);
        const overallScore = completedChecks.reduce((sum, c) => sum + c.weight, 0);
        const nextStep = checks.find(c => !c.completed);

        return {
            overall_score: overallScore,
            completed_steps: completedChecks.length,
            total_steps: checks.length,
            checks: checks,
            next_step: nextStep ? {
                name: nextStep.name,
                key: nextStep.key,
                estimated_time: this.getSetupTimeEstimate(nextStep.key),
                help_url: this.getSetupHelpUrl(nextStep.key)
            } : null,
            completion_percentage: Math.round(overallScore)
        };
    }

    // Early performance metrics for new accounts
    async getEarlyPerformanceMetrics(organizationId) {
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        
        const { data: recentCalls, error } = await this.supabase
            .from('calls')
            .select('created_at, status, duration, answered_by')
            .eq('organization_id', organizationId)
            .gte('created_at', sevenDaysAgo.toISOString())
            .order('created_at', { ascending: true });

        if (error) throw error;

        const dailyStats = this.groupCallsByDay(recentCalls);
        const successRate = this.calculateSuccessRate(recentCalls);
        const avgDuration = this.calculateAverageduration(recentCalls);

        return {
            total_calls_this_week: recentCalls.length,
            success_rate: successRate,
            avg_duration_seconds: avgDuration,
            daily_breakdown: dailyStats,
            improvement_trend: this.calculateImprovementTrend(dailyStats),
            time_to_first_call: await this.calculateTimeToFirstCall(organizationId)
        };
    }

    // Generate encouraging message for new accounts
    generateEncouragementMessage(setupProgress, performance) {
        if (setupProgress.overall_score === 100) {
            return {
                type: 'celebration',
                title: '🎉 Setup Complete!',
                message: `Congratulations! You've handled ${performance.total_calls_this_week} calls with ${performance.success_rate}% success rate. You're ready to scale!`
            };
        } else if (performance.total_calls_this_week > 0) {
            return {
                type: 'progress',
                title: '📈 Great Progress!',
                message: `You've handled ${performance.total_calls_this_week} calls this week! Complete setup to unlock full potential.`
            };
        } else {
            return {
                type: 'getting_started',
                title: '🚀 Getting Started',
                message: `You're ${setupProgress.completion_percentage}% through setup. Next: ${setupProgress.next_step?.name}`
            };
        }
    }

    // Helper methods
    calculateAccountAge(createdAt) {
        const now = new Date();
        const created = new Date(createdAt);
        return Math.floor((now - created) / (1000 * 60 * 60 * 24));
    }

    getSetupTimeEstimate(checkKey) {
        const estimates = {
            'ai_agents_configured': '5 minutes',
            'phone_numbers_active': '10 minutes', 
            'campaigns_created': '15 minutes',
            'integrations_setup': '20 minutes'
        };
        return estimates[checkKey] || '10 minutes';
    }

    getSetupHelpUrl(checkKey) {
        const helpUrls = {
            'ai_agents_configured': '/help/setup-ai-agents',
            'phone_numbers_active': '/help/setup-phone-numbers',
            'campaigns_created': '/help/create-campaign',
            'integrations_setup': '/help/integrations'
        };
        return helpUrls[checkKey] || '/help';
    }
}

export default EnhancedReportingService;
```

### 1.3 Update Existing Reporting Routes

#### Modify `src/domains/analytics/services/reporting.js`

```javascript
// Add to existing reporting.js
import EnhancedReportingService from './EnhancedReportingService.js';

// Add new enhanced endpoint
router.get('/enhanced-summary', requirePermission('reporting:read'), async (req, res) => {
  try {
    const organization_id = req.headers['x-organization-id'] || req.query.organization_id;
    const range = req.query.range || '7days';
    
    if (!organization_id) {
      return res.status(400).json({
        error: 'organization_id is required'
      });
    }

    const enhancedReportingService = new EnhancedReportingService();
    const enhancedData = await enhancedReportingService.getEnhancedReportingSummary(organization_id, range);
    
    // Also get legacy data for backward compatibility
    const legacyData = await getReportingSummary(organization_id, range);
    
    res.json({
      enhanced: enhancedData,
      legacy: legacyData,
      generated_at: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error in enhanced reporting endpoint:', error);
    res.status(500).json({ error: 'Failed to retrieve enhanced reporting data.' });
  }
});
```

### 1.4 Event Tracking Integration

#### Create `src/domains/analytics/services/EventTrackingService.js`

```javascript
import { createClient } from '@supabase/supabase-js';

class EventTrackingService {
    constructor() {
        this.supabase = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_SERVICE_ROLE_KEY
        );
    }

    // Track any significant event
    async trackEvent(organizationId, eventType, eventCategory, eventData, userId = null) {
        try {
            const { error } = await this.supabase
                .from('reporting_events')
                .insert({
                    organization_id: organizationId,
                    event_type: eventType,
                    event_category: eventCategory,
                    event_data: eventData,
                    user_id: userId,
                    session_id: this.generateSessionId(),
                    phone_number: eventData.phone_number || null,
                    campaign_id: eventData.campaign_id || null,
                    ai_agent_id: eventData.ai_agent_id || null
                });

            if (error) throw error;

            // Update lifecycle if it's a setup milestone
            if (eventCategory === 'setup') {
                await this.updateLifecycleMilestone(organizationId, eventType, eventData);
            }

        } catch (error) {
            console.error('Event tracking failed:', error);
            // Don't throw - event tracking should not break main functionality
        }
    }

    // Update organization lifecycle milestones
    async updateLifecycleMilestone(organizationId, eventType, eventData) {
        const milestoneUpdates = {};
        
        switch (eventType) {
            case 'ai_agent_created':
                milestoneUpdates.ai_agents_configured = true;
                break;
            case 'phone_number_activated':
                milestoneUpdates.phone_numbers_active = true;
                break;
            case 'first_successful_call':
                milestoneUpdates.first_successful_call_at = new Date().toISOString();
                break;
            case 'campaign_created':
                milestoneUpdates.campaigns_created = true;
                milestoneUpdates.first_campaign_created_at = new Date().toISOString();
                break;
        }

        if (Object.keys(milestoneUpdates).length > 0) {
            milestoneUpdates.updated_at = new Date().toISOString();
            
            await this.supabase
                .from('organization_lifecycle')
                .upsert({
                    organization_id: organizationId,
                    ...milestoneUpdates
                }, { onConflict: 'organization_id' });
        }
    }

    generateSessionId() {
        return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
}

export default EventTrackingService;
```

## Phase 2: Intelligence & Insights (Weeks 5-8)

### 2.1 Insight Generation System

#### Create `src/domains/analytics/services/InsightGenerationService.js`

```javascript
class InsightGenerationService {
    constructor() {
        this.supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
    }

    // Generate insights for an organization
    async generateInsights(organizationId) {
        const [callMetrics, setupStatus, trendsData] = await Promise.all([
            this.getCallMetrics(organizationId),
            this.getSetupStatus(organizationId),
            this.getTrendsData(organizationId)
        ]);

        const insights = [
            ...this.generateSetupInsights(setupStatus),
            ...this.generatePerformanceInsights(callMetrics),
            ...this.generateTrendInsights(trendsData),
            ...this.generateOpportunityInsights(callMetrics, setupStatus)
        ];

        // Save insights to database
        await this.saveInsights(organizationId, insights);
        return insights;
    }

    generateSetupInsights(setupStatus) {
        const insights = [];
        
        if (!setupStatus.ai_agents_configured) {
            insights.push({
                type: 'setup',
                category: 'setup',
                title: 'Configure Your AI Agent',
                description: 'Set up your AI receptionist to start handling calls automatically.',
                impact_score: 9,
                effort_required: 'low',
                recommended_actions: {
                    primary: 'Go to AI Agents tab and create your first agent',
                    secondary: 'Choose from industry templates for quick setup'
                },
                expected_improvement: 'Start handling calls within 15 minutes',
                implementation_timeline: '5-10 minutes'
            });
        }

        if (!setupStatus.phone_numbers_active && setupStatus.ai_agents_configured) {
            insights.push({
                type: 'setup',
                category: 'setup',
                title: 'Activate Phone Numbers',
                description: 'Connect phone numbers to your AI agent to receive calls.',
                impact_score: 10,
                effort_required: 'low',
                recommended_actions: {
                    primary: 'Purchase or port phone numbers',
                    secondary: 'Assign numbers to your AI agent'
                },
                expected_improvement: 'Begin receiving and handling calls',
                implementation_timeline: '10-15 minutes'
            });
        }

        return insights;
    }

    generatePerformanceInsights(metrics) {
        const insights = [];
        
        if (metrics.success_rate < 70 && metrics.total_calls > 10) {
            insights.push({
                type: 'optimization',
                category: 'performance',
                title: 'Improve Call Success Rate',
                description: `Your success rate is ${metrics.success_rate}%. Industry average is 85%.`,
                impact_score: 8,
                effort_required: 'medium',
                recommended_actions: {
                    primary: 'Review and optimize your AI agent prompts',
                    secondary: 'Check phone book entries for accuracy',
                    tertiary: 'Enable call recording to analyze failures'
                },
                expected_improvement: 'Increase success rate by 15-25%',
                implementation_timeline: '1-2 hours'
            });
        }

        if (metrics.avg_duration < 30 && metrics.total_calls > 5) {
            insights.push({
                type: 'warning',
                category: 'performance',
                title: 'Very Short Call Duration',
                description: 'Calls are ending quickly, suggesting potential issues.',
                impact_score: 7,
                effort_required: 'medium',
                recommended_actions: {
                    primary: 'Review call recordings for drop-off patterns',
                    secondary: 'Check AI agent greeting and initial responses',
                    tertiary: 'Verify phone number setup and routing'
                },
                expected_improvement: 'Increase engagement and conversion',
                implementation_timeline: '2-3 hours'
            });
        }

        return insights;
    }
}
```

## Phase 3: Frontend Integration

### 3.1 Enhanced Dashboard Components

The frontend should now call the new enhanced endpoint:

```javascript
// Frontend API integration
const fetchEnhancedReporting = async (organizationId, range = '7days') => {
  const response = await fetch(
    `/api/v1/reporting/enhanced-summary?organization_id=${organizationId}&range=${range}`,
    {
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId
      }
    }
  );
  return response.json();
};
```

### 3.2 New Account Dashboard Template

```jsx
const NewAccountDashboard = ({ data }) => {
  const { setup_progress, early_performance, next_steps, encouragement_message } = data.enhanced;
  
  return (
    <div className="new-account-dashboard">
      {/* Encouragement Banner */}
      <WelcomeBanner message={encouragement_message} />
      
      {/* Setup Progress Card */}
      <SetupProgressCard 
        progress={setup_progress}
        onActionClick={handleSetupAction}
      />
      
      {/* Early Performance Metrics */}
      <EarlyPerformanceGrid metrics={early_performance} />
      
      {/* Next Steps */}
      <NextStepsPanel steps={next_steps} />
    </div>
  );
};
```

## Implementation Schedule

### Week 1-2: Database & Core Services
- [ ] Run migration 045 to create new tables
- [ ] Implement EnhancedReportingService
- [ ] Create EventTrackingService
- [ ] Update existing reporting routes

### Week 3-4: Intelligence Layer
- [ ] Implement InsightGenerationService
- [ ] Create lifecycle tracking logic
- [ ] Add event tracking to existing call flows
- [ ] Build setup progress calculations

### Week 5-6: Frontend Integration
- [ ] Create new dashboard components
- [ ] Integrate enhanced API endpoints
- [ ] Implement account-type-aware routing
- [ ] Add interactive setup flows

### Week 7-8: Testing & Optimization
- [ ] End-to-end testing with real data
- [ ] Performance optimization
- [ ] User feedback collection
- [ ] Documentation and training

## Success Metrics

### New Accounts (0-30 days)
- Setup completion rate: >90% within 7 days
- Time to first call: <24 hours
- Support ticket reduction: >50%

### Established Accounts (30+ days)  
- Dashboard engagement: >80% monthly active usage
- Insight adoption: >60% of recommendations acted upon
- Customer satisfaction: >8.5/10

## Risk Mitigation

1. **Backward Compatibility**: Maintain existing `/summary` endpoint
2. **Performance**: Use daily aggregation tables for fast queries
3. **Data Quality**: Implement validation and error handling
4. **User Experience**: Gradual rollout with feature flags

This implementation plan provides immediate value while building towards a sophisticated analytics platform that will significantly improve the user experience for both new and established accounts.