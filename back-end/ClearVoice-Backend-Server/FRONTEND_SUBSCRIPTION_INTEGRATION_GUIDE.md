# 🔥 Frontend Subscription System Integration Guide

## 🚨 **CRITICAL: Backend Fixed & Ready for Testing**

✅ **Backend routes have been updated to use `user_roles` table instead of deprecated `organization_memberships`**
✅ **All subscription endpoints are now functional**
✅ **Test user `rbrikho@clearaivoice.com` confirmed ready (no existing organizations)**

---

## 📋 **1. Stripe Test Configuration Confirmed**

Your backend is properly configured for Stripe test mode:
- **Test Secret Key**: `sk_test_51RbRmKC4Buinh5Qd...` ✅
- **All price IDs are test mode**: Starting with `price_1` ✅
- **Webhooks ready**: Endpoint configured for test events ✅

---

## 💳 **2. Available Subscription Plans & Stripe Price IDs**

### **AI Receptionist Plans**
```javascript
const RECEPTIONIST_PLANS = {
  starter: {
    name: "AI Receptionist Starter",
    price: "$99/month",
    calls: 50,
    stripe_price_id: "price_1RcBNyC4Buinh5Qd7MmzChCs"
  },
  basic: {
    name: "AI Receptionist Basic", 
    price: "$299/month",
    calls: 200,
    stripe_price_id: "price_1S18OfC4Buinh5QdECFYDIpZ"
  },
  professional: {
    name: "AI Receptionist Professional",
    price: "$899/month", 
    calls: 600,
    stripe_price_id: "price_1S18PnC4Buinh5QdybhK6Dwe"
  },
  enterprise: {
    name: "AI Receptionist Enterprise",
    price: "Custom pricing",
    calls: "Unlimited",
    stripe_price_id: null // Contact sales
  }
}
```

### **Outbound Campaign Plans**
```javascript
const OUTBOUND_PLANS = {
  starter: {
    name: "Outbound Campaigns Starter",
    price: "$249/month",
    calls: 1000,
    stripe_price_id: "price_1S18VWC4Buinh5QdbVzu84PA"
  },
  basic: {
    name: "Outbound Campaigns Basic",
    price: "$799/month",
    calls: 3000,
    stripe_price_id: "price_1S18XIC4Buinh5QdYdhycua1"
  },
  professional: {
    name: "Outbound Campaigns Professional",
    price: "$1,599/month",
    calls: 8000,
    stripe_price_id: "price_1S18YhC4Buinh5QdwNbQYjI3"
  },
  enterprise: {
    name: "Outbound Campaigns Enterprise",
    price: "Custom pricing",
    calls: "Unlimited",
    stripe_price_id: null // Contact sales
  }
}
```

---

## 🔄 **3. Frontend Implementation: Two-Flow System**

### **Step 1: Check User Status (Always Call First)**
```javascript
async function checkUserSubscriptionStatus() {
  try {
    const response = await fetch('/api/subscriptions/status', {
      headers: {
        'Authorization': `Bearer ${userToken}`
      }
    });
    
    const { data } = await response.json();
    
    switch(data.status) {
      case 'master_admin_access':
        // Master admin - bypass all subscription requirements
        console.log('Master admin detected - full system access');
        redirectToDashboard();
        break;
        
      case 'new_user':
        // Show new subscription flow
        showNewSubscriptionFlow();
        break;
        
      case 'active_subscriber':
        // User has active subscriptions - redirect to dashboard
        redirectToDashboard();
        break;
        
      case 'needs_renewal':
        // Show renewal flow for existing org admin
        showRenewalFlow(data.organization_id, data.organization_name);
        break;
    }
  } catch (error) {
    console.error('Error checking subscription status:', error);
  }
}
```

### **Step 2A: New User Subscription Flow**
```javascript
async function createNewSubscription(planData) {
  try {
    // 1. Create Stripe PaymentMethod first
    const { paymentMethod, error } = await stripe.createPaymentMethod({
      type: 'card',
      card: cardElement,
      billing_details: {
        name: customerName,
        email: customerEmail
      }
    });

    if (error) {
      throw new Error(error.message);
    }

    // 2. Create subscription with organization
    const response = await fetch('/api/subscriptions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${userToken}`
      },
      body: JSON.stringify({
        service_type: planData.serviceType,     // 'receptionist' or 'outbound'
        plan_tier: planData.planTier,           // 'starter', 'basic', 'professional', 'enterprise'
        billing_cycle: planData.billingCycle,   // 'monthly' or 'annual' 
        payment_method_id: paymentMethod.id
      })
    });

    const result = await response.json();
    
    if (result.success) {
      // 3. Handle potential 3D Secure authentication
      if (result.data.requires_action) {
        const { error: confirmError } = await stripe.confirmCardPayment(
          result.data.client_secret
        );
        
        if (confirmError) {
          throw new Error(confirmError.message);
        }
      }
      
      // 4. Success! Show organization setup
      showOrganizationSetup(result.data.organization_id);
      
    } else {
      throw new Error(result.error);
    }
    
  } catch (error) {
    console.error('Subscription creation failed:', error);
    showErrorMessage(error.message);
  }
}
```

### **Step 2B: Existing User Renewal Flow**
```javascript
async function renewOrganizationSubscription(organizationId, planData) {
  try {
    // 1. Create new PaymentMethod
    const { paymentMethod, error } = await stripe.createPaymentMethod({
      type: 'card',
      card: cardElement,
      billing_details: {
        name: customerName,
        email: customerEmail
      }
    });

    if (error) {
      throw new Error(error.message);
    }

    // 2. Renew subscription for existing organization
    const response = await fetch('/api/subscriptions/renew', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${userToken}`
      },
      body: JSON.stringify({
        organization_id: organizationId,
        service_type: planData.serviceType,
        plan_tier: planData.planTier,
        billing_cycle: planData.billingCycle,
        payment_method_id: paymentMethod.id
      })
    });

    const result = await response.json();
    
    if (result.success) {
      // Handle 3D Secure if needed
      if (result.data.requires_action) {
        const { error: confirmError } = await stripe.confirmCardPayment(
          result.data.client_secret
        );
        
        if (confirmError) {
          throw new Error(confirmError.message);
        }
      }
      
      // Success! Redirect to dashboard
      redirectToDashboard();
      
    } else {
      throw new Error(result.error);
    }
    
  } catch (error) {
    console.error('Subscription renewal failed:', error);
    showErrorMessage(error.message);
  }
}
```

---

## 🏢 **4. Organization Creation Process**

### **Industry Templates Available**
```javascript
const INDUSTRY_TEMPLATES = [
  {
    id: "ab1c15c1-4b01-4262-b3c8-49a1e386f2d6",
    name: "General Business",
    description: "Basic RBAC setup suitable for most business types"
  },
  {
    id: "d0f2187c-5104-4d6d-9004-d614e53f0b88", 
    name: "Healthcare Practice",
    description: "RBAC setup for healthcare practices with providers, staff, and administrators"
  },
  {
    id: "d2d246b6-8eb1-4cf4-b5ba-7c0365f1d9f5",
    name: "Insurance Agency", 
    description: "RBAC setup for insurance agencies with agents, supervisors, and managers"
  },
  {
    id: "50881f72-9596-4754-8791-59722ba4d926",
    name: "Mortgage Company",
    description: "Complete RBAC setup for mortgage companies with loan officers, team leaders, and processors"
  },
  {
    id: "9bce020a-195d-4159-8606-2bb62b08d1f7",
    name: "Real Estate Agency",
    description: "RBAC setup for real estate agencies with agents, team leaders, and brokers"  
  },
  {
    id: "744dc86d-d9d1-4f21-9cfe-98bd3a761984",
    name: "Solar Energy Company",
    description: "RBAC setup for solar energy companies with sales reps, managers, and installers"
  }
];
```

### **Organization Setup Modal Implementation**
```javascript
function showOrganizationSetup(organizationId) {
  // Show modal with form asking for:
  const orgSetupForm = {
    organizationName: '', // Required - text input
    industryTemplate: '', // Required - dropdown with INDUSTRY_TEMPLATES
    businessType: '',     // Optional - text input for additional description
    timezone: 'America/New_York' // Default - timezone selector
  };
  
  // Submit function:
  async function submitOrganizationSetup(formData) {
    try {
      const response = await fetch('/api/onboarding/organization', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${userToken}`
        },
        body: JSON.stringify({
          organization_name: formData.organizationName,
          industry_template_id: formData.industryTemplate,
          business_type: formData.businessType,
          timezone: formData.timezone
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        // Organization setup complete!
        showSuccessMessage('Organization created successfully!');
        redirectToDashboard();
      } else {
        throw new Error(result.error);
      }
      
    } catch (error) {
      console.error('Organization setup failed:', error);
      showErrorMessage(error.message);
    }
  }
}
```

---

## 🧪 **5. Testing Instructions**

### **Test User Configuration**
- **Email**: `rbrikho@clearaivoice.com`
- **Status**: No existing organizations (perfect for testing new user flow)
- **Expected Flow**: `new_user` → subscription creation → organization setup

### **Testing Steps**

1. **Login as test user** `rbrikho@clearaivoice.com`

2. **Call status endpoint**:
   ```javascript
   // Should return: { status: 'new_user' }
   ```

3. **Test new subscription flow**:
   - Select service: `receptionist`
   - Select plan: `professional` 
   - Select billing: `monthly`
   - Use Stripe test card: `4242 4242 4242 4242`

4. **Verify response structure**:
   ```javascript
   {
     "success": true,
     "data": {
       "subscription_id": "uuid",
       "stripe_subscription_id": "sub_xxxxx", 
       "organization_id": "uuid",
       "client_secret": null, // or string if 3D Secure needed
       "requires_action": false // or true if 3D Secure needed
     }
   }
   ```

5. **Test organization setup**:
   - Organization name: "Test Organization"
   - Industry: Select any from dropdown
   - Complete setup and verify redirect

### **Stripe Test Cards**
```javascript
const TEST_CARDS = {
  success: '4242424242424242',
  declined: '4000000000000002', 
  requires3DS: '4000002500003155',
  insufficientFunds: '4000000000009995'
};
```

---

## ⚠️ **6. Error Handling**

### **Common Error Scenarios**
```javascript
// Handle API errors
function handleSubscriptionError(error) {
  switch(error.code) {
    case 'card_declined':
      showErrorMessage('Your card was declined. Please try a different payment method.');
      break;
      
    case 'insufficient_funds':
      showErrorMessage('Insufficient funds. Please try a different card.');
      break;
      
    case 'authentication_required':
      // This should be handled by 3D Secure flow above
      showErrorMessage('Payment authentication required.');
      break;
      
    default:
      showErrorMessage(`Payment failed: ${error.message}`);
  }
}
```

---

## 🔄 **7. What Happens Automatically**

When a subscription is successfully created, the backend automatically:

1. **Creates Stripe Customer** for the organization (not user)
2. **Creates Stripe Subscription** with recurring billing
3. **Creates Organization** with user as admin
4. **Applies Industry Template** (roles, permissions, AI prompts)
5. **Sets up billing structure** (Standard vs Enterprise)
6. **Assigns user as organization admin**

---

## 📝 **8. Frontend UI Requirements**

### **New UI Components Needed**

1. **Subscription Status Check** - Call on app load/login
2. **Two-Flow Router** - Direct users to correct flow
3. **Industry Template Selector** - Dropdown with descriptions  
4. **Organization Setup Modal** - Collect org details
5. **3D Secure Handler** - Handle authentication
6. **Error Message Display** - User-friendly error handling

### **Suggested UI Flow**
```
Login → Check Status → [Route Based on Status]
                    ↓
              ┌─────────────┬─────────────┐
              ▼             ▼             ▼
         new_user    needs_renewal  active_subscriber
              │             │             │
              ▼             ▼             ▼
      New Subscription  Renewal Flow   Dashboard
              │             │
              ▼             ▼  
      Organization Setup   Dashboard
              │
              ▼
          Dashboard
```

---

## ✅ **9. Testing Checklist**

- [ ] Status endpoint returns correct user state
- [ ] New subscription flow creates subscription + organization  
- [ ] Payment method attachment works
- [ ] 3D Secure authentication handles correctly
- [ ] Organization setup modal appears after payment
- [ ] Industry template selection works
- [ ] Organization creation completes successfully
- [ ] User becomes admin of new organization
- [ ] Renewal flow works for existing org admins
- [ ] Error handling displays user-friendly messages

---

## 🚀 **Ready to Test!**

Your backend is now fully functional with the correct database tables. The test user `rbrikho@clearaivoice.com` is ready for testing the complete new user flow.

**Next Steps:**
1. Implement the frontend components above
2. Test with the provided test user
3. Verify the complete subscription → organization → dashboard flow
4. Test error scenarios with different Stripe test cards

**Need Support?** All backend endpoints are working and properly configured for Stripe test mode.