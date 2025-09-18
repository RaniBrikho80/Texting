# Frontend Billing Tab Integration Prompt

## Overview
Convert the existing beautiful billing management component from mock data to fully functional integration with backend APIs. The current design is excellent and should be preserved while adding real data connectivity.

## Current Component Analysis
Your `BillingManagement` component has:
- ✅ Beautiful UI design with animations and gradients
- ✅ Five main tabs: Overview, Subscription, Campaigns, Account Balance, Analytics
- ✅ Mock data structures already defined
- ✅ Proper TypeScript interfaces
- ❌ Mock data instead of real API calls
- ❌ Non-functional buttons and actions

## Backend API Endpoints Available

### 1. Billing/Account Balance System
```typescript
// Account balance endpoints
GET /api/v1/billing/balance/${organizationId}
GET /api/v1/billing/transactions/${organizationId}?limit=10
GET /api/v1/billing/auto-recharge/${organizationId}
POST /api/v1/billing/auto-recharge/${organizationId}
PUT /api/v1/billing/auto-recharge/${organizationId}
POST /api/v1/billing/add-funds/${organizationId}
```

### 2. Subscription System
```typescript
// Subscription endpoints
GET /api/v1/subscriptions/${organizationId}
GET /api/v1/subscriptions/${organizationId}/usage
GET /api/v1/subscriptions/plans
POST /api/v1/subscriptions/${organizationId}/change-plan
POST /api/v1/subscriptions/${organizationId}/cancel
```

### 3. Campaign Allocation
```typescript
// Campaign allocation endpoints (if implemented)
GET /api/v1/subscriptions/${organizationId}/allocations
GET /api/v1/subscriptions/${organizationId}/usage-history
```

## Required Changes

### 1. Remove Mock Data
**Current Issue**: Component uses hardcoded mock data
```typescript
// REMOVE these mock objects:
const mockSubscription: CurrentSubscription = { ... }
const mockUsageData: UsageData = { ... }

// REMOVE this fallback logic:
const currentSubscription = subscription || mockSubscription;
const currentUsageData = usageData || mockUsageData;
```

**Solution**: Use only real API data and show loading states when data is unavailable.

### 2. Fix API Data Fetching
**Current Issue**: `fetchBillingData()` function has the right structure but may not handle all error cases properly.

**Required Updates**:
```typescript
const fetchBillingData = async () => {
  if (!organization?.id) return;

  try {
    setLoading(true);
    setError(null);
    const token = localStorage.getItem('jwt_token');

    if (!token) {
      throw new Error('No authentication token found');
    }

    const headers = {
      'Authorization': `Bearer ${token}`,
      'Accept': 'application/json',
      'Content-Type': 'application/json'
    };

    // Fetch all data based on active tab
    if (activeTab === 'overview' || activeTab === 'account') {
      // Account balance data
      const [balanceRes, transactionsRes, autoRechargeRes] = await Promise.all([
        fetch(`/api/v1/billing/balance/${organization.id}`, { headers }),
        fetch(`/api/v1/billing/transactions/${organization.id}?limit=50`, { headers }),
        fetch(`/api/v1/billing/auto-recharge/${organization.id}`, { headers })
      ]);

      // Handle responses properly
      if (balanceRes.ok) {
        const balanceData = await balanceRes.json();
        setBalance(balanceData.data || balanceData);
      } else if (balanceRes.status !== 404) {
        console.error('Failed to fetch balance:', await balanceRes.text());
      }

      if (transactionsRes.ok) {
        const transactionsData = await transactionsRes.json();
        setTransactions(transactionsData.data || transactionsData || []);
      }

      if (autoRechargeRes.ok) {
        const autoRechargeData = await autoRechargeRes.json();
        setAutoRechargeSettings(autoRechargeData.data || autoRechargeData);
      }
    }

    if (activeTab === 'overview' || activeTab === 'subscription') {
      // Subscription data
      const [subscriptionRes, usageRes, plansRes] = await Promise.all([
        fetch(`/api/v1/subscriptions/${organization.id}`, { headers }),
        fetch(`/api/v1/subscriptions/${organization.id}/usage`, { headers }),
        fetch('/api/v1/subscriptions/plans', { headers })
      ]);

      if (subscriptionRes.ok) {
        const subscriptionData = await subscriptionRes.json();
        setSubscription(subscriptionData.data || subscriptionData);
      } else if (subscriptionRes.status !== 404) {
        console.error('Failed to fetch subscription:', await subscriptionRes.text());
      }

      if (usageRes.ok) {
        const usageData = await usageRes.json();
        setUsageData(usageData.data || usageData);
      }

      if (plansRes.ok) {
        const plansData = await plansRes.json();
        setAvailablePlans(plansData.data || plansData || []);
      }
    }

  } catch (error) {
    console.error('Error fetching billing data:', error);
    setError(error.message || 'Failed to load billing information');
  } finally {
    setLoading(false);
  }
};
```

### 3. Handle Missing Data Gracefully
**Current Issue**: Component breaks when real data is null/undefined

**Solution**: Add proper null checks and fallbacks:
```typescript
// Safe data access with fallbacks
const currentSubscription = subscription;
const currentUsageData = usageData;

// In render logic, check for data existence:
{currentSubscription ? (
  <div>
    <h3>{currentSubscription.plan.name}</h3>
    {/* Rest of subscription UI */}
  </div>
) : (
  <div className="text-center py-8">
    <p className="text-gray-500">No subscription data available</p>
    <button onClick={onShowPlanChangeModal} className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg">
      Set Up Subscription
    </button>
  </div>
)}
```

### 4. Make Buttons Functional

#### Add Funds Button
```typescript
// In AddFundsModal component, ensure it calls the correct API:
const handleAddFunds = async (amount: number, paymentMethodId: string) => {
  try {
    const response = await fetch(`/api/v1/billing/add-funds/${organizationId}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount,
        payment_method_id: paymentMethodId
      })
    });

    if (response.ok) {
      onSuccess(); // Refresh billing data
      onClose();
    } else {
      throw new Error('Failed to add funds');
    }
  } catch (error) {
    console.error('Error adding funds:', error);
    // Show error to user
  }
};
```

#### Auto-Recharge Configuration
```typescript
// In AutoRechargeModal component:
const handleSaveAutoRecharge = async (settings: AutoRechargeSettings) => {
  try {
    const method = currentSettings ? 'PUT' : 'POST';
    const response = await fetch(`/api/v1/billing/auto-recharge/${organizationId}`, {
      method,
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(settings)
    });

    if (response.ok) {
      onSuccess(); // Refresh billing data
      onClose();
    } else {
      throw new Error('Failed to save auto-recharge settings');
    }
  } catch (error) {
    console.error('Error saving auto-recharge:', error);
    // Show error to user
  }
};
```

#### Download Invoice Button
```typescript
const handleDownloadInvoice = async (transactionId?: string) => {
  try {
    const url = transactionId 
      ? `/api/v1/billing/invoice/${transactionId}`
      : `/api/v1/billing/invoice/latest/${organization.id}`;
    
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`
      }
    });

    if (response.ok) {
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `invoice-${transactionId || 'latest'}.pdf`;
      link.click();
      window.URL.revokeObjectURL(downloadUrl);
    }
  } catch (error) {
    console.error('Error downloading invoice:', error);
  }
};
```

#### Usage Report Button
```typescript
const handleDownloadUsageReport = async () => {
  try {
    const response = await fetch(`/api/v1/subscriptions/${organization.id}/usage-report`, {
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`
      }
    });

    if (response.ok) {
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `usage-report-${new Date().toISOString().split('T')[0]}.pdf`;
      link.click();
      window.URL.revokeObjectURL(downloadUrl);
    }
  } catch (error) {
    console.error('Error downloading usage report:', error);
  }
};
```

### 5. Fix Data Display Issues

#### Balance Status Logic
```typescript
const getBalanceStatus = (balance: number, threshold: number = 20) => {
  if (balance <= 0) return { status: 'critical', color: 'text-red-600', bgColor: 'bg-red-50' };
  if (balance <= threshold) return { status: 'low', color: 'text-amber-600', bgColor: 'bg-amber-50' };
  return { status: 'healthy', color: 'text-emerald-600', bgColor: 'bg-emerald-50' };
};

// Use with null safety:
const balanceStatus = balance ? getBalanceStatus(
  balance.current_balance, 
  balance.low_balance_threshold || 20
) : null;
```

#### Usage Percentage Calculation
```typescript
// Safe usage calculation:
const calculateUsagePercentage = (used: number, allocated: number) => {
  if (!allocated || allocated === 0) return 0;
  return Math.min((used / allocated) * 100, 100);
};

// In component:
const leadsUsagePercentage = currentUsageData 
  ? calculateUsagePercentage(
      currentUsageData.current_period.leads_used,
      currentUsageData.current_period.leads_allocated
    )
  : 0;
```

### 6. Error Handling Improvements

```typescript
// Add specific error handling for different scenarios:
const handleApiError = (error: any, context: string) => {
  console.error(`Error in ${context}:`, error);
  
  if (error.status === 401) {
    setError('Authentication expired. Please log in again.');
    // Redirect to login
  } else if (error.status === 403) {
    setError('Access denied. You may not have permission to view billing information.');
  } else if (error.status === 404) {
    setError('Billing information not found. Please contact support.');
  } else {
    setError(`Failed to load ${context}. Please try again.`);
  }
};
```

### 7. Loading States

```typescript
// Add granular loading states:
const [loadingStates, setLoadingStates] = useState({
  balance: false,
  subscription: false,
  transactions: false,
  usage: false
});

// Update loading states for specific sections:
const fetchBalanceData = async () => {
  setLoadingStates(prev => ({ ...prev, balance: true }));
  try {
    // Fetch balance data
  } finally {
    setLoadingStates(prev => ({ ...prev, balance: false }));
  }
};
```

## Testing Checklist

### 1. Data Loading
- [ ] Component loads without errors when no data exists
- [ ] Loading states show properly during API calls
- [ ] Error messages display when API calls fail
- [ ] Data refreshes when switching between tabs

### 2. Subscription Tab
- [ ] Shows "No subscription" state when user has no subscription
- [ ] Displays subscription details correctly when data exists
- [ ] Usage bars calculate percentages correctly
- [ ] Plan features list displays properly

### 3. Account Balance Tab
- [ ] Shows current balance with correct status colors
- [ ] Auto-recharge settings display correctly
- [ ] Transaction history loads and displays properly
- [ ] Add funds and auto-recharge buttons work

### 4. Campaigns Tab
- [ ] Shows campaign allocation correctly
- [ ] Usage percentages calculate properly
- [ ] Additional costs display correctly

### 5. Analytics Tab
- [ ] Cost breakdown shows real data
- [ ] Date range filter works
- [ ] Export functionality works

## Implementation Priority

1. **High Priority**: Remove mock data and fix basic data loading
2. **High Priority**: Add proper null checks and error handling
3. **Medium Priority**: Make Add Funds and Auto-Recharge functional
4. **Medium Priority**: Implement download functionality
5. **Low Priority**: Add advanced analytics and reporting features

## Notes

- Keep the existing beautiful design and animations
- Maintain the responsive layout and color schemes
- Ensure all TypeScript interfaces match the actual API responses
- Add proper loading skeletons for better UX
- Consider adding toast notifications for user actions
- Test with both organizations that have subscriptions and those that don't