# Organizational Analytics System Documentation

## Overview

The Organizational Analytics System provides comprehensive reporting and business intelligence for voice agent platforms. This system analyzes existing data sources without requiring database schema modifications, focusing on extracting maximum value from call data, campaigns, AI agents, phone number utilization, and business impact metrics.

## Features

### Core Analytics Components

1. **Call Analytics** - Comprehensive call performance metrics
2. **Campaign Performance** - Campaign-specific success metrics and ROI analysis
3. **Agent Efficiency** - AI agent performance and utilization tracking
4. **DID Utilization** - Phone number usage and cost efficiency analysis
5. **Business Impact** - Lead generation and deal tracking metrics
6. **Cost Analysis** - Spending patterns and cost optimization insights
7. **Account Health** - Overall system health and configuration assessment

## API Endpoints

All endpoints require authentication via the `Authorization: Bearer <token>` header and the `X-Organization-ID` header for organization context.

### Organization Analytics Dashboard

**GET** `/api/v1/reporting/organization-analytics-dashboard`

Retrieves comprehensive dashboard data for an organization.

**Query Parameters:**
- `range` (optional): Time range for analysis
  - `7days` (default)
  - `30days`
  - `3months`
  - `1year`

**Headers:**
- `Authorization`: Bearer token
- `X-Organization-ID`: Organization UUID

**Response:**
```json
{
  "success": true,
  "data": {
    "overview": {
      "total_calls": 150,
      "success_rate": 78.5,
      "avg_duration": "2:15",
      "active_campaigns": 3,
      "total_campaigns": 5,
      "leads_generated": 45,
      "deals_identified": 12,
      "conversion_rate": 15.2
    },
    "call_analytics": {
      "summary": {
        "total_calls": 150,
        "answered_calls": 135,
        "successful_calls": 106,
        "transferred_calls": 23,
        "campaign_calls": 89,
        "answer_rate": 90.0,
        "success_rate": 78.5,
        "transfer_rate": 21.7
      },
      "timing": {
        "avg_duration_seconds": 135,
        "median_duration_seconds": 120,
        "calls_by_hour": [...],
        "calls_by_day": [...],
        "calls_by_week": [...],
        "peak_hours": [10, 14, 16]
      },
      "quality": {
        "dispositions": {
          "completed": 106,
          "no-answer": 25,
          "busy": 14,
          "failed": 5
        },
        "avg_campaign_confidence": 82.3,
        "quality_score": 85
      },
      "trends": {
        "daily_trend": 12.5,
        "success_rate_trend": 5.2,
        "duration_trend": -3.1
      }
    },
    "campaign_performance": [...],
    "agent_efficiency": [...],
    "did_utilization": [...],
    "business_impact": {...},
    "cost_analysis": {...},
    "account_health": {...},
    "recommendations": [...],
    "generated_at": "2023-01-01T12:00:00.000Z",
    "range": "7days"
  }
}
```

### Call Analytics

**GET** `/api/v1/reporting/call-analytics`

Retrieves detailed call analytics for an organization.

**Query Parameters:**
- `range` (optional): Time range (7days, 30days, 3months, 1year)

**Response:**
```json
{
  "success": true,
  "data": {
    "summary": {
      "total_calls": 150,
      "answered_calls": 135,
      "successful_calls": 106,
      "transferred_calls": 23,
      "campaign_calls": 89,
      "answer_rate": 90.0,
      "success_rate": 78.5,
      "transfer_rate": 21.7
    },
    "timing": {
      "avg_duration_seconds": 135,
      "median_duration_seconds": 120,
      "calls_by_hour": [
        { "hour": 9, "total_calls": 12, "successful_calls": 10 },
        { "hour": 10, "total_calls": 18, "successful_calls": 15 }
      ],
      "calls_by_day": [
        { "date": "2023-01-01", "total_calls": 25, "successful_calls": 20 },
        { "date": "2023-01-02", "total_calls": 30, "successful_calls": 24 }
      ],
      "peak_hours": [10, 14, 16]
    },
    "quality": {
      "dispositions": {
        "completed": 106,
        "no-answer": 25,
        "busy": 14,
        "failed": 5
      },
      "avg_campaign_confidence": 82.3,
      "quality_score": 85
    },
    "trends": {
      "daily_trend": 12.5,
      "success_rate_trend": 5.2,
      "duration_trend": -3.1
    }
  }
}
```

### Campaign Performance

**GET** `/api/v1/reporting/campaign-performance`

Retrieves campaign-specific performance metrics.

**Query Parameters:**
- `range` (optional): Time range for analysis

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "campaign-123",
      "name": "Q1 Outreach Campaign",
      "status": "active",
      "description": "Quarterly lead generation campaign",
      "created_at": "2023-01-01T00:00:00Z",
      "performance": {
        "total_calls": 50,
        "successful_calls": 38,
        "leads_contacted": 25,
        "success_rate": 76.0,
        "avg_confidence": 84.2,
        "avg_duration": 142,
        "cost_per_call": 0.50
      },
      "trending": 8.5,
      "efficiency_score": 82
    }
  ]
}
```

### Agent Efficiency

**GET** `/api/v1/reporting/agent-efficiency`

Retrieves AI agent performance and efficiency metrics.

**Query Parameters:**
- `range` (optional): Time range for analysis

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "agent_id": "agent-123",
      "agent_name": "Sales Assistant",
      "agent_type": "sales",
      "phone_number": "+15551234567",
      "performance": {
        "total_calls": 45,
        "successful_calls": 36,
        "transferred_calls": 8,
        "success_rate": 80.0,
        "transfer_rate": 22.2,
        "avg_duration": 128,
        "calls_per_day": 6.4
      },
      "efficiency_score": 85,
      "utilization": 65,
      "areas_for_improvement": [
        "Transfer rate could be optimized"
      ]
    }
  ]
}
```

### Business Impact

**GET** `/api/v1/reporting/business-impact`

Retrieves business impact metrics including deals and lead conversion.

**Query Parameters:**
- `range` (optional): Time range for analysis

**Response:**
```json
{
  "success": true,
  "data": {
    "deals_summary": {
      "total_deals": 12,
      "converted_deals": 5,
      "conversion_rate": 41.7,
      "potential_revenue": 25000
    },
    "leads_summary": {
      "total_leads": 45,
      "qualified_leads": 18,
      "conversion_rate": 40.0,
      "lead_quality_score": 75
    },
    "voicemail_summary": {
      "total_voicemails": 8,
      "processed_voicemails": 8,
      "processing_rate": 100.0,
      "avg_response_time": 15
    },
    "conversion_rate": 40.0,
    "business_value_score": 68
  }
}
```

### Account Health

**GET** `/api/v1/reporting/account-health`

Retrieves account health assessment and recommendations.

**Headers:**
- `Authorization`: Bearer token
- `X-Organization-ID`: Organization UUID

**Response:**
```json
{
  "success": true,
  "data": {
    "overall_health_score": 82,
    "health_factors": {
      "configuration": 85,
      "activity": 78,
      "setup_completeness": 90,
      "engagement": 75
    },
    "recommendations": [
      "Complete system configuration setup",
      "Increase system usage and activity"
    ],
    "risk_factors": [
      "Low call volume - system underutilized"
    ],
    "next_actions": [
      "Configure AI agents and phone numbers",
      "Start making calls to test system"
    ]
  }
}
```

## Data Structures

### Overview Metrics
```typescript
interface OverviewMetrics {
  total_calls: number;
  success_rate: number;
  avg_duration: string; // Formatted as "MM:SS"
  active_campaigns: number;
  total_campaigns: number;
  leads_generated: number;
  deals_identified: number;
  conversion_rate: number;
}
```

### Call Analytics Summary
```typescript
interface CallAnalyticsSummary {
  total_calls: number;
  answered_calls: number;
  successful_calls: number;
  transferred_calls: number;
  campaign_calls: number;
  answer_rate: number; // Percentage
  success_rate: number; // Percentage
  transfer_rate: number; // Percentage
}
```

### Campaign Performance
```typescript
interface CampaignPerformance {
  id: string;
  name: string;
  status: 'active' | 'paused' | 'completed';
  description: string;
  created_at: string;
  performance: {
    total_calls: number;
    successful_calls: number;
    leads_contacted: number;
    success_rate: number;
    avg_confidence: number;
    avg_duration: number;
    cost_per_call: number;
  };
  trending: number; // Percentage change
  efficiency_score: number; // 0-100 score
}
```

### Agent Efficiency
```typescript
interface AgentEfficiency {
  agent_id: string;
  agent_name: string;
  agent_type: string;
  phone_number: string;
  performance: {
    total_calls: number;
    successful_calls: number;
    transferred_calls: number;
    success_rate: number;
    transfer_rate: number;
    avg_duration: number;
    calls_per_day: number;
  };
  efficiency_score: number;
  utilization: number;
  areas_for_improvement: string[];
}
```

## Integration Guide

### Frontend Integration

#### Basic API Call Example

```javascript
// Fetch organization analytics dashboard
async function fetchOrganizationAnalytics(organizationId, range = '7days') {
  const response = await fetch(`/api/v1/reporting/organization-analytics-dashboard?range=${range}`, {
    headers: {
      'Authorization': `Bearer ${authToken}`,
      'X-Organization-ID': organizationId
    }
  });
  
  if (!response.ok) {
    throw new Error(`Analytics API error: ${response.status}`);
  }
  
  return response.json();
}

// Usage
try {
  const analytics = await fetchOrganizationAnalytics('org-123', '30days');
  console.log('Dashboard data:', analytics.data);
} catch (error) {
  console.error('Failed to fetch analytics:', error);
}
```

#### React Hook Example

```javascript
import { useState, useEffect } from 'react';

function useOrganizationAnalytics(organizationId, range = '7days') {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        const response = await fetchOrganizationAnalytics(organizationId, range);
        setData(response.data);
        setError(null);
      } catch (err) {
        setError(err.message);
        setData(null);
      } finally {
        setLoading(false);
      }
    }

    if (organizationId) {
      fetchData();
    }
  }, [organizationId, range]);

  return { data, loading, error };
}
```

### Dashboard Component Integration

```javascript
// Map enhanced data to existing dashboard format
const mapAnalyticsDataToDashboard = (enhancedData) => {
  const { 
    overview, 
    call_analytics, 
    campaign_performance, 
    agent_efficiency, 
    cost_analysis 
  } = enhancedData;
  
  return {
    // Top KPI Cards
    system_analytics: {
      total_calls: overview.total_calls,
      success_rate: `${overview.success_rate}%`,
      avg_duration: overview.avg_duration,
      ai_agents: `${agent_efficiency.filter(a => a.performance.total_calls > 0).length}/${agent_efficiency.length}`
    },
    
    // Call Success Rate Donut Chart
    call_success_rate: {
      successful: call_analytics.summary.successful_calls,
      failed: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
      success_percentage: call_analytics.summary.success_rate
    },
    
    // Daily Activity Line Chart
    daily_activity: call_analytics.timing.calls_by_day.map(day => ({
      date: day.date,
      total_calls: day.total_calls,
      successful_calls: day.successful_calls
    })),
    
    // Campaign Performance Table
    campaigns: campaign_performance.map(campaign => ({
      id: campaign.id,
      name: campaign.name,
      status: campaign.status,
      leads: campaign.performance.leads_contacted,
      calls_made: campaign.performance.total_calls,
      success_rate: `${campaign.performance.success_rate}%`,
      cost_per_call: `$${campaign.performance.cost_per_call.toFixed(2)}`
    })),
    
    // Active Users (AI Agents)
    active_users: {
      online_count: agent_efficiency.filter(a => a.utilization > 0).length,
      total_count: agent_efficiency.length,
      utilization_percentage: Math.round(
        agent_efficiency.reduce((sum, a) => sum + a.utilization, 0) / agent_efficiency.length
      )
    }
  };
};
```

## Key Metrics Definitions

### Call Performance Metrics

- **Answer Rate**: Percentage of calls that were answered (not busy/no-answer)
- **Success Rate**: Percentage of answered calls that completed successfully (duration > 30 seconds)
- **Transfer Rate**: Percentage of successful calls that were transferred to human agents
- **Quality Score**: Composite score based on success rate (40%), transfer rate (30%), and optimal duration (30%)

### Campaign Metrics

- **Success Rate**: Percentage of campaign calls marked as successful
- **Confidence Score**: Average AI confidence rating for campaign call outcomes
- **Cost Per Call**: Estimated cost per call including all platform fees
- **Efficiency Score**: Composite score based on success rate, confidence, and duration optimization

### Agent Efficiency Metrics

- **Utilization**: Percentage of time the agent was actively handling calls
- **Efficiency Score**: Composite score based on success rate (50%), transfer rate (30%), and duration optimization (20%)
- **Calls Per Day**: Average number of calls handled per day in the selected time range

### Business Impact Metrics

- **Conversion Rate**: Percentage of leads that converted to qualified prospects
- **Deal Conversion Rate**: Percentage of identified deals that converted to interested prospects
- **Business Value Score**: Overall score combining deal and lead conversion rates
- **Potential Revenue**: Estimated revenue from converted deals

## Error Handling

All endpoints return consistent error responses:

```json
{
  "success": false,
  "error": "Error message describing what went wrong"
}
```

Common error codes:
- `400` - Bad Request (missing organization_id or invalid parameters)
- `401` - Unauthorized (invalid or missing authentication token)
- `403` - Forbidden (insufficient permissions)
- `500` - Internal Server Error (server-side error during processing)

## Performance Considerations

### Caching Strategy

The analytics service performs complex aggregations across multiple tables. Consider implementing caching:

```javascript
// Example Redis caching implementation
async function getCachedOrganizationAnalytics(organizationId, range) {
  const cacheKey = `analytics:${organizationId}:${range}`;
  const cached = await redis.get(cacheKey);
  
  if (cached) {
    return JSON.parse(cached);
  }
  
  const analytics = await fetchOrganizationAnalytics(organizationId, range);
  
  // Cache for 5 minutes for frequently accessed data
  await redis.setex(cacheKey, 300, JSON.stringify(analytics));
  
  return analytics;
}
```

### Rate Limiting

Implement rate limiting for analytics endpoints to prevent abuse:

```javascript
// Example rate limiting
const rateLimit = require('express-rate-limit');

const analyticsRateLimit = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // limit each IP to 10 requests per windowMs
  message: 'Too many analytics requests, please try again later'
});

app.use('/api/v1/reporting', analyticsRateLimit);
```

## Database Queries Optimization

### Index Recommendations

To optimize performance, ensure these database indexes exist:

```sql
-- Call analytics optimization
CREATE INDEX idx_calls_org_created ON calls(organization_id, created_at);
CREATE INDEX idx_calls_org_status ON calls(organization_id, status);
CREATE INDEX idx_calls_org_campaign ON calls(organization_id, campaign_id);

-- Campaign performance optimization
CREATE INDEX idx_campaigns_org_status ON campaigns(organization_id, status);

-- Agent efficiency optimization
CREATE INDEX idx_ai_agents_org ON ai_agents(organization_id);

-- Cost analysis optimization
CREATE INDEX idx_balance_transactions_org_created ON balance_transactions(organization_id, created_at);
CREATE INDEX idx_usage_records_org_created ON usage_records(organization_id, created_at);
```

## Monitoring and Alerts

### Performance Monitoring

Monitor these key metrics for system health:

1. **Response Time**: Analytics endpoints should respond within 2 seconds
2. **Error Rate**: Keep error rate below 1% for analytics endpoints
3. **Data Freshness**: Ensure analytics reflect data within last 5 minutes

### Alert Thresholds

Configure alerts for:

- Analytics response time > 5 seconds
- Analytics error rate > 5%
- Missing data for active organizations
- Account health scores below 50

## Security Considerations

### Data Access Control

- All analytics endpoints require valid authentication
- Organization data is isolated using `X-Organization-ID` header
- Row-level security (RLS) policies ensure data isolation at database level

### Sensitive Data Handling

- Cost information is only available to users with `billing:read` permission
- Call recordings and transcripts require additional `recordings:read` permission
- Personal information in leads is filtered based on user permissions

## Troubleshooting

### Common Issues

1. **Missing Organization ID**
   - Ensure `X-Organization-ID` header is included in all requests
   - Verify the organization ID exists in the database

2. **Slow Response Times**
   - Check database indexes are properly configured
   - Consider reducing the time range for large datasets
   - Implement caching for frequently accessed data

3. **Empty or Incomplete Data**
   - Verify the organization has call data in the specified time range
   - Check that AI agents and campaigns are properly configured
   - Ensure phone numbers are assigned to the organization

### Debug Endpoints

For troubleshooting, use these debug endpoints:

```javascript
// Check account configuration
GET /api/v1/reporting/account-health

// Verify call data availability
GET /api/v1/reporting/call-analytics?range=1year

// Check agent configuration
GET /api/v1/reporting/agent-efficiency?range=30days
```

## Implementation Status

✅ **Completed Features:**
- OrganizationalAnalyticsService with comprehensive analytics methods
- Enhanced API endpoints for all analytics components
- Integration with existing reporting infrastructure
- Account health assessment and recommendations
- Cost analysis and business impact metrics

📋 **Available Endpoints:**
- `/api/v1/reporting/organization-analytics-dashboard`
- `/api/v1/reporting/account-health`
- `/api/v1/reporting/call-analytics`
- `/api/v1/reporting/campaign-performance`
- `/api/v1/reporting/agent-efficiency`
- `/api/v1/reporting/business-impact`

🔧 **Configuration:**
- Proper authentication and authorization middleware
- Organization-scoped data access
- Error handling and validation
- Integration with existing domain structure

## Next Steps

For frontend implementation:
1. Update dashboard components to use new analytics endpoints
2. Implement caching strategy for improved performance
3. Add real-time updates for live metrics
4. Create detailed drill-down views for specific metrics

For backend optimization:
1. Add database indexes for improved query performance
2. Implement Redis caching for frequently accessed data
3. Add monitoring and alerting for analytics endpoints
4. Consider background job processing for heavy analytics computations