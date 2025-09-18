# Frontend Stripe Auto-Recharge Settings Implementation

## Context
Organizations can set up automatic balance recharge when their balance falls below a threshold. This requires saved payment methods and configuration of trigger/recharge amounts.

## Current State
- Payment methods can be saved
- Backend supports auto-recharge configuration
- Need UI for configuring auto-recharge settings

## Requirements

### 1. Auto-Recharge Settings Section
Add to the billing page:
- Toggle to enable/disable auto-recharge
- Trigger balance threshold input
- Recharge amount input
- Payment method selector
- Save/Update button

### 2. API Endpoints

#### Get Current Settings
```
GET /api/v1/billing/balance
Response includes:
{
  "balance": 124.21,
  "autoRechargeSettings": {
    "enabled": true,
    "triggerBalance": 10.00,
    "rechargeAmount": 50.00,
    "paymentMethodId": "pm_xxx"
  }
}
```

#### Setup/Update Auto-Recharge
```
POST /api/v1/payment/setup-auto-recharge
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}
Body:
{
  "rechargeAmount": 50.00,
  "triggerBalance": 10.00,
  "paymentMethodId": "pm_xxx" // Optional, uses default if not provided
}
```

#### Cancel Auto-Recharge
```
POST /api/v1/payment/cancel-auto-recharge
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}
```

### 3. Auto-Recharge Settings Component
```javascript
const AutoRechargeSettings = () => {
  const [enabled, setEnabled] = useState(false);
  const [triggerBalance, setTriggerBalance] = useState(10);
  const [rechargeAmount, setRechargeAmount] = useState(50);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('');
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Component implementation
};
```

### 4. UI Layout
```javascript
<Card className="auto-recharge-card">
  <Card.Header>
    <div className="d-flex justify-content-between align-items-center">
      <h5>Auto-Recharge</h5>
      <Form.Check 
        type="switch"
        checked={enabled}
        onChange={(e) => setEnabled(e.target.checked)}
        label={enabled ? "Enabled" : "Disabled"}
      />
    </div>
  </Card.Header>
  
  {enabled && (
    <Card.Body>
      <Form onSubmit={handleSave}>
        <Form.Group>
          <Form.Label>When balance falls below</Form.Label>
          <InputGroup>
            <InputGroup.Text>$</InputGroup.Text>
            <Form.Control
              type="number"
              min="10"
              max="100"
              value={triggerBalance}
              onChange={(e) => setTriggerBalance(e.target.value)}
            />
          </InputGroup>
          <Form.Text>Minimum: $10</Form.Text>
        </Form.Group>

        <Form.Group>
          <Form.Label>Recharge amount</Form.Label>
          <InputGroup>
            <InputGroup.Text>$</InputGroup.Text>
            <Form.Control
              type="number"
              min="50"
              max="1000"
              value={rechargeAmount}
              onChange={(e) => setRechargeAmount(e.target.value)}
            />
          </InputGroup>
          <Form.Text>Minimum: $50</Form.Text>
        </Form.Group>

        <Form.Group>
          <Form.Label>Payment Method</Form.Label>
          <Form.Select 
            value={selectedPaymentMethod}
            onChange={(e) => setSelectedPaymentMethod(e.target.value)}
          >
            <option value="">Use default payment method</option>
            {paymentMethods.map(method => (
              <option key={method.id} value={method.id}>
                {method.brand} •••• {method.last4}
              </option>
            ))}
          </Form.Select>
        </Form.Group>

        <Button type="submit" disabled={saving}>
          {saving ? 'Saving...' : 'Save Settings'}
        </Button>
      </Form>
    </Card.Body>
  )}
</Card>
```

### 5. Validation Rules
- Trigger balance: $10 - $100
- Recharge amount: $50 - $1000
- Recharge amount must be greater than trigger balance
- Must have at least one payment method saved

### 6. Enable/Disable Flow
When toggling auto-recharge:
- **Enabling**: Validate settings, save configuration
- **Disabling**: Show confirmation dialog, then cancel

```javascript
const handleToggle = async (newEnabled) => {
  if (!newEnabled) {
    // Show confirmation dialog
    const confirmed = await showConfirmDialog(
      'Disable Auto-Recharge?',
      'Your balance will not be automatically topped up when it runs low.'
    );
    
    if (confirmed) {
      await api.post('/api/v1/payment/cancel-auto-recharge');
      setEnabled(false);
    }
  } else {
    // Validate before enabling
    if (!paymentMethods.length) {
      showError('Please add a payment method first');
      return;
    }
    setEnabled(true);
  }
};
```

### 7. Visual Indicators
Show clear status when auto-recharge is active:
```javascript
{enabled && (
  <Alert variant="info">
    <Alert.Heading>Auto-Recharge Active</Alert.Heading>
    <p>
      When your balance falls below ${triggerBalance}, 
      we'll automatically add ${rechargeAmount} using your 
      {selectedPaymentMethod ? 'selected' : 'default'} payment method.
    </p>
  </Alert>
)}
```

### 8. Integration with Balance Display
Show auto-recharge status near balance:
```javascript
<div className="balance-section">
  <h3>${balance.toFixed(2)}</h3>
  {autoRechargeEnabled && (
    <Badge bg="success">
      <Icon name="refresh" /> Auto-Recharge On
    </Badge>
  )}
</div>
```

### 9. Error Scenarios
Handle these cases:
- No payment methods saved
- Invalid payment method
- Payment method declined during auto-recharge
- Insufficient permissions
- Network errors

### 10. Notifications
- Success notification when settings saved
- Warning when disabling auto-recharge
- Error notifications for validation failures
- Email notification when auto-recharge occurs (backend handles)

## Expected Behavior
1. User navigates to billing page
2. Sees auto-recharge section (disabled by default)
3. Adds payment method if none exist
4. Enables auto-recharge toggle
5. Configures trigger and recharge amounts
6. Saves settings
7. Auto-recharge badge appears near balance
8. When balance drops below threshold, automatic recharge occurs

## Best Practices
- Clearly explain how auto-recharge works
- Show examples (e.g., "If balance < $10, add $50")
- Require explicit confirmation to disable
- Show last auto-recharge date if applicable
- Allow quick adjustment of amounts