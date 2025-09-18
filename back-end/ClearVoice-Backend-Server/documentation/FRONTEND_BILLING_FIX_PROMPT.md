# Frontend Campaign-Based Billing Usage Implementation

## Problem
The frontend is trying to fetch billing periods from `/billing-periods` endpoint (which doesn't exist) instead of sending time period parameters directly to the usage endpoint. We need to remove billing period fetching and just send date parameters to filter usage data.

## Solution
Remove all billing period fetching logic and send time scope parameters directly to the existing usage endpoints.

## Key Changes Needed

### 1. Remove Billing Period Fetching
**DO NOT** try to fetch billing periods from any endpoint. The time scope should be handled entirely on the frontend and sent as parameters.

### 2. Update Time Scope Selector
Create a simple time scope selector that doesn't fetch any data:

```javascript
const TimeScopeSelector = ({ selectedScope, onScopeChange }) => {
  return (
    <div className="time-scope-selector">
      <label>Time Period:</label>
      <select 
        value={selectedScope} 
        onChange={(e) => onScopeChange(e.target.value)}
      >
        <option value="all_time">All Time</option>
        <option value="current_period">Current Period</option>
        <option value="last_30_days">Last 30 Days</option>
        <option value="last_90_days">Last 90 Days</option>
      </select>
    </div>
  );
};
```

### 3. Update Usage Data Fetching
Send date parameters directly to the existing usage endpoint:

```javascript
const fetchUsageDataByCampaign = async (orgId, campaignId = null, timeScope = 'all_time') => {
  try {
    const params = new URLSearchParams();
    
    if (campaignId) {
      params.append('campaign_id', campaignId);
    }
    
    // Calculate date parameters based on time scope
    const now = new Date();
    
    switch (timeScope) {
      case 'current_period':
        // For current period, let the backend handle it (don't add date params)
        break;
      case 'last_30_days':
        const thirtyDaysAgo = new Date(now);
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
        params.append('start_date', thirtyDaysAgo.toISOString().split('T')[0]);
        params.append('end_date', now.toISOString().split('T')[0]);
        break;
      case 'last_90_days':
        const ninetyDaysAgo = new Date(now);
        ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
        params.append('start_date', ninetyDaysAgo.toISOString().split('T')[0]);
        params.append('end_date', now.toISOString().split('T')[0]);
        break;
      case 'all_time':
      default:
        // For all time, don't add any date filters
        break;
    }
    
    const queryString = params.toString();
    const url = `/api/v1/billing/organizations/${orgId}/usage-summary${queryString ? `?${queryString}` : ''}`;
    
    console.log('Fetching usage data from:', url); // Debug log
    
    const response = await fetch(url, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });
    
    if (!response.ok) {
      throw new Error(`Failed to fetch usage data: ${response.statusText}`);
    }
    
    const data = await response.json();
    return data;
  } catch (error) {
    console.error('Failed to fetch campaign usage data:', error);
    throw error;
  }
};
```

### 4. Campaign Selector (No Changes to API Calls)
Keep the campaign selector as is, but ensure it doesn't try to fetch billing periods:

```javascript
const CampaignSelector = ({ selectedCampaignId, onCampaignChange, orgId, onCampaignNameChange }) => {
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCampaigns();
  }, [orgId]);

  const fetchCampaigns = async () => {
    try {
      const response = await fetch(`/api/v1/campaigns`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': orgId,
          'Content-Type': 'application/json'
        }
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch campaigns: ${response.statusText}`);
      }
      
      const data = await response.json();
      const campaignList = data.campaigns || [];
      
      setCampaigns(campaignList);
      
      // Auto-select most recent campaign by default
      if (campaignList.length > 0 && !selectedCampaignId) {
        const mostRecent = campaignList[0];
        onCampaignChange(mostRecent.id);
        onCampaignNameChange(mostRecent.name);
      }
    } catch (error) {
      console.error('Failed to fetch campaigns:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleCampaignChange = (campaignId) => {
    const selectedCampaign = campaigns.find(c => c.id === campaignId);
    onCampaignChange(campaignId);
    onCampaignNameChange(selectedCampaign ? selectedCampaign.name : '');
  };

  const formatCampaignLabel = (campaign) => {
    const createdDate = new Date(campaign.created_at).toLocaleDateString();
    return `${campaign.name} (${createdDate})`;
  };

  return (
    <div className="campaign-selector">
      <label>Campaign:</label>
      <select 
        value={selectedCampaignId || ''} 
        onChange={(e) => handleCampaignChange(e.target.value)}
        disabled={loading}
      >
        <option value="">All Campaigns</option>
        {campaigns.map(campaign => (
          <option key={campaign.id} value={campaign.id}>
            {formatCampaignLabel(campaign)}
          </option>
        ))}
      </select>
      {loading && <span>Loading campaigns...</span>}
    </div>
  );
};
```

### 5. Main Component (Remove Any Billing Period Logic)
Ensure the main component doesn't try to fetch billing periods:

```javascript
const BillingPage = ({ orgId }) => {
  const [selectedCampaignId, setSelectedCampaignId] = useState(null);
  const [selectedCampaignName, setSelectedCampaignName] = useState('');
  const [timeScope, setTimeScope] = useState('all_time'); // Default to all time
  const [usageData, setUsageData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Fetch usage data when campaign or time scope changes
  useEffect(() => {
    if (orgId) {
      loadUsageData();
    }
  }, [orgId, selectedCampaignId, timeScope]);

  const loadUsageData = async () => {
    setLoading(true);
    setError(null);
    
    try {
      const data = await fetchUsageDataByCampaign(orgId, selectedCampaignId, timeScope);
      setUsageData(data.summary);
    } catch (error) {
      console.error('Failed to load usage data:', error);
      setError('Failed to load usage data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCampaignChange = (campaignId) => {
    setSelectedCampaignId(campaignId || null);
  };

  const handleCampaignNameChange = (campaignName) => {
    setSelectedCampaignName(campaignName);
  };

  const handleTimeScopeChange = (scope) => {
    setTimeScope(scope);
  };

  const getUsageHeaderText = () => {
    const scopeText = {
      'all_time': 'All Time',
      'current_period': 'Current Period',
      'last_30_days': 'Last 30 Days',
      'last_90_days': 'Last 90 Days'
    };
    
    if (selectedCampaignId) {
      return `${selectedCampaignName} • ${scopeText[timeScope]}`;
    }
    return `All Campaigns • ${scopeText[timeScope]}`;
  };

  return (
    <div className="billing-page">
      <h2>Billing & Payments</h2>
      
      {/* Selectors Row */}
      <div className="billing-controls" style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
        <CampaignSelector 
          selectedCampaignId={selectedCampaignId}
          onCampaignChange={handleCampaignChange}
          onCampaignNameChange={handleCampaignNameChange}
          orgId={orgId}
        />
        
        <TimeScopeSelector 
          selectedScope={timeScope}
          onScopeChange={handleTimeScopeChange}
        />
      </div>

      {/* Usage Display */}
      <div className="usage-summary">
        <h3>{getUsageHeaderText()}</h3>
        <p className="usage-subtitle">{usageData?.totalCalls || 0} calls ({(usageData?.totalMinutes || 0).toFixed(0)} minutes)</p>
        
        {error && (
          <div className="error-message" style={{ color: 'red', margin: '10px 0' }}>
            {error}
          </div>
        )}
        
        {loading ? (
          <div>Loading usage data...</div>
        ) : usageData ? (
          <div className="usage-details">
            <div className="usage-stats">
              <div className="stat-item">
                <label>Total Calls:</label>
                <span>{usageData.totalCalls || 0}</span>
              </div>
              <div className="stat-item">
                <label>Total Cost:</label>
                <span>${(usageData.totalCostDollars || 0).toFixed(2)}</span>
              </div>
              <div className="stat-item">
                <label>Total Minutes:</label>
                <span>{(usageData.totalMinutes || 0).toFixed(2)}</span>
              </div>
            </div>
            
            {/* Call Type Breakdown */}
            {usageData.callTypes && (
              <div className="call-types">
                <h4>Call Breakdown:</h4>
                <div className="call-type-item">
                  <span>Connected Calls: {usageData.callTypes.connectedCalls?.count || 0}</span>
                  <span>${((usageData.callTypes.connectedCalls?.costCents || 0) / 100).toFixed(2)}</span>
                </div>
                <div className="call-type-item">
                  <span>Voicemail Calls: {usageData.callTypes.voicemailCalls?.count || 0}</span>
                  <span>${((usageData.callTypes.voicemailCalls?.costCents || 0) / 100).toFixed(2)}</span>
                </div>
                <div className="call-type-item">
                  <span>Other Calls: {usageData.callTypes.otherCalls?.count || 0}</span>
                  <span>${((usageData.callTypes.otherCalls?.costCents || 0) / 100).toFixed(2)}</span>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div>No usage data available for selected campaign and time period</div>
        )}
      </div>
    </div>
  );
};
```

## Critical Points

### ❌ DO NOT DO THIS:
- Do NOT try to fetch from `/api/v1/billing/organizations/{orgId}/billing-periods`
- Do NOT fetch billing periods from any endpoint
- Do NOT try to get period data from the backend

### ✅ DO THIS INSTEAD:
- Calculate date ranges on the frontend based on time scope selection
- Send `start_date` and `end_date` parameters directly to the usage endpoint
- Use existing `/api/v1/billing/organizations/{orgId}/usage-summary` endpoint
- Let the backend handle "current period" logic when no dates are provided

## Expected API Calls

### For All Time (default):
```
GET /api/v1/billing/organizations/{orgId}/usage-summary?campaign_id={campaignId}
```

### For Last 30 Days:
```
GET /api/v1/billing/organizations/{orgId}/usage-summary?campaign_id={campaignId}&start_date=2025-05-25&end_date=2025-06-24
```

### For Current Period:
```
GET /api/v1/billing/organizations/{orgId}/usage-summary?campaign_id={campaignId}
```

The key fix is to stop trying to fetch billing periods and instead calculate date ranges on the frontend and send them as query parameters to the existing usage endpoint.