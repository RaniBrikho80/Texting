import { motion } from 'framer-motion';
import { ArrowRight, ArrowLeft, Crown, Star, Zap, CheckCircle2, ArrowUp, Users } from 'lucide-react';
import { ServiceType, SubscriptionPlan } from '../../types/subscription';

interface PlanTierSelectorProps {
  service: ServiceType;
  selectedPlan: SubscriptionPlan | null;
  billingCycle: 'monthly' | 'annual';
  onPlanSelect: (plan: SubscriptionPlan) => void;
  onBillingCycleChange: (cycle: 'monthly' | 'annual') => void;
  onNext: () => void;
  onBack: () => void;
  isRenewalFlow?: boolean;
  organizationName?: string;
}

// Define plans for each service type
const plansByService: Record<string, SubscriptionPlan[]> = {
  receptionist: [
    {
      id: 'ai-receptionist-starter',
      tier: 'starter',
      name: 'AI Receptionist Starter',
      price: 99,
      annualPrice: 1069, // Calculate with ~10% annual discount
      callsIncluded: 50,
      stripePriceId: 'price_1RcBNyC4Buinh5Qd7MmzChCs',
      stripeAnnualPriceId: null,
      features: [
        '50 calls per month',
        'Basic call routing',
        'Message taking',
        'Email notifications',
        '9-5 coverage'
      ]
    },
    {
      id: 'ai-receptionist-basic',
      tier: 'basic', 
      name: 'AI Receptionist Basic',
      price: 299,
      annualPrice: 3229,
      callsIncluded: 200,
      stripePriceId: 'price_1S18OfC4Buinh5QdECFYDIpZ',
      stripeAnnualPriceId: null,
      features: [
        '200 calls per month',
        'Advanced call routing',
        'Appointment scheduling',
        'CRM integration',
        '24/7 coverage',
        'Custom greetings'
      ],
      isPopular: true
    },
    {
      id: 'ai-receptionist-professional',
      tier: 'professional',
      name: 'AI Receptionist Professional',
      price: 899,
      annualPrice: 9709,
      callsIncluded: 600,
      stripePriceId: 'price_1S18PnC4Buinh5QdybhK6Dwe',
      stripeAnnualPriceId: null,
      features: [
        '600 calls per month',
        'Multi-location support',
        'Advanced analytics',
        'Priority support',
        'Custom integrations',
        'White-label options'
      ]
    },
    {
      id: 'ai-receptionist-enterprise',
      tier: 'enterprise',
      name: 'AI Receptionist Enterprise',
      price: 0,
      annualPrice: 0,
      callsIncluded: 0,
      stripePriceId: null,
      stripeAnnualPriceId: null,
      features: [
        'Unlimited calls',
        'Dedicated account manager',
        'Custom AI training',
        'Enterprise SLA',
        'Advanced security',
        'On-premise deployment'
      ],
      isEnterprise: true
    }
  ],
  custom_agents: [
    {
      id: 'custom-agents-starter',
      tier: 'starter',
      name: 'Starter',
      price: 159,
      annualPrice: 1590,
      callsIncluded: 50,
      stripePriceId: null, // Custom agents don't have predefined Stripe prices
      stripeAnnualPriceId: null,
      features: [
        '50 calls per month',
        'Basic custom workflows',
        'Standard AI training',
        'Simple integrations',
        'Email and chat support'
      ]
    },
    {
      id: 'custom-agents-basic',
      tier: 'basic', 
      name: 'Basic',
      price: 399,
      annualPrice: 3990,
      callsIncluded: 200,
      stripePriceId: null,
      stripeAnnualPriceId: null,
      features: [
        '200 calls per month',
        'Advanced custom workflows',
        'Industry-specific training',
        'Advanced integrations',
        'Custom knowledge base',
        'Analytics dashboard',
        'Priority support'
      ],
      isPopular: true
    },
    {
      id: 'custom-agents-professional',
      tier: 'professional',
      name: 'Professional',
      price: 1499,
      annualPrice: 14990,
      callsIncluded: 600,
      stripePriceId: null,
      stripeAnnualPriceId: null,
      features: [
        '600 calls per month',
        'Complex workflow automation',
        'Fully custom AI training',
        'Real-time optimization',
        'Advanced analytics',
        'Full API access',
        'Dedicated success manager'
      ]
    },
    {
      id: 'custom-agents-enterprise',
      tier: 'enterprise',
      name: 'Enterprise',
      price: 0,
      annualPrice: 0,
      callsIncluded: 0,
      stripePriceId: null,
      stripeAnnualPriceId: null,
      features: [
        'Unlimited calls',
        'Bespoke AI development',
        'Dedicated infrastructure',
        'Enterprise compliance',
        'White-label solutions',
        'Executive success manager'
      ],
      isEnterprise: true
    }
  ],
  outbound: [
    {
      id: 'outbound-campaigns-starter',
      tier: 'starter',
      name: 'Outbound Campaigns Starter',
      price: 249,
      annualPrice: 2689,
      callsIncluded: 1000,
      stripePriceId: 'price_1S18VWC4Buinh5QdbVzu84PA',
      stripeAnnualPriceId: null,
      features: [
        '1,000 calls per month',
        'Basic campaigns',
        'Lead upload',
        'Call scheduling',
        'Basic analytics'
      ]
    },
    {
      id: 'outbound-campaigns-basic',
      tier: 'basic', 
      name: 'Outbound Campaigns Basic',
      price: 799,
      annualPrice: 8629,
      callsIncluded: 3000,
      stripePriceId: 'price_1S18XIC4Buinh5QdYdhycua1',
      stripeAnnualPriceId: null,
      features: [
        '3,000 calls per month',
        'Advanced targeting',
        'A/B testing',
        'CRM integration',
        'Real-time analytics',
        'Custom scripts'
      ],
      isPopular: true
    },
    {
      id: 'outbound-campaigns-professional',
      tier: 'professional',
      name: 'Outbound Campaigns Professional',
      price: 1599,
      annualPrice: 17269,
      callsIncluded: 8000,
      stripePriceId: 'price_1S18YhC4Buinh5QdwNbQYjI3',
      stripeAnnualPriceId: null,
      features: [
        '8,000 calls per month',
        'Advanced AI personas',
        'Dynamic scripting',
        'Predictive analytics',
        'Multi-channel campaigns',
        'Priority support'
      ]
    },
    {
      id: 'outbound-campaigns-enterprise',
      tier: 'enterprise',
      name: 'Outbound Campaigns Enterprise',
      price: 0,
      annualPrice: 0,
      callsIncluded: 0,
      stripePriceId: null,
      stripeAnnualPriceId: null,
      features: [
        'Unlimited calls',
        'Custom AI development',
        'Dedicated infrastructure',
        'Advanced compliance',
        'White-label solution',
        'Enterprise SLA'
      ],
      isEnterprise: true
    }
  ]
};

export function PlanTierSelector({
  service,
  selectedPlan,
  billingCycle,
  onPlanSelect,
  onBillingCycleChange,
  onNext,
  onBack,
  isRenewalFlow = false,
  organizationName
}: PlanTierSelectorProps) {
  const plans = plansByService[service.id] || [];
  const Icon = service.icon;

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(price);
  };

  const calculateAnnualSavings = (monthlyPrice: number, annualPrice: number) => {
    if (monthlyPrice === 0) return 0;
    const annualMonthly = monthlyPrice * 12;
    const savings = annualMonthly - annualPrice;
    return Math.round((savings / annualMonthly) * 100);
  };

  return (
    <div className="space-y-12">
      {/* Service Context Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-4"
      >
        <div className="flex items-center justify-center gap-4 mb-6">
          <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${service.color.gradient} 
                        flex items-center justify-center shadow-lg`}>
            <Icon className="w-6 h-6 text-white" />
          </div>
          <div className="text-left">
            <h1 className="text-3xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
              {isRenewalFlow ? `Renew ${service.name}` : `${service.name} Plans`}
            </h1>
            <p className="text-lg text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
              {isRenewalFlow ? `Select a new plan for ${organizationName}` : service.tagline}
            </p>
          </div>
        </div>
        
        {isRenewalFlow && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 }}
            className="bg-blue-50/80 rounded-2xl p-6 border border-blue-200/60 max-w-2xl mx-auto"
          >
            <div className="flex items-center gap-3 justify-center">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
                <Users className="w-5 h-5 text-white" />
              </div>
              <div>
                <h3 className="font-semibold text-blue-900">Renewing for {organizationName}</h3>
                <p className="text-sm text-blue-700">Your new plan will take effect immediately</p>
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>

      {/* Billing Cycle Toggle */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex justify-center"
      >
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl border border-gray-200/60 
                      p-2 shadow-lg">
          <div className="flex items-center gap-2">
            <button
              onClick={() => onBillingCycleChange('monthly')}
              className={`px-6 py-3 rounded-xl font-semibold transition-all duration-200 ${
                billingCycle === 'monthly'
                  ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Monthly
            </button>
            <button
              onClick={() => onBillingCycleChange('annual')}
              className={`px-6 py-3 rounded-xl font-semibold transition-all duration-200 
                        flex items-center gap-2 ${
                billingCycle === 'annual'
                  ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Annual</span>
              <span className="px-2 py-1 bg-green-500 text-white text-xs rounded-full">
                Save 20%
              </span>
            </button>
          </div>
        </div>
      </motion.div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {plans.map((plan, index) => {
          const isSelected = selectedPlan?.id === plan.id;
          const currentPrice = billingCycle === 'annual' ? plan.annualPrice : plan.price;
          const annualSavings = calculateAnnualSavings(plan.price, plan.annualPrice);
          
          // Skip plans without Stripe price IDs unless they're enterprise or custom_agents
          if (!plan.isEnterprise && !plan.stripePriceId && service.id !== 'custom_agents') {
            return null;
          }
          
          return (
            <motion.div
              key={plan.id}
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.1 + 0.3 }}
              whileHover={{ y: -8, scale: 1.02 }}
              onClick={() => plan.isEnterprise ? null : onPlanSelect(plan)}
              className={`relative overflow-hidden rounded-3xl border-2 transition-all duration-300 cursor-pointer
                        ${isSelected 
                          ? `border-${service.color.primary} shadow-2xl` 
                          : 'border-gray-200 hover:border-gray-300 shadow-lg hover:shadow-xl'
                        }
                        ${plan.isPopular ? 'ring-4 ring-blue-500/20' : ''}
                        ${plan.isEnterprise ? 'bg-gradient-to-br from-gray-900 to-gray-800' : 'bg-white'}`}
            >
              {/* Popular Badge */}
              {plan.isPopular && (
                <div className="absolute top-4 right-4 z-10">
                  <div className="bg-gradient-to-r from-blue-500 to-indigo-600 text-white 
                                px-4 py-1 rounded-full text-sm font-bold shadow-lg
                                flex items-center gap-2">
                    <Star className="w-4 h-4" />
                    Most Popular
                  </div>
                </div>
              )}

              {/* Selection Indicator */}
              {isSelected && (
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  className="absolute top-4 right-4 z-10 w-6 h-6 bg-gradient-to-r from-blue-500 to-indigo-600 
                           rounded-full flex items-center justify-center shadow-lg"
                >
                  <CheckCircle2 className="w-4 h-4 text-white" />
                </motion.div>
              )}

              <div className={`p-8 space-y-6 ${plan.isEnterprise ? 'text-white' : ''}`}>
                {/* Plan Header */}
                <div className="space-y-2">
                  <h3 className={`text-xl font-bold ${plan.isEnterprise ? 'text-white' : 'text-gray-900'}`}>
                    {plan.name}
                  </h3>
                  
                  {!plan.isEnterprise ? (
                    <div className="space-y-2">
                      <div className="flex items-baseline gap-2">
                        <span className="text-4xl font-bold text-gray-900">
                          {formatPrice(currentPrice)}
                        </span>
                        <span className="text-gray-600">
                          /{billingCycle === 'annual' ? 'year' : 'month'}
                        </span>
                      </div>
                      
                      {billingCycle === 'annual' && annualSavings > 0 && (
                        <div className="flex items-center gap-2 text-green-600 text-sm font-semibold">
                          <ArrowUp className="w-4 h-4 rotate-45" />
                          Save {annualSavings}% annually
                        </div>
                      )}
                      
                      <div className="text-lg font-semibold text-gray-700">
                        {plan.callsIncluded.toLocaleString()} calls included
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="text-2xl font-bold text-white">
                        Custom Pricing
                      </div>
                      <div className="text-gray-300">
                        Tailored to your needs
                      </div>
                    </div>
                  )}
                </div>

                {/* Features List */}
                <div className="space-y-3">
                  {plan.features.map((feature, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.1 * idx + 0.5 }}
                      className="flex items-start gap-3"
                    >
                      <CheckCircle2 className={`w-4 h-4 flex-shrink-0 mt-0.5 ${
                        plan.isEnterprise ? 'text-yellow-400' : 'text-green-500'
                      }`} />
                      <span className={`text-sm ${
                        plan.isEnterprise ? 'text-gray-300' : 'text-gray-700'
                      }`}>
                        {feature}
                      </span>
                    </motion.div>
                  ))}
                </div>

                {/* CTA Button */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => plan.isEnterprise ? null : onPlanSelect(plan)}
                  disabled={plan.isEnterprise}
                  className={`w-full px-6 py-4 rounded-xl font-bold transition-all duration-200 
                            flex items-center justify-center gap-2 ${
                    plan.isEnterprise
                      ? 'bg-gradient-to-r from-yellow-500 to-yellow-600 text-gray-900 hover:from-yellow-600 hover:to-yellow-700'
                      : isSelected
                        ? `bg-gradient-to-r ${service.color.gradient} text-white shadow-lg`
                        : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                  }`}
                >
                  {plan.isEnterprise ? (
                    <>
                      <Crown className="w-5 h-5" />
                      Contact Sales
                    </>
                  ) : isSelected ? (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      Selected
                    </>
                  ) : (
                    <>
                      <Zap className="w-5 h-5" />
                      Select Plan
                    </>
                  )}
                </motion.button>
              </div>

              {/* Premium Overlay Effect */}
              {!plan.isEnterprise && (
                <motion.div
                  className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent 
                           opacity-0 hover:opacity-100 transition-opacity duration-300 rounded-3xl"
                />
              )}
            </motion.div>
          );
        })}
      </div>

      {/* Plan Comparison */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1 }}
        className="bg-white/80 backdrop-blur-xl rounded-2xl border border-gray-200/60 
                 p-8 shadow-lg text-center"
      >
        <h3 className="text-lg font-bold text-gray-900 mb-4">
          All plans include essential features
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm text-gray-600">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span>AI-powered conversations</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span>Real-time analytics</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span>24/7 support</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-green-500" />
            <span>SOC 2 compliance</span>
          </div>
        </div>
      </motion.div>

      {/* Navigation */}
      <div className="flex items-center justify-between pt-8">
        <motion.button
          onClick={onBack}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex items-center gap-2 px-6 py-3 text-gray-600 bg-white/80 
                   hover:bg-white border-2 border-gray-200 hover:border-gray-300 
                   rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                   backdrop-blur-sm font-semibold"
        >
          <ArrowLeft className="w-5 h-5" />
          {isRenewalFlow ? 'Back to Dashboard' : 'Back to Services'}
        </motion.button>

        <motion.button
          onClick={onNext}
          disabled={!selectedPlan || selectedPlan.isEnterprise}
          whileHover={{ scale: selectedPlan && !selectedPlan.isEnterprise ? 1.02 : 1 }}
          whileTap={{ scale: selectedPlan && !selectedPlan.isEnterprise ? 0.98 : 1 }}
          className={`flex items-center gap-2 px-8 py-3 rounded-xl font-bold 
                    transition-all duration-200 shadow-lg hover:shadow-xl
                    ${selectedPlan && !selectedPlan.isEnterprise
                      ? `bg-gradient-to-r ${service.color.gradient} text-white hover:opacity-95`
                      : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    }`}
        >
          Continue to Payment
          <ArrowRight className="w-5 h-5" />
        </motion.button>
      </div>
    </div>
  );
}