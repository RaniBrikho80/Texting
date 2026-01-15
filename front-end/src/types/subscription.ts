// Organization type import
interface Organization {
  id: string;
  name: string;
  // Add other fields as needed
}

// Subscription-specific types
export interface SubscriptionStatus {
  requiresSubscription: boolean;
  status: "new_user" | "active_subscriber" | "needs_renewal" | "incomplete_organization_setup" | 
          "paid_needs_organization" | "requires_org_approval" | "org_approval_rejected" | 
          "master_admin_access" | "development_bypass";
  reason: "no_organization" | "no_subscription" | "incomplete_organization_setup" | 
          "paid_needs_organization" | "requires_org_approval" | "org_approval_rejected" | null;
  userProfile: {
    system_role: string;
    organizations: Organization[];
    hasActiveSubscription: boolean;
    bypassedDueToRole: boolean;
  };
  subscriptionId?: string;
  submitted_at?: string;
  rejection_reason?: string;
  approval_status?: string;
  organization_id?: string;
  organization_name?: string;
}

export interface ServiceType {
  id: 'receptionist' | 'inbound' | 'outbound' | 'custom_agents' | 'enterprise';
  name: string;
  tagline: string;
  description: string;
  icon: React.ComponentType<any>;
  color: {
    primary: string;
    secondary: string;
    gradient: string;
    bg: string;
  };
  benefits: string[];
  useCases: string[];
  isEnterprise?: boolean;
}

export interface SubscriptionPlan {
  id: string;
  tier: 'starter' | 'basic' | 'professional';
  name: string;
  price: number;
  annualPrice: number;
  callsIncluded: number;
  features: string[];
  isPopular?: boolean;
  stripePriceId: string | null;
  stripeAnnualPriceId?: string | null;
}

export interface EnterpriseInterest {
  id?: string;
  organizationName: string;
  contactName: string;
  email: string;
  phone?: string;
  companySize: string;
  expectedCallVolume: string;
  useCase: string;
  additionalNotes?: string;
  status?: 'pending' | 'contacted' | 'converted' | 'closed';
  createdAt?: string;
}

export interface SubscriptionContext {
  selectedService: ServiceType | null;
  selectedPlan: SubscriptionPlan | null;
  billingCycle: 'monthly' | 'annual';
  currentStep: number;
  subscriptionId?: string;
  organizationData: {
    name: string;
    type: string;
    phone?: string;
    website?: string;
  };
}

export interface PaymentResult {
  success: boolean;
  subscriptionId?: string;
  organizationId?: string;
  error?: string;
  stripePaymentIntentId?: string;
  requires_action?: boolean;
  client_secret?: string;
}

export interface IndustryTemplate {
  id: string;
  name: string;
  description: string;
}