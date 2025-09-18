# Frontend Stripe Payment Methods Management

## Context
Organizations need to save payment methods (credit cards) for future use and auto-recharge functionality. The backend has endpoints to manage Stripe payment methods.

## Current State
- Organizations can add funds manually
- Backend supports saving payment methods to Stripe
- Need UI for viewing, adding, and removing saved cards

## Requirements

### 1. Create Payment Methods Page/Section
Add a new section in the billing page or a dedicated tab for "Payment Methods" that shows:
- List of saved payment methods
- Add new payment method button
- Remove payment method option
- Set default payment method

### 2. API Endpoints

#### List Payment Methods
```
GET /api/v1/payment/payment-methods
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}

Response:
{
  "paymentMethods": [
    {
      "id": "pm_1234",
      "brand": "visa",
      "last4": "4242",
      "expMonth": 12,
      "expYear": 2025,
      "isDefault": true
    }
  ]
}
```

#### Add Payment Method
```
POST /api/v1/payment/add-payment-method
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}
Body:
{
  "paymentMethodId": "pm_xxx" // Created by Stripe.js
}
```

#### Remove Payment Method
```
DELETE /api/v1/payment/payment-methods/${paymentMethodId}
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}
```

#### Set Default Payment Method
```
PUT /api/v1/payment/payment-methods/${paymentMethodId}/default
Headers:
  Authorization: Bearer ${token}
  X-Organization-ID: ${organizationId}
```

### 3. Payment Methods List Component
```javascript
const PaymentMethodsList = () => {
  const [paymentMethods, setPaymentMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddCard, setShowAddCard] = useState(false);

  // Component should:
  // 1. Fetch and display saved payment methods
  // 2. Show card brand icon, last 4 digits, expiry
  // 3. Indicate default payment method
  // 4. Allow removing non-default cards
  // 5. Allow setting a different default
};
```

### 4. Add Payment Method Modal
Create a modal that:
1. Uses Stripe Elements to collect card details
2. Creates a SetupIntent (for saving without charging)
3. Saves the payment method to the organization
4. Optional: Set as default payment method

#### SetupIntent Flow:
```javascript
// 1. Create SetupIntent on backend
const { clientSecret } = await api.post('/api/v1/payment/create-setup-intent');

// 2. Confirm with Stripe
const { error, setupIntent } = await stripe.confirmCardSetup(
  clientSecret,
  {
    payment_method: {
      card: elements.getElement(CardElement),
      billing_details: {
        name: cardholderName,
      },
    },
  }
);

// 3. Save to organization
await api.post('/api/v1/payment/add-payment-method', {
  paymentMethodId: setupIntent.payment_method
});
```

### 5. Payment Method Card Display
```javascript
const PaymentMethodCard = ({ method, isDefault, onRemove, onSetDefault }) => (
  <div className="payment-method-card">
    <div className="card-info">
      <img src={`/card-icons/${method.brand}.svg`} alt={method.brand} />
      <span>•••• {method.last4}</span>
      <span>{method.expMonth}/{method.expYear}</span>
      {isDefault && <Badge>Default</Badge>}
    </div>
    <div className="card-actions">
      {!isDefault && (
        <>
          <Button variant="link" onClick={onSetDefault}>Set as Default</Button>
          <Button variant="link" onClick={onRemove}>Remove</Button>
        </>
      )}
    </div>
  </div>
);
```

### 6. Integration with Auto-Recharge
- Default payment method is used for auto-recharge
- Warn users if removing the default when auto-recharge is enabled
- Show which card will be used for auto-recharge in settings

### 7. Security Considerations
- Never store or log full card numbers
- Use Stripe Elements for all card input
- Show only last 4 digits and expiry
- Require confirmation before removing payment methods

### 8. Error Handling
Handle these cases:
- Card already exists
- Invalid card details
- Network errors
- Cannot remove last payment method if auto-recharge is enabled

### 9. UI/UX Guidelines
- Show recognizable card brand icons
- Clear indication of default payment method
- Confirmation dialog before removing cards
- Success notifications after adding/removing
- Loading states during operations

### 10. Empty State
When no payment methods exist:
```javascript
<div className="empty-state">
  <Icon name="credit-card" />
  <h5>No payment methods saved</h5>
  <p>Add a payment method to enable auto-recharge and faster payments</p>
  <Button onClick={() => setShowAddCard(true)}>Add Payment Method</Button>
</div>
```

## Expected User Flow
1. User navigates to Payment Methods section
2. Sees list of saved cards (or empty state)
3. Can add new payment method via modal
4. Can set a different card as default
5. Can remove non-default cards
6. Changes are reflected immediately

## Testing
- Test adding multiple cards
- Test removing cards
- Test setting default
- Test with expired cards
- Test with various card brands