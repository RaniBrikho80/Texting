# ReceptionistAnalytics.tsx Enhancement Integration Prompt

## Objective

Enhance the existing `ReceptionistAnalytics.tsx` component to integrate with the comprehensive backend analytics infrastructure. This involves upgrading the current analytics interface to include optimized AI voice agent KPIs, interactive charts with multiple measures, enhanced call dispositioning, and real-time activity feeds.

## Current ReceptionistAnalytics.tsx Component Analysis

Based on the provided screenshots, the current component structure includes:

**Header Section:**
- Title: "Analytics - Megan" with "Last 7 Days" time period selector
- Clean, modern dark theme UI

**Current KPI Cards (4 cards in top row):**
- Total Calls: 127 (with phone icon)
- Answer Rate: 93.7% (with checkmark icon) 
- Avg Duration: 3:05 (with clock icon)
- Customer Satisfaction: 4.7/5 (with star icon)

**Current Charts Section:**
- **Daily Activity**: Blue line chart showing call volume trends (2025-09-04 to 2025-09-10)
- **Call Outcomes**: Pie chart with color-coded disposition categories (74.8% green, 12.6% blue, etc.)

**Current Performance Trends (4 metric cards):**
- Response Time: 2.3 (-17.9% vs previous)
- Customer Satisfaction: 4.7 (+4.4% vs previous)
- Resolution Rate: 87.6 (+4.0% vs previous)
- Transfer Rate: 12.4 (-17.9% vs previous)

**Current Recent Activity Feed:**
- Timestamped activity entries with status icons
- Activities like "Answered call from John Smith regarding loan application"
- Transfer notifications and callback requests

## Backend Analytics Infrastructure Ready for Integration

### 1. **Enhanced Call Dispositioning System**
**Summary**: Provides 4 detailed disposition categories with color-coding and success indicators.

**Categories Available**:
- **Success** (Green): appointment_scheduled, lead_captured, information_provided
- **Neutral** (Blue): general_inquiry, callback_requested, voicemail_left
- **Negative** (Orange/Yellow): no_answer, busy_signal, wrong_number
- **Special** (Purple): escalation_required, complaint_received, technical_issue

**API Integration**: Use `/api/v1/organizations/${orgId}/analytics/dispositions` for enhanced pie chart data

### 2. **Daily Activity Analytics Service**
**Summary**: Provides 6 adjustable measures for the Daily Activity chart instead of just showing call volume.

**Available Measures**:
- `total_calls`: Total number of calls per day
- `answered_calls`: Answered vs missed calls (area chart)
- `avg_duration`: Average call duration per day
- `success_rate`: Percentage of successful calls per day
- `disposition_breakdown`: Stacked bar chart by disposition category
- `response_time`: Average AI response time per day

**API Integration**: Use `/api/v1/analytics/daily-activity?measure=<selected_measure>` with measure selector

### 3. **AI Voice Agent KPI Optimization**
**Summary**: Replaces the current 4 KPI cards with 8 AI-specific performance indicators.

**8 Optimized KPIs**:
1. **AI Response Accuracy**: Contextually appropriate responses (target: 90%)
2. **First Call Resolution**: Issues resolved without callbacks (target: 85%)
3. **Intent Recognition Success**: Understanding caller needs (target: 88%)
4. **Voice Agent Availability**: Uptime and responsiveness (target: 99%)
5. **Customer Satisfaction Score**: Post-call ratings (target: 4.5/5)
6. **Average Handle Time**: AI-optimized call duration (target: <3 min)
7. **Transfer Rate**: Appropriate escalations (target: <15%)
8. **Lead Generation Rate**: Successful lead captures (target: >20%)

**API Integration**: Transform `/api/v1/organizations/${orgId}/analytics` data into these 8 KPIs

### 4. **Recent Activity Service**
**Summary**: Provides intelligent activity formatting with 6 activity types and real-time updates.

**Enhanced Activity Types**:
- `call_answered`: Phone calls with extracted contact names
- `call_transferred`: Transfer notifications with specialist details
- `message_taken`: Callback requests with context
- `appointment_scheduled`: Calendar integration details
- `inquiry_answered`: General inquiries with topics
- `deal_potential`: Identified business opportunities

**API Integration**: Use `/api/v1/analytics/recent-activity` with enhanced formatting and real-time updates

## ReceptionistAnalytics.tsx Enhancement Tasks

### Task 1: Expand KPI Grid from 4 to 8 Cards

**Current Implementation to Modify:**
```tsx
// Current: 4 KPI cards in single row
<div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
  <KPICard title="Total Calls" value={127} icon="phone" />
  <KPICard title="Answer Rate" value="93.7%" icon="check" />
  <KPICard title="Avg Duration" value="3:05" icon="clock" />
  <KPICard title="Customer Satisfaction" value="4.7/5" icon="star" />
</div>
```

**Enhanced Implementation:**
```tsx
// Enhanced: 8 AI-specific KPI cards in 2 rows
const [kpiData, setKpiData] = useState(null);

// Add API call to get optimized KPIs
useEffect(() => {
  const loadOptimizedKPIs = async () => {
    try {
      const response = await fetch(`/api/v1/organizations/${organizationId}/analytics?range=${dateRange}`, {
        headers: { 
          'Authorization': `Bearer ${authToken}`,
          'X-Organization-ID': organizationId 
        }
      });
      const data = await response.json();
      const optimizedKPIs = transformToOptimizedKPIs(data.data);
      setKpiData(optimizedKPIs);
    } catch (error) {
      console.error('Failed to load KPI data:', error);
    }
  };
  loadOptimizedKPIs();
}, [dateRange, organizationId]);

// Enhanced KPI grid with 2 rows
<div className="space-y-4">
  {/* Row 1: Core AI Performance */}
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    <EnhancedKPICard 
      title="AI Response Accuracy" 
      value={kpiData?.ai_response_accuracy || 0}
      unit="%" 
      trend={kpiData?.trends?.ai_response_accuracy}
      target={90}
      icon="brain"
      status={getKPIStatus(kpiData?.ai_response_accuracy, [90, 85, 80])}
    />
    <EnhancedKPICard 
      title="First Call Resolution" 
      value={kpiData?.first_call_resolution || 0}
      unit="%" 
      trend={kpiData?.trends?.first_call_resolution}
      target={85}
      icon="check-circle"
      status={getKPIStatus(kpiData?.first_call_resolution, [85, 75, 65])}
    />
    <EnhancedKPICard 
      title="Intent Recognition" 
      value={kpiData?.intent_recognition || 0}
      unit="%" 
      trend={kpiData?.trends?.intent_recognition}
      target={88}
      icon="target"
      status={getKPIStatus(kpiData?.intent_recognition, [88, 80, 70])}
    />
    <EnhancedKPICard 
      title="Voice Agent Availability" 
      value={kpiData?.availability || 0}
      unit="%" 
      trend={kpiData?.trends?.availability}
      target={99}
      icon="zap"
      status={getKPIStatus(kpiData?.availability, [99, 95, 90])}
    />
  </div>
  
  {/* Row 2: Business Impact */}
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
    <EnhancedKPICard 
      title="Customer Satisfaction" 
      value={kpiData?.customer_satisfaction || 0}
      unit="/5" 
      trend={kpiData?.trends?.customer_satisfaction}
      target={4.5}
      icon="smile"
      status={getKPIStatus(kpiData?.customer_satisfaction, [4.5, 4.0, 3.5])}
    />
    <EnhancedKPICard 
      title="Average Handle Time" 
      value={kpiData?.handle_time || 0}
      unit="min" 
      trend={kpiData?.trends?.handle_time}
      target={3}
      icon="timer"
      status={getKPIStatus(kpiData?.handle_time, [3, 4, 5], true)} // Lower is better
    />
    <EnhancedKPICard 
      title="Transfer Rate" 
      value={kpiData?.transfer_rate || 0}
      unit="%" 
      trend={kpiData?.trends?.transfer_rate}
      target={15}
      icon="refresh"
      status={getKPIStatus(kpiData?.transfer_rate, [15, 20, 25], true)} // Lower is better
    />
    <EnhancedKPICard 
      title="Lead Generation Rate" 
      value={kpiData?.lead_generation || 0}
      unit="%" 
      trend={kpiData?.trends?.lead_generation}
      target={20}
      icon="trending-up"
      status={getKPIStatus(kpiData?.lead_generation, [20, 15, 10])}
    />
  </div>
</div>
```

### Task 2: Add Measure Selector to Daily Activity Chart

**Current Implementation to Modify:**
```tsx
// Current: Fixed line chart showing only call volume
<div className="daily-activity-chart">
  <h3>Daily Activity</h3>
  <LineChart data={callVolumeData} />
</div>
```

**Enhanced Implementation:**
```tsx
// Enhanced: Interactive chart with 6 selectable measures
const [selectedMeasure, setSelectedMeasure] = useState('total_calls');
const [measureData, setMeasureData] = useState(null);
const [availableMeasures, setAvailableMeasures] = useState([]);

// Load available measures on component mount
useEffect(() => {
  const loadMeasures = async () => {
    try {
      const response = await fetch('/api/v1/analytics/daily-activity/measures', {
        headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
      });
      const data = await response.json();
      setAvailableMeasures(data.data);
    } catch (error) {
      console.error('Failed to load measures:', error);
    }
  };
  loadMeasures();
}, []);

// Load measure data when selection changes
useEffect(() => {
  const loadMeasureData = async () => {
    try {
      const params = new URLSearchParams({
        measure: selectedMeasure,
        startDate: getStartDate(dateRange),
        endDate: getEndDate(dateRange)
      });
      
      const response = await fetch(`/api/v1/analytics/daily-activity?${params}`, {
        headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
      });
      const data = await response.json();
      setMeasureData(data.data);
    } catch (error) {
      console.error('Failed to load measure data:', error);
    }
  };
  loadMeasureData();
}, [selectedMeasure, dateRange]);

// Enhanced chart component
<div className="daily-activity-section">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-lg font-semibold">Daily Activity</h3>
    <select 
      value={selectedMeasure}
      onChange={(e) => setSelectedMeasure(e.target.value)}
      className="px-3 py-2 border rounded-md bg-white"
    >
      {availableMeasures.map(measure => (
        <option key={measure.key} value={measure.key}>
          {measure.label}
        </option>
      ))}
    </select>
  </div>
  
  <InteractiveDailyChart 
    data={measureData}
    measure={selectedMeasure}
    chartType={availableMeasures.find(m => m.key === selectedMeasure)?.chartType || 'line'}
  />
</div>
```

### Task 3: Enhance Call Outcomes Pie Chart with Detailed Dispositions

**Current Implementation to Modify:**
```tsx
// Current: Basic pie chart with generic categories
<div className="call-outcomes-chart">
  <h3>Call Outcomes</h3>
  <PieChart data={basicOutcomes} />
</div>
```

**Enhanced Implementation:**
```tsx
// Enhanced: Detailed disposition categories with color coding
const [dispositionData, setDispositionData] = useState(null);

useEffect(() => {
  const loadDispositionData = async () => {
    try {
      const response = await fetch(`/api/v1/organizations/${organizationId}/analytics/dispositions?range=${dateRange}`, {
        headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
      });
      const data = await response.json();
      setDispositionData(data.data);
    } catch (error) {
      console.error('Failed to load disposition data:', error);
    }
  };
  loadDispositionData();
}, [dateRange, organizationId]);

<div className="call-outcomes-section">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-lg font-semibold">Call Outcomes</h3>
    <div className="text-sm text-gray-600">
      {dispositionData?.summary_stats?.total_categorized || 0} calls categorized 
      ({dispositionData?.summary_stats?.categorization_rate || 0}%)
    </div>
  </div>
  
  <EnhancedDispositionPieChart 
    data={dispositionData?.pie_chart_data || []}
    onSliceClick={(disposition) => showDispositionDetails(disposition)}
    colors={dispositionData?.pie_chart_data?.map(d => d.color_hex) || []}
  />
  
  {/* Success Rate Summary */}
  <div className="mt-4 p-3 bg-gray-50 rounded-lg">
    <div className="text-sm text-gray-600">Overall Success Rate</div>
    <div className="text-2xl font-bold text-green-600">
      {dispositionData?.summary_stats?.overall_success_rate || 0}%
    </div>
  </div>
</div>
```

### Task 4: Enhance Recent Activity Feed with Smart Formatting

**Current Implementation to Modify:**
```tsx
// Current: Basic activity list
<div className="recent-activity">
  <h3>Recent Activity</h3>
  {activities.map(activity => (
    <div key={activity.id} className="activity-item">
      {activity.description}
    </div>
  ))}
</div>
```

**Enhanced Implementation:**
```tsx
// Enhanced: Intelligent activity feed with real-time updates
const [recentActivities, setRecentActivities] = useState([]);
const [activityFilter, setActivityFilter] = useState([]);

useEffect(() => {
  const loadRecentActivity = async () => {
    try {
      const params = new URLSearchParams({
        limit: '10',
        hours: '48',
        ...(activityFilter.length > 0 && { activityTypes: activityFilter.join(',') })
      });
      
      const response = await fetch(`/api/v1/analytics/recent-activity?${params}`, {
        headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
      });
      const data = await response.json();
      setRecentActivities(data.activities);
    } catch (error) {
      console.error('Failed to load recent activity:', error);
    }
  };
  
  loadRecentActivity();
  
  // Auto-refresh every 30 seconds
  const interval = setInterval(loadRecentActivity, 30000);
  return () => clearInterval(interval);
}, [activityFilter, organizationId]);

<div className="recent-activity-section">
  <div className="flex items-center justify-between mb-4">
    <h3 className="text-lg font-semibold">Recent Activity</h3>
    <ActivityTypeFilter 
      selectedTypes={activityFilter}
      onChange={setActivityFilter}
      availableTypes={['call_answered', 'call_transferred', 'message_taken', 'appointment_scheduled']}
    />
  </div>
  
  <div className="space-y-3 max-h-96 overflow-y-auto">
    {recentActivities.map(activity => (
      <EnhancedActivityCard 
        key={activity.id}
        activity={activity}
        onClick={() => showActivityDetails(activity)}
      />
    ))}
  </div>
</div>
```

## Required New Components for ReceptionistAnalytics.tsx

### 1. EnhancedKPICard Component
```tsx
interface KPIData {
  title: string;
  value: number;
  unit: string;
  trend: { direction: 'up' | 'down' | 'stable'; percentage: number };
  target: number;
  status: 'excellent' | 'good' | 'warning' | 'critical';
  icon: string;
}

const EnhancedKPICard: React.FC<{ 
  title: string; 
  value: number; 
  unit: string; 
  trend: any; 
  target: number; 
  icon: string; 
  status: string;
}> = ({ title, value, unit, trend, target, icon, status }) => {
  const statusColors = {
    excellent: 'border-green-500 bg-green-50',
    good: 'border-blue-500 bg-blue-50',
    warning: 'border-yellow-500 bg-yellow-50',
    critical: 'border-red-500 bg-red-50'
  };
  
  const trendColor = trend?.direction === 'up' ? 'text-green-600' : 
                   trend?.direction === 'down' ? 'text-red-600' : 'text-gray-600';
  
  return (
    <div className={`p-4 rounded-lg border-l-4 ${statusColors[status]} hover:shadow-md transition-shadow`}>
      <div className="flex items-center justify-between mb-2">
        <h4 className="text-sm font-medium text-gray-700">{title}</h4>
        <Icon name={icon} className="w-5 h-5 text-gray-400" />
      </div>
      
      <div className="flex items-baseline justify-between">
        <span className="text-2xl font-bold text-gray-900">
          {value}{unit}
        </span>
        
        <div className={`flex items-center text-sm ${trendColor}`}>
          <TrendIcon direction={trend?.direction} className="w-4 h-4 mr-1" />
          <span>{trend?.percentage}%</span>
        </div>
      </div>
      
      <div className="mt-2 text-xs text-gray-500">
        Target: {target}{unit}
      </div>
    </div>
  );
};
```

### 2. InteractiveDailyChart Component
```tsx
interface ChartData {
  daily_data: Array<{
    date: string;
    value: number;
    label: string;
  }>;
  measure_type: string;
}

const InteractiveDailyChart: React.FC<{
  data: ChartData;
  measure: string;
  chartType: 'line' | 'bar' | 'area' | 'stacked_bar';
}> = ({ data, measure, chartType }) => {
  const chartRef = useRef(null);
  
  useEffect(() => {
    if (!data || !chartRef.current) return;
    
    const ctx = chartRef.current.getContext('2d');
    const chartConfig = {
      type: chartType,
      data: {
        labels: data.daily_data.map(d => d.date),
        datasets: [{
          label: data.daily_data[0]?.label || measure,
          data: data.daily_data.map(d => d.value),
          borderColor: '#3B82F6',
          backgroundColor: 'rgba(59, 130, 246, 0.1)',
          borderWidth: 2,
          fill: chartType === 'area'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function(context) {
                return `${context.dataset.label}: ${context.parsed.y}`;
              }
            }
          }
        },
        scales: {
          x: {
            type: 'time',
            time: { unit: 'day' }
          },
          y: {
            beginAtZero: true,
            title: {
              display: true,
              text: data.daily_data[0]?.label || measure
            }
          }
        }
      }
    };
    
    const chart = new Chart(ctx, chartConfig);
    
    return () => {
      chart.destroy();
    };
  }, [data, measure, chartType]);
  
  return <canvas ref={chartRef} className="w-full h-64" />;
};
```

### 3. EnhancedDispositionPieChart Component
```tsx
interface DispositionData {
  name: string;
  display_name: string;
  count: number;
  percentage: number;
  color_hex: string;
  icon: string;
  is_success: boolean;
}

const EnhancedDispositionPieChart: React.FC<{
  data: DispositionData[];
  onSliceClick: (disposition: DispositionData) => void;
  colors: string[];
}> = ({ data, onSliceClick, colors }) => {
  const chartRef = useRef(null);
  
  useEffect(() => {
    if (!data.length || !chartRef.current) return;
    
    const ctx = chartRef.current.getContext('2d');
    const chartConfig = {
      type: 'doughnut',
      data: {
        labels: data.map(d => d.display_name),
        datasets: [{
          data: data.map(d => d.count),
          backgroundColor: data.map(d => d.color_hex),
          borderColor: '#ffffff',
          borderWidth: 2,
          hoverBorderWidth: 3
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              generateLabels: function(chart) {
                return data.map((item, i) => ({
                  text: `${item.display_name} (${item.percentage}%)`,
                  fillStyle: item.color_hex,
                  index: i
                }));
              }
            }
          },
          tooltip: {
            callbacks: {
              label: function(context) {
                const item = data[context.dataIndex];
                return [
                  `${item.display_name}: ${item.count} calls`,
                  `${item.percentage}% of total`,
                  `Status: ${item.is_success ? 'Success' : 'Needs Follow-up'}`
                ];
              }
            }
          }
        },
        onClick: (event, elements) => {
          if (elements.length > 0) {
            const index = elements[0].index;
            onSliceClick(data[index]);
          }
        }
      }
    };
    
    const chart = new Chart(ctx, chartConfig);
    
    return () => {
      chart.destroy();
    };
  }, [data, onSliceClick]);
  
  return <canvas ref={chartRef} className="w-full h-64" />;
};
```

### 4. EnhancedActivityCard Component
```tsx
interface ActivityData {
  id: string;
  activity_type: string;
  timestamp: string;
  description: string;
  contact_info: { name: string; phone_number: string };
  icon: string;
  status: string;
  priority: 'high' | 'medium' | 'low';
  formatted_timestamp: string;
  relative_time: string;
  formatted_duration?: string;
}

const EnhancedActivityCard: React.FC<{
  activity: ActivityData;
  onClick: () => void;
}> = ({ activity, onClick }) => {
  const priorityColors = {
    high: 'border-l-red-500 bg-red-50',
    medium: 'border-l-yellow-500 bg-yellow-50',
    low: 'border-l-gray-500 bg-gray-50'
  };
  
  const iconColors = {
    call_answered: 'text-green-600',
    call_transferred: 'text-blue-600',
    message_taken: 'text-yellow-600',
    appointment_scheduled: 'text-purple-600',
    inquiry_answered: 'text-indigo-600',
    deal_potential: 'text-emerald-600'
  };
  
  return (
    <div 
      className={`p-3 border-l-4 rounded-r-lg cursor-pointer hover:shadow-md transition-all ${priorityColors[activity.priority]}`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between">
        <div className="flex items-start">
          <Icon 
            name={activity.icon} 
            className={`w-5 h-5 mt-0.5 mr-3 ${iconColors[activity.activity_type]}`}
          />
          <div>
            <p className="text-sm font-medium text-gray-900">{activity.description}</p>
            <div className="flex items-center text-xs text-gray-500 mt-1">
              <span>{activity.relative_time}</span>
              {activity.formatted_duration && (
                <>
                  <span className="mx-1">•</span>
                  <span>{activity.formatted_duration}</span>
                </>
              )}
              {activity.contact_info?.name && (
                <>
                  <span className="mx-1">•</span>
                  <span>{activity.contact_info.name}</span>
                </>
              )}
            </div>
          </div>
        </div>
        <ActivityStatusBadge status={activity.status} />
      </div>
    </div>
  );
};
```

## Required Utility Functions for ReceptionistAnalytics.tsx

### 1. KPI Data Transformation
```tsx
// Add this function to transform organizational analytics into 8 KPIs
const transformToOptimizedKPIs = (analyticsData: any) => {
  const callAnalytics = analyticsData.call_analytics;
  const businessImpact = analyticsData.business_impact;
  
  return {
    ai_response_accuracy: callAnalytics?.quality?.avg_campaign_confidence || 0,
    first_call_resolution: callAnalytics?.summary?.success_rate || 0,
    intent_recognition: calculateIntentRecognition(callAnalytics),
    availability: calculateAvailability(callAnalytics),
    customer_satisfaction: callAnalytics?.summary?.customer_satisfaction || 0,
    handle_time: (callAnalytics?.summary?.avg_duration || 0) / 60, // Convert to minutes
    transfer_rate: callAnalytics?.summary?.transfer_rate || 0,
    lead_generation: calculateLeadGeneration(businessImpact),
    trends: {
      ai_response_accuracy: callAnalytics?.trends?.confidence_trend || 0,
      first_call_resolution: callAnalytics?.trends?.success_rate_trend || 0,
      // ... other trend calculations
    }
  };
};

const calculateIntentRecognition = (callAnalytics: any) => {
  // Calculate based on successful call routing and escalation appropriateness
  const totalCalls = callAnalytics?.summary?.total_calls || 0;
  const appropriateTransfers = callAnalytics?.summary?.appropriate_transfers || 0;
  const successfulCalls = callAnalytics?.summary?.successful_calls || 0;
  
  if (totalCalls === 0) return 0;
  return Math.round(((successfulCalls + appropriateTransfers) / totalCalls) * 100 * 10) / 10;
};

const calculateAvailability = (callAnalytics: any) => {
  // Calculate 24/7 availability based on call handling
  const totalCallsAttempted = callAnalytics?.summary?.total_calls_attempted || 0;
  const callsHandled = callAnalytics?.summary?.total_calls || 0;
  
  if (totalCallsAttempted === 0) return 100;
  return Math.round((callsHandled / totalCallsAttempted) * 100 * 10) / 10;
};

const calculateLeadGeneration = (businessImpact: any) => {
  // Calculate lead capture rate from business impact data
  const totalLeads = businessImpact?.leads_summary?.total_leads || 0;
  const totalDeals = businessImpact?.deals_summary?.total_deals || 0;
  const totalInteractions = businessImpact?.total_interactions || 1;
  
  return Math.round(((totalLeads + totalDeals) / totalInteractions) * 100 * 10) / 10;
};

const getKPIStatus = (value: number, thresholds: number[], lowerIsBetter = false) => {
  const [excellent, good, warning] = thresholds;
  
  if (lowerIsBetter) {
    if (value <= excellent) return 'excellent';
    if (value <= good) return 'good';
    if (value <= warning) return 'warning';
    return 'critical';
  } else {
    if (value >= excellent) return 'excellent';
    if (value >= good) return 'good';
    if (value >= warning) return 'warning';
    return 'critical';
  }
};
```

### 2. Real-time Updates Integration
```tsx
// Add to ReceptionistAnalytics.tsx for real-time updates
useEffect(() => {
  // Initialize WebSocket connection for real-time updates
  const socket = io('/api/v1/socket.io/', {
    auth: { token: authToken },
    query: { organizationId }
  });
  
  socket.emit('join_organization', organizationId);
  
  // Listen for disposition updates (updates pie chart)
  socket.on('disposition_updated', (data) => {
    console.log('New call disposition:', data);
    // Refresh disposition data
    loadDispositionData();
  });
  
  // Listen for new activity (updates activity feed)
  socket.on('new_activity', (activity) => {
    console.log('New activity:', activity);
    setRecentActivities(prev => [activity, ...prev.slice(0, 9)]);
  });
  
  // Listen for KPI updates
  socket.on('kpi_updated', (kpiData) => {
    console.log('KPI updated:', kpiData);
    // Update specific KPI in state
    updateKPIValue(kpiData.kpi_id, kpiData.new_value, kpiData.trend);
  });
  
  return () => {
    socket.disconnect();
  };
}, [organizationId, authToken]);
```

### 3. Error Handling and Loading States
```tsx
// Add loading and error states to ReceptionistAnalytics.tsx
const [loading, setLoading] = useState({
  kpis: true,
  dailyActivity: true,
  dispositions: true,
  recentActivity: true
});

const [errors, setErrors] = useState({
  kpis: null,
  dailyActivity: null,
  dispositions: null,
  recentActivity: null
});

// Error boundary wrapper
if (errors.kpis || errors.dailyActivity) {
  return (
    <div className="analytics-error p-6 text-center">
      <Icon name="alert-triangle" className="w-12 h-12 text-red-500 mx-auto mb-4" />
      <h3 className="text-lg font-semibold text-gray-900 mb-2">Analytics Unavailable</h3>
      <p className="text-gray-600 mb-4">Unable to load analytics data.</p>
      <button 
        onClick={() => window.location.reload()}
        className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
      >
        Refresh Dashboard
      </button>
    </div>
  );
}

// Loading skeletons
const KPICardSkeleton = () => (
  <div className="animate-pulse p-4 border rounded-lg">
    <div className="h-4 bg-gray-300 rounded w-3/4 mb-2"></div>
    <div className="h-8 bg-gray-300 rounded w-1/2 mb-2"></div>
    <div className="h-3 bg-gray-300 rounded w-1/3"></div>
  </div>
);
```

## Integration Steps for ReceptionistAnalytics.tsx

### Step 1: Import Required Dependencies
```tsx
import { useState, useEffect, useRef } from 'react';
import { Chart, registerables } from 'chart.js';
import 'chartjs-adapter-date-fns';
import io from 'socket.io-client';

Chart.register(...registerables);
```

### Step 2: Add State Management for Enhanced Data
```tsx
// Add these state variables to existing ReceptionistAnalytics.tsx
const [selectedMeasure, setSelectedMeasure] = useState('total_calls');
const [kpiData, setKpiData] = useState(null);
const [dispositionData, setDispositionData] = useState(null);
const [measureData, setMeasureData] = useState(null);
const [availableMeasures, setAvailableMeasures] = useState([]);
const [activityFilter, setActivityFilter] = useState([]);
```

### Step 3: Replace Existing API Calls
```tsx
// Replace existing data loading with enhanced API calls
const loadAnalyticsData = async () => {
  setLoading(prev => ({ ...prev, kpis: true, dispositions: true }));
  
  try {
    // Load organizational analytics for KPIs
    const orgResponse = await fetch(`/api/v1/organizations/${organizationId}/analytics?range=${dateRange}`, {
      headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
    });
    const orgData = await orgResponse.json();
    setKpiData(transformToOptimizedKPIs(orgData.data));
    
    // Load disposition data for pie chart
    const dispResponse = await fetch(`/api/v1/organizations/${organizationId}/analytics/dispositions?range=${dateRange}`, {
      headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
    });
    const dispData = await dispResponse.json();
    setDispositionData(dispData.data);
    
  } catch (error) {
    console.error('Failed to load analytics:', error);
    setErrors(prev => ({ ...prev, kpis: error.message }));
  } finally {
    setLoading(prev => ({ ...prev, kpis: false, dispositions: false }));
  }
};
```

### Step 4: Update Component Return JSX
```tsx
// Replace the existing return JSX with enhanced layout
return (
  <div className="receptionist-analytics p-6 space-y-6">
    {/* Enhanced Header */}
    <div className="flex items-center justify-between">
      <h2 className="text-2xl font-bold text-gray-900">Analytics - {agentName}</h2>
      <div className="flex items-center space-x-4">
        <DateRangeSelector value={dateRange} onChange={setDateRange} />
        <AgentSelector value={selectedAgent} onChange={setSelectedAgent} />
      </div>
    </div>
    
    {/* Enhanced 8 KPI Cards Grid - Replace existing 4 cards */}
    {loading.kpis ? (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {Array(8).fill(0).map((_, i) => <KPICardSkeleton key={i} />)}
      </div>
    ) : (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Row 1: Core AI Performance */}
          <EnhancedKPICard 
            title="AI Response Accuracy" 
            value={kpiData?.ai_response_accuracy || 0}
            unit="%" 
            trend={kpiData?.trends?.ai_response_accuracy}
            target={90}
            icon="brain"
            status={getKPIStatus(kpiData?.ai_response_accuracy, [90, 85, 80])}
          />
          {/* Add other 3 KPIs for row 1 */}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Row 2: Business Impact */}
          {/* Add 4 KPIs for row 2 */}
        </div>
      </div>
    )}
    
    {/* Enhanced Charts Section - Replace existing charts */}
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">Daily Activity</h3>
          <select 
            value={selectedMeasure}
            onChange={(e) => setSelectedMeasure(e.target.value)}
            className="px-3 py-2 border rounded-md"
          >
            {availableMeasures.map(measure => (
              <option key={measure.key} value={measure.key}>
                {measure.label}
              </option>
            ))}
          </select>
        </div>
        <InteractiveDailyChart 
          data={measureData}
          measure={selectedMeasure}
          chartType={availableMeasures.find(m => m.key === selectedMeasure)?.chartType || 'line'}
        />
      </div>
      
      <div className="bg-white p-6 rounded-lg shadow">
        <h3 className="text-lg font-semibold mb-4">Call Outcomes</h3>
        <EnhancedDispositionPieChart 
          data={dispositionData?.pie_chart_data || []}
          onSliceClick={showDispositionDetails}
          colors={dispositionData?.pie_chart_data?.map(d => d.color_hex) || []}
        />
      </div>
    </div>
    
    {/* Enhanced Performance Trends - Keep existing structure, enhance data */}
    <PerformanceTrends 
      data={kpiData}
      dateRange={dateRange}
    />
    
    {/* Enhanced Recent Activity Feed - Replace existing feed */}
    <div className="bg-white p-6 rounded-lg shadow">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold">Recent Activity</h3>
        <ActivityTypeFilter 
          selectedTypes={activityFilter}
          onChange={setActivityFilter}
        />
      </div>
      
      <div className="space-y-3 max-h-96 overflow-y-auto">
        {recentActivities.map(activity => (
          <EnhancedActivityCard 
            key={activity.id}
            activity={activity}
            onClick={() => showActivityDetails(activity)}
          />
        ))}
      </div>
    </div>
  </div>
);
```

## Testing Integration for ReceptionistAnalytics.tsx

### Unit Tests for Enhanced Component
```tsx
// tests/ReceptionistAnalytics.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import ReceptionistAnalytics from '../ReceptionistAnalytics';

describe('Enhanced ReceptionistAnalytics Component', () => {
  beforeEach(() => {
    // Mock API responses
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        json: () => Promise.resolve({
          success: true,
          data: mockOrganizationalAnalytics
        })
      })
      .mockResolvedValueOnce({
        json: () => Promise.resolve({
          success: true,
          data: mockDispositionData
        })
      });
  });
  
  test('renders 8 KPI cards instead of 4', async () => {
    render(<ReceptionistAnalytics organizationId="test-org" />);
    
    await waitFor(() => {
      expect(screen.getByText('AI Response Accuracy')).toBeInTheDocument();
      expect(screen.getByText('First Call Resolution')).toBeInTheDocument();
      expect(screen.getByText('Intent Recognition')).toBeInTheDocument();
      expect(screen.getByText('Voice Agent Availability')).toBeInTheDocument();
      expect(screen.getByText('Customer Satisfaction')).toBeInTheDocument();
      expect(screen.getByText('Average Handle Time')).toBeInTheDocument();
      expect(screen.getByText('Transfer Rate')).toBeInTheDocument();
      expect(screen.getByText('Lead Generation Rate')).toBeInTheDocument();
    });
  });
  
  test('daily activity chart has measure selector', async () => {
    render(<ReceptionistAnalytics organizationId="test-org" />);
    
    await waitFor(() => {
      const measureSelector = screen.getByRole('combobox');
      expect(measureSelector).toBeInTheDocument();
    });
    
    // Test measure switching
    fireEvent.change(measureSelector, { target: { value: 'success_rate' } });
    expect(measureSelector.value).toBe('success_rate');
  });
  
  test('enhanced pie chart shows disposition details', async () => {
    render(<ReceptionistAnalytics organizationId="test-org" />);
    
    await waitFor(() => {
      expect(screen.getByText('Call Outcomes')).toBeInTheDocument();
      // Verify enhanced disposition categories are displayed
    });
  });
});
```

## Performance Optimizations for ReceptionistAnalytics.tsx

### 1. Memoization for Expensive Calculations
```tsx
// Add React.memo and useMemo for performance
const ReceptionistAnalytics = React.memo(({ organizationId, agentId, dateRange }) => {
  // Memoize KPI calculations
  const optimizedKPIs = useMemo(() => {
    if (!organizationalData) return null;
    return transformToOptimizedKPIs(organizationalData);
  }, [organizationalData]);
  
  // Memoize chart data transformations
  const chartData = useMemo(() => {
    if (!measureData) return null;
    return formatChartData(measureData.daily_data, selectedMeasure);
  }, [measureData, selectedMeasure]);
  
  // Memoize pie chart data
  const pieChartData = useMemo(() => {
    if (!dispositionData) return null;
    return formatPieChartData(dispositionData.pie_chart_data);
  }, [dispositionData]);
});
```

### 2. Data Caching for API Calls
```tsx
// Add caching for API responses
const cache = new Map();
const CACHE_TTL = 2 * 60 * 1000; // 2 minutes

const getCachedData = (key: string) => {
  const cached = cache.get(key);
  if (!cached) return null;
  
  if (Date.now() - cached.timestamp > CACHE_TTL) {
    cache.delete(key);
    return null;
  }
  
  return cached.data;
};

const setCachedData = (key: string, data: any) => {
  cache.set(key, { data, timestamp: Date.now() });
};

// Use in API calls
const loadAnalyticsData = async () => {
  const cacheKey = `analytics:${organizationId}:${dateRange}`;
  const cached = getCachedData(cacheKey);
  
  if (cached) {
    setKpiData(cached);
    return;
  }
  
  // Make API call and cache result
  const response = await fetch(`/api/v1/organizations/${organizationId}/analytics?range=${dateRange}`, {
    headers: { 'Authorization': `Bearer ${authToken}`, 'X-Organization-ID': organizationId }
  });
  const data = await response.json();
  
  setCachedData(cacheKey, data.data);
  setKpiData(transformToOptimizedKPIs(data.data));
};
```

## Implementation Summary

**Key Changes to ReceptionistAnalytics.tsx:**

1. **Expand KPI Grid**: Replace 4 basic cards with 8 AI-specific KPI cards in 2 rows
2. **Add Measure Selector**: Enable switching between 6 different measures in Daily Activity chart
3. **Enhance Pie Chart**: Integrate detailed disposition categories with color coding
4. **Upgrade Activity Feed**: Add intelligent formatting and real-time updates
5. **Add Real-time Updates**: WebSocket integration for live dashboard updates
6. **Improve Performance**: Add memoization, caching, and loading states
7. **Enhanced Error Handling**: Comprehensive error boundaries and fallback UI

**Backend APIs to Integrate:**
- `/api/v1/organizations/${orgId}/analytics` - For 8 KPI calculations
- `/api/v1/analytics/daily-activity` - For interactive chart with 6 measures  
- `/api/v1/organizations/${orgId}/analytics/dispositions` - For enhanced pie chart
- `/api/v1/analytics/recent-activity` - For intelligent activity feed
- WebSocket events for real-time updates

The enhanced ReceptionistAnalytics.tsx will maintain the existing UI structure while significantly upgrading functionality with AI-specific metrics, interactive charts, and real-time capabilities.