# Frontend Enhanced Onboarding Implementation Prompt

## Overview

This prompt provides comprehensive instructions for implementing the enhanced onboarding system with comprehensive customer data collection and fixing the API endpoint mismatch.

## Issues Addressed

### 1. **API Endpoint Mismatch (CRITICAL FIX)**
- **Problem**: Frontend calling `POST /api/v1/onboarding/organization` returns 404
- **Solution**: Use the newly implemented `POST /api/v1/onboarding/organization` endpoint
- **Status**: ✅ Backend endpoint now implemented and ready

### 2. **Limited Customer Data Collection**
- **Problem**: Only collecting basic organization info (name, type, industry)
- **Solution**: Implement comprehensive customer profiling form
- **Status**: ✅ Backend enhanced to handle comprehensive data

## New API Endpoint Specification

### `POST /api/v1/onboarding/organization`

**Authentication**: Required (Bearer token)

**Request Body Structure**:
```typescript
interface ComprehensiveOrganizationRequest {
  // Core Organization Data (Required)
  name: string;                    // Organization name
  type: 'startup' | 'small_business' | 'enterprise' | 'agency' | 'nonprofit';
  industry?: string;               // Industry selection

  // Enhanced Company Profile (Optional but Recommended)
  company_size?: '1-10' | '11-50' | '51-200' | '201-500' | '500+';
  annual_revenue?: '<$1M' | '$1M-$10M' | '$10M-$50M' | '$50M+' | 'prefer_not_to_say';
  website_url?: string;
  headquarters_location?: string;  // Country/State
  target_market?: 'B2B' | 'B2C' | 'B2B2C';
  company_description?: string;

  // Customer Profile (Optional)
  customer_profile?: {
    primary_contact_phone?: string;
    primary_contact_title?: 'CEO' | 'CTO' | 'Director' | 'Manager' | 'Agent' | 'Owner' | 'Other';
    expected_monthly_call_volume?: '<100' | '100-500' | '500-2000' | '2000-10000' | '10000+';
    current_solution?: string;     // What they're migrating from
    pain_points?: string[];        // Array of pain points
    success_metrics?: string[];    // How they measure success
    primary_use_cases?: string[];  // ['sales', 'support', 'marketing', 'collections']
    integration_needs?: string[];  // ['CRM', 'helpdesk', 'analytics', 'other']
    expected_team_size?: number;
    technical_contact_email?: string;
    has_existing_phone_system?: boolean;
  };

  // Marketing Profile (Optional)
  marketing_profile?: {
    referral_source?: 'google' | 'referral' | 'social' | 'partner' | 'direct' | 'advertising' | 'content' | 'other';
    marketing_consent?: boolean;
    sales_follow_up_consent?: boolean;
    acquisition_campaign?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    utm_content?: string;
    utm_term?: string;
    referral_partner?: string;
    referral_code?: string;
  };
}
```

**Success Response (201)**:
```typescript
interface OrganizationCreationResponse {
  success: true;
  data: {
    organization: {
      id: string;
      name: string;
      type: string;
      industry?: string;
      company_size?: string;
      annual_revenue?: string;
      website_url?: string;
      headquarters_location?: string;
      target_market?: string;
      company_description?: string;
      created_at: string;
      status: string;
    };
    customer_profile?: CustomerProfile | null;
    marketing_profile?: MarketingProfile | null;
    admin_assignment: AdminAssignment;
    template_applied: boolean;
    subscriptions: Subscription[];
    user_profile: {
      id: string;
      email: string;
      full_name: string;
      onboarding_completed: boolean;
    };
  };
}
```

**Error Response (400/500)**:
```typescript
interface ErrorResponse {
  success: false;
  error: string;
}
```

## Frontend Implementation Requirements

### 1. **CRITICAL: Status Handling for Paid Users**

**First, check subscription status and handle the new statuses**:

```typescript
// Check subscription status first
const statusResponse = await fetch('/api/v1/subscriptions/status', {
  method: 'GET',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  }
});

const statusData = await statusResponse.json();

// Handle different subscription statuses
switch (statusData.data.status) {
  case 'incomplete_organization_setup':
    // 🎯 THIS IS THE KEY FIX for rbrikho@clearaivoice.com
    // User has paid and organization exists but setup incomplete
    // ADVANCE TO STEP 4 (Organization Creation)
    setCurrentStep(4);
    setOrganizationId(statusData.data.organization_id);
    setOrganizationName(statusData.data.organization_name);
    setActiveSubscriptions(statusData.data.active_subscriptions);
    // Show completion message: "Complete your organization setup"
    break;
    
  case 'paid_needs_organization':
    // User has paid but needs to create organization
    // ADVANCE TO STEP 4 (Organization Creation)
    setCurrentStep(4);
    setActiveSubscriptions(statusData.data.active_subscriptions);
    break;
    
  case 'active_subscriber':
    // User has everything set up - redirect to dashboard
    redirectToDashboard();
    break;
    
  case 'needs_renewal':
    // Show renewal flow
    showRenewalFlow();
    break;
    
  case 'new_user':
    // Start from step 1 (subscription selection)
    setCurrentStep(1);
    break;
    
  case 'master_admin_access':
    // Admin bypass - redirect to dashboard
    redirectToDashboard();
    break;
    
  default:
    // Fallback to step 1
    setCurrentStep(1);
}
```

### 2. **API Endpoint Usage**

The `/api/v1/onboarding/organization` endpoint is now working:

```typescript
// ✅ WORKING ENDPOINT - Use this for organization creation
const response = await fetch('/api/v1/onboarding/organization', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify(comprehensiveData)
});
```

### 3. **CRITICAL: Transform Your Current Step 4 Form**

**Current Problem**: Your Step 4 form (shown in screenshot) only collects minimal data, but the backend expects comprehensive customer intelligence.

**Your Current Form Fields**:
- Organization Name ✅ (maps to `name`)
- Industry Template ✅ (maps to `industry`)
- Business Description ✅ (maps to `company_description`)
- Timezone ❌ (not used by backend - can remove)
- Phone Number ✅ (maps to `customer_profile.primary_contact_phone`)
- Website ✅ (maps to `website_url`)

**Missing Critical Fields**: Here's what you need to add to collect comprehensive customer data:

#### **Transform to Tabbed Interface (Recommended)**

Replace your single form with organized tabs:

```html
<!-- Tab Navigation -->
<div class="tab-navigation">
  <button class="tab-btn active" data-tab="basic">Basic Info</button>
  <button class="tab-btn" data-tab="company">Company Details</button>
  <button class="tab-btn" data-tab="business">Business Intelligence</button>
  <button class="tab-btn" data-tab="preferences">Preferences</button>
</div>

<!-- Tab 1: Basic Info (Expand your current form) -->
<div class="tab-content active" id="basic-tab">
  <h3>Organization Information</h3>
  
  <!-- Keep your existing Organization Name field -->
  <input name="name" value="Rani Brikho's Organization" required />
  
  <!-- ADD: Organization Type (new required field) -->
  <label>Organization Type *</label>
  <select name="type" required>
    <option value="startup">Startup</option>
    <option value="small_business">Small Business</option>
    <option value="enterprise">Enterprise</option>
    <option value="agency">Agency</option>
    <option value="nonprofit">Nonprofit</option>
  </select>
  
  <!-- Keep your existing Industry Template -->
  <select name="industry">
    <option value="mortgage">Mortgage Company</option>
    <!-- ... other options -->
  </select>
  
  <!-- Keep your existing Business Description -->
  <textarea name="company_description" placeholder="Describe your specific business needs..."></textarea>
  
  <!-- Remove Timezone - not needed by backend -->
</div>

<!-- Tab 2: Company Details (NEW - Add this entire tab) -->
<div class="tab-content" id="company-tab">
  <h3>Company Details</h3>
  
  <!-- Company Size -->
  <label>Company Size *</label>
  <select name="company_size" required>
    <option value="1-10">1-10 employees</option>
    <option value="11-50">11-50 employees</option>
    <option value="51-200">51-200 employees</option>
    <option value="201-500">201-500 employees</option>
    <option value="500+">500+ employees</option>
  </select>
  
  <!-- Annual Revenue -->
  <label>Annual Revenue</label>
  <select name="annual_revenue">
    <option value="<$1M">Less than $1M</option>
    <option value="$1M-$10M">$1M - $10M</option>
    <option value="$10M-$50M">$10M - $50M</option>
    <option value="$50M+">$50M+</option>
    <option value="prefer_not_to_say">Prefer not to say</option>
  </select>
  
  <!-- Target Market -->
  <label>Target Market *</label>
  <select name="target_market" required>
    <option value="B2B">Business to Business (B2B)</option>
    <option value="B2C">Business to Consumer (B2C)</option>
    <option value="B2B2C">B2B2C</option>
  </select>
  
  <!-- Location -->
  <label>Headquarters Location</label>
  <input name="headquarters_location" placeholder="e.g., New York, NY" />
  
  <!-- Keep your existing Website field -->
  <input name="website_url" placeholder="https://yourwebsite.com" />
  
  <!-- Contact Information -->
  <h4>Primary Contact</h4>
  
  <!-- Keep your existing Phone field -->
  <input name="customer_profile.primary_contact_phone" placeholder="(555) 123-4567" />
  
  <!-- ADD: Contact Title -->
  <label>Your Title *</label>
  <select name="customer_profile.primary_contact_title" required>
    <option value="CEO">CEO</option>
    <option value="CTO">CTO</option>
    <option value="Director">Director</option>
    <option value="Manager">Manager</option>
    <option value="Agent">Agent</option>
    <option value="Owner">Owner</option>
    <option value="Other">Other</option>
  </select>
</div>

<!-- Tab 3: Business Intelligence (NEW - Critical for customer insights) -->
<div class="tab-content" id="business-tab">
  <h3>How You'll Use ClearVoice</h3>
  
  <!-- Expected Call Volume -->
  <label>Expected Monthly Call Volume *</label>
  <select name="customer_profile.expected_monthly_call_volume" required>
    <option value="<100">Less than 100 calls/month</option>
    <option value="100-500">100-500 calls/month</option>
    <option value="500-2000">500-2000 calls/month</option>
    <option value="2000-10000">2000-10000 calls/month</option>
    <option value="10000+">10000+ calls/month</option>
  </select>
  
  <!-- Team Size -->
  <label>Expected Team Size</label>
  <input type="number" name="customer_profile.expected_team_size" min="1" placeholder="How many people will use ClearVoice?" />
  
  <!-- Primary Use Cases (Multiple Selection) -->
  <label>Primary Use Cases (Select all that apply) *</label>
  <div class="checkbox-group">
    <label><input type="checkbox" name="customer_profile.primary_use_cases" value="sales" /> Sales calls</label>
    <label><input type="checkbox" name="customer_profile.primary_use_cases" value="support" /> Customer support</label>
    <label><input type="checkbox" name="customer_profile.primary_use_cases" value="marketing" /> Marketing campaigns</label>
    <label><input type="checkbox" name="customer_profile.primary_use_cases" value="collections" /> Collections</label>
    <label><input type="checkbox" name="customer_profile.primary_use_cases" value="appointments" /> Appointment setting</label>
    <label><input type="checkbox" name="customer_profile.primary_use_cases" value="lead_qualification" /> Lead qualification</label>
  </div>
  
  <!-- Pain Points (Multiple Selection) -->
  <label>What problems are you solving? (Select all that apply)</label>
  <div class="checkbox-group">
    <label><input type="checkbox" name="customer_profile.pain_points" value="high_costs" /> High calling costs</label>
    <label><input type="checkbox" name="customer_profile.pain_points" value="poor_call_quality" /> Poor call quality</label>
    <label><input type="checkbox" name="customer_profile.pain_points" value="manual_processes" /> Too many manual processes</label>
    <label><input type="checkbox" name="customer_profile.pain_points" value="no_analytics" /> Lack of call analytics</label>
    <label><input type="checkbox" name="customer_profile.pain_points" value="scaling_issues" /> Difficulty scaling</label>
    <label><input type="checkbox" name="customer_profile.pain_points" value="compliance" /> Compliance requirements</label>
  </div>
  
  <!-- Success Metrics (Multiple Selection) -->
  <label>How do you measure success? (Select all that apply)</label>
  <div class="checkbox-group">
    <label><input type="checkbox" name="customer_profile.success_metrics" value="call_volume" /> Call volume</label>
    <label><input type="checkbox" name="customer_profile.success_metrics" value="conversion_rate" /> Conversion rate</label>
    <label><input type="checkbox" name="customer_profile.success_metrics" value="cost_per_call" /> Cost per call</label>
    <label><input type="checkbox" name="customer_profile.success_metrics" value="agent_productivity" /> Agent productivity</label>
    <label><input type="checkbox" name="customer_profile.success_metrics" value="customer_satisfaction" /> Customer satisfaction</label>
    <label><input type="checkbox" name="customer_profile.success_metrics" value="roi" /> Return on investment</label>
  </div>
  
  <!-- Integration Needs -->
  <label>What systems do you need to integrate with? (Select all that apply)</label>
  <div class="checkbox-group">
    <label><input type="checkbox" name="customer_profile.integration_needs" value="CRM" /> CRM (Salesforce, HubSpot, etc.)</label>
    <label><input type="checkbox" name="customer_profile.integration_needs" value="helpdesk" /> Help desk (Zendesk, Freshdesk, etc.)</label>
    <label><input type="checkbox" name="customer_profile.integration_needs" value="analytics" /> Analytics platforms</label>
    <label><input type="checkbox" name="customer_profile.integration_needs" value="calendar" /> Calendar systems</label>
    <label><input type="checkbox" name="customer_profile.integration_needs" value="other" /> Other systems</label>
  </div>
  
  <!-- Current Solution -->
  <label>Current Phone System (if any)</label>
  <input name="customer_profile.current_solution" placeholder="e.g., RingCentral, 8x8, traditional PBX" />
  
  <!-- Existing Phone System -->
  <label>Do you have an existing phone system?</label>
  <div class="radio-group">
    <label><input type="radio" name="customer_profile.has_existing_phone_system" value="true" /> Yes</label>
    <label><input type="radio" name="customer_profile.has_existing_phone_system" value="false" /> No</label>
  </div>
  
  <!-- Technical Contact -->
  <label>Technical Contact Email (if different from primary)</label>
  <input name="customer_profile.technical_contact_email" type="email" placeholder="tech@yourcompany.com" />
</div>

<!-- Tab 4: Preferences (NEW - For marketing consent) -->
<div class="tab-content" id="preferences-tab">
  <h3>Preferences & Attribution</h3>
  
  <!-- How did you hear about us -->
  <label>How did you hear about ClearVoice?</label>
  <select name="marketing_profile.referral_source">
    <option value="google">Google Search</option>
    <option value="referral">Referral from colleague</option>
    <option value="social">Social Media</option>
    <option value="partner">Partner/Integration</option>
    <option value="direct">Direct/Website</option>
    <option value="advertising">Online Advertising</option>
    <option value="content">Content/Blog</option>
    <option value="other">Other</option>
  </select>
  
  <!-- Consent Checkboxes -->
  <div class="consent-section">
    <label class="checkbox-label">
      <input type="checkbox" name="marketing_profile.marketing_consent" />
      <span>I'd like to receive product updates and marketing emails</span>
    </label>
    
    <label class="checkbox-label">
      <input type="checkbox" name="marketing_profile.sales_follow_up_consent" />
      <span>I'm open to follow-up calls from the sales team</span>
    </label>
  </div>
</div>
```

#### **Form Submission Handler**

Update your form submission to structure data exactly as backend expects:

```typescript
const handleFormSubmit = async (formData) => {
  // Convert form data to backend-expected structure
  const organizationData = {
    // Core organization fields
    name: formData.name,
    type: formData.type,
    industry: formData.industry,
    company_size: formData.company_size,
    annual_revenue: formData.annual_revenue,
    website_url: formData.website_url,
    headquarters_location: formData.headquarters_location,
    target_market: formData.target_market,
    company_description: formData.company_description,
    
    // Customer profile object
    customer_profile: {
      primary_contact_phone: formData['customer_profile.primary_contact_phone'],
      primary_contact_title: formData['customer_profile.primary_contact_title'],
      expected_monthly_call_volume: formData['customer_profile.expected_monthly_call_volume'],
      current_solution: formData['customer_profile.current_solution'],
      pain_points: getCheckedValues('customer_profile.pain_points'),
      success_metrics: getCheckedValues('customer_profile.success_metrics'),
      primary_use_cases: getCheckedValues('customer_profile.primary_use_cases'),
      integration_needs: getCheckedValues('customer_profile.integration_needs'),
      expected_team_size: parseInt(formData['customer_profile.expected_team_size']) || 1,
      technical_contact_email: formData['customer_profile.technical_contact_email'],
      has_existing_phone_system: formData['customer_profile.has_existing_phone_system'] === 'true'
    },
    
    // Marketing profile object
    marketing_profile: {
      referral_source: formData['marketing_profile.referral_source'],
      marketing_consent: formData['marketing_profile.marketing_consent'] === 'true',
      sales_follow_up_consent: formData['marketing_profile.sales_follow_up_consent'] === 'true',
      // Automatically capture UTM parameters from URL
      utm_source: getURLParameter('utm_source'),
      utm_medium: getURLParameter('utm_medium'),
      utm_campaign: getURLParameter('utm_campaign')
    }
  };
  
  // Submit to backend
  const response = await fetch('/api/v1/onboarding/organization', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(organizationData)
  });
  
  if (response.ok) {
    const result = await response.json();
    // Handle success - redirect to dashboard
    redirectToDashboard();
  } else {
    // Handle error
    const error = await response.json();
    showError(error.error);
  }
};

// Helper function to get checked checkbox values
function getCheckedValues(name) {
  const checkboxes = document.querySelectorAll(`input[name="${name}"]:checked`);
  return Array.from(checkboxes).map(cb => cb.value);
}
```

#### **Progressive Enhancement Strategy**

If the tabbed interface seems too complex initially, implement progressive enhancement:

1. **Phase 1**: Keep your current simple form but add the required `type` and `target_market` fields
2. **Phase 2**: Add an "Optional Details" expandable section with company size, revenue, etc.
3. **Phase 3**: Add business intelligence section as another expandable panel
4. **Phase 4**: Convert to full tabbed interface

This approach lets you collect comprehensive customer data while maintaining good UX and providing valuable business intelligence for customer segmentation and success optimization.

### 4. **Enhanced Form Implementation Strategy**

#### **Option A: Progressive Disclosure (Recommended)**

Implement a multi-step form to avoid overwhelming users:

**Step 1: Core Organization Info**
```typescript
interface Step1Data {
  name: string;           // Required
  type: string;           // Required  
  industry?: string;      // Optional
  company_size?: string;  // Recommended
}
```

**Step 2: Company Profile**
```typescript
interface Step2Data {
  annual_revenue?: string;
  website_url?: string;
  headquarters_location?: string;
  target_market?: string;
  company_description?: string;
}
```

**Step 3: Business Intelligence**
```typescript
interface Step3Data {
  customer_profile: {
    primary_contact_phone?: string;
    primary_contact_title?: string;
    expected_monthly_call_volume?: string;
    current_solution?: string;
    pain_points?: string[];
    success_metrics?: string[];
    primary_use_cases?: string[];
  };
}
```

**Step 4: Technical & Marketing (Optional)**
```typescript
interface Step4Data {
  customer_profile: {
    integration_needs?: string[];
    expected_team_size?: number;
    technical_contact_email?: string;
    has_existing_phone_system?: boolean;
  };
  marketing_profile?: MarketingProfile;
}
```

#### **Option B: Single Comprehensive Form**

For power users who want to complete everything at once.

### 3. **Form Validation Rules**

#### **Client-Side Validation**

```typescript
const validationRules = {
  // Required fields
  name: {
    required: true,
    minLength: 2,
    maxLength: 100,
    pattern: /^[a-zA-Z0-9\s\-\.]+$/
  },
  type: {
    required: true,
    enum: ['startup', 'small_business', 'enterprise', 'agency', 'nonprofit']
  },
  
  // Optional but validated fields
  website_url: {
    required: false,
    pattern: /^https?:\/\/[^\s]+$/,
    message: 'Please enter a valid URL (including http:// or https://)'
  },
  primary_contact_phone: {
    required: false,
    pattern: /^\+?[\d\s\-\(\)]+$/,
    message: 'Please enter a valid phone number'
  },
  technical_contact_email: {
    required: false,
    pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    message: 'Please enter a valid email address'
  },
  expected_team_size: {
    required: false,
    min: 1,
    max: 10000,
    type: 'number'
  }
};
```

#### **Smart Defaults & Auto-suggestions**

```typescript
const smartDefaults = {
  // Industry-based use case suggestions
  industry_use_cases: {
    'healthcare': ['support', 'appointments', 'collections'],
    'real_estate': ['sales', 'lead_qualification', 'appointments'],
    'financial_services': ['sales', 'support', 'collections'],
    'retail': ['support', 'sales', 'order_management'],
    'education': ['support', 'admissions', 'collections']
  },
  
  // Company size-based team size suggestions
  company_size_teams: {
    '1-10': 1,
    '11-50': 5,
    '51-200': 25,
    '201-500': 100,
    '500+': 250
  }
};
```

### 4. **UX Best Practices**

#### **Progressive Enhancement**
- Start with core required fields
- Add optional sections as expandable panels
- Use "Skip for now" options for non-critical data
- Save progress between steps

#### **Smart Form Behavior**
```typescript
// Auto-populate technical contact with primary user email
if (!technical_contact_email && user.email) {
  setTechnicalContactEmail(user.email);
}

// Suggest team size based on company size
if (company_size && !expected_team_size) {
  setSuggestedTeamSize(smartDefaults.company_size_teams[company_size]);
}

// Show/hide integration fields based on use cases
if (primary_use_cases.includes('sales') && !integration_needs.includes('CRM')) {
  showIntegrationSuggestion('CRM');
}
```

#### **Visual Design Guidelines**
- Use clear section headers with icons
- Implement field grouping with subtle backgrounds
- Add helpful tooltips for complex fields
- Use progress indicators for multi-step forms
- Implement real-time validation with clear error messages

### 5. **Data Collection Strategies**

#### **Required vs Optional Fields**

**Always Required:**
- Organization name
- Organization type

**Highly Recommended (show as next step):**
- Company size
- Industry
- Primary use cases

**Optional (can be skipped):**
- Revenue information
- Technical details
- Marketing attribution

#### **Progressive Profiling**
```typescript
// Collect critical data first, enhance profile later
const criticalData = {
  name,
  type,
  industry,
  company_size
};

// Enhanced data can be collected in follow-up flows
const enhancedData = {
  customer_profile: { /* detailed business info */ },
  marketing_profile: { /* attribution data */ }
};
```

### 6. **Error Handling & Fallbacks**

```typescript
try {
  const response = await createOrganization(comprehensiveData);
  // Handle success
} catch (error) {
  if (error.status === 400) {
    // Validation error - show specific field errors
    showFieldErrors(error.details);
  } else if (error.status === 500) {
    // Server error - fallback to basic creation
    try {
      const basicResponse = await createOrganization({
        name: formData.name,
        type: formData.type,
        industry: formData.industry
      });
      showSuccessWithWarning('Organization created, but some details could not be saved');
    } catch (fallbackError) {
      showError('Unable to create organization. Please try again.');
    }
  }
}
```

### 7. **Implementation Checklist**

#### **Phase 1: Quick Fix (Immediate)**
- [ ] Update API endpoint URL (if needed - current should work)
- [ ] Test basic organization creation with existing data
- [ ] Verify authentication headers are correct

#### **Phase 2: Enhanced Form**
- [ ] Design multi-step form layout
- [ ] Implement form state management
- [ ] Add validation rules and error handling
- [ ] Create smart defaults and auto-suggestions

#### **Phase 3: Data Collection**
- [ ] Implement comprehensive data collection
- [ ] Add progressive profiling capability
- [ ] Create fallback mechanisms for partial data
- [ ] Add analytics tracking for completion rates

#### **Phase 4: UX Polish**
- [ ] Add loading states and progress indicators
- [ ] Implement form persistence between sessions
- [ ] Add helpful tooltips and explanations
- [ ] Optimize for mobile devices

### 8. **Testing Scenarios**

#### **Happy Path Testing**
1. Complete all form fields and submit
2. Skip optional sections and submit
3. Fill only required fields and submit

#### **Error Path Testing**
1. Submit with missing required fields
2. Submit with invalid data formats
3. Test network failure scenarios
4. Test with expired authentication

#### **Edge Case Testing**
1. Very long organization names
2. Special characters in text fields
3. International phone number formats
4. Non-English organization names

### 9. **Analytics & Tracking**

Track form completion rates to optimize the onboarding experience:

```typescript
// Track form progression
analytics.track('onboarding_step_completed', {
  step: 'company_profile',
  fields_completed: completedFields.length,
  fields_total: totalFields.length
});

// Track completion rates
analytics.track('organization_creation_attempted', {
  data_completeness: calculateCompleteness(formData),
  optional_sections_completed: optionalSections.length
});
```

## Business Value

This enhanced data collection provides:

1. **Customer Segmentation**: Size, industry, revenue-based insights
2. **Product Development**: Understanding use cases and pain points  
3. **Sales Intelligence**: Success metrics and integration needs
4. **Marketing Attribution**: Referral source tracking
5. **Support Optimization**: Technical requirements and team size insights
6. **Churn Prevention**: Understanding success metrics and goals

## Next Steps

1. **Implement Phase 1** for immediate 404 fix
2. **Design enhanced form UI** based on your design system
3. **Implement progressive data collection** to maximize completion rates
4. **Add analytics tracking** to measure success
5. **Test thoroughly** across different user scenarios

This implementation will transform your onboarding from basic organization creation to comprehensive customer intelligence gathering, providing valuable insights for business growth and customer success.