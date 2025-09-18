# Frontend Fix: Draft Campaign Lead Count Display

## Issue
The frontend shows "No leads uploaded yet" even after successful lead uploads because the API response format has been updated.

## Backend Fix Completed
The draft campaigns API endpoint (`GET /api/v1/campaigns/draft/current`) now returns accurate lead counts from the database.

## Updated API Response Format
```json
{
  "success": true,
  "draftCampaigns": [
    {
      "id": "campaign-uuid",
      "name": "Campaign Name", 
      "status": "draft",
      "leadCount": 150,
      "hasLeads": true,
      // ... other campaign fields
    }
  ]
}
```

## Frontend Changes Needed

### 1. Update API Integration
Ensure your draft campaigns fetch uses the correct endpoint:
```javascript
// Correct endpoint
const response = await fetch('/api/v1/campaigns/draft/current', {
  headers: {
    'Authorization': `Bearer ${token}`,
    'X-Organization-ID': organizationId
  }
});
```

### 2. Update Lead Count Display Logic
Replace any hardcoded "No leads uploaded yet" with dynamic lead count:

```javascript
// Instead of showing "No leads uploaded yet"
const leadDisplayText = campaign.hasLeads 
  ? `${campaign.leadCount} leads uploaded`
  : "No leads uploaded yet";

// Or for progress indicators
const isReadyToLaunch = campaign.hasLeads && campaign.leadCount > 0;
```

### 3. Update Component State
Make sure your component properly handles the `leadCount` and `hasLeads` properties:

```javascript
// Example component update
const DraftCampaignComponent = ({ campaign }) => {
  return (
    <div>
      <h3>{campaign.name}</h3>
      <p>Status: {campaign.status}</p>
      <p>
        {campaign.hasLeads 
          ? `${campaign.leadCount} leads ready for launch`
          : "Upload leads to get started"
        }
      </p>
      <button disabled={!campaign.hasLeads}>
        Launch Campaign
      </button>
    </div>
  );
};
```

## Test Steps
1. Upload leads to a draft campaign
2. Refresh the dashboard
3. Verify lead count displays correctly
4. Verify launch button becomes enabled when leads exist

The backend now properly counts leads from the database, so the frontend should display accurate lead counts immediately after upload.