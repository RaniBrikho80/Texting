import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, Users, CreditCard, Settings, ChevronRight, ChevronLeft,
  Check, Sparkles, Shield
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
  plan: string;
  bypassPayment: boolean;
  customLimits: {
    maxUsers: number;
    maxCalls: number;
    maxAgents: number;
  };
  adminNotes: string;
}

const plans = [
  {
    id: 'starter',
    name: 'Starter',
    price: '$299/mo',
    features: [
      '1 AI Receptionist',
      '500 calls/month',
      '5 team members',
      'Basic analytics',
      'Email support'
    ],
    color: 'blue'
  },
  {
    id: 'professional',
    name: 'Professional',
    price: '$799/mo',
    features: [
      '3 AI Receptionists',
      '2,500 calls/month',
      '15 team members',
      'Advanced analytics',
      'Priority support',
      'Custom voices'
    ],
    color: 'purple',
    popular: true
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    price: '$2,499/mo',
    features: [
      'Unlimited AI Receptionists',
      '10,000 calls/month',
      'Unlimited team members',
      'White-label options',
      'Dedicated support',
      'API access',
      'Custom integrations'
    ],
    color: 'yellow'
  },
  {
    id: 'custom',
    name: 'Custom',
    price: 'Contact us',
    features: [
      'Everything in Enterprise',
      'Custom call limits',
      'Custom pricing',
      'SLA guarantee',
      'On-premise option'
    ],
    color: 'green'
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
    plan: 'professional',
    bypassPayment: false,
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
    { id: 3, name: 'Plan Selection', icon: CreditCard },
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
      const response = await fetch('/api/v1/admin/master-organizations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
        body: JSON.stringify(formData),
      });

      if (response.ok) {
        const data = await response.json();
        navigate(`/admin/organizations/${data.id}`);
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
                  { value: 'strategic', label: 'Strategic', description: 'VIP clients with highest priority' },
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
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {plans.map((plan) => (
                <motion.div
                  key={plan.id}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setFormData({ ...formData, plan: plan.id })}
                  className={`relative p-6 rounded-2xl border-2 cursor-pointer transition-all ${
                    formData.plan === plan.id
                      ? 'border-purple-500 bg-purple-600/10'
                      : 'border-slate-700/50 bg-slate-800/30 hover:border-slate-600'
                  }`}
                >
                  {plan.popular && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                      <span className="px-3 py-1 text-xs font-semibold bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-full">
                        Most Popular
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-semibold text-white">{plan.name}</h3>
                    {formData.plan === plan.id && (
                      <div className="w-6 h-6 rounded-full bg-purple-500 flex items-center justify-center">
                        <Check className="w-4 h-4 text-white" />
                      </div>
                    )}
                  </div>

                  <p className="text-2xl font-bold text-white mb-4">{plan.price}</p>

                  <ul className="space-y-2">
                    {plan.features.map((feature, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                        <span className="text-sm text-slate-300">{feature}</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              ))}
            </div>

            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/50">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.bypassPayment}
                  onChange={(e) => setFormData({ ...formData, bypassPayment: e.target.checked })}
                  className="w-5 h-5 rounded bg-slate-700 border-slate-600 text-purple-500 focus:ring-purple-500"
                />
                <div>
                  <p className="text-white font-medium">Bypass Payment Requirements</p>
                  <p className="text-sm text-amber-300">
                    As Master Admin, activate this organization without payment information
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