# Frontend Organizational Analytics Integration Prompt

## Objective

Integrate the new Organizational Analytics backend endpoints into the existing reports page dashboard, replacing static or basic data with comprehensive analytics from the backend.

## Screenshot Reference Analysis

Based on the provided screenshot, you need to update these specific UI components:

### 1. Top Metrics Cards (4 cards in a row)
Replace the current metrics with these analytics-driven values:
- **Total Calls** (36) - Blue phone icon - Keep this metric
- **Active Campaigns** - Green activity icon - Replace success rate with campaign count
- **Avg. Duration** (2:05) - Purple clock icon - Keep this metric  
- **AI Agents** (5/8) - Orange briefcase icon - Keep this metric

### 2. Chart Components
- **Call Success Rate** - Donut chart (left side) showing successful vs failed calls
- **Daily Activity** - Line chart (right side) showing total calls and successful calls over time

### 3. Controls
- **Time Range Selector** - Dropdown showing "Last 7 Days"
- **Refresh Button** - Manual refresh trigger

## Backend Integration Requirements

### Primary Endpoint
Use the main dashboard endpoint to get all analytics data:

```javascript
GET /api/v1/reporting/organization-analytics-dashboard?range=7days
```

### API Service Implementation

Create or update your API service to call the new analytics endpoints:

```javascript
// Enhanced API service for organizational analytics
class OrganizationalAnalyticsAPI {
    constructor(baseURL, authToken, organizationId) {
        this.baseURL = baseURL;
        this.authToken = authToken;
        this.organizationId = organizationId;
    }

    async getOrganizationAnalyticsDashboard(range = '7days') {
        const response = await fetch(
            `${this.baseURL}/api/v1/reporting/organization-analytics-dashboard?range=${range}`,
            {
                headers: {
                    'Authorization': `Bearer ${this.authToken}`,
                    'X-Organization-ID': this.organizationId
                }
            }
        );
        
        if (!response.ok) {
            throw new Error(`Analytics API error: ${response.status}`);
        }
        
        return response.json();
    }

    async getCallAnalytics(range = '7days') {
        const response = await fetch(
            `${this.baseURL}/api/v1/reporting/call-analytics?range=${range}`,
            {
                headers: {
                    'Authorization': `Bearer ${this.authToken}`,
                    'X-Organization-ID': this.organizationId
                }
            }
        );
        
        return response.json();
    }

    async getAccountHealth() {
        const response = await fetch(
            `${this.baseURL}/api/v1/reporting/account-health`,
            {
                headers: {
                    'Authorization': `Bearer ${this.authToken}`,
                    'X-Organization-ID': this.organizationId
                }
            }
        );
        
        return response.json();
    }
}
```

## Component-Specific Implementation

### 1. Update Top Metrics Cards (NO SUCCESS RATE)

Map the backend response to your existing metric cards, replacing success rate with active campaigns:

```javascript
// Data mapping for top metrics cards (without success rate)
const mapOverviewToMetricCards = (analyticsData) => {
    const { overview, agent_efficiency } = analyticsData.data;
    
    return {
        totalCalls: {
            value: overview.total_calls,
            label: 'Total Calls',
            icon: '📞', // Your existing phone icon
            color: 'blue'
        },
        activeCampaigns: {
            value: overview.active_campaigns,
            label: 'Active Campaigns', 
            icon: '📈', // Your existing activity icon (repurposed for campaigns)
            color: 'green'
        },
        avgDuration: {
            value: overview.avg_duration, // Already formatted as "MM:SS"
            label: 'Avg. Duration',
            icon: '⏱️', // Your existing clock icon
            color: 'purple'
        },
        aiAgents: {
            value: `${agent_efficiency.filter(a => a.performance.total_calls > 0).length}/${agent_efficiency.length}`,
            label: 'AI Agents',
            icon: '🤖', // Your existing briefcase icon
            color: 'orange'
        }
    };
};
```

### Alternative Metrics (Choose One for Green Card)

Instead of success rate, you can use any of these metrics for the green activity icon card:

```javascript
// Option 1: Active Campaigns
activeCampaigns: {
    value: overview.active_campaigns,
    label: 'Active Campaigns',
    icon: '📈',
    color: 'green'
},

// Option 2: Leads Generated
leadsGenerated: {
    value: overview.leads_generated,
    label: 'Leads Generated', 
    icon: '📈',
    color: 'green'
},

// Option 3: Deals Identified
dealsIdentified: {
    value: overview.deals_identified,
    label: 'Deals Identified',
    icon: '📈', 
    color: 'green'
},

// Option 4: Transfer Rate
transferRate: {
    value: `${analyticsData.data.call_analytics.summary.transfer_rate}%`,
    label: 'Transfer Rate',
    icon: '📈',
    color: 'green'
}
```

### 2. Update Call Success Rate Donut Chart

Keep the donut chart but focus on call completion rather than "success":

```javascript
// Data mapping for call completion donut chart
const mapCallCompletionChart = (analyticsData) => {
    const { call_analytics } = analyticsData.data;
    
    return {
        completed: call_analytics.summary.successful_calls,
        incomplete: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
        completion_percentage: call_analytics.summary.success_rate,
        chartData: [
            {
                name: 'Completed',
                value: call_analytics.summary.successful_calls,
                color: '#10B981' // Green color for completed
            },
            {
                name: 'Incomplete', 
                value: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
                color: '#EF4444' // Red color for incomplete
            }
        ]
    };
};
```

### 3. Update Daily Activity Line Chart

Map the timing data to your line chart:

```javascript
// Data mapping for daily activity line chart
const mapDailyActivityChart = (analyticsData) => {
    const { call_analytics } = analyticsData.data;
    
    return {
        chartData: call_analytics.timing.calls_by_day.map(day => ({
            date: day.date,
            totalCalls: day.total_calls,
            completedCalls: day.successful_calls,
            // Format date for display
            displayDate: new Date(day.date).toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric' 
            })
        })),
        series: [
            {
                name: 'Total Calls',
                data: call_analytics.timing.calls_by_day.map(day => day.total_calls),
                color: '#3B82F6' // Blue for total calls
            },
            {
                name: 'Completed Calls',
                data: call_analytics.timing.calls_by_day.map(day => day.successful_calls),
                color: '#10B981' // Green for completed calls
            }
        ]
    };
};
```

## Complete React Component Implementation

Here's a complete example of how to integrate the analytics into your reports page:

```javascript
import React, { useState, useEffect } from 'react';
import { useAuth } from '../hooks/useAuth'; // Your auth hook
import { OrganizationalAnalyticsAPI } from '../services/api';

const ReportsPage = () => {
    const { authToken, organizationId } = useAuth();
    const [analyticsData, setAnalyticsData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [selectedRange, setSelectedRange] = useState('7days');

    const analyticsAPI = new OrganizationalAnalyticsAPI(
        process.env.REACT_APP_API_BASE_URL,
        authToken,
        organizationId
    );

    const fetchAnalytics = async (range = selectedRange) => {
        try {
            setLoading(true);
            setError(null);
            
            const response = await analyticsAPI.getOrganizationAnalyticsDashboard(range);
            setAnalyticsData(response.data);
        } catch (err) {
            console.error('Failed to fetch analytics:', err);
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (authToken && organizationId) {
            fetchAnalytics();
        }
    }, [authToken, organizationId, selectedRange]);

    const handleRangeChange = (newRange) => {
        setSelectedRange(newRange);
        fetchAnalytics(newRange);
    };

    const handleRefresh = () => {
        fetchAnalytics();
    };

    if (loading) {
        return <div className="loading-spinner">Loading analytics...</div>;
    }

    if (error) {
        return <div className="error-message">Error loading analytics: {error}</div>;
    }

    if (!analyticsData) {
        return <div className="no-data">No analytics data available</div>;
    }

    // Map data to UI components (without success rate)
    const metricCards = mapOverviewToMetricCards({ data: analyticsData });
    const donutChartData = mapCallCompletionChart({ data: analyticsData });
    const lineChartData = mapDailyActivityChart({ data: analyticsData });

    return (
        <div className="reports-page">
            {/* Header Section */}
            <div className="analytics-header">
                <div className="title-section">
                    <h2>System Analytics</h2>
                    <p>Mike Morse • Performance Metrics</p>
                </div>
                <div className="controls">
                    <select 
                        value={selectedRange} 
                        onChange={(e) => handleRangeChange(e.target.value)}
                        className="range-selector"
                    >
                        <option value="7days">Last 7 Days</option>
                        <option value="30days">Last 30 Days</option>
                        <option value="3months">Last 3 Months</option>
                        <option value="1year">Last Year</option>
                    </select>
                    <button onClick={handleRefresh} className="refresh-button">
                        🔄 Refresh
                    </button>
                </div>
            </div>

            {/* Top Metrics Cards Row (4 cards - no success rate) */}
            <div className="metrics-cards-row">
                <MetricCard
                    icon="📞"
                    label="Total Calls"
                    value={metricCards.totalCalls.value}
                    color="blue"
                />
                <MetricCard
                    icon="📈"
                    label="Active Campaigns"
                    value={metricCards.activeCampaigns.value}
                    color="green"
                />
                <MetricCard
                    icon="⏱️"
                    label="Avg. Duration"
                    value={metricCards.avgDuration.value}
                    color="purple"
                />
                <MetricCard
                    icon="🤖"
                    label="AI Agents"
                    value={metricCards.aiAgents.value}
                    color="orange"
                />
            </div>

            {/* Charts Row */}
            <div className="charts-row">
                {/* Call Completion Rate Donut Chart */}
                <div className="chart-container">
                    <h3>Call Success Rate</h3>
                    <DonutChart
                        data={donutChartData.chartData}
                        centerLabel={`${donutChartData.completion_percentage}%`}
                        legendLabels={['Successful', 'Failed']}
                    />
                </div>

                {/* Daily Activity Line Chart */}
                <div className="chart-container">
                    <h3>Daily Activity</h3>
                    <LineChart
                        data={lineChartData.chartData}
                        series={lineChartData.series}
                        xAxisKey="displayDate"
                        yAxisLabel="Number of Calls"
                    />
                </div>
            </div>

            {/* Optional: Additional Analytics Sections */}
            {analyticsData.recommendations && analyticsData.recommendations.length > 0 && (
                <div className="recommendations-section">
                    <h3>Recommendations</h3>
                    <div className="recommendations-list">
                        {analyticsData.recommendations.map((rec, index) => (
                            <RecommendationCard key={index} recommendation={rec} />
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

// Metric Card Component
const MetricCard = ({ icon, label, value, color }) => (
    <div className={`metric-card metric-card-${color}`}>
        <div className="metric-icon">{icon}</div>
        <div className="metric-content">
            <div className="metric-label">{label}</div>
            <div className="metric-value">{value}</div>
        </div>
    </div>
);

export default ReportsPage;
```

## Data Mapping Without Success Rate

### Recommended Metrics for the 4 Cards

Based on the analytics data available, here are the recommended metrics (no success rate):

```javascript
const mapOverviewToMetricCards = (analyticsData) => {
    const { overview, agent_efficiency } = analyticsData.data;
    
    return {
        // Card 1: Total Calls (Blue phone icon) - KEEP AS IS
        totalCalls: {
            value: overview.total_calls,
            label: 'Total Calls',
            icon: '📞',
            color: 'blue'
        },
        
        // Card 2: Active Campaigns (Green activity icon) - REPLACE SUCCESS RATE
        activeCampaigns: {
            value: overview.active_campaigns,
            label: 'Active Campaigns',
            icon: '📈',
            color: 'green'
        },
        
        // Card 3: Average Duration (Purple clock icon) - KEEP AS IS  
        avgDuration: {
            value: overview.avg_duration, // Already formatted as "MM:SS"
            label: 'Avg. Duration',
            icon: '⏱️',
            color: 'purple'
        },
        
        // Card 4: AI Agents (Orange briefcase icon) - KEEP AS IS
        aiAgents: {
            value: `${agent_efficiency.filter(a => a.performance.total_calls > 0).length}/${agent_efficiency.length}`,
            label: 'AI Agents',
            icon: '🤖',
            color: 'orange'
        }
    };
};
```

### Alternative Options for Green Card

If you prefer different metrics for the green card, choose from these options:

```javascript
// Alternative Option 1: Leads Generated
leadsGenerated: {
    value: overview.leads_generated,
    label: 'Leads Generated',
    icon: '📈',
    color: 'green'
},

// Alternative Option 2: Deals Identified  
dealsIdentified: {
    value: overview.deals_identified,
    label: 'Deals Identified',
    icon: '📈',
    color: 'green'
},

// Alternative Option 3: Answered Calls
answeredCalls: {
    value: analyticsData.data.call_analytics.summary.answered_calls,
    label: 'Answered Calls',
    icon: '📈', 
    color: 'green'
},

// Alternative Option 4: Transferred Calls
transferredCalls: {
    value: analyticsData.data.call_analytics.summary.transferred_calls,
    label: 'Transferred Calls',
    icon: '📈',
    color: 'green'
}
```

## Chart Data Mapping

### Call Success Rate Donut Chart

Keep the existing donut chart but ensure it uses live data:

```javascript
const mapCallCompletionChart = (analyticsData) => {
    const { call_analytics } = analyticsData.data;
    
    return {
        successful: call_analytics.summary.successful_calls,
        failed: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
        percentage: call_analytics.summary.success_rate,
        chartData: [
            {
                name: 'Successful',
                value: call_analytics.summary.successful_calls,
                color: '#10B981' // Green
            },
            {
                name: 'Failed', 
                value: call_analytics.summary.total_calls - call_analytics.summary.successful_calls,
                color: '#EF4444' // Red
            }
        ]
    };
};
```

### Daily Activity Line Chart

```javascript
const mapDailyActivityChart = (analyticsData) => {
    const { call_analytics } = analyticsData.data;
    
    return {
        chartData: call_analytics.timing.calls_by_day.map(day => ({
            date: day.date,
            totalCalls: day.total_calls,
            successfulCalls: day.successful_calls,
            displayDate: new Date(day.date).toLocaleDateString('en-US', { 
                month: 'short', 
                day: 'numeric' 
            })
        })),
        series: [
            {
                name: 'Total Calls',
                data: call_analytics.timing.calls_by_day.map(day => day.total_calls),
                color: '#3B82F6' // Blue
            },
            {
                name: 'Successful Calls',
                data: call_analytics.timing.calls_by_day.map(day => day.successful_calls),
                color: '#10B981' // Green
            }
        ]
    };
};
```

## Implementation Steps

### Step 1: Replace Data Fetching

```javascript
// BEFORE (existing code to replace)
const fetchReportData = async () => {
    const response = await fetch('/api/v1/reporting/summary');
    // ...existing logic
};

// AFTER (new implementation)
const fetchReportData = async (range = '7days') => {
    try {
        const analyticsAPI = new OrganizationalAnalyticsAPI(
            process.env.REACT_APP_API_BASE_URL,
            authToken,
            organizationId
        );
        
        const dashboardData = await analyticsAPI.getOrganizationAnalyticsDashboard(range);
        
        // Transform data for UI components (no success rate)
        const transformedData = {
            metricCards: mapOverviewToMetricCards(dashboardData),
            donutChart: mapCallCompletionChart(dashboardData),
            lineChart: mapDailyActivityChart(dashboardData)
        };
        
        setReportData(transformedData);
        setLastUpdated(new Date());
    } catch (error) {
        console.error('Failed to fetch analytics:', error);
        setError(error.message);
    }
};
```

### Step 2: Update Component Rendering

Replace your existing metric cards rendering:

```javascript
// Update your metric cards rendering (4 cards, no success rate)
const renderMetricCards = (metricData) => {
    if (!metricData) return null;
    
    return (
        <div className="metrics-grid">
            <MetricCard {...metricData.totalCalls} />
            <MetricCard {...metricData.activeCampaigns} />
            <MetricCard {...metricData.avgDuration} />
            <MetricCard {...metricData.aiAgents} />
        </div>
    );
};
```

## Example Backend Response Structure

The backend will return data in this format:

```json
{
  "success": true,
  "data": {
    "overview": {
      "total_calls": 36,
      "avg_duration": "2:05",
      "active_campaigns": 3,
      "total_campaigns": 5,
      "leads_generated": 18,
      "deals_identified": 7,
      "conversion_rate": 15.2
    },
    "call_analytics": {
      "summary": {
        "total_calls": 36,
        "answered_calls": 32,
        "successful_calls": 28,
        "transferred_calls": 8,
        "success_rate": 87.5,
        "transfer_rate": 28.6
      },
      "timing": {
        "calls_by_day": [
          { "date": "2024-01-01", "total_calls": 5, "successful_calls": 4 },
          { "date": "2024-01-02", "total_calls": 8, "successful_calls": 7 }
        ]
      }
    },
    "agent_efficiency": [
      {
        "agent_id": "agent-1",
        "performance": { "total_calls": 15 }
      },
      {
        "agent_id": "agent-2", 
        "performance": { "total_calls": 12 }
      }
    ]
  }
}
```

## Required Frontend Changes Summary

### Components to Update:
1. **Reports page main component** - Add new API integration
2. **Metric cards component** - Replace success rate card with active campaigns
3. **Donut chart component** - Use live call completion data
4. **Line chart component** - Use live daily activity data
5. **Time range selector** - Support 7days, 30days, 3months, 1year
6. **Refresh button** - Trigger new API call

### Data Flow:
1. User selects time range → API call with range parameter
2. Backend returns comprehensive analytics → Transform for UI components  
3. Update all 4 metric cards + 2 charts with live data
4. Handle loading states and errors gracefully

### Visual Consistency:
- Keep existing icons and colors for metric cards
- Maintain current chart styling and layout
- Preserve existing UI/UX patterns
- Add loading states during data fetching

This implementation replaces static/basic data with comprehensive live analytics while removing the success rate metric card as requested and maintaining the existing visual design.