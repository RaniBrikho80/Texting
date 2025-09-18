# Frontend Stripe Add Funds Modal Implementation

## Context
The backend has Stripe payment processing endpoints ready at `/api/v1/payment/*`. You need to implement an "Add Funds" modal that allows users to add balance to their organization using Stripe.

## Current State
- The billing page shows the current balance with an "Add Funds" button
- Backend endpoints are ready for Stripe payment processing
- Organization ID is available in the user context

## Requirements

### 1. Install Stripe Dependencies
```bash
npm install @stripe/stripe-js @stripe/react-stripe-js
```

### 2. Create Stripe Utility
Create `src/utils/stripe.js`:
```javascript
import { loadStripe } from '@stripe/stripe-js';

// Replace with your actual publishable key
const stripePromise = loadStripe(process.env.REACT_APP_STRIPE_PUBLISHABLE_KEY);

export default stripePromise;
```

### 3. Update Add Funds Modal

The Add Funds modal should:
1. Allow users to enter an amount (minimum $10)
2. Collect card details using Stripe Elements
3. Process payment through the backend API
4. Show success/error states
5. Update the balance on success

#### API Flow:
1. `POST /api/v1/payment/create-payment-intent` - Create a payment intent with the amount
2. Use Stripe.js to confirm the payment with card details
3. `POST /api/v1/payment/confirm-payment` - Confirm the payment on backend
4. On success, refresh the balance display

#### Component Structure:
```javascript
import React, { useState } from 'react';
import { Modal, Button, Form, Alert, Spinner } from 'react-bootstrap';
import { CardElement, Elements, useStripe, useElements } from '@stripe/react-stripe-js';
import stripePromise from '../utils/stripe';
import { useAuth } from '../hooks/useAuth';
import axios from 'axios';

const AddFundsModal = ({ show, onHide, onSuccess }) => {
  const { user } = useAuth();
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (event) => {
    event.preventDefault();
    // Implementation here
  };

  return (
    <Elements stripe={stripePromise}>
      <Modal show={show} onHide={onHide} centered>
        <Modal.Header closeButton>
          <Modal.Title>Add Funds to Balance</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {/* Form implementation */}
        </Modal.Body>
      </Modal>
    </Elements>
  );
};
```

### 4. API Headers
All payment API calls must include:
- `Authorization: Bearer ${token}`
- `X-Organization-ID: ${organizationId}`
- `Content-Type: application/json`

### 5. Error Handling
Handle these specific error cases:
- Card declined
- Insufficient funds
- Authentication required (3D Secure)
- Network errors
- Invalid amount (< $10)

### 6. Success Flow
On successful payment:
1. Close the modal
2. Show success notification
3. Trigger balance refresh in parent component
4. The backend automatically adds the funds to the organization balance

### 7. Card Element Styling
Match the Stripe CardElement to your existing form styling:
```javascript
const cardElementOptions = {
  style: {
    base: {
      fontSize: '16px',
      color: '#495057',
      '::placeholder': {
        color: '#6c757d',
      },
    },
    invalid: {
      color: '#dc3545',
    },
  },
};
```

### 8. Loading States
Show appropriate loading states:
- While creating payment intent
- While processing payment
- While confirming payment

### 9. Amount Validation
- Minimum: $10
- Maximum: $10,000 (or your configured limit)
- Only allow 2 decimal places
- Show inline validation errors

### 10. Testing
Test with Stripe test cards:
- Success: 4242 4242 4242 4242
- Requires auth: 4000 0025 0000 3155
- Declined: 4000 0000 0000 9995

## Expected Behavior
1. User clicks "Add Funds" button
2. Modal opens with amount input and card form
3. User enters amount and card details
4. On submit, payment is processed
5. Success: Modal closes, balance updates, success notification shows
6. Error: Error message displays, user can retry

## Notes
- Never log or store card details
- All sensitive card handling is done by Stripe.js
- The backend handles balance updates automatically on successful payment
- Payment history is tracked in the backend