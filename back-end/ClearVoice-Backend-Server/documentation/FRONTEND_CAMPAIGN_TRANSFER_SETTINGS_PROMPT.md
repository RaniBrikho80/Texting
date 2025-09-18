# Frontend Campaign Transfer Settings Implementation

## Overview
Add transfer mode settings to the campaign creation and campaign settings UI components. The backend now supports two transfer modes: `softphone` (Panel-Based) and `phone` (Direct Cell Transfer).

## Backend API Reference

### Campaign Fields
- `transfer_mode`: string - Either "softphone" or "phone"
- `transfer_number`: string | null - Required when transfer_mode is "phone", null for "softphone"

### Endpoints
- **Create Campaign**: POST `/api/v1/campaigns` - Include transfer_mode and transfer_number in body
- **Update Campaign**: PUT `/api/v1/campaigns/:campaignId` - Update transfer_mode and transfer_number

## UI Requirements

### 1. Transfer Mode Toggle Component

Create a reusable component that displays:
- A toggle/switch control with two options:
  - **"Panel-Based"** (maps to backend value: "softphone")
  - **"Direct Cell Transfer"** (maps to backend value: "phone")
- When "Direct Cell Transfer" is selected, show a phone number input field
- When "Panel-Based" is selected, hide the phone number field

### 2. Campaign Creation Form Updates

In the campaign creation form:

```jsx
// Add to form state
const [transferMode, setTransferMode] = useState('softphone');
const [transferNumber, setTransferNumber] = useState('');

// Add to the form UI (after other campaign settings)
<div className="form-section">
  <h3 className="text-lg font-semibold mb-4">Transfer Settings</h3>
  
  <div className="mb-6">
    <label className="block text-sm font-medium text-gray-700 mb-2">
      Transfer Mode
    </label>
    <div className="flex items-center space-x-4">
      <button
        type="button"
        onClick={() => setTransferMode('softphone')}
        className={`px-4 py-2 rounded-lg border-2 transition-all ${
          transferMode === 'softphone'
            ? 'border-blue-500 bg-blue-50 text-blue-700'
            : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
        }`}
      >
        <span className="font-medium">Panel-Based</span>
        <p className="text-xs mt-1 text-gray-500">Transfer to agents in the panel</p>
      </button>
      
      <button
        type="button"
        onClick={() => setTransferMode('phone')}
        className={`px-4 py-2 rounded-lg border-2 transition-all ${
          transferMode === 'phone'
            ? 'border-blue-500 bg-blue-50 text-blue-700'
            : 'border-gray-300 bg-white text-gray-700 hover:border-gray-400'
        }`}
      >
        <span className="font-medium">Direct Cell Transfer</span>
        <p className="text-xs mt-1 text-gray-500">Transfer to a specific phone number</p>
      </button>
    </div>
  </div>
  
  {transferMode === 'phone' && (
    <div className="mt-4 animate-fadeIn">
      <label htmlFor="transferNumber" className="block text-sm font-medium text-gray-700 mb-2">
        Transfer Phone Number
      </label>
      <input
        type="tel"
        id="transferNumber"
        value={transferNumber}
        onChange={(e) => setTransferNumber(e.target.value)}
        placeholder="+1 (555) 123-4567"
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        required={transferMode === 'phone'}
      />
      <p className="mt-1 text-sm text-gray-500">
        All calls will be transferred to this number
      </p>
    </div>
  )}
</div>

// Add to campaign creation payload
const campaignData = {
  // ... existing fields
  transfer_mode: transferMode,
  transfer_number: transferMode === 'phone' ? transferNumber : null
};
```

### 3. Campaign Settings Component Updates

In the campaign settings/edit component:

```jsx
// Load existing values
useEffect(() => {
  if (campaign) {
    setTransferMode(campaign.transfer_mode || 'softphone');
    setTransferNumber(campaign.transfer_number || '');
  }
}, [campaign]);

// Add the same UI as above but with live update capability
const handleTransferModeChange = async (newMode) => {
  try {
    setTransferMode(newMode);
    
    const updateData = {
      transfer_mode: newMode,
      transfer_number: newMode === 'phone' ? transferNumber : null
    };
    
    await updateCampaign(campaign.id, updateData);
    
    // Show success toast
    toast.success('Transfer settings updated');
  } catch (error) {
    // Revert on error
    setTransferMode(campaign.transfer_mode);
    toast.error('Failed to update transfer settings');
  }
};

// Add a notice for active campaigns
{campaign.status === 'active' && (
  <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-md">
    <p className="text-sm text-blue-700">
      <strong>Note:</strong> Changes to transfer settings will apply to all new transfers immediately.
    </p>
  </div>
)}
```

### 4. Visual Design Guidelines

1. **Consistency**: Use the same button/toggle style as other binary choices in the app
2. **Spacing**: Maintain consistent spacing with other form sections
3. **Animation**: Add subtle fade-in animation when phone number field appears
4. **Validation**: 
   - Phone number field should validate format
   - Show inline error if invalid
   - Disable save/update button if phone number is required but invalid
5. **Responsive**: Ensure the toggle buttons stack vertically on mobile

### 5. Phone Number Formatting

Add automatic phone number formatting:

```jsx
const formatPhoneNumber = (value) => {
  // Remove all non-digits
  const phoneNumber = value.replace(/\D/g, '');
  
  // Format as US phone number
  if (phoneNumber.length <= 3) {
    return phoneNumber;
  } else if (phoneNumber.length <= 6) {
    return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3)}`;
  } else if (phoneNumber.length <= 10) {
    return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6)}`;
  } else {
    return `+${phoneNumber.slice(0, 1)} (${phoneNumber.slice(1, 4)}) ${phoneNumber.slice(4, 7)}-${phoneNumber.slice(7, 11)}`;
  }
};
```

### 6. Error Handling

- Show clear error messages if update fails
- Validate phone number format before submission
- Handle network errors gracefully
- Provide feedback during save/update operations

### 7. Testing Checklist

- [ ] Toggle between Panel-Based and Direct Cell Transfer modes
- [ ] Phone number field appears/disappears correctly
- [ ] Phone number validation works
- [ ] Settings save correctly in campaign creation
- [ ] Settings update correctly in campaign settings
- [ ] Changes apply to active campaigns without restart
- [ ] UI looks consistent with existing design
- [ ] Mobile responsive layout works
- [ ] Accessibility: keyboard navigation and screen reader support

## Implementation Priority

1. First implement in campaign creation (required for new campaigns)
2. Then add to campaign settings (for updating existing campaigns)
3. Ensure consistent behavior between both implementations