# Frontend Task: Add Phone Number Selection to Receptionist Creation

## Current State
The receptionist creation modal has a "Phone & Summary" step that currently shows "No phone numbers available". We need to integrate this with the backend to fetch and display available phone numbers.

## Backend Endpoints Available

### 1. Get Available Phone Numbers
```
GET /api/v1/telephony/receptionists/phone-numbers/available?organizationId={orgId}

Response:
{
  "success": true,
  "phoneNumbers": [
    {
      "id": "uuid",
      "phone_number": "+14155551234",
      "area_code": "415",
      "friendly_name": "Main Line",
      "capabilities": {
        "voice": true,
        "sms": true
      },
      "status": "active"
    }
  ],
  "total": 5
}
```

### 2. Assign Phone (After Creation)
```
POST /api/v1/telephony/receptionists/{receptionistId}/assign-phone
Body: { "phoneNumberId": "phone-uuid" }
```

## Implementation Tasks

### 1. Update Phone Selection Component

Replace the current "No phone numbers available" placeholder with a dynamic phone selection component:

```typescript
// In the Phone & Summary step component

const [availablePhones, setAvailablePhones] = useState([]);
const [selectedPhoneId, setSelectedPhoneId] = useState(null);
const [loading, setLoading] = useState(true);

useEffect(() => {
  fetchAvailablePhones();
}, []);

const fetchAvailablePhones = async () => {
  try {
    const response = await fetch(
      `/api/v1/telephony/receptionists/phone-numbers/available?organizationId=${organizationId}`,
      {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      }
    );
    const data = await response.json();
    if (data.success) {
      setAvailablePhones(data.phoneNumbers);
    }
  } catch (error) {
    console.error('Failed to fetch phones:', error);
  } finally {
    setLoading(false);
  }
};
```

### 2. Display Phone Numbers

When phones are available, show them as selectable cards:

```jsx
{availablePhones.length > 0 ? (
  <div className="space-y-3">
    {availablePhones.map((phone) => (
      <div
        key={phone.id}
        onClick={() => setSelectedPhoneId(phone.id)}
        className={`
          p-4 rounded-lg border-2 cursor-pointer transition-all
          ${selectedPhoneId === phone.id 
            ? 'border-purple-600 bg-purple-50' 
            : 'border-gray-200 hover:border-gray-300'
          }
        `}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="font-medium">{phone.phone_number}</div>
            <div className="text-sm text-gray-500">
              {phone.friendly_name || `Area Code: ${phone.area_code}`}
            </div>
          </div>
          {selectedPhoneId === phone.id && (
            <CheckCircle className="h-5 w-5 text-purple-600" />
          )}
        </div>
      </div>
    ))}
  </div>
) : (
  // Keep existing "No phone numbers available" message
  <div className="text-center py-8">
    <Phone className="h-12 w-12 text-gray-400 mx-auto mb-3" />
    <p className="text-gray-600">No phone numbers available</p>
    <p className="text-sm text-gray-500 mt-1">
      Purchase phone numbers in the DID Management section first
    </p>
    <Link 
      href="/organization/dids" 
      className="text-purple-600 hover:text-purple-700 text-sm mt-2 inline-block"
    >
      Go to DID Management →
    </Link>
  </div>
)}
```

### 3. Update Creation Flow

Modify the receptionist creation to handle phone assignment as a two-step process:

```typescript
const handleCreateReceptionist = async () => {
  try {
    // IMPORTANT: Phone number is REQUIRED
    if (!selectedPhoneId) {
      toast.error('Please select a phone number for the receptionist');
      return;
    }

    // Step 1: Create receptionist (existing code)
    const receptionistResponse = await fetch('/api/v1/telephony/receptionists', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        organizationId,
        agentName,
        businessName,
        voiceId,
        timezone,
        businessHours,
        // ... other fields (DO NOT include phoneNumberId here)
      })
    });

    const receptionistData = await receptionistResponse.json();
    
    if (!receptionistData.success) {
      throw new Error(receptionistData.error);
    }

    // Step 2: Assign phone (REQUIRED)
    const phoneResponse = await fetch(
      `/api/v1/telephony/receptionists/${receptionistData.agent.id}/assign-phone`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          phoneNumberId: selectedPhoneId
        })
      }
    );

    const phoneData = await phoneResponse.json();
    
    if (!phoneData.success) {
      // Phone assignment failed - this is critical
      throw new Error('Failed to assign phone number to receptionist');
    }

    toast.success('Receptionist created successfully!');
    onClose();
    refreshReceptionists();
    
  } catch (error) {
    toast.error(error.message || 'Failed to create receptionist');
  }
};
```

### 4. Add Summary Display

In the summary section, show the selected phone number:

```jsx
<div className="mt-6 p-4 bg-gray-50 rounded-lg">
  <h3 className="font-medium mb-3">Configuration Summary</h3>
  <dl className="space-y-2 text-sm">
    <div className="flex justify-between">
      <dt className="text-gray-600">Name:</dt>
      <dd className="font-medium">{agentName}</dd>
    </div>
    <div className="flex justify-between">
      <dt className="text-gray-600">Business:</dt>
      <dd className="font-medium">{businessName}</dd>
    </div>
    <div className="flex justify-between">
      <dt className="text-gray-600">Voice:</dt>
      <dd className="font-medium">{selectedVoice?.name || 'Not selected'}</dd>
    </div>
    <div className="flex justify-between">
      <dt className="text-gray-600">Phone Number:</dt>
      <dd className={`font-medium ${!selectedPhoneId ? 'text-red-600' : ''}`}>
        {selectedPhoneId
          ? availablePhones.find(p => p.id === selectedPhoneId)?.phone_number
          : 'Required - Please select'}
      </dd>
    </div>
  </dl>
</div>
```

### 5. Update Create Button State

The "Create Receptionist" button should be DISABLED without a phone number (phone is REQUIRED):

```jsx
<button
  onClick={handleCreateReceptionist}
  disabled={!agentName || !businessName || !voiceId || !selectedPhoneId || loading}
  className={`
    px-6 py-3 rounded-lg font-medium
    ${(!agentName || !businessName || !voiceId || !selectedPhoneId || loading)
      ? 'bg-gray-300 cursor-not-allowed'
      : 'bg-green-500 hover:bg-green-600 text-white'
    }
  `}
>
  {loading ? 'Creating...' : 'Create Receptionist'}
</button>

// Add validation message if phone not selected
{!selectedPhoneId && availablePhones.length > 0 && (
  <p className="text-sm text-red-600 mt-2">
    * Phone number selection is required
  </p>
)}
```

### 6. Handle Edge Cases

- **No organization selected**: Show error message
- **API failure**: Show toast error with retry option
- **Phone already assigned**: This is handled by backend (returns available phones only)
- **Loading state**: Show skeleton loader while fetching phones

## Testing Checklist

1. ✅ Phone numbers load when step is reached
2. ✅ Can select a phone number
3. ✅ Cannot proceed without selecting a phone
4. ✅ Create button is disabled without phone selection
5. ✅ "No phones available" message shows with link to DID management
6. ✅ Selected phone shows in summary
7. ✅ Error handling for API failures
8. ✅ Loading states display correctly
9. ✅ Validation message appears if trying to proceed without phone

## Notes

- Phone selection is REQUIRED - users CANNOT create a receptionist without a phone
- The backend handles filtering to show only available (unassigned) phone numbers
- Phone assignment is a separate API call after receptionist creation
- If phone assignment fails, the entire creation should fail (transaction-like behavior)
- All API endpoints use `/api/v1/` prefix for proper versioning

## Visual Requirements

- Selected phone should have purple border and checkmark
- Unselected phones should have gray border
- Hover state should lighten the border
- Phone icon should be visible next to each number
- Friendly name should be shown if available