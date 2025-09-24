import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, Users, CreditCard, Settings, ChevronRight, ChevronLeft,
  Check, Sparkles, Shield, Bot, Megaphone, PhoneIncoming, Crown, CheckCircle2, Star, DollarSign
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface OrganizationData {
  name: string;
  industry: string;
  description: string;
  clientTier: string;
  ownerEmail: string;
  ownerName: string;
  phoneNumber: string;
  website: string;
  serviceType: 'receptionist' | 'custom_agents' | 'outbound' | 'enterprise';
  planTier: 'starter' | 'basic' | 'professional' | 'enterprise';
  billingCycle: 'monthly' | 'annual';
  stripePriceId: string | null;
  bypassPayment: boolean;
  enterpriseConfig: {
    perMinuteRateCents: number;
    servicesIncluded: string[];
    noLimits: boolean;
    billingModel: 'per_minute' | 'subscription';
  } | null;
  customLimits: {
    maxUsers: number;
    maxCalls: number;
    maxAgents: number;
  };
  adminNotes: string;
}

const services = [
  {
    id: 'receptionist',
    name: 'AI Receptionist',
    tagline: 'Never Miss a Call Again',
    description: 'Your 24/7 professional virtual receptionist that handles calls, takes messages, and routes customers intelligently.',
    icon: Bot,
    color: {
      primary: '#3B82F6',
      gradient: 'from-blue-500 to-blue-600',
    },
    available: true,
    plans: [
      { 
        tier: 'starter', 
        name: 'Starter', 
        price: 99, 
        annualPrice: 1069, 
        calls: 50, 
        stripePriceId: 'price_1RcBNyC4Buinh5Qd7MmzChCs',
        stripePriceIdAnnual: 'price_1RcBNyC4Buinh5Qd7MmzChCs_annual'
      },
      { 
        tier: 'basic', 
        name: 'Basic', 
        price: 299, 
        annualPrice: 3229, 
        calls: 200, 
        stripePriceId: 'price_1S18OfC4Buinh5QdECFYDIpZ',
        stripePriceIdAnnual: 'price_1S18OfC4Buinh5QdECFYDIpZ_annual',
        popular: true 
      },
      { 
        tier: 'professional', 
        name: 'Professional', 
        price: 899, 
        annualPrice: 9709, 
        calls: 600, 
        stripePriceId: 'price_1S18PnC4Buinh5QdybhK6Dwe',
        stripePriceIdAnnual: 'price_1S18PnC4Buinh5QdybhK6Dwe_annual'
      }
    ]
  },
  {
    id: 'outbound',
    name: 'Outbound Campaigns',
    tagline: 'Scale Your Sales and Follow-ups',
    description: 'Automated outbound calling campaigns that qualify leads, book appointments, and drive conversions.',
    icon: Megaphone,
    color: {
      primary: '#8B5CF6',
      gradient: 'from-purple-500 to-purple-600',
    },
    available: true,
    plans: [
      { 
        tier: 'starter', 
        name: 'Starter', 
        price: 249, 
        annualPrice: 2689, 
        calls: 1000, 
        stripePriceId: 'price_1S18VWC4Buinh5QdbVzu84PA',
        stripePriceIdAnnual: 'price_1S18VWC4Buinh5QdbVzu84PA_annual'
      },
      { 
        tier: 'basic', 
        name: 'Basic', 
        price: 799, 
        annualPrice: 8629, 
        calls: 3000, 
        stripePriceId: 'price_1S18XIC4Buinh5QdYdhycua1',
        stripePriceIdAnnual: 'price_1S18XIC4Buinh5QdYdhycua1_annual',
        popular: true 
      },
      { 
        tier: 'professional', 
        name: 'Professional', 
        price: 1599, 
        annualPrice: 17269, 
        calls: 8000, 
        stripePriceId: 'price_1S18YhC4Buinh5QdwNbQYjI3',
        stripePriceIdAnnual: 'price_1S18YhC4Buinh5QdwNbQYjI3_annual'
      }
    ]
  },
  {
    id: 'custom_agents',
    name: 'Custom Agents',
    tagline: 'Tailored AI for Your Unique Needs',
    description: 'Custom-built AI agents designed specifically for your business processes, handling complex workflows and specialized customer interactions.',
    icon: PhoneIncoming,
    color: {
      primary: '#10B981',
      gradient: 'from-emerald-500 to-emerald-600',
    },
    available: false,
    plans: [
      { 
        tier: 'starter', 
        name: 'Starter', 
        price: 159, 
        annualPrice: 1590, 
        calls: 50, 
        stripePriceId: null,
        stripePriceIdAnnual: null
      },
      { 
        tier: 'basic', 
        name: 'Basic', 
        price: 399, 
        annualPrice: 3990, 
        calls: 200, 
        stripePriceId: null,
        stripePriceIdAnnual: null,
        popular: true 
      },
      { 
        tier: 'professional', 
        name: 'Professional', 
        price: 1499, 
        annualPrice: 14990, 
        calls: 600, 
        stripePriceId: null,
        stripePriceIdAnnual: null
      }
    ]
  },
  {
    id: 'enterprise',
    name: 'Enterprise Account',
    tagline: 'All Services with Per-Minute Billing',
    description: 'Access to all AI services with flexible per-minute billing, no limits, and dedicated enterprise support.',
    icon: Crown,
    color: {
      primary: '#F59E0B',
      gradient: 'from-yellow-500 to-yellow-600',
    },
    available: true,
    isEnterprise: true
  }
];

const CreateOrganizationWizard: React.FC = () => {
  const navigate = useNavigate();
  const [currentStep, setCurrentStep] = useState(1);
  const [formData, setFormData] = useState<OrganizationData>({
    name: '',
    industry: '',
    description: '',
    clientTier: 'standard',
    ownerEmail: '',
    ownerName: '',
    phoneNumber: '',
    website: '',
    serviceType: 'receptionist',
    planTier: 'basic',
    billingCycle: 'monthly',
    stripePriceId: null,
    bypassPayment: false,
    enterpriseConfig: null,
    customLimits: {
      maxUsers: 15,
      maxCalls: 2500,
      maxAgents: 3
    },
    adminNotes: ''
  });

  const steps = [
    { id: 1, name: 'Organization Info', icon: Building2 },
    { id: 2, name: 'Owner Details', icon: Users },
    { id: 3, name: 'Service & Billing', icon: CreditCard },
    { id: 4, name: 'Advanced Settings', icon: Settings }
  ];

  const handleNext = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handleBack = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    try {
      // Validate subscription configuration
      if (formData.serviceType === 'enterprise') {
        // Enterprise accounts must have enterprise config and bypass payment
        if (!formData.enterpriseConfig || !formData.bypassPayment) {
          alert('Enterprise accounts require enterprise configuration and payment bypass.');
          return;
        }
        // Enterprise accounts should not have Stripe Price IDs
        if (formData.stripePriceId) {
          alert('Enterprise accounts should not have Stripe Price IDs. Please contact support.');
          return;
        }
      } else {
        // Non-enterprise accounts must have valid Stripe Price IDs
        if (!formData.stripePriceId && !formData.bypassPayment) {
          alert('Please select a plan or enable payment bypass for this organization.');
          return;
        }
        // Non-enterprise accounts should not have enterprise config
        if (formData.enterpriseConfig) {
          alert('Non-enterprise services should not have enterprise configuration.');
          return;
        }
      }

      // Format the data for the backend
      const submissionData = {
        name: formData.name,
        industry: formData.industry,
        description: formData.description,
        clientTier: formData.clientTier,
        ownerEmail: formData.ownerEmail,
        ownerName: formData.ownerName,
        phoneNumber: formData.phoneNumber,
        website: formData.website,
        
        // Subscription configuration
        subscription: {
          serviceType: formData.serviceType,
          planTier: formData.planTier,
          billingCycle: formData.billingCycle,
          stripePriceId: formData.stripePriceId,
          bypassPayment: formData.bypassPayment
        },
        
        // Enterprise billing config if applicable
        enterpriseConfig: formData.enterpriseConfig,
        
        // Custom limits and admin notes
        customLimits: formData.customLimits,
        adminNotes: formData.adminNotes
      };

      const response = await fetch('/api/v1/admin/master-organizations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
        body: JSON.stringify(submissionData),
      });

      if (response.ok) {
        const data = await response.json();
        navigate(`/admin/organizations/${data.id}`);
      } else {
        const errorData = await response.json();
        console.error('Failed to create organization:', errorData);
      }
    } catch (error) {
      console.error('Failed to create organization:', error);
    }
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Organization Name *
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                placeholder="Enter organization name"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Industry *
              </label>
              <select
                value={formData.industry}
                onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white focus:outline-none focus:border-purple-500 transition-all"
              >
                <option value="">Select industry</option>
                <option value="law">Law Firm</option>
                <option value="mortgage">Mortgage</option>
                <option value="real-estate">Real Estate</option>
                <option value="healthcare">Healthcare</option>
                <option value="finance">Finance</option>
                <option value="technology">Technology</option>
                <option value="retail">Retail</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Client Tier
                <span className="text-xs text-slate-500 block mt-1">Internal priority level for support and account management</span>
              </label>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { value: 'elite', label: 'Elite', description: 'VIP clients with highest priority' },
                  { value: 'priority', label: 'Priority', description: 'Important clients with enhanced support' },
                  { value: 'standard', label: 'Standard', description: 'Regular business clients' },
                  { value: 'trial', label: 'Trial', description: 'New or trial clients' }
                ].map((tier) => (
                  <button
                    key={tier.value}
                    onClick={() => setFormData({ ...formData, clientTier: tier.value })}
                    className={`p-4 rounded-xl border transition-all text-left ${
                      formData.clientTier === tier.value
                        ? 'bg-purple-600/20 border-purple-500 text-purple-300'
                        : 'bg-slate-800/50 border-slate-700/50 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    <div className="font-medium">{tier.label}</div>
                    <div className="text-xs text-slate-500 mt-1">{tier.description}</div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                rows={3}
                placeholder="Brief description of the organization"
              />
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Owner Name *
                </label>
                <input
                  type="text"
                  value={formData.ownerName}
                  onChange={(e) => setFormData({ ...formData, ownerName: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Owner Email *
                </label>
                <input
                  type="email"
                  value={formData.ownerEmail}
                  onChange={(e) => setFormData({ ...formData, ownerEmail: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                  placeholder="john@example.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Phone Number
              </label>
              <input
                type="tel"
                value={formData.phoneNumber}
                onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                placeholder="+1 (555) 123-4567"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Website
              </label>
              <input
                type="url"
                value={formData.website}
                onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                placeholder="https://example.com"
              />
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-8">
            {/* Service Type Selection */}
            <div>
              <h3 className="text-xl font-semibold text-white mb-6">Choose Service Type</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {services.map((service) => {
                  const Icon = service.icon;
                  return (
                    <motion.div
                      key={service.id}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        const newFormData = { ...formData, serviceType: service.id as any };
                        if (service.isEnterprise) {
                          newFormData.planTier = 'enterprise';
                          newFormData.bypassPayment = true;
                          newFormData.stripePriceId = null; // Clear any previous Stripe Price ID
                          newFormData.enterpriseConfig = {
                            perMinuteRateCents: 22,
                            servicesIncluded: ['ai_receptionist', 'outbound_campaigns', 'custom_agents'],
                            noLimits: true,
                            billingModel: 'per_minute'
                          };
                        } else {
                          newFormData.enterpriseConfig = null;
                          // Reset to basic plan and clear enterprise settings
                          newFormData.planTier = 'basic';
                          newFormData.bypassPayment = false;
                          
                          // Set appropriate Stripe Price ID for the new service
                          const basicPlan = service.plans?.find(p => p.tier === 'basic');
                          if (basicPlan && !basicPlan.isEnterprise) {
                            newFormData.stripePriceId = newFormData.billingCycle === 'annual' 
                              ? basicPlan.stripePriceIdAnnual 
                              : basicPlan.stripePriceId;
                          }
                        }
                        setFormData(newFormData);
                      }}
                      className={`relative p-6 rounded-2xl border-2 cursor-pointer transition-all ${
                        formData.serviceType === service.id
                          ? `border-purple-500 bg-gradient-to-br ${service.color.gradient}/10`
                          : 'border-slate-700/50 bg-slate-800/30 hover:border-slate-600'
                      } ${!service.available ? 'opacity-60' : ''}`}
                    >
                      {!service.available && (
                        <div className="absolute -top-3 left-4">
                          <span className="px-3 py-1 text-xs font-semibold bg-slate-600 text-slate-300 rounded-full">
                            Coming Soon
                          </span>
                        </div>
                      )}

                      <div className="flex items-start justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <div className={`p-3 rounded-xl bg-gradient-to-br ${service.color.gradient}`}>
                            <Icon className="w-6 h-6 text-white" />
                          </div>
                          <div>
                            <h4 className="text-lg font-semibold text-white">{service.name}</h4>
                            <p className="text-sm font-medium" style={{ color: service.color.primary }}>
                              {service.tagline}
                            </p>
                          </div>
                        </div>
                        {formData.serviceType === service.id && (
                          <div className="w-6 h-6 rounded-full flex items-center justify-center" 
                               style={{ backgroundColor: service.color.primary }}>
                            <Check className="w-4 h-4 text-white" />
                          </div>
                        )}
                      </div>

                      <p className="text-sm text-slate-300 leading-relaxed">
                        {service.description}
                      </p>
                    </motion.div>
                  );
                })}
              </div>
            </div>

            {/* Plan Tier Selection - Only show if not enterprise */}
            {formData.serviceType !== 'enterprise' && (
              <div>
                <h3 className="text-xl font-semibold text-white mb-6">Select Plan Tier</h3>
                <div className="space-y-4">
                  {/* Billing Cycle Toggle */}
                  <div className="flex items-center justify-center mb-6">
                    <div className="flex items-center bg-slate-800/50 rounded-xl p-1">
                      <button
                        onClick={() => {
                          const newFormData = { ...formData, billingCycle: 'monthly' };
                          // Update stripe price ID when billing cycle changes
                          const currentService = services.find(s => s.id === formData.serviceType);
                          const currentPlan = currentService?.plans?.find(p => p.tier === formData.planTier);
                          if (currentPlan && !currentPlan.isEnterprise) {
                            newFormData.stripePriceId = currentPlan.stripePriceId;
                          }
                          setFormData(newFormData);
                        }}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                          formData.billingCycle === 'monthly'
                            ? 'bg-purple-500 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Monthly
                      </button>
                      <button
                        onClick={() => {
                          const newFormData = { ...formData, billingCycle: 'annual' };
                          // Update stripe price ID when billing cycle changes
                          const currentService = services.find(s => s.id === formData.serviceType);
                          const currentPlan = currentService?.plans?.find(p => p.tier === formData.planTier);
                          if (currentPlan && !currentPlan.isEnterprise) {
                            newFormData.stripePriceId = currentPlan.stripePriceIdAnnual;
                          }
                          setFormData(newFormData);
                        }}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                          formData.billingCycle === 'annual'
                            ? 'bg-purple-500 text-white'
                            : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Annual <span className="text-green-400 text-xs ml-1">(Save 10%)</span>
                      </button>
                    </div>
                  </div>

                  {/* Plan Tiers */}
                  {services.find(s => s.id === formData.serviceType)?.plans && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                      {services.find(s => s.id === formData.serviceType)!.plans!
                        .filter(plan => !plan.isEnterprise) // Remove Enterprise tier from non-enterprise services
                        .map((plan) => (
                        <motion.div
                          key={plan.tier}
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.98 }}
                          onClick={() => {
                            const isAvailable = services.find(s => s.id === formData.serviceType)?.available;
                            if (!isAvailable && !plan.isEnterprise) return;
                            
                            setFormData({ 
                              ...formData, 
                              planTier: plan.tier as any,
                              stripePriceId: formData.billingCycle === 'annual' 
                                ? plan.stripePriceIdAnnual
                                : plan.stripePriceId
                            });
                          }}
                          className={`relative p-6 rounded-2xl border-2 cursor-pointer transition-all ${
                            formData.planTier === plan.tier
                              ? 'border-purple-500 bg-purple-600/10'
                              : 'border-slate-700/50 bg-slate-800/30 hover:border-slate-600'
                          } ${plan.isEnterprise ? 'border-yellow-500/50 bg-yellow-600/5' : ''}`}
                        >
                          {plan.popular && (
                            <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                              <span className="px-3 py-1 text-xs font-semibold bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-full">
                                Most Popular
                              </span>
                            </div>
                          )}

                          {plan.isEnterprise && (
                            <div className="absolute -top-3 right-4">
                              <Crown className="w-6 h-6 text-yellow-500" />
                            </div>
                          )}

                          <div className="flex items-center justify-between mb-4">
                            <h4 className="text-lg font-semibold text-white">{plan.name}</h4>
                            {formData.planTier === plan.tier && (
                              <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center">
                                <Check className="w-4 h-4 text-white" />
                              </div>
                            )}
                          </div>

                          <div className="mb-4">
                            {plan.isEnterprise ? (
                              <div>
                                <p className="text-2xl font-bold text-yellow-400">22¢/min</p>
                                <p className="text-sm text-slate-400">Per-minute billing</p>
                              </div>
                            ) : (
                              <div>
                                <p className="text-2xl font-bold text-white">
                                  ${formData.billingCycle === 'annual' ? plan.annualPrice : plan.price}
                                  <span className="text-base font-normal text-slate-400">/mo</span>
                                </p>
                                <p className="text-sm text-slate-400">
                                  {plan.calls === 0 ? 'Unlimited calls' : `${plan.calls.toLocaleString()} calls/month`}
                                </p>
                              </div>
                            )}
                          </div>

                          <div className="space-y-2">
                            {plan.isEnterprise ? (
                              <>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">All services included</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">No call limits</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">Dedicated support</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">Custom integrations</span>
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">
                                    {plan.calls === 0 ? 'Unlimited' : plan.calls.toLocaleString()} calls/month
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">
                                    {plan.tier === 'starter' ? '1 agent' : 
                                     plan.tier === 'basic' ? '3 agents' : 
                                     plan.tier === 'professional' ? '10 agents' : 'Unlimited agents'}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <CheckCircle2 className="w-4 h-4 text-green-400" />
                                  <span className="text-sm text-slate-300">
                                    {plan.tier === 'starter' ? 'Email support' : 
                                     plan.tier === 'basic' ? 'Priority support' : 'Dedicated support'}
                                  </span>
                                </div>
                              </>
                            )}
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Enterprise Configuration */}
            {formData.serviceType === 'enterprise' && formData.enterpriseConfig && (
              <div className="p-6 rounded-xl bg-yellow-500/10 border border-yellow-500/50">
                <h4 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <Crown className="w-5 h-5 text-yellow-500" />
                  Enterprise Configuration
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-slate-300 mb-2">Per-Minute Rate (Cents)</label>
                    <input
                      type="number"
                      value={formData.enterpriseConfig.perMinuteRateCents}
                      onChange={(e) => setFormData({
                        ...formData,
                        enterpriseConfig: {
                          ...formData.enterpriseConfig!,
                          perMinuteRateCents: parseInt(e.target.value) || 22
                        }
                      })}
                      className="w-full px-4 py-2 rounded-lg bg-slate-800/50 border border-slate-700/50 text-white"
                      min="1"
                    />
                  </div>
                  <div>
                    <label className="block text-sm text-slate-300 mb-2">Billing Model</label>
                    <select
                      value={formData.enterpriseConfig.billingModel}
                      onChange={(e) => setFormData({
                        ...formData,
                        enterpriseConfig: {
                          ...formData.enterpriseConfig!,
                          billingModel: e.target.value as 'per_minute' | 'subscription'
                        }
                      })}
                      className="w-full px-4 py-2 rounded-lg bg-slate-800/50 border border-slate-700/50 text-white"
                    >
                      <option value="per_minute">Per-Minute Billing</option>
                      <option value="subscription">Subscription + Overages</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Bypass Payment Option */}
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/50">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.bypassPayment}
                  onChange={(e) => setFormData({ ...formData, bypassPayment: e.target.checked })}
                  className="w-5 h-5 rounded bg-slate-700 border-slate-600 text-purple-500 focus:ring-purple-500"
                  disabled={formData.serviceType === 'enterprise'}
                />
                <div>
                  <p className="text-white font-medium">Bypass Payment Requirements</p>
                  <p className="text-sm text-amber-300">
                    {formData.serviceType === 'enterprise' 
                      ? 'Automatically enabled for Enterprise accounts - allows immediate activation with per-minute billing'
                      : 'As Master Admin, activate this organization without payment setup (for testing or special arrangements)'
                    }
                  </p>
                </div>
              </label>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-6">
            <div className="p-6 rounded-xl bg-slate-800/30 border border-slate-700/50">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                <Shield className="w-5 h-5 text-purple-400" />
                Custom Resource Limits
              </h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-1">
                    Maximum Users
                  </label>
                  <input
                    type="number"
                    value={formData.customLimits.maxUsers}
                    onChange={(e) => setFormData({
                      ...formData,
                      customLimits: { ...formData.customLimits, maxUsers: parseInt(e.target.value) }
                    })}
                    className="w-full px-4 py-2 rounded-lg bg-slate-900/50 border border-slate-700/50 text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm text-slate-400 mb-1">
                    Maximum Calls per Month
                  </label>
                  <input
                    type="number"
                    value={formData.customLimits.maxCalls}
                    onChange={(e) => setFormData({
                      ...formData,
                      customLimits: { ...formData.customLimits, maxCalls: parseInt(e.target.value) }
                    })}
                    className="w-full px-4 py-2 rounded-lg bg-slate-900/50 border border-slate-700/50 text-white"
                  />
                </div>

                <div>
                  <label className="block text-sm text-slate-400 mb-1">
                    Maximum AI Agents
                  </label>
                  <input
                    type="number"
                    value={formData.customLimits.maxAgents}
                    onChange={(e) => setFormData({
                      ...formData,
                      customLimits: { ...formData.customLimits, maxAgents: parseInt(e.target.value) }
                    })}
                    className="w-full px-4 py-2 rounded-lg bg-slate-900/50 border border-slate-700/50 text-white"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Internal Admin Notes
              </label>
              <textarea
                value={formData.adminNotes}
                onChange={(e) => setFormData({ ...formData, adminNotes: e.target.value })}
                className="w-full px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
                rows={4}
                placeholder="Notes about this organization (only visible to master admins)"
              />
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900/10 to-slate-900 p-6">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl font-bold text-white mb-2">
            Create New Organization
          </h1>
          <p className="text-slate-400">
            Set up a new organization with custom settings and overrides
          </p>
        </motion.div>

        {/* Progress Steps */}
        <div className="mb-8">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => {
              const Icon = step.icon;
              return (
                <div key={step.id} className="flex items-center flex-1">
                  <div className="flex flex-col items-center">
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ delay: index * 0.1 }}
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                        currentStep >= step.id
                          ? 'bg-gradient-to-br from-purple-500 to-pink-500'
                          : 'bg-slate-800 border-2 border-slate-700'
                      }`}
                    >
                      <Icon className={`w-6 h-6 ${
                        currentStep >= step.id ? 'text-white' : 'text-slate-400'
                      }`} />
                    </motion.div>
                    <span className={`mt-2 text-sm ${
                      currentStep >= step.id ? 'text-white' : 'text-slate-500'
                    }`}>
                      {step.name}
                    </span>
                  </div>
                  {index < steps.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-4 transition-all ${
                      currentStep > step.id ? 'bg-purple-500' : 'bg-slate-700'
                    }`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Form Content */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-8 mb-6"
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              {renderStepContent()}
            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* Navigation Buttons */}
        <div className="flex justify-between">
          <button
            onClick={handleBack}
            disabled={currentStep === 1}
            className={`px-6 py-3 rounded-xl flex items-center gap-2 transition-all ${
              currentStep === 1
                ? 'bg-slate-800/50 text-slate-500 cursor-not-allowed'
                : 'bg-slate-700/50 text-white hover:bg-slate-700'
            }`}
          >
            <ChevronLeft className="w-5 h-5" />
            Back
          </button>

          {currentStep < 4 ? (
            <button
              onClick={handleNext}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-pink-500 text-white flex items-center gap-2 hover:shadow-lg hover:shadow-purple-500/25 transition-all"
            >
              Next
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-500 text-white flex items-center gap-2 hover:shadow-lg hover:shadow-green-500/25 transition-all"
            >
              <Sparkles className="w-5 h-5" />
              Create Organization
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default CreateOrganizationWizard;