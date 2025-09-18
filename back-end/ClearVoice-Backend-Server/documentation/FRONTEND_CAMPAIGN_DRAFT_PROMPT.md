# Frontend Campaign Draft Management Implementation

## Overview
Implement a new campaign draft management system that allows users to upload leads to campaigns in draft status before launching them. This improves the user experience by allowing lead preparation before campaign activation.

## Backend Changes Completed

### 1. Lead Upload Restrictions Updated
- **File**: `leads.js` and `campaign-routes.js`
- **Change**: Lead uploads now only allowed for campaigns in `draft` status
- **Previous**: Allowed uploads for both `draft` and `active` campaigns
- **Current**: Only `draft` campaigns can have leads uploaded
- **Error Message**: "Lead uploads are only allowed for campaigns in draft status. Once launched, leads cannot be modified."

### 2. New API Endpoint Added
- **Endpoint**: `GET /api/v1/campaigns/draft/current`
- **Purpose**: Get all draft campaigns for an organization with lead counts
- **Response Format**:
```json
{
  "success": true,
  "draftCampaigns": [
    {
      "id": "campaign-uuid",
      "name": "Campaign Name",
      "description": "Campaign description",
      "status": "draft",
      "created_at": "2025-06-25T...",
      "leadCount": 150,
      // ... other campaign fields
    }
  ]
}
```

### 3. Campaign Creation Logic Updated
- **File**: `campaign-routes.js`
- **Change**: Only counts `active` campaigns toward the 1-campaign limit
- **Behavior**: Users can create new campaigns when all existing campaigns are `completed`

## Frontend Implementation Requirements

### 1. Dashboard State Logic Update

**Current Behavior**: 
- Shows "No Active Campaign" when no active campaigns exist
- Shows "Create New Campaign" button

**New Behavior**:
- **If draft campaign exists**: Show draft campaign management component instead of "No Active Campaign"
- **If no draft and no active**: Show "Create New Campaign" button
- **If active campaign exists**: Show active campaign dashboard (current behavior)

### 2. Draft Campaign Component Design

Create a new component that replaces the "No Active Campaign" section when a draft campaign exists.

**Component Structure**:
```jsx
<DraftCampaignManager>
  <CampaignHeader>
    <CampaignIcon status="draft" />
    <CampaignInfo>
      <CampaignName>{draftCampaign.name}</CampaignName>
      <CampaignStatus>Draft</CampaignStatus>
    </CampaignInfo>
    <ActionButtons>
      <SettingsButton />
      <LaunchButton primary />
    </ActionButtons>
  </CampaignHeader>
  
  <LeadManagementSection>
    <LeadStats>
      <LeadCount>{draftCampaign.leadCount} leads uploaded</LeadCount>
      <UploadStatus>Ready to launch</UploadStatus>
    </LeadStats>
    <LeadActions>
      <UploadLeadsButton />
      <ManageLeadsButton />
    </LeadActions>
  </LeadManagementSection>
  
  <CampaignProgress>
    <ProgressBar value={draftCampaign.leadCount > 0 ? 50 : 0} />
    <ProgressText>
      {draftCampaign.leadCount > 0 
        ? "Ready to launch campaign" 
        : "Upload leads to continue"}
    </ProgressText>
  </CampaignProgress>
</DraftCampaignManager>
```

### 3. Lead Management Integration

**For Draft Campaigns**:
- ✅ **Upload Leads**: Full upload functionality (existing component)
- ✅ **Manage Leads**: View, search, and manage uploaded leads
- ✅ **Edit Campaign Settings**: Allow editing campaign configuration
- 🚀 **Launch Campaign**: Convert draft to active status

**For Active Campaigns**:
- ❌ **Upload Leads**: Disabled/hidden
- ✅ **View Leads**: Read-only lead viewing
- ❌ **Edit Leads**: No lead editing allowed
- ✅ **Campaign Controls**: Pause, stop, analytics (existing functionality)

### 4. API Integration

**Fetch Draft Campaign**:
```javascript
const fetchDraftCampaign = async () => {
  try {
    const response = await fetch('/api/v1/campaigns/draft/current', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId
      }
    });
    const data = await response.json();
    return data.draftCampaigns[0]; // Get first draft campaign
  } catch (error) {
    console.error('Error fetching draft campaign:', error);
    return null;
  }
};
```

**Launch Campaign**:
```javascript
const launchCampaign = async (campaignId) => {
  try {
    const response = await fetch(`/api/v1/campaigns/${campaignId}/launch`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organizationId,
        'Content-Type': 'application/json'
      }
    });
    return await response.json();
  } catch (error) {
    console.error('Error launching campaign:', error);
    throw error;
  }
};
```

### 5. UI/UX Specifications

**Visual Design**:
- Use the same design language as the existing lead management modal
- Draft campaigns should have a distinct visual indicator (draft badge, different color scheme)
- Maintain consistency with existing active campaign layout

**User Flow**:
1. **Create Campaign** → Campaign created in `draft` status
2. **Upload Leads** → Use existing lead upload component
3. **Review & Configure** → Edit campaign settings if needed
4. **Launch Campaign** → Convert to `active` status
5. **Manage Active Campaign** → Switch to read-only lead view

**Button States**:
- **Upload Leads**: Primary action when no leads exist
- **Launch Campaign**: Primary action when leads exist
- **Manage Leads**: Secondary action for viewing/organizing leads

### 6. State Management

**Dashboard State Logic**:
```javascript
const getDashboardState = (campaigns) => {
  const activeCampaign = campaigns.find(c => c.status === 'active');
  const draftCampaign = campaigns.find(c => c.status === 'draft');
  
  if (activeCampaign) {
    return { type: 'ACTIVE_CAMPAIGN', campaign: activeCampaign };
  } else if (draftCampaign) {
    return { type: 'DRAFT_CAMPAIGN', campaign: draftCampaign };
  } else {
    return { type: 'NO_CAMPAIGN' };
  }
};
```

### 7. Error Handling

**Lead Upload Errors**:
- Handle "draft only" validation errors gracefully
- Show clear messaging when trying to upload to non-draft campaigns
- Provide guidance on next steps

**Campaign State Errors**:
- Handle cases where campaign status changes during user interaction
- Refresh campaign data after launch
- Show loading states during transitions

### 8. Accessibility & Performance

**Accessibility**:
- Ensure all buttons have proper ARIA labels
- Maintain keyboard navigation support
- Use semantic HTML structure

**Performance**:
- Cache draft campaign data appropriately
- Optimize lead count fetching
- Use loading states for better UX

## Implementation Priority

1. **High Priority**: Draft campaign detection and component rendering
2. **High Priority**: Lead upload restriction enforcement in UI
3. **Medium Priority**: Draft campaign management interface
4. **Medium Priority**: Campaign launch functionality
5. **Low Priority**: Enhanced visual indicators and animations

## Testing Scenarios

1. **Create draft campaign** → Verify draft component appears
2. **Upload leads to draft** → Verify upload works and count updates
3. **Launch campaign** → Verify transition to active state
4. **Try uploading to active** → Verify upload is blocked
5. **Complete campaign** → Verify can create new campaign

This implementation will significantly improve the user experience by allowing proper lead preparation before campaign launch while maintaining data integrity through appropriate access controls.