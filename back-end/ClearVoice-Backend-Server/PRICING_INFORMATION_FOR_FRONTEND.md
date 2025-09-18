# 💰 ClearVoice Subscription Pricing Information

## 📊 **Current Active Subscription Plans**

### **AI Receptionist Plans**

#### **Starter Plan**
- **Price**: $99.00/month
- **Calls Included**: 50 calls/month
- **Plan Tier**: `starter`
- **Service Type**: `receptionist`
- **Full Name**: "AI Receptionist Starter"
- **Stripe Price ID**: `price_1RcBNyC4Buinh5Qd7MmzChCs`

#### **Basic Plan**
- **Price**: $299.00/month
- **Calls Included**: 200 calls/month
- **Plan Tier**: `basic`
- **Service Type**: `receptionist`
- **Full Name**: "AI Receptionist Basic"
- **Stripe Price ID**: `price_1S18OfC4Buinh5QdECFYDIpZ`

#### **Professional Plan**
- **Price**: $899.00/month
- **Calls Included**: 600 calls/month
- **Plan Tier**: `pro`
- **Service Type**: `receptionist`
- **Full Name**: "AI Receptionist Professional"
- **Stripe Price ID**: `price_1S18PnC4Buinh5QdybhK6Dwe`

#### **Enterprise Plan**
- **Price**: Pay-per-use (no monthly fee)
- **Calls Included**: Unlimited (pay-per-minute)
- **Plan Tier**: `enterprise`
- **Service Type**: `receptionist`
- **Full Name**: "AI Receptionist Enterprise"
- **Billing Model**: Balance-based ($0.17/minute)

### **Outbound Campaign Plans**

#### **Starter Plan**
- **Price**: $249.00/month
- **Calls Included**: 1,000 calls/month
- **Plan Tier**: `starter`
- **Service Type**: `outbound`
- **Full Name**: "Outbound Campaigns Starter"
- **Stripe Price ID**: `price_1S18VWC4Buinh5QdbVzu84PA`

#### **Basic Plan**
- **Price**: $799.00/month
- **Calls Included**: 3,000 calls/month
- **Plan Tier**: `basic`
- **Service Type**: `outbound`
- **Full Name**: "Outbound Campaigns Basic"
- **Stripe Price ID**: `price_1S18XIC4Buinh5QdYdhycua1`

#### **Professional Plan**
- **Price**: $1,599.00/month
- **Calls Included**: 8,000 calls/month
- **Plan Tier**: `pro`
- **Service Type**: `outbound`
- **Full Name**: "Outbound Campaigns Professional"
- **Stripe Price ID**: `price_1S18YhC4Buinh5QdwNbQYjI3`

#### **Enterprise Plan**
- **Price**: Pay-per-use (no monthly fee)
- **Calls Included**: Unlimited (pay-per-minute)
- **Plan Tier**: `enterprise`
- **Service Type**: `outbound`
- **Full Name**: "Outbound Campaigns Enterprise"
- **Billing Model**: Balance-based ($0.17/minute)

## 🔧 **Frontend Implementation Notes**

### **Price Display Format**
- Convert `monthly_price_cents` to dollars: `monthly_price_cents / 100`
- Display as: `$${price.toFixed(2)}/month`
- Example: 9900 cents = $99.00/month

### **Upgrade Path Examples**

#### **Receptionist Service Upgrades**
- **Starter → Basic**: +$200.00/month (+150 calls)
- **Basic → Professional**: +$600.00/month (+400 calls)
- **Professional → Enterprise**: Switch to pay-per-use billing

#### **Outbound Service Upgrades**
- **Starter → Basic**: +$550.00/month (+2,000 calls)
- **Basic → Professional**: +$800.00/month (+5,000 calls)
- **Professional → Enterprise**: Switch to pay-per-use billing

### **Current User Context (Rani's Organization)**
- **Current Plan**: AI Receptionist Starter
- **Monthly Cost**: $99.00/month
- **Calls Included**: 50 calls/month
- **Expected Display**: "AI Receptionist Starter - $99.00/month"

### **Enterprise Plan Special Handling**
- **Monthly Cost Display**: "Pay-per-use"
- **Rate Display**: "$0.17/minute"
- **Balance Required**: Yes (top-up via billing panel)
- **Usage Tracking**: Real-time deduction from organization balance

## 📋 **API Response Examples**

### **Sample Billing Overview Response**
```json
{
  "success": true,
  "data": {
    "organization": {
      "id": "org_123",
      "name": "Rani Brikho's Organization"
    },
    "billing_model": "subscription",
    "active_subscriptions": [
      {
        "id": "sub_123",
        "service_type": "receptionist",
        "plan_tier": "starter",
        "plan_name": "AI Receptionist Starter",
        "monthly_cost": 99.00,
        "status": "active",
        "current_period_end": "2025-01-30T00:00:00Z",
        "usage": {
          "calls_used": 15,
          "calls_included": 50,
          "calls_remaining": 35,
          "usage_percentage": 30
        }
      }
    ],
    "balance": {
      "current": 0.00,
      "currency": "USD"
    },
    "monthly_recurring_total": 99.00,
    "next_billing_date": "2025-01-30T00:00:00Z"
  }
}
```

### **Sample Multi-Service Response**
```json
{
  "success": true,
  "data": {
    "billing_model": "hybrid",
    "active_subscriptions": [
      {
        "service_type": "receptionist",
        "plan_tier": "pro",
        "plan_name": "AI Receptionist Professional",
        "monthly_cost": 899.00,
        "calls_included": 600
      },
      {
        "service_type": "outbound", 
        "plan_tier": "enterprise",
        "plan_name": "Outbound Campaigns Enterprise",
        "monthly_cost": 0.00,
        "billing_model": "pay_per_use"
      }
    ],
    "balance": {
      "current": 250.00
    },
    "monthly_recurring_total": 899.00
  }
}
```

This pricing information should be used to update the frontend implementation prompt with accurate pricing data.