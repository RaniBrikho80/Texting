# Frontend Phone Selection Implementation Guide

## Overview
This guide provides complete implementation details for adding phone number selection and management to the receptionist creation and editing flows in the frontend.

## New API Endpoints

### 1. Get Available Phone Numbers
```typescript
GET /api/telephony/receptionists/phone-numbers/available?organizationId={orgId}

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

### 2. Assign Phone Number to Receptionist
```typescript
POST /api/telephony/receptionists/{receptionistId}/assign-phone

Body:
{
  "phoneNumberId": "phone-uuid"
}

Response:
{
  "success": true,
  "receptionist": {
    "id": "receptionist-uuid",
    "phone_number_id": "phone-uuid",
    // ... other receptionist data
  }
}
```

### 3. Unassign Phone Number from Receptionist
```typescript
DELETE /api/telephony/receptionists/{receptionistId}/unassign-phone

Response:
{
  "success": true,
  "message": "Phone number unassigned successfully"
}
```

## Frontend Implementation

### Step 1: Update Receptionist Creation Form

Add a phone number selection step to the receptionist creation modal:

```typescript
// components/ReceptionistModal.tsx
import React, { useState, useEffect } from 'react';
import { Phone, AlertCircle, CheckCircle } from 'lucide-react';

interface PhoneNumber {
  id: string;
  phone_number: string;
  area_code: string;
  friendly_name: string;
  capabilities: {
    voice: boolean;
    sms: boolean;
  };
  status: string;
}

const PhoneSelectionStep: React.FC<{
  organizationId: string;
  selectedPhoneId: string | null;
  onPhoneSelect: (phoneId: string) => void;
}> = ({ organizationId, selectedPhoneId, onPhoneSelect }) => {
  const [availablePhones, setAvailablePhones] = useState<PhoneNumber[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchAvailablePhones();
  }, [organizationId]);

  const fetchAvailablePhones = async () => {
    try {
      setLoading(true);
      const response = await fetch(
        `/api/telephony/receptionists/phone-numbers/available?organizationId=${organizationId}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          }
        }
      );
      
      const data = await response.json();
      
      if (data.success) {
        setAvailablePhones(data.phoneNumbers);
      } else {
        setError(data.error || 'Failed to fetch phone numbers');
      }
    } catch (err) {
      setError('Error loading phone numbers');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
        <div className="flex items-start">
          <AlertCircle className="h-5 w-5 text-red-400 mr-2 mt-0.5" />
          <div>
            <h4 className="text-sm font-medium text-red-800">Error</h4>
            <p className="text-sm text-red-700 mt-1">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (availablePhones.length === 0) {
    return (
      <div className="p-6 bg-yellow-50 border border-yellow-200 rounded-lg">
        <div className="flex items-start">
          <AlertCircle className="h-5 w-5 text-yellow-400 mr-2 mt-0.5" />
          <div>
            <h4 className="text-sm font-medium text-yellow-800">No Phone Numbers Available</h4>
            <p className="text-sm text-yellow-700 mt-1">
              Please purchase phone numbers from the DIDs section before creating a receptionist.
            </p>
            <a 
              href="/organization/dids" 
              className="inline-flex items-center mt-3 text-sm font-medium text-yellow-800 hover:text-yellow-900"
            >
              Go to DIDs Management →
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-lg font-medium text-gray-900 mb-2">Select Phone Number</h3>
        <p className="text-sm text-gray-600">
          Choose a phone number for this receptionist to handle incoming calls.
        </p>
      </div>

      <div className="grid gap-3">
        {availablePhones.map((phone) => (
          <div
            key={phone.id}
            onClick={() => onPhoneSelect(phone.id)}
            className={`
              relative rounded-lg border-2 p-4 cursor-pointer transition-all
              ${selectedPhoneId === phone.id
                ? 'border-indigo-600 bg-indigo-50'
                : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
              }
            `}
          >
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center">
                  <Phone className="h-5 w-5 text-gray-400 mr-2" />
                  <span className="font-medium text-gray-900">
                    {phone.phone_number}
                  </span>
                  {phone.friendly_name && (
                    <span className="ml-2 text-sm text-gray-500">
                      ({phone.friendly_name})
                    </span>
                  )}
                </div>
                
                <div className="mt-2 flex items-center space-x-4 text-sm text-gray-500">
                  <span>Area Code: {phone.area_code}</span>
                  {phone.capabilities.voice && (
                    <span className="flex items-center">
                      <CheckCircle className="h-3 w-3 text-green-500 mr-1" />
                      Voice
                    </span>
                  )}
                  {phone.capabilities.sms && (
                    <span className="flex items-center">
                      <CheckCircle className="h-3 w-3 text-green-500 mr-1" />
                      SMS
                    </span>
                  )}
                </div>
              </div>
              
              {selectedPhoneId === phone.id && (
                <div className="ml-4">
                  <CheckCircle className="h-6 w-6 text-indigo-600" />
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {selectedPhoneId && (
        <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
          <div className="flex items-center">
            <CheckCircle className="h-4 w-4 text-green-600 mr-2" />
            <span className="text-sm text-green-800">
              Phone number selected. This number will be dedicated to this receptionist.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default PhoneSelectionStep;
```

### Step 2: Update Creation Flow

Integrate phone selection into the main receptionist creation flow:

```typescript
// components/ReceptionistCreationWizard.tsx
const ReceptionistCreationWizard: React.FC = () => {
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState({
    agentName: '',
    businessName: '',
    voiceId: '',
    phoneNumberId: '', // Add phone number field
    timezone: 'America/New_York',
    // ... other fields
  });

  const steps = [
    { id: 1, name: 'Basic Info', description: 'Name and business details' },
    { id: 2, name: 'Voice Selection', description: 'Choose AI voice' },
    { id: 3, name: 'Phone Number', description: 'Assign phone number' }, // New step
    { id: 4, name: 'Business Hours', description: 'Set availability' },
    { id: 5, name: 'Prompt', description: 'Customize behavior' },
    { id: 6, name: 'Review', description: 'Confirm settings' }
  ];

  const handleCreateReceptionist = async () => {
    try {
      // First create the receptionist
      const receptionistResponse = await fetch('/api/telephony/receptionists', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          organizationId: currentOrganization.id,
          agentName: formData.agentName,
          businessName: formData.businessName,
          voiceId: formData.voiceId,
          timezone: formData.timezone,
          // ... other fields (don't include phoneNumberId here)
        })
      });

      const receptionistData = await receptionistResponse.json();

      if (!receptionistData.success) {
        throw new Error(receptionistData.error || 'Failed to create receptionist');
      }

      // Then assign the phone number if selected
      if (formData.phoneNumberId) {
        const phoneResponse = await fetch(
          `/api/telephony/receptionists/${receptionistData.agent.id}/assign-phone`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({
              phoneNumberId: formData.phoneNumberId
            })
          }
        );

        const phoneData = await phoneResponse.json();
        
        if (!phoneData.success) {
          console.error('Failed to assign phone number:', phoneData.error);
          // Optionally show a warning but don't fail the entire creation
          toast.warning('Receptionist created but phone assignment failed');
        }
      }

      toast.success('Receptionist created successfully!');
      onClose();
      refreshReceptionists();
    } catch (error) {
      console.error('Error creating receptionist:', error);
      toast.error(error.message || 'Failed to create receptionist');
    }
  };

  // Render step content
  const renderStepContent = () => {
    switch (currentStep) {
      case 3: // Phone number selection step
        return (
          <PhoneSelectionStep
            organizationId={currentOrganization.id}
            selectedPhoneId={formData.phoneNumberId}
            onPhoneSelect={(phoneId) => 
              setFormData(prev => ({ ...prev, phoneNumberId: phoneId }))
            }
          />
        );
      // ... other cases
    }
  };

  return (
    <div className="receptionist-wizard">
      {/* Wizard UI */}
    </div>
  );
};
```

### Step 3: Update Receptionist List Display

Show assigned phone numbers in the receptionist list:

```typescript
// components/ReceptionistList.tsx
interface ReceptionistWithPhone {
  id: string;
  receptionist_name: string;
  business_name: string;
  phone_number?: string;
  phone_friendly_name?: string;
  // ... other fields
}

const ReceptionistCard: React.FC<{ receptionist: ReceptionistWithPhone }> = ({ 
  receptionist 
}) => {
  return (
    <div className="bg-white rounded-lg shadow p-6">
      <div className="flex justify-between items-start">
        <div>
          <h3 className="text-lg font-medium text-gray-900">
            {receptionist.receptionist_name}
          </h3>
          <p className="text-sm text-gray-500">{receptionist.business_name}</p>
          
          {receptionist.phone_number && (
            <div className="mt-2 flex items-center text-sm text-gray-600">
              <Phone className="h-4 w-4 mr-1" />
              <span>{receptionist.phone_number}</span>
              {receptionist.phone_friendly_name && (
                <span className="ml-2 text-gray-400">
                  ({receptionist.phone_friendly_name})
                </span>
              )}
            </div>
          )}
          
          {!receptionist.phone_number && (
            <div className="mt-2 flex items-center text-sm text-yellow-600">
              <AlertCircle className="h-4 w-4 mr-1" />
              <span>No phone number assigned</span>
            </div>
          )}
        </div>
        
        <div className="flex space-x-2">
          <button className="text-indigo-600 hover:text-indigo-900">
            Edit
          </button>
          <button className="text-red-600 hover:text-red-900">
            Delete
          </button>
        </div>
      </div>
    </div>
  );
};
```

### Step 4: Add Phone Management to Edit Modal

Allow users to change or remove phone assignments:

```typescript
// components/EditReceptionistModal.tsx
const EditReceptionistModal: React.FC<{
  receptionist: ReceptionistWithPhone;
  onClose: () => void;
  onUpdate: () => void;
}> = ({ receptionist, onClose, onUpdate }) => {
  const [phoneNumberId, setPhoneNumberId] = useState(receptionist.phone_number_id || '');
  const [isChangingPhone, setIsChangingPhone] = useState(false);

  const handlePhoneChange = async () => {
    try {
      // If there's an existing phone, unassign it first
      if (receptionist.phone_number_id && phoneNumberId !== receptionist.phone_number_id) {
        await fetch(
          `/api/telephony/receptionists/${receptionist.id}/unassign-phone`,
          {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('token')}`
            }
          }
        );
      }

      // Assign new phone if selected
      if (phoneNumberId && phoneNumberId !== receptionist.phone_number_id) {
        const response = await fetch(
          `/api/telephony/receptionists/${receptionist.id}/assign-phone`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('token')}`
            },
            body: JSON.stringify({ phoneNumberId })
          }
        );

        const data = await response.json();
        if (!data.success) {
          throw new Error(data.error);
        }
      }

      toast.success('Phone number updated successfully');
      onUpdate();
      setIsChangingPhone(false);
    } catch (error) {
      toast.error('Failed to update phone number');
      console.error(error);
    }
  };

  return (
    <Modal isOpen onClose={onClose}>
      <div className="p-6">
        <h2 className="text-xl font-semibold mb-4">Edit Receptionist</h2>
        
        {/* Other edit fields */}
        
        <div className="mt-6">
          <h3 className="text-lg font-medium mb-2">Phone Number Assignment</h3>
          
          {!isChangingPhone && receptionist.phone_number && (
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center">
                <Phone className="h-5 w-5 text-gray-400 mr-2" />
                <span>{receptionist.phone_number}</span>
              </div>
              <button
                onClick={() => setIsChangingPhone(true)}
                className="text-sm text-indigo-600 hover:text-indigo-900"
              >
                Change
              </button>
            </div>
          )}
          
          {(!receptionist.phone_number || isChangingPhone) && (
            <div>
              <PhoneSelectionStep
                organizationId={receptionist.organization_id}
                selectedPhoneId={phoneNumberId}
                onPhoneSelect={setPhoneNumberId}
              />
              
              {isChangingPhone && (
                <div className="mt-4 flex justify-end space-x-2">
                  <button
                    onClick={() => {
                      setIsChangingPhone(false);
                      setPhoneNumberId(receptionist.phone_number_id || '');
                    }}
                    className="px-4 py-2 text-gray-700 bg-gray-200 rounded-md"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handlePhoneChange}
                    className="px-4 py-2 text-white bg-indigo-600 rounded-md"
                  >
                    Update Phone
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
```

## Error Handling

Handle common error scenarios:

```typescript
const ErrorMessages = {
  NO_PHONES_AVAILABLE: 'No phone numbers available. Please purchase DIDs first.',
  PHONE_ALREADY_ASSIGNED: 'This phone number is already assigned to another receptionist.',
  ASSIGNMENT_FAILED: 'Failed to assign phone number. Please try again.',
  UNASSIGNMENT_FAILED: 'Failed to remove phone number. Please try again.',
  FETCH_FAILED: 'Failed to load available phone numbers.',
  PERMISSION_DENIED: 'You do not have permission to manage receptionists.'
};

// Error handling utility
const handleApiError = (error: any) => {
  if (error.status === 403) {
    toast.error(ErrorMessages.PERMISSION_DENIED);
    return;
  }
  
  if (error.message?.includes('already assigned')) {
    toast.error(ErrorMessages.PHONE_ALREADY_ASSIGNED);
    return;
  }
  
  toast.error(error.message || 'An unexpected error occurred');
};
```

## Testing the Implementation

### Test Scenarios

1. **Create Receptionist with Phone**
   - Verify phone list loads
   - Select a phone number
   - Complete creation
   - Verify phone is assigned

2. **Create Receptionist without Phone**
   - Skip phone selection
   - Complete creation
   - Verify receptionist works without phone

3. **Edit Phone Assignment**
   - Change assigned phone
   - Remove phone assignment
   - Reassign same phone

4. **Error Cases**
   - No phones available
   - API failures
   - Permission issues

### Integration Points

Ensure integration with:
- DIDs management system
- Ultravox call handling
- Billing system (phone costs)
- Analytics (call metrics per phone)

## Migration Note

For existing receptionists without phone assignments:
1. They will show "No phone number assigned" warning
2. Users can edit to add phone numbers
3. System should handle gracefully

## Next Steps

1. Implement webhook handling for incoming calls to assigned phones
2. Add call forwarding configuration
3. Implement phone number release when receptionist is deleted
4. Add phone number usage analytics
5. Consider multiple phone support per receptionist (future enhancement)