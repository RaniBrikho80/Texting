import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ArrowLeft, Building2, Loader2, CheckCircle2, AlertCircle, Users, BarChart3, Settings, Search } from 'lucide-react';
import { useOrganization } from '../../lib/context';
import { ServiceType, IndustryTemplate } from '../../types/subscription';

const INDUSTRY_TEMPLATES: IndustryTemplate[] = [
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

interface OrganizationSetupProps {
  subscriptionId?: string;
  organizationData: {
    name: string;
    type: string;
    phone?: string;
    website?: string;
  };
  onOrganizationDataChange: (data: Partial<{ name: string; type: string; phone?: string; website?: string }>) => void;
  onComplete: () => void;
  onBack: () => void;
}

const companySizeOptions = [
  { value: '1-10', label: '1-10 employees' },
  { value: '11-50', label: '11-50 employees' },
  { value: '51-200', label: '51-200 employees' },
  { value: '201-500', label: '201-500 employees' },
  { value: '500+', label: '500+ employees' }
];

const contactTitleOptions = [
  { value: 'CEO', label: 'CEO' },
  { value: 'CTO', label: 'CTO' },
  { value: 'Director', label: 'Director' },
  { value: 'Manager', label: 'Manager' },
  { value: 'Agent', label: 'Agent' },
  { value: 'Owner', label: 'Owner' },
  { value: 'Other', label: 'Other' }
];

const callVolumeOptions = [
  { value: '<100', label: 'Less than 100 calls/month' },
  { value: '100-500', label: '100-500 calls/month' },
  { value: '500-2000', label: '500-2000 calls/month' },
  { value: '2000-10000', label: '2000-10000 calls/month' },
  { value: '10000+', label: '10000+ calls/month' }
];

const useCaseOptions = [
  { value: 'sales', label: 'Sales calls' },
  { value: 'support', label: 'Customer support' },
  { value: 'marketing', label: 'Marketing campaigns' },
  { value: 'collections', label: 'Collections' },
  { value: 'appointments', label: 'Appointment setting' },
  { value: 'lead_qualification', label: 'Lead qualification' }
];

const referralSourceOptions = [
  { value: 'google', label: 'Google Search' },
  { value: 'referral', label: 'Referral from colleague' },
  { value: 'social', label: 'Social Media' },
  { value: 'partner', label: 'Partner/Integration' },
  { value: 'direct', label: 'Direct/Website' },
  { value: 'advertising', label: 'Online Advertising' },
  { value: 'content', label: 'Content/Blog' },
  { value: 'other', label: 'Other' }
];

export function OrganizationSetup({
  subscriptionId,
  organizationData,
  onOrganizationDataChange,
  onComplete,
  onBack
}: OrganizationSetupProps) {
  useOrganization();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('basic');
  const [isTransitioning, setIsTransitioning] = useState(false);

  // Basic Info Tab
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(INDUSTRY_TEMPLATES[0].id);
  const [organizationType] = useState<string>('small_business');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showSearch, setShowSearch] = useState(false);
  const [typewriterText, setTypewriterText] = useState('');
  
  // User Personal Info (organization admin)
  const [firstName, setFirstName] = useState<string>('');
  const [lastName, setLastName] = useState<string>('');

  // Company Details Tab
  const [companySize, setCompanySize] = useState<string>('');
  const [primaryContactTitle, setPrimaryContactTitle] = useState<string>('');
  const [annualRevenue, setAnnualRevenue] = useState<string>('');
  const [headquartersLocation, setHeadquartersLocation] = useState<string>('');
  const [targetMarket, setTargetMarket] = useState<string>('');
  const [businessType, setBusinessType] = useState<string>('');

  // Business Intelligence Tab
  const [expectedMonthlyCallVolume, setExpectedMonthlyCallVolume] = useState<string>('');
  const [currentSolution, setCurrentSolution] = useState<string>('');
  const [painPoints, setPainPoints] = useState<string[]>([]);
  const [successMetrics, setSuccessMetrics] = useState<string[]>([]);
  const [primaryUseCases, setPrimaryUseCases] = useState<string[]>([]);
  const [integrationNeeds, setIntegrationNeeds] = useState<string[]>([]);
  const [expectedTeamSize, setExpectedTeamSize] = useState<string>('');
  const [technicalContactEmail, setTechnicalContactEmail] = useState<string>('');
  const [hasExistingPhoneSystem, setHasExistingPhoneSystem] = useState<boolean>(false);
  const [referralSource, setReferralSource] = useState<string>('');

  // Preferences Tab
  const [marketingConsent, setMarketingConsent] = useState<boolean>(false);
  const [salesFollowUpConsent, setSalesFollowUpConsent] = useState<boolean>(false);
  
  // SMS Consent (10DLC compliant - optional, unchecked by default)
  const [smsConsent, setSmsConsent] = useState<boolean>(false);

  // Typewriter effect for search placeholder
  const searchPlaceholders = [
    "Search for your industry...",
    "Try 'law firm' or 'restaurant'...",
    "Find your business type...",
    "e.g. 'dental practice'..."
  ];
  
  // Clear typewriter text immediately when user starts typing
  useEffect(() => {
    if (searchQuery.length > 0) {
      setTypewriterText('');
    }
  }, [searchQuery]);

  // Restart typewriter when field becomes empty
  useEffect(() => {
    if (!showSearch) return;
    if (searchQuery.length > 0) return; // Don't run while user is typing
    
    const currentPlaceholder = searchPlaceholders[0];
    let currentIndex = 0;
    
    const typeWriter = () => {
      if (currentIndex < currentPlaceholder.length) {
        setTypewriterText(currentPlaceholder.slice(0, currentIndex + 1));
        currentIndex++;
        setTimeout(typeWriter, 25);
      }
    };
    
    setTypewriterText('');
    typeWriter();
  }, [showSearch, searchQuery]);

  // Helper function to get URL parameters for UTM tracking
  const getURLParameter = (name: string): string | undefined => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get(name) || undefined;
  };

  const handleTabChange = async (newTab: string) => {
    if (newTab !== activeTab) {
      setIsTransitioning(true);
      await new Promise(resolve => setTimeout(resolve, 150));
      setActiveTab(newTab);
      setIsTransitioning(false);
    }
  };

  const handleCheckboxChange = (value: string, checked: boolean, currentValues: string[], setter: (values: string[]) => void) => {
    if (checked) {
      setter([...currentValues, value]);
    } else {
      setter(currentValues.filter(v => v !== value));
    }
  };

  const formatPhoneNumber = (value: string) => {
    const phoneNumber = value.replace(/\D/g, '');
    if (phoneNumber.length <= 3) {
      return phoneNumber;
    } else if (phoneNumber.length <= 6) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3)}`;
    } else if (phoneNumber.length <= 10) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6)}`;
    }
    return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6, 10)}`;
  };

  const validateCurrentTab = () => {
    switch (activeTab) {
      case 'basic':
        return organizationData.name.trim() && organizationType && selectedTemplateId && firstName.trim() && lastName.trim();
      case 'company':
        return companySize && primaryContactTitle && organizationData.phone?.trim() && organizationData.website?.trim();
      case 'business':
        return expectedMonthlyCallVolume && primaryUseCases.length > 0;
      case 'preferences':
        return true; // Preferences are optional
      default:
        return true;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!organizationData.name.trim()) {
      setError('Organization name is required');
      return;
    }

    if (!selectedTemplateId) {
      setError('Please select an industry template');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication required');
      }

      // Structure data exactly as backend expects for the complete-organization-setup endpoint
      const requestPayload = {
        subscription_id: subscriptionId,
        organization_data: {
          // Core organization fields
          name: organizationData.name.trim(),
          type: organizationType,
          industry: INDUSTRY_TEMPLATES.find(t => t.id === selectedTemplateId)?.name,
          company_size: companySize || undefined,
          annual_revenue: annualRevenue || undefined,
          website_url: organizationData.website || undefined,
          headquarters_location: headquartersLocation || undefined,
          target_market: targetMarket,
          company_description: businessType.trim() || undefined,
          
          // Customer profile object
          customer_profile: {
            primary_contact_phone: organizationData.phone || undefined,
            primary_contact_title: primaryContactTitle || undefined,
            expected_monthly_call_volume: expectedMonthlyCallVolume || undefined,
            current_solution: currentSolution || undefined,
            pain_points: painPoints.length > 0 ? painPoints : undefined,
            success_metrics: successMetrics.length > 0 ? successMetrics : undefined,
            primary_use_cases: primaryUseCases.length > 0 ? primaryUseCases : undefined,
            integration_needs: integrationNeeds.length > 0 ? integrationNeeds : undefined,
            expected_team_size: expectedTeamSize ? parseInt(expectedTeamSize) : undefined,
            technical_contact_email: technicalContactEmail || undefined,
            has_existing_phone_system: hasExistingPhoneSystem,
          },
          
          // Marketing & SMS Consent
          marketing_consent: marketingConsent,
          sales_follow_up_consent: salesFollowUpConsent,
          sms_consent: smsConsent,
          referral_source: referralSource || undefined,
          
          // UTM tracking
          utm_source: getURLParameter('utm_source'),
          utm_medium: getURLParameter('utm_medium'),
          utm_campaign: getURLParameter('utm_campaign'),
          utm_term: getURLParameter('utm_term'),
          utm_content: getURLParameter('utm_content')
        },
        // User personal info for organization admin
        user_data: {
          first_name: firstName.trim(),
          last_name: lastName.trim()
        }
      };

      console.log('Submitting organization setup completion:', requestPayload);

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/onboarding/complete-organization-setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(requestPayload)
      });

      if (!response.ok) {
        let errorMessage = `Failed to complete organization setup: ${response.status} ${response.statusText}`;
        try {
          const errorData = await response.json();
          errorMessage = errorData.message || errorData.error || errorMessage;
        } catch (parseError) {
          // If response has no JSON body, use the status-based message
          console.warn('Could not parse error response:', parseError);
        }
        throw new Error(errorMessage);
      }

      const result = await response.json();
      console.log('Organization setup completion result:', result);
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to complete organization setup');
      }
      
      // Organization setup completed successfully
      onComplete();
    } catch (err) {
      console.error('Organization setup completion error:', err);
      setError(err instanceof Error ? err.message : 'Failed to complete organization setup');
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: 'basic', label: 'Basic Info', icon: Building2 },
    { id: 'company', label: 'Company Details', icon: Users },
    { id: 'business', label: 'Business Intelligence', icon: BarChart3 },
    { id: 'preferences', label: 'Preferences', icon: Settings }
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-4"
      >
        <h1 className="text-3xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          Let's configure your {organizationData.name || 'organization'}
        </h1>
        <p className="text-lg text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
          Complete your organization setup to get started
        </p>
      </motion.div>

      {/* Tab Navigation */}
      <div className="bg-slate-900/80 backdrop-blur-xl rounded-2xl border border-slate-700/50 
                    shadow-[0_8px_32px_rgba(0,0,0,0.4)] overflow-hidden">
        <div className="flex border-b border-slate-700/50">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            
            return (
              <motion.button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`flex-1 flex items-center justify-center gap-3 px-6 py-4 
                          font-semibold transition-all duration-300 ${
                  isActive
                    ? 'bg-slate-700/50 text-white border-b-2 border-cyan-400'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="hidden sm:block">{tab.label}</span>
              </motion.button>
            );
          })}
        </div>

        {/* Tab Content */}
        <form onSubmit={handleSubmit} className="p-8">
          <AnimatePresence mode="wait">
            {!isTransitioning && (
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.3 }}
                className="space-y-6"
              >
                {/* Basic Info Tab */}
                {activeTab === 'basic' && (
                  <div className="space-y-6">
                    {/* User Personal Info Section */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-semibold text-slate-300 mb-3">
                          First Name <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                                   transition-all duration-300"
                          placeholder="Enter your first name"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-300 mb-3">
                          Last Name <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="text"
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                                   transition-all duration-300"
                          placeholder="Enter your last name"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-300 mb-3">
                        Organization Name <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={organizationData.name}
                        onChange={(e) => onOrganizationDataChange({ name: e.target.value })}
                        className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                                 transition-all duration-300"
                        placeholder="Enter your organization name"
                        required
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-300 mb-3">
                        Industry <span className="text-red-400">*</span>
                      </label>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {INDUSTRY_TEMPLATES.map((template) => (
                          <motion.button
                            key={template.id}
                            type="button"
                            onClick={() => setSelectedTemplateId(template.id)}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className={`p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                              selectedTemplateId === template.id
                                ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                                : 'border-slate-600/50 bg-slate-700/30 text-slate-300 hover:border-slate-500/60'
                            }`}
                          >
                            <div className="font-medium mb-1">{template.name}</div>
                            <div className="text-sm text-slate-400">{template.description}</div>
                          </motion.button>
                        ))}
                      </div>
                      
                      {/* Search for more industries */}
                      <div className="mt-6">
                        {!showSearch ? (
                          <motion.button
                            type="button"
                            onClick={() => setShowSearch(true)}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className="w-full p-4 border-2 border-dashed border-slate-600/50 rounded-xl
                                     text-slate-400 hover:border-slate-500/60 hover:text-slate-300
                                     transition-all duration-200 flex items-center justify-center gap-2"
                          >
                            <Search className="w-5 h-5" />
                            <span>Search for more industries</span>
                          </motion.button>
                        ) : (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            className="space-y-4"
                          >
                            <div className="relative">
                              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                              <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-12 pr-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                         text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                                         transition-all duration-300"
                                placeholder={typewriterText}
                                autoFocus
                              />
                            </div>
                            
                            {searchQuery && (
                              <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-600/30">
                                <p className="text-slate-400 text-sm mb-2">Industry library coming soon...</p>
                                <p className="text-slate-500 text-xs">
                                  We're building a comprehensive library of hundreds of industry templates.
                                  For now, please select from the available options above.
                                </p>
                              </div>
                            )}
                            
                            <button
                              type="button"
                              onClick={() => {
                                setShowSearch(false);
                                setSearchQuery('');
                              }}
                              className="text-slate-400 hover:text-slate-300 text-sm transition-colors"
                            >
                              ← Back to industry selection
                            </button>
                          </motion.div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Company Details Tab */}
                {activeTab === 'company' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-semibold text-slate-300 mb-3">
                          Company Size <span className="text-red-400">*</span>
                        </label>
                        <select
                          value={companySize}
                          onChange={(e) => setCompanySize(e.target.value)}
                          className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white focus:border-cyan-400 focus:outline-none
                                   transition-all duration-300"
                          required
                        >
                          <option value="" className="bg-slate-700">Select company size...</option>
                          {companySizeOptions.map(option => (
                            <option key={option.value} value={option.value} className="bg-slate-700">
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-300 mb-3">
                          Primary Contact Title <span className="text-red-400">*</span>
                        </label>
                        <select
                          value={primaryContactTitle}
                          onChange={(e) => setPrimaryContactTitle(e.target.value)}
                          className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white focus:border-cyan-400 focus:outline-none
                                   transition-all duration-300"
                          required
                        >
                          <option value="" className="bg-slate-700">Select your title...</option>
                          {contactTitleOptions.map(option => (
                            <option key={option.value} value={option.value} className="bg-slate-700">
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <label className="block text-sm font-semibold text-slate-300 mb-3">
                          Phone Number <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="tel"
                          value={organizationData.phone || ''}
                          onChange={(e) => onOrganizationDataChange({ phone: formatPhoneNumber(e.target.value) })}
                          className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                                   transition-all duration-300 font-mono"
                          placeholder="(555) 123-4567"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-slate-300 mb-3">
                          Website <span className="text-red-400">*</span>
                        </label>
                        <input
                          type="url"
                          value={organizationData.website || ''}
                          onChange={(e) => onOrganizationDataChange({ website: e.target.value })}
                          className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                                   transition-all duration-300"
                          placeholder="https://www.example.com"
                          required
                        />
                      </div>
                    </div>

                    {/* SMS Consent Section - 10DLC Compliant */}
                    <div className="mt-6 p-4 bg-slate-800/50 border border-slate-600/30 rounded-xl">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={smsConsent}
                          onChange={(e) => setSmsConsent(e.target.checked)}
                          className="mt-1 w-5 h-5 rounded border-slate-500 bg-slate-700 text-cyan-500 
                                   focus:ring-cyan-400 focus:ring-offset-0 cursor-pointer
                                   transition-all duration-200"
                        />
                        <div className="flex-1">
                          <span className="text-sm font-medium text-slate-200 group-hover:text-white transition-colors">
                            Text me updates and notifications
                          </span>
                          <p className="mt-2 text-xs text-slate-400 leading-relaxed">
                            By checking this box, you agree to receive SMS notifications and updates from lojiq AI 
                            at the phone number provided. Message frequency may vary. Standard Message and Data Rates 
                            may apply. Reply STOP to opt out. Reply HELP for help. We will not share mobile information 
                            with third parties for promotional or marketing purposes. 
                            View our{' '}
                            <a 
                              href="/privacy-policy" 
                              target="_blank" 
                              className="text-cyan-400 hover:text-cyan-300 underline"
                            >
                              Privacy Policy
                            </a>{' '}
                            and{' '}
                            <a 
                              href="/terms-of-service" 
                              target="_blank" 
                              className="text-cyan-400 hover:text-cyan-300 underline"
                            >
                              Terms of Service
                            </a>.
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>
                )}

                {/* Business Intelligence Tab */}
                {activeTab === 'business' && (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-300 mb-3">
                        Expected Monthly Call Volume <span className="text-red-400">*</span>
                      </label>
                      <select
                        value={expectedMonthlyCallVolume}
                        onChange={(e) => setExpectedMonthlyCallVolume(e.target.value)}
                        className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-cyan-400 focus:outline-none
                                 transition-all duration-300"
                        required
                      >
                        <option value="" className="bg-slate-700">Select expected call volume...</option>
                        {callVolumeOptions.map(option => (
                          <option key={option.value} value={option.value} className="bg-slate-700">
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-300 mb-3">
                        Primary Use Cases <span className="text-red-400">*</span>
                      </label>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {useCaseOptions.map((option) => (
                          <label key={option.value} className="flex items-center gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={primaryUseCases.includes(option.value)}
                              onChange={(e) => handleCheckboxChange(option.value, e.target.checked, primaryUseCases, setPrimaryUseCases)}
                              className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
                            />
                            <span className="text-slate-300 text-sm">{option.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Preferences Tab */}
                {activeTab === 'preferences' && (
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-300 mb-3">
                        How did you hear about us?
                      </label>
                      <select
                        value={referralSource}
                        onChange={(e) => setReferralSource(e.target.value)}
                        className="w-full px-6 py-4 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-cyan-400 focus:outline-none
                                 transition-all duration-300"
                      >
                        <option value="" className="bg-slate-700">Select source...</option>
                        {referralSourceOptions.map(option => (
                          <option key={option.value} value={option.value} className="bg-slate-700">
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-4">
                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={marketingConsent}
                          onChange={(e) => setMarketingConsent(e.target.checked)}
                          className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500 mt-1"
                        />
                        <div>
                          <span className="text-slate-300 text-sm font-medium">
                            I'd like to receive marketing updates and product announcements
                          </span>
                          <p className="text-slate-400 text-xs mt-1">
                            Get the latest features, tips, and industry insights (you can unsubscribe anytime)
                          </p>
                        </div>
                      </label>

                      <label className="flex items-start gap-3 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={salesFollowUpConsent}
                          onChange={(e) => setSalesFollowUpConsent(e.target.checked)}
                          className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500 mt-1"
                        />
                        <div>
                          <span className="text-slate-300 text-sm font-medium">
                            I'm open to follow-up from the sales team for optimization and expansion opportunities
                          </span>
                          <p className="text-slate-400 text-xs mt-1">
                            Our team can help you maximize your ROI and explore additional features
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Error Display */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 p-4 bg-red-500/20 border border-red-400/50
                       text-red-300 rounded-xl mt-6"
            >
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
            </motion.div>
          )}

          {/* Navigation */}
          <div className="flex items-center justify-between pt-8 mt-8 border-t border-slate-700/50">
            {activeTab === 'basic' ? (
              <div />
            ) : (
              <motion.button
                type="button"
                onClick={() => {
                  const tabOrder = ['basic', 'company', 'business', 'preferences'];
                  const currentIndex = tabOrder.indexOf(activeTab);
                  if (currentIndex > 0) {
                    handleTabChange(tabOrder[currentIndex - 1]);
                  }
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-6 py-3 text-slate-300 bg-slate-700/50 
                         hover:bg-slate-600/50 border border-slate-600/50 hover:border-slate-500/50 
                         rounded-xl transition-all duration-200 font-medium"
              >
                <ArrowLeft className="w-5 h-5" />
                Previous
              </motion.button>
            )}

            {activeTab === 'preferences' ? (
              <motion.button
                type="submit"
                disabled={loading || !validateCurrentTab()}
                whileHover={{ scale: loading ? 1 : 1.02 }}
                whileTap={{ scale: loading ? 1 : 0.98 }}
                className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 
                         text-white rounded-xl hover:from-cyan-600 hover:to-blue-700 
                         transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                         shadow-lg hover:shadow-xl font-semibold"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Creating Organization...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    Complete Setup
                  </>
                )}
              </motion.button>
            ) : (
              <motion.button
                type="button"
                onClick={() => {
                  if (!validateCurrentTab()) {
                    setError('Please fill in all required fields');
                    return;
                  }
                  const tabOrder = ['basic', 'company', 'business', 'preferences'];
                  const currentIndex = tabOrder.indexOf(activeTab);
                  if (currentIndex < tabOrder.length - 1) {
                    handleTabChange(tabOrder[currentIndex + 1]);
                  }
                }}
                disabled={!validateCurrentTab()}
                whileHover={{ scale: validateCurrentTab() ? 1.02 : 1 }}
                whileTap={{ scale: validateCurrentTab() ? 0.98 : 1 }}
                className="flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 
                         text-white rounded-xl hover:from-cyan-600 hover:to-blue-700 
                         transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                         shadow-lg hover:shadow-xl font-semibold"
              >
                Next
                <ArrowRight className="w-5 h-5" />
              </motion.button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}