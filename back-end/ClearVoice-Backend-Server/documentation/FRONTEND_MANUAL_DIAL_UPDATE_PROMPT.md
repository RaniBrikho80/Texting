# Frontend Manual Dial Component Update

## Overview
Update the Manual Dial component UI to match the provided design with modern animations and integrate transfer settings support for manual dials.

## Key Updates Required

### 1. UI/UX Improvements
Based on the provided screenshot, update the modal to have:
- Clean, modern design with rounded corners
- Smooth fade-in animation when modal opens
- Subtle scale animation (0.95 to 1.0) for a polished entrance
- Form field focus animations with border color transitions
- Button hover states with smooth color transitions
- Loading animation on the "Make Call" button when submitting

### 2. Transfer Settings Integration
Add support for the new transfer_mode and transfer_number parameters that the backend now accepts:

```json
{
  "phoneNumber": "+1XXXXXXXXXX",
  "manualDial": true,
  "leadData": {
    "name": "John Doe",
    "email": "john@example.com",
    "notes": "Interested in product"
  },
  "transfer_mode": "phone",        // NEW: Optional parameter
  "transfer_number": "+18005551234" // NEW: Optional parameter
}
```

## UI Design Specifications

### Modal Animation
```css
/* Modal entrance animation */
.modal-overlay {
  animation: fadeIn 0.2s ease-out;
}

.modal-content {
  animation: scaleIn 0.3s ease-out;
}

@keyframes fadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes scaleIn {
  from { 
    opacity: 0;
    transform: scale(0.95);
  }
  to { 
    opacity: 1;
    transform: scale(1);
  }
}
```

### Form Field Animations
```css
/* Input focus animation */
.form-input {
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.form-input:focus {
  border-color: #3B82F6;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}
```

### Button Animations
```css
/* Button hover and loading states */
.btn-primary {
  transition: all 0.2s ease;
}

.btn-primary:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 12px rgba(59, 130, 246, 0.3);
}

.btn-primary.loading {
  position: relative;
  color: transparent;
}

.btn-primary.loading::after {
  content: '';
  position: absolute;
  width: 16px;
  height: 16px;
  margin: auto;
  border: 2px solid transparent;
  border-top-color: #ffffff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
```

## Transfer Settings UI

Add a collapsible "Transfer Settings" section (optional - only if your organization uses transfers):

```jsx
// Only show if organization has transfer settings configured
{hasTransferSettings && (
  <div className="transfer-settings">
    <button 
      className="settings-toggle"
      onClick={() => setShowTransferSettings(!showTransferSettings)}
    >
      <Icon name="settings" />
      Transfer Settings
      <Icon name={showTransferSettings ? "chevron-up" : "chevron-down"} />
    </button>
    
    {showTransferSettings && (
      <div className="settings-content">
        <FormField>
          <Label>Transfer Mode</Label>
          <Select
            value={transferMode}
            onChange={(e) => setTransferMode(e.target.value)}
          >
            <option value="">Use Default</option>
            <option value="phone">Phone</option>
            <option value="softphone">Softphone</option>
          </Select>
        </FormField>
        
        {transferMode && (
          <FormField>
            <Label>Transfer Number</Label>
            <Input
              value={transferNumber}
              onChange={(e) => setTransferNumber(e.target.value)}
              placeholder={transferMode === 'softphone' ? 'Extension' : 'Phone number'}
            />
          </FormField>
        )}
      </div>
    )}
  </div>
)}
```

## API Integration Updates

Update the API call to include transfer settings if provided:

```javascript
const handleMakeCall = async () => {
  setIsSubmitting(true);
  
  const payload = {
    phoneNumber: formatToE164(formData.phoneNumber),
    manualDial: true,
    leadData: {
      name: formData.leadName,
      email: formData.email || undefined,
      notes: formData.notes || undefined
    }
  };
  
  // Include transfer settings if configured
  if (transferMode && transferNumber) {
    payload.transfer_mode = transferMode;
    payload.transfer_number = transferNumber;
  }
  
  try {
    const response = await fetch('/api/v1/ai-call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Organization-ID': currentOrganizationId
      },
      body: JSON.stringify(payload)
    });
    
    // Handle response...
  } catch (error) {
    // Handle error...
  } finally {
    setIsSubmitting(false);
  }
};
```

## Cool Animation Ideas

1. **Micro-interactions**:
   - Subtle bounce effect on successful form submission
   - Ripple effect on button clicks
   - Smooth height transitions when showing/hiding transfer settings

2. **Success Animation**:
   ```css
   @keyframes successPulse {
     0% { transform: scale(1); }
     50% { transform: scale(1.05); }
     100% { transform: scale(1); }
   }
   ```

3. **Error Shake**:
   ```css
   @keyframes shake {
     0%, 100% { transform: translateX(0); }
     25% { transform: translateX(-10px); }
     75% { transform: translateX(10px); }
   }
   ```

## Key Points
- Keep the existing functionality intact
- Focus on making the UI feel modern and responsive
- Add smooth animations that enhance user experience
- Integrate transfer settings seamlessly (only show if needed)
- Ensure all animations respect prefers-reduced-motion
- Test on various devices for smooth performance