# 🎯 Frontend Implementation Guide: AI Receptionist Billing Tab

## 📋 **Executive Summary**

Transform the existing billing tab into a comprehensive AI receptionist usage dashboard that displays real-time call usage, plan information, analytics, and quota management. This implementation leverages the completed backend API endpoints to provide users with detailed insights into their AI receptionist service consumption and billing.

---

## 🎯 **Mission Statement**

Create a modern, intuitive billing interface that provides transparent visibility into AI receptionist usage, plan details, call analytics, and quota management while maintaining excellent user experience across all device types.

### **Key Objectives**
- Display real-time usage meters with visual progress indicators
- Provide comprehensive plan information and upgrade options
- Show detailed call analytics and validation statistics
- Implement real-time quota monitoring with proactive alerts
- Ensure responsive design and accessibility compliance

---

## 🔌 **Backend API Integration**

### **Primary Endpoints Available**

#### **1. Usage Dashboard API**
```typescript
GET /api/v1/billing/receptionist/usage/{organizationId}

interface UsageDashboardResponse {
  success: boolean;
  data: {
    organization: {
      id: string;
      name: string;
      plan_tier: 'starter' | 'basic' | 'professional' | 'enterprise';
    };
    current_period: {
      start: string;
      end: string;
      days_remaining: number;
    };
    quota: {
      calls_included: number;
      calls_used: number;
      calls_remaining: number | 'unlimited';
      overage_calls: number;
      usage_percentage: number;
      status: 'normal' | 'warning' | 'exceeded' | 'unlimited';
    };
    costs: {
      base_monthly_cost: number;
      overage_cost: number;
      total_cost: number;
    };
    call_breakdown: {
      legitimate_calls: number;
      illegitimate_calls: number;
      legitimacy_rate: number;
    };
    validation_stats: {
      ai_success_rate: number;
      avg_confidence: number;
    };
  };
}
```

#### **2. Real-time Quota Status API**
```typescript
GET /api/v1/billing/receptionist/quota-status/{organizationId}

interface QuotaStatusResponse {
  success: boolean;
  data: {
    can_accept_calls: boolean;
    quota_status: 'normal' | 'warning' | 'exceeded' | 'unlimited';
    calls_remaining: number | 'unlimited';
    usage_percentage: number;
    estimated_overage_cost: number;
    next_reset_date: string;
    warning_threshold_reached: boolean;
  };
  cached: boolean;
}
```

#### **3. Plan Information API**
```typescript
GET /api/v1/billing/receptionist/plan-info/{organizationId}

interface PlanInfoResponse {
  success: boolean;
  data: {
    plan: {
      plan_id: string;
      plan_name: string;
      plan_tier: string;
      service_type: 'receptionist';
      status: 'active' | 'trial' | 'cancelled';
      monthly_price: number;
      calls_included: number;
      overage_rate: number;
      is_unlimited: boolean;
      features: string[];
      billing_period: {
        start: string;
        end: string;
      };
      next_billing_date: string;
      description: string;
    };
    usage_metrics: {
      current_usage: number;
      usage_efficiency: number;
      spam_filter_rate: number;
    };
    quota_info: {
      calls_included: number;
      calls_used: number;
      calls_remaining: number | 'unlimited';
    };
  };
}
```

#### **4. Call History API**
```typescript
GET /api/v1/billing/receptionist/call-history/{organizationId}?page=1&limit=50

interface CallHistoryResponse {
  success: boolean;
  data: {
    events: Array<{
      id: string;
      timestamp: string;
      duration: number;
      caller: string;
      called: string;
      is_legitimate: boolean;
      confidence: number;
      category: string;
      reasoning: string;
      flags: string[];
      billing_status: 'counted' | 'overage' | 'free';
      quota_impact: number;
      overage_cost: number;
    }>;
    pagination: {
      current_page: number;
      per_page: number;
      total_count: number;
      total_pages: number;
      has_more: boolean;
    };
  };
}
```

#### **5. Usage Analytics API**
```typescript
GET /api/v1/billing/receptionist/usage-analytics/{organizationId}?months=3

interface UsageAnalyticsResponse {
  success: boolean;
  data: {
    summary: {
      periods_analyzed: number;
      total_calls_processed: number;
      total_legitimate_calls: number;
      total_cost: number;
      average_usage_percentage: number;
      spam_filter_effectiveness: number;
      ai_validation_accuracy: number;
    };
    trends: {
      daily_call_volume: Array<{
        date: string;
        total_calls: number;
        legitimate_calls: number;
        illegitimate_calls: number;
        billable_calls: number;
      }>;
      call_volume_growth: number;
      peak_usage_hours: Array<{
        hour: number;
        calls: number;
      }>;
    };
    historical_periods: Array<{
      period: string;
      plan_tier: string;
      calls_used: number;
      calls_included: number;
      usage_percentage: number;
      cost: number;
      spam_filtered: number;
      efficiency: number;
    }>;
    efficiency_metrics: {
      legitimate_call_rate: number;
      cost_per_legitimate_call: number;
      spam_prevention_savings: number;
    };
  };
}
```

#### **6. Validation Statistics API**
```typescript
GET /api/v1/billing/receptionist/validation-stats/{organizationId}?days=30

interface ValidationStatsResponse {
  success: boolean;
  data: {
    summary: {
      total_calls_analyzed: number;
      ai_accuracy_rate: number;
      average_confidence: number;
      average_processing_time: number;
    };
    category_breakdown: Record<string, {
      count: number;
      legitimate: number;
      average_confidence: number;
      legitimacy_rate: number;
    }>;
    confidence_distribution: {
      very_high: number;
      high: number;
      medium: number;
      low: number;
      very_low: number;
    };
    performance_metrics: {
      high_confidence_rate: number;
      low_confidence_rate: number;
      spam_detection_rate: number;
    };
    validation_flags: Record<string, {
      count: number;
      legitimate_rate: number;
    }>;
  };
}
```

#### **7. Available Plans API**
```typescript
GET /api/v1/billing/receptionist/available-plans

interface AvailablePlansResponse {
  success: boolean;
  data: {
    plans: Array<{
      id: string;
      name: string;
      plan_tier: string;
      monthly_price: number;
      calls_included: number;
      overage_rate: number;
      is_unlimited: boolean;
      features: string[];
      benefits: string[];
      cost_per_call_estimate: number;
      recommended: boolean;
    }>;
    currency: 'USD';
    overage_policy: string;
    billing_frequency: 'monthly';
  };
}
```

---

## 🎨 **Component Architecture**

### **1. Usage Meter Component**

#### **Component Specification**
```typescript
interface UsageMeterProps {
  callsUsed: number;
  callsIncluded: number | 'unlimited';
  usagePercentage: number;
  quotaStatus: 'normal' | 'warning' | 'exceeded' | 'unlimited';
  daysRemaining: number;
  overageCalls?: number;
  estimatedOverageCost?: number;
}

const UsageMeter: React.FC<UsageMeterProps> = ({ ... }) => {
  // Implementation
};
```

#### **Visual Requirements**
- **Progress Bar**: Circular or linear progress indicator
- **Color Coding**: 
  - Green (0-80%): Normal usage
  - Yellow (80-99%): Warning threshold
  - Red (100%+): Exceeded quota
  - Blue: Unlimited plans
- **Numerical Display**: "147 of 200 calls used this month"
- **Billing Cycle**: "23 days remaining in cycle"
- **Overage Alert**: Prominent display when quota exceeded

#### **Interactive Features**
- Hover tooltips with detailed breakdown
- Click to expand full usage details
- Real-time updates via WebSocket or polling

### **2. Plan Information Display Component**

#### **Component Specification**
```typescript
interface PlanInfoProps {
  planDetails: {
    name: string;
    tier: string;
    monthlyPrice: number;
    features: string[];
    status: string;
    billingDate: string;
  };
  usageMetrics: {
    efficiency: number;
    spamFilterRate: number;
  };
}

const PlanInfoDisplay: React.FC<PlanInfoProps> = ({ ... }) => {
  // Implementation
};
```

#### **Display Elements**
- **Plan Header**: Plan name, tier badge, monthly cost
- **Feature List**: Key plan benefits and limitations
- **Billing Information**: Next billing date, billing cycle
- **Usage Efficiency**: Legitimate call rate, spam prevention
- **Action Buttons**: Upgrade, manage, cancel options

#### **For Enterprise Plans**
- **Balance Display**: Current account balance
- **Per-minute Rates**: Display usage-based pricing
- **Auto-recharge**: Configuration and status

### **3. Call Analytics Dashboard Component**

#### **Component Specification**
```typescript
interface AnalyticsDashboardProps {
  analyticsData: UsageAnalyticsResponse['data'];
  timeframe: 'week' | 'month' | 'quarter';
  onTimeframeChange: (timeframe: string) => void;
}

const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({ ... }) => {
  // Implementation
};
```

#### **Dashboard Sections**
- **Call Volume Chart**: Daily/weekly call trends
- **Legitimacy Breakdown**: Pie chart showing legitimate vs spam
- **AI Validation Stats**: Success rate, confidence metrics
- **Peak Usage Analysis**: Best/worst performing hours
- **Historical Comparison**: Period-over-period growth

#### **Interactive Elements**
- **Time Range Selector**: Week, month, quarter views
- **Chart Interactions**: Hover details, drill-down capability
- **Export Options**: Download reports as PDF/CSV
- **Filter Controls**: By call category, legitimacy, date range

### **4. Real-time Quota Monitor Component**

#### **Component Specification**
```typescript
interface QuotaMonitorProps {
  quotaStatus: QuotaStatusResponse['data'];
  onRefresh: () => void;
  autoRefresh: boolean;
}

const QuotaMonitor: React.FC<QuotaMonitorProps> = ({ ... }) => {
  // Implementation
};
```

#### **Real-time Features**
- **Live Status Indicator**: Green/yellow/red status badge
- **Auto-refresh**: Configurable polling interval (30s-5min)
- **Warning Notifications**: Toast alerts at 80%, 90%, 100%
- **Overage Calculator**: Real-time cost estimation
- **Service Status**: Can accept calls indicator

#### **Notification System**
- **Browser Notifications**: Permission-based alerts
- **In-app Toast**: Non-intrusive status updates
- **Email Alerts**: Backend-triggered notifications
- **Threshold Configuration**: User-customizable warning levels

---

## 📊 **Technical Implementation Specifications**

### **State Management**

#### **React Hooks Strategy**
```typescript
// Main billing data hook
const useBillingData = (organizationId: string) => {
  const [usageData, setUsageData] = useState<UsageDashboardResponse | null>(null);
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusResponse | null>(null);
  const [planInfo, setPlanInfo] = useState<PlanInfoResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  // Implementation with useEffect, error handling, caching
  
  return {
    usageData,
    quotaStatus,
    planInfo,
    loading,
    error,
    refetch: () => { /* refetch logic */ }
  };
};

// Real-time quota monitoring hook
const useQuotaMonitoring = (organizationId: string, interval: number = 60000) => {
  const [quotaStatus, setQuotaStatus] = useState<QuotaStatusResponse | null>(null);
  const [isPolling, setIsPolling] = useState(true);
  
  // Implementation with polling, WebSocket fallback
  
  return {
    quotaStatus,
    isPolling,
    startPolling: () => setIsPolling(true),
    stopPolling: () => setIsPolling(false)
  };
};
```

#### **Context Provider**
```typescript
interface BillingContextType {
  organizationId: string;
  billingData: any;
  quotaStatus: any;
  refreshData: () => Promise<void>;
  notifications: Notification[];
  dismissNotification: (id: string) => void;
}

const BillingContext = createContext<BillingContextType | null>(null);

export const BillingProvider: React.FC<{ organizationId: string; children: React.ReactNode }> = ({ 
  organizationId, 
  children 
}) => {
  // Implementation
  return (
    <BillingContext.Provider value={contextValue}>
      {children}
    </BillingContext.Provider>
  );
};
```

### **API Integration Patterns**

#### **HTTP Client Configuration**
```typescript
// API client with error handling and retry logic
class BillingAPIClient {
  private baseURL = '/api/v1/billing/receptionist';
  
  async getUsageDashboard(organizationId: string): Promise<UsageDashboardResponse> {
    try {
      const response = await fetch(`${this.baseURL}/usage/${organizationId}`, {
        headers: { 'Authorization': `Bearer ${getAuthToken()}` }
      });
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (error) {
      console.error('Failed to fetch usage dashboard:', error);
      throw error;
    }
  }
  
  // Additional methods for other endpoints...
}
```

#### **Caching Strategy**
```typescript
// React Query integration for caching and synchronization
import { useQuery, useMutation, useQueryClient } from 'react-query';

const useBillingUsage = (organizationId: string) => {
  return useQuery(
    ['billing', 'usage', organizationId],
    () => billingClient.getUsageDashboard(organizationId),
    {
      refetchInterval: 5 * 60 * 1000, // 5 minutes
      staleTime: 2 * 60 * 1000,       // 2 minutes
      cacheTime: 10 * 60 * 1000,      // 10 minutes
      retry: 3,
      onError: (error) => {
        console.error('Usage data fetch failed:', error);
        // Show user-friendly error message
      }
    }
  );
};
```

### **Real-time Updates Implementation**

#### **WebSocket Integration**
```typescript
// WebSocket hook for real-time quota updates
const useRealtimeQuota = (organizationId: string) => {
  const [socket, setSocket] = useState<WebSocket | null>(null);
  const [quotaData, setQuotaData] = useState<any>(null);
  
  useEffect(() => {
    const wsUrl = `${process.env.REACT_APP_WS_URL}/billing/quota/${organizationId}`;
    const ws = new WebSocket(wsUrl);
    
    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      setQuotaData(data);
      
      // Trigger notifications based on quota status
      if (data.quota_status === 'warning' || data.quota_status === 'exceeded') {
        showQuotaNotification(data);
      }
    };
    
    ws.onerror = (error) => {
      console.error('WebSocket error:', error);
      // Fallback to polling
    };
    
    setSocket(ws);
    
    return () => {
      ws.close();
    };
  }, [organizationId]);
  
  return quotaData;
};
```

#### **Polling Fallback**
```typescript
// Polling implementation as WebSocket fallback
const usePollingQuota = (organizationId: string, enabled: boolean = true) => {
  const [quotaData, setQuotaData] = useState<any>(null);
  
  useEffect(() => {
    if (!enabled) return;
    
    const pollQuota = async () => {
      try {
        const data = await billingClient.getQuotaStatus(organizationId);
        setQuotaData(data);
      } catch (error) {
        console.error('Polling error:', error);
      }
    };
    
    const interval = setInterval(pollQuota, 30000); // 30 seconds
    pollQuota(); // Initial call
    
    return () => clearInterval(interval);
  }, [organizationId, enabled]);
  
  return quotaData;
};
```

---

## 🎨 **UI/UX Requirements**

### **Design System Integration**

#### **Color Palette**
```css
/* Usage status colors */
:root {
  --quota-normal: #10b981;     /* Green - normal usage */
  --quota-warning: #f59e0b;    /* Yellow - warning threshold */
  --quota-exceeded: #ef4444;   /* Red - quota exceeded */
  --quota-unlimited: #3b82f6;  /* Blue - unlimited plan */
  
  /* Plan tier colors */
  --tier-starter: #6b7280;     /* Gray - starter */
  --tier-basic: #10b981;       /* Green - basic */
  --tier-professional: #3b82f6; /* Blue - professional */
  --tier-enterprise: #8b5cf6;  /* Purple - enterprise */
}
```

#### **Typography Hierarchy**
```css
.billing-header {
  font-size: 2rem;
  font-weight: 700;
  color: var(--text-primary);
}

.billing-metric {
  font-size: 1.5rem;
  font-weight: 600;
  color: var(--text-secondary);
}

.billing-detail {
  font-size: 0.875rem;
  color: var(--text-tertiary);
}
```

### **Responsive Design Specifications**

#### **Mobile Layout (320px - 768px)**
- **Stacked Components**: Vertical layout for all sections
- **Simplified Metrics**: Condensed usage display
- **Touch-friendly**: Minimum 44px touch targets
- **Horizontal Scroll**: For wide data tables

#### **Tablet Layout (768px - 1024px)**
- **Grid Layout**: 2-column layout for main sections
- **Collapsible Panels**: Expandable analytics sections
- **Adaptive Charts**: Responsive chart sizing

#### **Desktop Layout (1024px+)**
- **Multi-column**: 3-column layout with sidebar
- **Full Analytics**: Complete dashboard view
- **Hover Interactions**: Enhanced mouse interactions
- **Keyboard Navigation**: Full keyboard accessibility

### **Loading States and Skeletons**

#### **Skeleton Components**
```jsx
const UsageMeterSkeleton = () => (
  <div className="billing-card">
    <div className="skeleton-header h-6 w-32 mb-4" />
    <div className="skeleton-circle w-24 h-24 mx-auto mb-4" />
    <div className="skeleton-text h-4 w-48 mb-2" />
    <div className="skeleton-text h-4 w-32" />
  </div>
);

const PlanInfoSkeleton = () => (
  <div className="billing-card">
    <div className="skeleton-header h-8 w-48 mb-4" />
    <div className="skeleton-text h-4 w-32 mb-2" />
    <div className="skeleton-text h-4 w-40 mb-4" />
    <div className="skeleton-list">
      {[...Array(4)].map((_, i) => (
        <div key={i} className="skeleton-text h-4 w-full mb-2" />
      ))}
    </div>
  </div>
);
```

#### **Progressive Loading**
- **Immediate Feedback**: Show skeleton immediately
- **Partial Data**: Display available data as it loads
- **Error Boundaries**: Graceful error handling
- **Retry Mechanisms**: User-initiated retry options

### **Accessibility Compliance**

#### **ARIA Implementation**
```jsx
const UsageMeter = ({ callsUsed, callsIncluded, usagePercentage, quotaStatus }) => (
  <div 
    role="progressbar" 
    aria-valuenow={usagePercentage}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-label={`Call usage: ${callsUsed} of ${callsIncluded} calls used (${usagePercentage}%)`}
    className={`usage-meter status-${quotaStatus}`}
  >
    <span className="sr-only">
      Current usage: {usagePercentage}% of monthly allowance
    </span>
    {/* Visual progress indicator */}
  </div>
);
```

#### **Keyboard Navigation**
- **Tab Order**: Logical navigation sequence
- **Focus Indicators**: Clear focus states
- **Shortcuts**: Common keyboard shortcuts (R for refresh, etc.)
- **Screen Readers**: Full screen reader compatibility

#### **Color Accessibility**
- **Contrast Ratios**: WCAG AA compliance (4.5:1)
- **Color Blindness**: Pattern/texture alternatives
- **High Contrast**: Dark mode support
- **Text Alternatives**: Non-color status indicators

---

## 🚨 **Error Handling & User Experience**

### **Error State Management**

#### **Error Classification**
```typescript
enum ErrorType {
  NETWORK_ERROR = 'network_error',
  AUTHENTICATION_ERROR = 'auth_error',
  AUTHORIZATION_ERROR = 'authorization_error',
  SERVER_ERROR = 'server_error',
  VALIDATION_ERROR = 'validation_error',
  QUOTA_EXCEEDED = 'quota_exceeded'
}

interface BillingError {
  type: ErrorType;
  message: string;
  code?: string;
  retryable: boolean;
  severity: 'low' | 'medium' | 'high' | 'critical';
}
```

#### **Error Recovery Strategies**
```typescript
const ErrorRecovery = {
  [ErrorType.NETWORK_ERROR]: {
    message: "Unable to connect. Please check your connection and try again.",
    actions: ['retry', 'refresh'],
    autoRetry: true,
    retryDelay: 5000
  },
  [ErrorType.AUTHENTICATION_ERROR]: {
    message: "Your session has expired. Please log in again.",
    actions: ['login'],
    autoRetry: false
  },
  [ErrorType.SERVER_ERROR]: {
    message: "We're experiencing technical difficulties. Please try again later.",
    actions: ['retry', 'contact_support'],
    autoRetry: true,
    retryDelay: 10000
  }
};
```

### **User Notification System**

#### **Notification Types**
```typescript
interface Notification {
  id: string;
  type: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message: string;
  duration?: number;
  actions?: Array<{
    label: string;
    action: () => void;
  }>;
  persistent?: boolean;
}

// Usage notifications
const QuotaNotifications = {
  approaching_limit: {
    type: 'warning',
    title: 'Approaching Call Limit',
    message: 'You have used 80% of your monthly call allowance.',
    actions: [
      { label: 'View Usage', action: () => scrollToUsageMeter() },
      { label: 'Upgrade Plan', action: () => openUpgradeModal() }
    ]
  },
  quota_exceeded: {
    type: 'error',
    title: 'Call Limit Exceeded',
    message: 'You have exceeded your monthly allowance. Overage charges apply.',
    persistent: true,
    actions: [
      { label: 'View Charges', action: () => showOverageDetails() },
      { label: 'Upgrade Now', action: () => openUpgradeModal() }
    ]
  }
};
```

### **Graceful Degradation**

#### **Feature Fallbacks**
- **Real-time Updates**: Fall back to manual refresh if WebSocket fails
- **Charts**: Show data tables if chart library fails to load
- **Advanced Analytics**: Hide if data unavailable, show basic metrics
- **Auto-refresh**: Disable if multiple failures occur

#### **Offline Handling**
```typescript
const useOfflineDetection = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  
  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);
  
  return isOnline;
};

// Offline indicator component
const OfflineIndicator = () => {
  const isOnline = useOfflineDetection();
  
  if (isOnline) return null;
  
  return (
    <div className="offline-banner">
      <span>You're offline. Data may not be current.</span>
      <button onClick={() => window.location.reload()}>
        Retry Connection
      </button>
    </div>
  );
};
```

---

## 📱 **Performance Optimization**

### **Code Splitting and Lazy Loading**

#### **Component-based Splitting**
```typescript
// Lazy load heavy components
const AnalyticsDashboard = lazy(() => import('./components/AnalyticsDashboard'));
const CallHistoryTable = lazy(() => import('./components/CallHistoryTable'));
const PlanUpgradeModal = lazy(() => import('./components/PlanUpgradeModal'));

// Usage in main component
const BillingTab = () => {
  return (
    <div className="billing-tab">
      <UsageMeter />
      <PlanInfo />
      <Suspense fallback={<AnalyticsSkeleton />}>
        <AnalyticsDashboard />
      </Suspense>
    </div>
  );
};
```

#### **Data Prefetching**
```typescript
// Prefetch upgrade options on usage meter hover
const UsageMeter = () => {
  const prefetchUpgradeOptions = useCallback(() => {
    queryClient.prefetchQuery(['upgrade-options'], fetchUpgradeOptions);
  }, [queryClient]);
  
  return (
    <div 
      className="usage-meter"
      onMouseEnter={prefetchUpgradeOptions}
    >
      {/* Component content */}
    </div>
  );
};
```

### **Memory Management**

#### **Cleanup Strategies**
```typescript
// Cleanup intervals and subscriptions
const useCleanupEffect = (cleanup: () => void, dependencies: any[]) => {
  useEffect(() => {
    return cleanup;
  }, dependencies);
};

// Usage in quota monitoring
const QuotaMonitor = () => {
  const intervalRef = useRef<NodeJS.Timeout>();
  
  useCleanupEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
    }
  }, []);
};
```

#### **Data Optimization**
- **Pagination**: Load call history in chunks
- **Virtualization**: Virtual scrolling for large datasets
- **Memoization**: Memoize expensive calculations
- **Debouncing**: Debounce API calls from user interactions

---

## 🧪 **Testing Strategy**

### **Unit Testing**

#### **Component Tests**
```typescript
describe('UsageMeter', () => {
  it('displays correct usage percentage', () => {
    render(
      <UsageMeter 
        callsUsed={75} 
        callsIncluded={100} 
        usagePercentage={75}
        quotaStatus="normal"
        daysRemaining={15}
      />
    );
    
    expect(screen.getByText('75 of 100 calls used')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
  });
  
  it('shows warning state at 80% usage', () => {
    render(
      <UsageMeter 
        callsUsed={80} 
        callsIncluded={100} 
        usagePercentage={80}
        quotaStatus="warning"
        daysRemaining={10}
      />
    );
    
    expect(screen.getByTestId('usage-meter')).toHaveClass('status-warning');
  });
});
```

#### **Hook Tests**
```typescript
describe('useBillingData', () => {
  it('fetches and returns billing data', async () => {
    const { result, waitForNextUpdate } = renderHook(() => 
      useBillingData('org-123')
    );
    
    expect(result.current.loading).toBe(true);
    
    await waitForNextUpdate();
    
    expect(result.current.loading).toBe(false);
    expect(result.current.usageData).toBeDefined();
  });
});
```

### **Integration Testing**

#### **API Integration Tests**
```typescript
describe('Billing API Integration', () => {
  it('handles quota exceeded scenario', async () => {
    // Mock API response for exceeded quota
    mockAPI.get('/api/v1/billing/receptionist/usage/org-123').reply(200, {
      success: true,
      data: {
        quota: { status: 'exceeded', usage_percentage: 105 }
      }
    });
    
    render(<BillingTab organizationId="org-123" />);
    
    await waitFor(() => {
      expect(screen.getByText(/quota exceeded/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /upgrade/i })).toBeInTheDocument();
    });
  });
});
```

### **Accessibility Testing**

#### **A11y Test Suite**
```typescript
describe('Billing Tab Accessibility', () => {
  it('meets WCAG accessibility standards', async () => {
    const { container } = render(<BillingTab organizationId="org-123" />);
    const results = await axe(container);
    expect(results).toHaveNoViolations();
  });
  
  it('supports keyboard navigation', () => {
    render(<BillingTab organizationId="org-123" />);
    
    const firstFocusable = screen.getByRole('button', { name: /refresh/i });
    firstFocusable.focus();
    
    fireEvent.keyDown(firstFocusable, { key: 'Tab' });
    
    // Verify focus moves to next element
    expect(screen.getByRole('button', { name: /upgrade/i })).toHaveFocus();
  });
});
```

---

## 🚀 **Implementation Roadmap**

### **Phase 1: Core Infrastructure (Week 1-2)**
- [ ] Set up API client and error handling
- [ ] Implement base hooks for data fetching
- [ ] Create skeleton loading components
- [ ] Set up state management with React Query
- [ ] Implement basic error boundaries

### **Phase 2: Usage Monitoring (Week 2-3)**
- [ ] Build [`UsageMeter`](./components/UsageMeter.tsx:1) component with progress visualization
- [ ] Implement real-time quota monitoring
- [ ] Create notification system for quota alerts
- [ ] Add responsive design for mobile/tablet
- [ ] Implement accessibility features

### **Phase 3: Plan Management (Week 3-4)**
- [ ] Build [`PlanInfoDisplay`](./components/PlanInfoDisplay.tsx:1) component
- [ ] Create plan upgrade modal interface
- [ ] Implement Stripe integration for payments
- [ ] Add plan comparison features
- [ ] Handle enterprise vs standard plan differences

### **Phase 4: Analytics Dashboard (Week 4-5)**
- [ ] Build [`AnalyticsDashboard`](./components/AnalyticsDashboard.tsx:1) with charts
- [ ] Implement call history table with pagination
- [ ] Create AI validation statistics display
- [ ] Add data export functionality
- [ ] Optimize chart performance and interactions

### **Phase 5: Real-time Features (Week 5-6)**
- [ ] Implement WebSocket connections for live updates
- [ ] Add automatic data refresh mechanisms
- [ ] Create push notification system
- [ ] Implement offline detection and handling
- [ ] Add manual refresh controls

### **Phase 6: Polish & Optimization (Week 6-7)**
- [ ] Performance optimization and code splitting
- [ ] Enhanced error handling and recovery
- [ ] Complete accessibility audit and fixes
- [ ] Cross-browser testing and compatibility
- [ ] Mobile app integration testing

### **Phase 7: Testing & Deployment (Week 7-8)**
- [ ] Comprehensive unit and integration testing
- [ ] User acceptance testing with real data
- [ ] Performance testing under load
- [ ] Security audit and vulnerability assessment
- [ ] Production deployment and monitoring setup

---

## 🏆 **Success Criteria**

### **Primary Goals**
- [ ] **Real-time Usage Display**: Live quota monitoring with <5 second update latency
- [ ] **Comprehensive Plan Information**: Complete plan details with upgrade workflows
- [ ] **Detailed Analytics**: Multi-dimensional call analytics with export capabilities
- [ ] **Proactive Notifications**: Smart alerts at 80%, 90%, and 100% quota usage
- [ ] **Mobile Responsive**: Full functionality on all device types
- [ ] **Accessibility Compliant**: WCAG 2.1 AA compliance verified

### **Performance Targets**
- [ ] **Page Load Time**: <2 seconds for initial data load
- [ ] **API Response Time**: <500ms for quota status checks
- [ ] **Chart Rendering**: <1 second for analytics dashboard
- [ ] **Memory Usage**: <50MB additional memory footprint
- [ ] **Network Efficiency**: <100KB total payload for dashboard updates

### **User Experience Goals**
- [ ] **Intuitive Navigation**: <30 second time to find any feature
- [ ] **Clear Status Indication**: Instant understanding of quota status
- [ ] **Actionable Insights**: One-click access to upgrade options
- [ ] **Error Recovery**: Self-healing from common failure scenarios
- [ ] **Data Accuracy**: 99.9% accuracy in displayed metrics

### **Business Objectives**
- [ ] **Increased Plan Upgrades**: 15% increase in upgrade conversion
- [ ] **Reduced Support Tickets**: 25% reduction in billing-related inquiries
- [ ] **User Engagement**: 40% increase in billing tab usage
- [ ] **Cost Transparency**: 100% visibility into usage and charges
- [ ] **Proactive Management**: 80% of users adjust usage before overage

---

## 📝 **Implementation Notes**

### **Key Integration Points**
- **Authentication**: Ensure all API calls include proper JWT tokens
- **Organization Context**: Use organization ID from user context
- **Real-time Updates**: Implement WebSocket fallback to polling
- **Error Boundaries**: Wrap components to prevent cascade failures
- **Theme Integration**: Use existing CSS variables and design tokens

### **Data Consistency**
- **Cache Invalidation**: Refresh data after billing actions
- **Optimistic Updates**: Show immediate feedback for user actions
- **Conflict Resolution**: Handle concurrent user sessions gracefully
- **Audit Trail**: Log all billing-related user interactions

### **Security Considerations**
- **Data Sanitization**: Validate all API responses
- **PII Protection**: Mask sensitive data in logs
- **CSRF Protection**: Include CSRF tokens in state-changing requests
- **Rate Limiting**: Implement client-side rate limiting for API calls

This comprehensive implementation guide provides the foundation for building a world-class AI receptionist billing interface that delivers transparency, usability, and actionable insights to users while maintaining excellent performance and accessibility standards.