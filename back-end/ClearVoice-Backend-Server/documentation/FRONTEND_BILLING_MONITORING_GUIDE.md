# Frontend Billing Monitoring Guide

## Overview
This guide explains how to properly monitor and display billing information in the frontend, including real-time balance updates, usage tracking, and billing alerts.

## 1. Real-Time Balance Monitoring

### Initial Balance Fetch
```javascript
// Fetch current balance on component mount
const fetchBalance = async (organizationId) => {
  const response = await fetch(`/api/billing/balance/${organizationId}`, {
    headers: { 'Authorization': `Bearer ${token}` }
  });
  
  const data = await response.json();
  // data = { balance: 125.50, currency: 'USD', estimatedCallsRemaining: 737 }
  
  return data;
};
```

### Balance Display Component
```jsx
const BalanceDisplay = ({ organizationId }) => {
  const [balance, setBalance] = useState(null);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    fetchBalance(organizationId).then(data => {
      setBalance(data);
      setLoading(false);
    });
  }, [organizationId]);
  
  if (loading) return <Spinner />;
  
  const balanceClass = balance.balance <= 0 ? 'text-red-600' : 
                      balance.balance <= 5 ? 'text-orange-600' : 
                      balance.balance <= 10 ? 'text-yellow-600' : 'text-green-600';
  
  return (
    <div className="billing-balance">
      <h3>Account Balance</h3>
      <div className={`balance-amount ${balanceClass}`}>
        ${balance.balance.toFixed(2)}
      </div>
      <div className="balance-details">
        <span>Estimated {balance.estimatedCallsRemaining} minutes remaining</span>
      </div>
    </div>
  );
};
```

## 2. WebSocket Real-Time Updates

### WebSocket Connection for Live Updates
```javascript
// Connect to WebSocket for real-time balance updates
const connectBillingWebSocket = (organizationId, onBalanceUpdate) => {
  const ws = new WebSocket(`wss://your-api.com/ws/billing/${organizationId}`);
  
  ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    
    switch (data.type) {
      case 'BALANCE_UPDATE':
        onBalanceUpdate(data.payload);
        break;
      case 'LOW_BALANCE_ALERT':
        showLowBalanceNotification(data.payload);
        break;
      case 'BALANCE_EXHAUSTED':
        showBalanceExhaustedAlert(data.payload);
        break;
    }
  };
  
  return ws;
};
```

### React Hook for Real-Time Balance
```javascript
const useRealtimeBalance = (organizationId) => {
  const [balance, setBalance] = useState(null);
  const [ws, setWs] = useState(null);
  
  useEffect(() => {
    // Fetch initial balance
    fetchBalance(organizationId).then(setBalance);
    
    // Connect WebSocket
    const websocket = connectBillingWebSocket(organizationId, (update) => {
      setBalance(update);
    });
    
    setWs(websocket);
    
    return () => {
      websocket.close();
    };
  }, [organizationId]);
  
  return balance;
};
```

## 3. Usage Monitoring Dashboard

### Usage Summary Component
```jsx
const UsageSummary = ({ organizationId, dateRange }) => {
  const [usage, setUsage] = useState(null);
  
  useEffect(() => {
    fetchUsageSummary(organizationId, dateRange).then(setUsage);
  }, [organizationId, dateRange]);
  
  if (!usage) return <Spinner />;
  
  return (
    <div className="usage-summary">
      <h3>Usage Summary</h3>
      
      <div className="usage-stats">
        <div className="stat-card">
          <h4>Total Minutes</h4>
          <p>{usage.totalMinutes.toFixed(2)}</p>
        </div>
        
        <div className="stat-card">
          <h4>Total Calls</h4>
          <p>{usage.totalCalls}</p>
        </div>
        
        <div className="stat-card">
          <h4>Total Cost</h4>
          <p>${usage.totalCostDollars.toFixed(2)}</p>
        </div>
        
        <div className="stat-card">
          <h4>Avg Call Duration</h4>
          <p>{usage.avgDurationMinutes.toFixed(1)} min</p>
        </div>
      </div>
      
      <UsageByTypeChart data={usage.byUsageType} />
    </div>
  );
};
```

### Usage Chart Component
```jsx
const UsageByTypeChart = ({ data }) => {
  const chartData = Object.entries(data).map(([type, stats]) => ({
    name: type.replace(/_/g, ' ').toUpperCase(),
    minutes: stats.totalMinutes,
    cost: stats.totalCostDollars
  }));
  
  return (
    <div className="usage-chart">
      <h4>Usage by Type</h4>
      <BarChart width={600} height={300} data={chartData}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="name" />
        <YAxis />
        <Tooltip />
        <Legend />
        <Bar dataKey="minutes" fill="#8884d8" name="Minutes" />
        <Bar dataKey="cost" fill="#82ca9d" name="Cost ($)" />
      </BarChart>
    </div>
  );
};
```

## 4. Transaction History

### Transaction List Component
```jsx
const TransactionHistory = ({ organizationId }) => {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  
  useEffect(() => {
    fetchTransactions(organizationId, page).then(data => {
      setTransactions(data.transactions);
      setLoading(false);
    });
  }, [organizationId, page]);
  
  return (
    <div className="transaction-history">
      <h3>Transaction History</h3>
      
      <table className="transactions-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Type</th>
            <th>Description</th>
            <th>Amount</th>
            <th>Balance</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map(tx => (
            <TransactionRow key={tx.id} transaction={tx} />
          ))}
        </tbody>
      </table>
      
      <Pagination 
        currentPage={page} 
        onPageChange={setPage}
        totalPages={Math.ceil(transactions.total / 50)}
      />
    </div>
  );
};

const TransactionRow = ({ transaction }) => {
  const isCredit = transaction.transaction_type === 'credit';
  const amountClass = isCredit ? 'text-green-600' : 'text-red-600';
  const amountPrefix = isCredit ? '+' : '-';
  
  return (
    <tr>
      <td>{new Date(transaction.created_at).toLocaleString()}</td>
      <td>{transaction.transaction_type}</td>
      <td>{transaction.description}</td>
      <td className={amountClass}>
        {amountPrefix}${Math.abs(transaction.amount).toFixed(2)}
      </td>
      <td>${transaction.balance_after.toFixed(2)}</td>
    </tr>
  );
};
```

## 5. Balance Alerts and Notifications

### Alert System
```javascript
const BalanceAlertSystem = ({ organizationId }) => {
  const balance = useRealtimeBalance(organizationId);
  const [alertShown, setAlertShown] = useState({});
  
  useEffect(() => {
    if (!balance) return;
    
    // Check for low balance
    if (balance.balance <= 10 && balance.balance > 5 && !alertShown.low) {
      showNotification({
        type: 'warning',
        title: 'Low Balance',
        message: `Your balance is running low. Current balance: $${balance.balance.toFixed(2)}`,
        action: {
          label: 'Add Funds',
          onClick: () => navigate('/billing/add-funds')
        }
      });
      setAlertShown(prev => ({ ...prev, low: true }));
    }
    
    // Check for critical balance
    if (balance.balance <= 5 && balance.balance > 0 && !alertShown.critical) {
      showNotification({
        type: 'error',
        title: 'Critical Balance',
        message: `Your balance is critically low! Only ${balance.estimatedCallsRemaining} minutes remaining.`,
        action: {
          label: 'Add Funds Now',
          onClick: () => navigate('/billing/add-funds')
        },
        persistent: true
      });
      setAlertShown(prev => ({ ...prev, critical: true }));
    }
    
    // Check for exhausted balance
    if (balance.balance <= 0 && !alertShown.exhausted) {
      showNotification({
        type: 'error',
        title: 'Balance Exhausted',
        message: 'Your account balance has been exhausted. Calls will be blocked.',
        action: {
          label: 'Add Funds Immediately',
          onClick: () => navigate('/billing/add-funds')
        },
        persistent: true,
        priority: 'high'
      });
      setAlertShown(prev => ({ ...prev, exhausted: true }));
    }
  }, [balance, alertShown]);
  
  return null; // This is a side-effect component
};
```

## 6. Billing Analytics Dashboard

### Analytics Overview
```jsx
const BillingAnalytics = ({ organizationId }) => {
  const [analytics, setAnalytics] = useState(null);
  const [dateRange, setDateRange] = useState('last_30_days');
  
  useEffect(() => {
    fetchBillingAnalytics(organizationId, dateRange).then(setAnalytics);
  }, [organizationId, dateRange]);
  
  if (!analytics) return <Spinner />;
  
  return (
    <div className="billing-analytics">
      <div className="analytics-header">
        <h2>Billing Analytics</h2>
        <DateRangePicker value={dateRange} onChange={setDateRange} />
      </div>
      
      <div className="analytics-grid">
        <MetricCard
          title="Total Spent"
          value={`$${analytics.totalSpent.toFixed(2)}`}
          trend={analytics.spentTrend}
        />
        
        <MetricCard
          title="Average Daily Cost"
          value={`$${analytics.avgDailyCost.toFixed(2)}`}
          trend={analytics.dailyCostTrend}
        />
        
        <MetricCard
          title="Total Minutes Used"
          value={analytics.totalMinutes.toFixed(0)}
          trend={analytics.minutesTrend}
        />
        
        <MetricCard
          title="Cost per Minute"
          value={`$${analytics.avgCostPerMinute.toFixed(3)}`}
          trend={analytics.costPerMinuteTrend}
        />
      </div>
      
      <div className="charts-section">
        <SpendingTrendChart data={analytics.spendingByDay} />
        <UsageHeatmap data={analytics.usageByHour} />
        <CostBreakdownPie data={analytics.costByType} />
      </div>
    </div>
  );
};
```

## 7. API Endpoints Reference

### Billing Endpoints
```javascript
// Balance Management
GET    /api/billing/balance/:organizationId
POST   /api/billing/credit/:organizationId
GET    /api/billing/transactions/:organizationId

// Usage Tracking
GET    /api/billing/usage/:organizationId
GET    /api/billing/usage/summary/:organizationId
GET    /api/billing/usage/details/:organizationId

// Analytics
GET    /api/billing/analytics/:organizationId
GET    /api/billing/reports/:organizationId

// Monitoring
GET    /api/billing/monitoring/summary
GET    /api/billing/monitoring/alerts
```

## 8. Best Practices

### 1. Polling vs WebSocket
- Use WebSocket for real-time balance updates during active calls
- Use polling (every 30s) for dashboard views
- Always fetch fresh data on component mount

### 2. Caching Strategy
```javascript
const BillingDataCache = {
  balance: { data: null, timestamp: null, ttl: 10000 }, // 10 seconds
  transactions: { data: null, timestamp: null, ttl: 60000 }, // 1 minute
  usage: { data: null, timestamp: null, ttl: 300000 }, // 5 minutes
  
  get(key) {
    const cache = this[key];
    if (!cache.data || Date.now() - cache.timestamp > cache.ttl) {
      return null;
    }
    return cache.data;
  },
  
  set(key, data) {
    this[key].data = data;
    this[key].timestamp = Date.now();
  }
};
```

### 3. Error Handling
```javascript
const fetchWithErrorHandling = async (url, options) => {
  try {
    const response = await fetch(url, options);
    
    if (!response.ok) {
      if (response.status === 402) {
        // Payment required - balance exhausted
        showPaymentRequiredModal();
        return null;
      }
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    return await response.json();
  } catch (error) {
    console.error('Billing API error:', error);
    showErrorNotification('Failed to fetch billing data');
    return null;
  }
};
```

### 4. Performance Optimization
- Lazy load transaction history
- Virtualize long lists
- Debounce WebSocket updates
- Use React.memo for expensive components

## 9. Mobile Considerations

### Responsive Balance Display
```jsx
const MobileBalanceCard = ({ balance }) => {
  const isLowBalance = balance.balance <= 10;
  
  return (
    <div className={`mobile-balance-card ${isLowBalance ? 'low-balance' : ''}`}>
      <div className="balance-header">
        <span className="balance-label">Current Balance</span>
        {isLowBalance && <WarningIcon className="warning-icon" />}
      </div>
      
      <div className="balance-amount">
        ${balance.balance.toFixed(2)}
      </div>
      
      <div className="balance-footer">
        <span className="minutes-remaining">
          ~{balance.estimatedCallsRemaining} min
        </span>
        <button className="add-funds-btn">Add Funds</button>
      </div>
    </div>
  );
};
```

## 10. Testing Billing Components

### Mock Data for Development
```javascript
export const mockBillingData = {
  balance: {
    balance: 45.67,
    currency: 'USD',
    estimatedCallsRemaining: 268
  },
  
  transactions: [
    {
      id: '123',
      created_at: new Date().toISOString(),
      transaction_type: 'debit',
      amount: -0.85,
      description: 'Ultravox call - 5 minutes',
      balance_after: 45.67
    },
    // ... more transactions
  ],
  
  usage: {
    totalMinutes: 342.5,
    totalCalls: 127,
    totalCostDollars: 58.23,
    avgDurationMinutes: 2.7,
    byUsageType: {
      ultravox_call: { totalMinutes: 300, totalCostDollars: 51 },
      manual_dial: { totalMinutes: 42.5, totalCostDollars: 7.23 }
    }
  }
};
```

## Summary

This billing monitoring system provides:
- Real-time balance tracking
- Automatic low balance alerts
- Comprehensive usage analytics
- Transaction history
- WebSocket updates for live data
- Mobile-responsive components

Implement these components to give users full visibility into their billing and usage patterns.