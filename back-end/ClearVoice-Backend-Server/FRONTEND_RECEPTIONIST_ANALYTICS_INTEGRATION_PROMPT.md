# Frontend Implementation: Individual Receptionist Analytics System

## 🎯 Task Overview

Implement a comprehensive analytics modal/component that displays when users click the "Analytics" button for any individual receptionist. This system provides detailed performance insights, utilization metrics, and actionable recommendations for specific AI receptionists.

## 📡 Available API Endpoints

### Base URL: `/api/v1/reporting`

**Authentication**: All endpoints require:
- `Authorization: Bearer {token}` header
- `X-Organization-ID: {organizationId}` header
- `reporting:read` permission

### Primary Endpoints

#### 1. Complete Receptionist Dashboard (RECOMMENDED)
```
GET /receptionist/{agent_id}/dashboard?range={timeRange}
```
**Purpose**: Comprehensive receptionist-specific analytics including config health and phone book analytics
**Use Case**: Main endpoint for receptionist analytics modal

#### 2. General Agent Analytics
```
GET /agent/{agent_id}/analytics?range={timeRange}
```
**Purpose**: Detailed analytics for any agent type (works for all agents, not just receptionists)
**Use Case**: Fallback or general agent analytics

#### 3. Specific Analytics Components
```
GET /agent/{agent_id}/call-analytics?range={timeRange}
GET /agent/{agent_id}/performance?range={timeRange}
GET /agent/{agent_id}/utilization?range={timeRange}
GET /agent/{agent_id}/phone-analytics?range={timeRange}
```
**Purpose**: Individual analytics components for granular data access
**Use Case**: Loading specific sections or building custom dashboards

### Query Parameters

- `range`: Time period for analytics
  - `7days` (default)
  - `30days`
  - `3months`
  - `1year`

## 📊 Response Formats

### Receptionist Dashboard Response
```json
{
  "success": true,
  "data": {
    "agent_details": {
      "agent_id": "uuid",
      "agent_name": "Sarah Reception",
      "agent_type": "receptionist",
      "phone_number": "+15551234567",
      "receptionist_config": {
        "id": "config_uuid",
        "business_name": "Acme Corp",
        "business_hours": {},
        "voice_id": "voice_uuid",
        "formality_level": 7,
        "emergency_keywords": ["emergency", "urgent"]
      }
    },
    "overview": {
      "total_calls": 45,
      "success_rate": 78.5,
      "avg_duration": "2:34",
      "transfer_rate": 23.1,
      "efficiency_score": 82,
      "utilization_percentage": 65.2,
      "calls_per_day": 6.4,
      "total_talk_time": "3:42:15"
    },
    "call_analytics": {
      "summary": {
        "total_calls": 45,
        "answered_calls": 42,
        "successful_calls": 33,
        "transferred_calls": 8,
        "answer_rate": 93.3,
        "success_rate": 78.6,
        "transfer_rate": 24.2
      },
      "timing": {
        "avg_duration_seconds": 154,
        "median_duration_seconds": 142,
        "calls_by_hour": [],
        "calls_by_day": [],
        "peak_hours": [10, 14, 16]
      },
      "quality": {
        "dispositions": {},
        "avg_campaign_confidence": 0.85,
        "quality_score": 82
      },
      "trends": {
        "daily_trend": 12.5,
        "success_rate_trend": -3.2,
        "duration_trend": 8.1
      }
    },
    "performance_metrics": {
      "agent_id": "uuid",
      "agent_name": "Sarah Reception",
      "performance": {
        "total_calls": 45,
        "successful_calls": 33,
        "transferred_calls": 8,
        "success_rate": 78.6,
        "transfer_rate": 24.2,
        "avg_duration": 154,
        "calls_per_day": 6.4
      },
      "efficiency_score": 82,
      "utilization": 65.2,
      "quality_indicators": {
        "disposition_breakdown": {},
        "peak_performance_hours": [10, 14, 16],
        "call_duration_distribution": {
          "short_calls": 12,
          "medium_calls": 28,
          "long_calls": 5,
          "short_percentage": 27,
          "medium_percentage": 62,
          "long_percentage": 11
        }
      },
      "trends": {
        "daily_call_trend": 12.5,
        "success_rate_trend": -3.2,
        "efficiency_trend": 5.8
      }
    },
    "utilization_data": {
      "total_call_minutes": 115,
      "business_days_in_period": 7,
      "utilization_percentage": 65.2,
      "avg_minutes_per_day": 16.4,
      "busiest_day": {
        "date": "2025-01-08",
        "total_calls": 12,
        "day_of_week": "Wednesday"
      },
      "call_distribution": {
        "morning": { "calls": 18, "percentage": 40 },
        "afternoon": { "calls": 20, "percentage": 44 },
        "evening": { "calls": 6, "percentage": 13 },
        "night": { "calls": 1, "percentage": 2 }
      },
      "availability_score": 85
    },
    "phone_number_analytics": {
      "phone_number": "+15551234567",
      "performance": {
        "total_calls": 45,
        "successful_calls": 33,
        "success_rate": 73.3,
        "total_duration_minutes": 115,
        "avg_call_duration": 154,
        "calls_per_day": 6.4
      },
      "cost_analysis": {
        "monthly_cost": 5.00,
        "cost_per_call": 0.11,
        "cost_per_minute": 0.043,
        "efficiency_rating": "fair",
        "total_minutes_used": 115
      },
      "usage_patterns": {
        "hourly_distribution": [],
        "daily_distribution": [],
        "peak_usage_times": [10, 14, 16]
      }
    },
    "receptionist_metrics": {
      "voicemail_handling": {
        "total_voicemails": 8,
        "processed_voicemails": 7,
        "processing_rate": 87,
        "avg_response_time": 15
      },
      "transfer_performance": {
        "total_transfers": 8,
        "successful_transfers": 7,
        "transfer_success_rate": 87,
        "avg_transfer_time": 45
      },
      "receptionist_specific_score": 84
    },
    "phone_book_analytics": {
      "total_entries": 12,
      "total_usage": 8,
      "transfer_success_rate": 87,
      "most_used_entries": [
        {
          "name": "John Smith",
          "phone_number": "+15551234567",
          "usage_count": 3,
          "success_rate": 100
        }
      ],
      "usage_frequency": 0.67,
      "phone_book_health_score": 85
    },
    "configuration_health": {
      "score": 90,
      "issues": [],
      "configuration_completeness": 90,
      "recommendations": []
    },
    "business_integration": {
      "business_alignment": {
        "has_business_hours": true,
        "has_after_hours_handling": true,
        "emergency_handling_configured": true
      },
      "operational_efficiency": {
        "calls_within_business_hours": 38,
        "after_hours_call_handling": 7,
        "emergency_response_readiness": true
      },
      "integration_score": 95
    },
    "recommendations": [
      {
        "type": "performance_improvement",
        "priority": "medium",
        "title": "Optimize Transfer Timing",
        "description": "Consider improving transfer response time to enhance customer experience.",
        "action_items": [
          "Review phone book entries for accuracy",
          "Update transfer criteria timing"
        ],
        "potential_impact": "10-15% improvement in customer satisfaction"
      }
    ],
    "generated_at": "2025-01-09T15:30:00.000Z",
    "range": "7days"
  }
}
```

### Error Response Format
```json
{
  "success": false,
  "error": "Failed to retrieve receptionist dashboard data.",
  "debug": "Agent not found or does not belong to this organization"
}
```

## 🎨 UI Implementation Requirements

### Modal/Component Specifications

1. **Trigger**: Add "Analytics" button to each receptionist in your receptionist management interface
2. **Modal Size**: Large modal (80% viewport width, 90% viewport height) with scrollable content
3. **Time Range Selector**: Dropdown with 7days, 30days, 3months, 1year options
4. **Responsive Design**: Must work on desktop and mobile devices

### Key Metrics to Display

#### Primary Metrics Cards
- Total Calls (with trend indicator)
- Success Rate (percentage with trend)
- Average Call Duration (formatted time)
- Transfer Rate (percentage)
- Efficiency Score (0-100 scale)
- Utilization Percentage

#### Receptionist-Specific Metrics
- Voicemail Processing Rate
- Transfer Success Rate
- Phone Book Usage Statistics
- Configuration Health Score
- Business Hours Compliance

#### Charts and Visualizations
1. **Call Volume Chart**: Daily/hourly call distribution
2. **Success Rate Trend**: Line chart showing performance over time
3. **Call Duration Distribution**: Pie chart (short/medium/long calls)
4. **Utilization Timeline**: Bar chart showing daily utilization
5. **Phone Book Usage**: Top 5 most-used contacts

### Error Handling

- **Loading States**: Show spinner while fetching data
- **Error States**: Display error message with retry button
- **No Data States**: Show helpful message when no data available
- **Fallback Handling**: Gracefully handle missing metrics with default values

## 🔗 Integration Points

### Current System Integration

1. **Receptionist List**: Add analytics button to existing receptionist cards/table
2. **Permission Checking**: Ensure user has `reporting:read` permission before showing analytics button
3. **Organization Context**: Use current organization context for API calls
4. **Theme Consistency**: Match existing dashboard styling and color scheme

### Data Refresh Strategy

- **Auto-refresh**: Optional 30-second auto-refresh for live data
- **Manual Refresh**: Refresh button in modal header
- **Range Changes**: Automatically refresh when time range changes
- **Real-time Updates**: Consider WebSocket integration for live metrics

## 📋 Implementation Checklist

### Required Features
- [ ] Analytics button on each receptionist entry
- [ ] Large modal with comprehensive analytics display
- [ ] Time range selector (7days, 30days, 3months, 1year)
- [ ] Overview metrics cards with trend indicators
- [ ] Call analytics charts (volume, success rate, duration)
- [ ] Receptionist-specific metrics display
- [ ] Phone book usage analytics
- [ ] Configuration health assessment
- [ ] Recommendations panel
- [ ] Loading and error states
- [ ] Mobile responsive design

### Optional Enhancements
- [ ] Export functionality (PDF/CSV)
- [ ] Comparison with organization averages
- [ ] Historical data comparison
- [ ] Custom date range picker
- [ ] Drill-down capabilities for detailed views
- [ ] Alert/notification integration for performance issues

## 🚀 API Usage Examples

### Basic Implementation Pattern
```javascript
// When analytics button is clicked
const handleAnalyticsClick = async (agentId, agentName) => {
  try {
    setLoading(true);
    
    // Primary endpoint - use this for comprehensive data
    const response = await fetch(`/api/v1/reporting/receptionist/${agentId}/dashboard?range=7days`, {
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'X-Organization-ID': organizationId
      }
    });
    
    const result = await response.json();
    
    if (result.success) {
      // Open analytics modal with data
      setAnalyticsData(result.data);
      setAnalyticsModalOpen(true);
    } else {
      // Handle error
      showError(result.error);
    }
  } catch (error) {
    showError('Failed to load analytics');
  } finally {
    setLoading(false);
  }
};
```

### Error Handling Pattern
```javascript
const handleAPIError = (error, context) => {
  console.error(`Analytics API Error (${context}):`, error);
  
  if (error.message.includes('404')) {
    showError('Receptionist not found or access denied');
  } else if (error.message.includes('403')) {
    showError('You do not have permission to view analytics');
  } else if (error.message.includes('500')) {
    showError('Server error - please try again later');
  } else {
    showError('Failed to load analytics data');
  }
};
```

## 🎨 UI/UX Guidelines

### Visual Design
- **Color Scheme**: Use success (green), warning (yellow), and info (blue) colors for different metric types
- **Icons**: Include relevant icons for each metric type (📞 for calls, ✅ for success rate, etc.)
- **Typography**: Clear hierarchy with metric values prominent and labels descriptive
- **Spacing**: Adequate whitespace between sections for readability

### User Experience
- **Progressive Loading**: Load overview first, then detailed sections
- **Interactive Elements**: Clickable charts for drill-down where applicable
- **Contextual Help**: Tooltips explaining complex metrics
- **Quick Actions**: Easy access to related functions (edit receptionist, view calls, etc.)

### Performance Considerations
- **Lazy Loading**: Load detailed analytics only when modal opens
- **Caching**: Cache analytics data for 5-10 minutes to reduce API calls
- **Pagination**: If implementing call lists, use pagination for large datasets
- **Debouncing**: Debounce range changes to prevent excessive API calls

## 🔄 State Management

### Required State Variables
```javascript
const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
const [selectedAgentId, setSelectedAgentId] = useState(null);
const [selectedAgentName, setSelectedAgentName] = useState('');
const [analyticsData, setAnalyticsData] = useState(null);
const [analyticsLoading, setAnalyticsLoading] = useState(false);
const [analyticsError, setAnalyticsError] = useState(null);
const [selectedRange, setSelectedRange] = useState('7days');
```

## 🔧 Technical Implementation Notes

### API Integration
- Use the **receptionist dashboard endpoint** as primary data source
- Implement proper error boundaries for API failures
- Add retry logic for failed requests
- Cache responses appropriately to improve performance

### Component Structure
```
ReceptionistAnalyticsModal/
├── Header (name, close button, range selector)
├── OverviewMetrics (primary KPIs)
├── CallAnalyticsSection (call volume, success rates)
├── PerformanceSection (efficiency, quality indicators)
├── UtilizationSection (usage patterns, availability)
├── ReceptionistSpecificSection (voicemail, transfers)
├── PhoneBookSection (phone book usage analytics)
├── ConfigurationHealth (setup completeness)
├── RecommendationsPanel (actionable insights)
└── Footer (last updated, refresh button)
```

### Data Processing
- Format duration values (seconds to MM:SS format)
- Calculate percentage changes for trend indicators
- Sort and limit top/bottom performers for lists
- Handle null/undefined values gracefully

## 🎯 Success Criteria

### Functional Requirements
1. ✅ Analytics modal opens when "Analytics" button clicked
2. ✅ Displays comprehensive receptionist performance data
3. ✅ Time range selector changes data accordingly
4. ✅ All metrics display with proper formatting
5. ✅ Charts render correctly with real data
6. ✅ Error states handled gracefully
7. ✅ Mobile responsive design
8. ✅ Loading states provide good UX

### Performance Requirements
- Modal opens within 2 seconds
- Data loads within 5 seconds
- Smooth animations and transitions
- No memory leaks when modal closes

### User Experience Requirements
- Intuitive navigation and layout
- Clear metric explanations and context
- Actionable insights and recommendations
- Professional appearance matching existing design system

## 🚨 Important Notes

1. **Agent vs Receptionist**: The endpoints work for any agent type, but receptionist dashboard provides enhanced data for receptionist-type agents
2. **Permissions**: Verify user has `reporting:read` permission before showing analytics button
3. **Organization Scoping**: All data is automatically scoped to the user's current organization
4. **Real-time Data**: Analytics data reflects real-time database state (no significant delays)
5. **Error Recovery**: Implement proper error recovery and user feedback for all failure scenarios

## 📈 Expected Implementation Timeline

- **Phase 1**: Basic modal structure and API integration
- **Phase 2**: Overview metrics and basic charts
- **Phase 3**: Detailed sections and recommendations
- **Phase 4**: Mobile responsiveness and polish
- **Phase 5**: Testing and error handling refinement

This implementation will provide comprehensive analytics for individual receptionists, giving users detailed insights into performance, efficiency, and areas for improvement.