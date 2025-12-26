import { useState, useEffect, useMemo } from 'react';
import {
  Building2,
  MessageSquare,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  Loader2,
  RefreshCw,
  Edit,
  Clock,
  XCircle,
  CheckCircle2,
  Plus,
  Trash2,
  Sparkles,
  Shield,
  FileCheck,
  Send,
  Phone,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';

interface BusinessInfo {
  businessName: string;
  ein: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  website: string;
  vertical: string;
  email: string;
  phoneNumber: string;
  representativeFirstName: string;
  representativeLastName: string;
  representativeEmail: string;
  representativePhone: string;
  representativeJobTitle: string;
}

interface CampaignInfo {
  useCase: string;
  description: string;
  sampleMessages: string[];
  optInMethod: string;
  optInKeywords: string[];
  optOutKeywords: string[];
  helpKeywords: string[];
  helpMessage: string;
  stopMessage: string;
}

const STORAGE_KEY = 'a2p_wizard_data';

const US_STATES = [
  'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
  'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
  'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
  'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
  'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY',
];

const VERTICALS = [
  { value: 'PROFESSIONAL_SERVICES', label: 'Professional Services' },
  { value: 'REAL_ESTATE', label: 'Real Estate' },
  { value: 'HEALTHCARE', label: 'Healthcare' },
  { value: 'TECHNOLOGY', label: 'Technology' },
  { value: 'RETAIL', label: 'Retail' },
  { value: 'FINANCE', label: 'Finance' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'EDUCATION', label: 'Education' },
  { value: 'HOSPITALITY', label: 'Hospitality' },
  { value: 'AUTOMOTIVE', label: 'Automotive' },
  { value: 'NONPROFIT', label: 'Non-Profit' },
  { value: 'OTHER', label: 'Other' },
];

const USE_CASES = [
  { value: 'CUSTOMER_CARE', label: 'Customer Care', description: 'Account notifications, customer support, delivery updates' },
  { value: 'MARKETING', label: 'Marketing', description: 'Promotional content, sales, special offers' },
  { value: 'MIXED', label: 'Mixed', description: 'Combination of customer care and marketing' },
];

interface ComplianceStep {
  id: string;
  label: string;
  description: string;
  icon: any;
  status: 'completed' | 'in_progress' | 'pending';
}

export function A2PComplianceWizard() {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [existingRegistration, setExistingRegistration] = useState<any>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [polling, setPolling] = useState(false);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [showHero, setShowHero] = useState(true);
  const [resubmitting, setResubmitting] = useState(false);

  const [businessInfo, setBusinessInfo] = useState<BusinessInfo>({
    businessName: '',
    ein: '',
    address: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'US',
    website: '',
    vertical: '',
    email: '',
    phoneNumber: '',
    representativeFirstName: '',
    representativeLastName: '',
    representativeEmail: '',
    representativePhone: '',
    representativeJobTitle: '',
  });

  const [campaignInfo, setCampaignInfo] = useState<CampaignInfo>({
    useCase: '',
    description: '',
    sampleMessages: ['', '', ''],
    optInMethod: 'Double opt-in via web form',
    optInKeywords: ['START', 'YES', 'SUBSCRIBE'],
    optOutKeywords: ['STOP', 'END', 'UNSUBSCRIBE'],
    helpKeywords: ['HELP', 'INFO'],
    helpMessage: 'Reply STOP to unsubscribe or HELP for assistance.',
    stopMessage: 'You have been unsubscribed. Reply START to resubscribe.',
  });

  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Compute compliance checklist based on wizard progress and registration state
  const complianceChecklist = useMemo((): ComplianceStep[] => {
    const hasBusinessInfo = businessInfo.businessName && businessInfo.ein && businessInfo.address;
    const hasCampaignInfo = campaignInfo.useCase && campaignInfo.description;
    
    // A registration is only "submitted" if it has an active Trust Product SID (not draft/reset)
    const isDraftOrReset = existingRegistration?.overall_status === 'draft' || 
                           existingRegistration?.overall_status === 'not_started';
    const isSubmitted = existingRegistration !== null && 
                        existingRegistration.a2p_trust_product_sid && 
                        !isDraftOrReset;
    
    const isBrandApproved = existingRegistration?.trust_hub_brand_status?.includes('approved') || 
                            existingRegistration?.trust_hub_brand_status?.includes('verified');
    const isCampaignApproved = existingRegistration?.campaign_status?.includes('approved') || 
                               existingRegistration?.campaign_status === 'active';
    const isFullyApproved = existingRegistration?.texting_enabled === true;

    return [
      {
        id: 'business',
        label: 'Business Information',
        description: isDraftOrReset && existingRegistration?.trust_hub_business_name 
          ? 'Review and update your details' 
          : 'Company details and EIN verified',
        icon: Building2,
        status: isSubmitted ? 'completed' :
                isDraftOrReset ? (currentStep === 1 ? 'in_progress' : currentStep > 1 ? 'completed' : 'pending') :
                (hasBusinessInfo || currentStep > 1) ? 'completed' : 
                currentStep === 1 ? 'in_progress' : 'pending'
      },
      {
        id: 'campaign',
        label: 'Campaign Details',
        description: 'Use case and messaging configured',
        icon: MessageSquare,
        status: isSubmitted ? 'completed' :
                isDraftOrReset ? (currentStep === 2 ? 'in_progress' : currentStep > 2 ? 'completed' : 'pending') :
                (hasCampaignInfo || currentStep > 2) ? 'completed' :
                currentStep === 2 ? 'in_progress' : 'pending'
      },
      {
        id: 'submit',
        label: 'Submit Registration',
        description: 'Application sent to carriers',
        icon: Send,
        status: isSubmitted ? 'completed' : 
                isDraftOrReset ? (currentStep === 3 ? 'in_progress' : 'pending') :
                currentStep === 3 ? 'in_progress' : 'pending'
      },
      {
        id: 'brand',
        label: 'Brand Verification',
        description: 'Business identity approved by carriers',
        icon: Shield,
        status: isBrandApproved ? 'completed' :
                isSubmitted ? 'in_progress' : 'pending'
      },
      {
        id: 'campaign_approval',
        label: 'Campaign Approval',
        description: 'Messaging campaign approved for sending',
        icon: FileCheck,
        status: isCampaignApproved ? 'completed' :
                isSubmitted && isBrandApproved ? 'in_progress' : 'pending'
      },
      {
        id: 'texting_enabled',
        label: 'Texting Enabled',
        description: 'Ready to send messages',
        icon: Phone,
        status: isFullyApproved ? 'completed' :
                isSubmitted && isBrandApproved && isCampaignApproved ? 'in_progress' : 'pending'
      }
    ];
  }, [currentStep, existingRegistration, businessInfo, campaignInfo]);

  // Compute overall status summary
  const statusSummary = useMemo(() => {
    if (existingRegistration?.texting_enabled) {
      return {
        status: 'approved',
        title: 'A2P Texting Enabled',
        description: 'Your organization is approved to send text messages',
        icon: Sparkles,
        color: 'green'
      };
    }

    // Check for failed/rejected states
    if (existingRegistration?.trust_hub_brand_failure_reason || existingRegistration?.campaign_failure_reason) {
      return {
        status: 'failed',
        title: 'Registration Failed',
        description: 'Your registration was rejected. Please review the errors below and resubmit.',
        icon: XCircle,
        color: 'red'
      };
    }

    if (existingRegistration?.trust_hub_brand_status?.includes('rejected') || 
        existingRegistration?.trust_hub_brand_status?.includes('failed') ||
        existingRegistration?.campaign_status?.includes('rejected') ||
        existingRegistration?.campaign_status?.includes('failed')) {
      return {
        status: 'failed',
        title: 'Registration Rejected',
        description: 'Your registration was not approved. Contact support for assistance.',
        icon: XCircle,
        color: 'red'
      };
    }
    
    // Check if this is a draft/reset registration (user clicked Re-Submit)
    const isDraft = existingRegistration?.overall_status === 'draft' || 
                    existingRegistration?.overall_status === 'not_started';
    const hasSavedBusinessInfo = existingRegistration?.trust_hub_business_name;
    
    if (existingRegistration && isDraft && hasSavedBusinessInfo) {
      return {
        status: 'draft',
        title: 'Ready to Re-Submit',
        description: 'Review your business information and submit again',
        icon: Edit,
        color: 'orange'
      };
    }

    // Only show "In Review" if there's an actual active submission
    const hasActiveSubmission = existingRegistration && (
      existingRegistration.a2p_trust_product_sid ||
      existingRegistration.brand_registration_sid ||
      existingRegistration.campaign_sid ||
      (existingRegistration.overall_status && 
       existingRegistration.overall_status !== 'not_started' && 
       existingRegistration.overall_status !== 'failed' &&
       existingRegistration.overall_status !== 'draft')
    );
    
    if (hasActiveSubmission) {
      return {
        status: 'pending',
        title: 'Registration In Review',
        description: 'Your application is being reviewed by carriers (5-7 business days)',
        icon: Clock,
        color: 'yellow'
      };
    }

    if (currentStep === 4 && !existingRegistration) {
      return {
        status: 'not_started',
        title: 'No Registration Found',
        description: 'Start the registration process to enable text messaging',
        icon: AlertCircle,
        color: 'slate'
      };
    }

    return {
      status: 'in_progress',
      title: 'Setup In Progress',
      description: `Complete step ${currentStep} of 3 to submit your registration`,
      icon: Loader2,
      color: 'blue'
    };
  }, [existingRegistration, currentStep]);

  useEffect(() => {
    loadSavedData();
    checkExistingRegistration();
  }, []);

  const loadSavedData = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const data = JSON.parse(saved);
        if (data.businessInfo) setBusinessInfo(data.businessInfo);
        if (data.campaignInfo) setCampaignInfo(data.campaignInfo);
      }
    } catch (err) {
      console.error('Failed to load saved data:', err);
    }
  };

  const saveData = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ businessInfo, campaignInfo }));
    } catch (err) {
      console.error('Failed to save data:', err);
    }
  };

  const [existingProfileDetected, setExistingProfileDetected] = useState<{
    customerProfile: { sid: string; status: string; friendlyName: string } | null;
    a2pTrustProduct: { sid: string; status: string; friendlyName: string } | null;
    hasExistingA2pTrustProduct: boolean;
    canSkipBusinessInfo: boolean;
  } | null>(null);

  const checkExistingRegistration = async () => {
    try {
      setCheckingStatus(true);
      const status = await textingApi.a2p.getStatus();
      if (status.exists && status.registration) {
        setExistingRegistration(status.registration);
        
        // For draft/reset registrations, check if there's an existing approved profile on the sub-account
        const isDraftOrReset = status.registration.overall_status === 'draft' || 
                               status.registration.overall_status === 'not_started';
        const hasNoActiveSubmission = !status.registration.a2p_trust_product_sid;
        
        if (isDraftOrReset && hasNoActiveSubmission) {
          // Check for existing approved profiles on the sub-account
          try {
            const detectResult = await textingApi.a2p.detectExistingProfile();
            if (detectResult.success && detectResult.hasExistingCustomerProfile) {
              setExistingProfileDetected({
                customerProfile: detectResult.customerProfile,
                a2pTrustProduct: detectResult.a2pTrustProduct,
                hasExistingA2pTrustProduct: detectResult.hasExistingA2pTrustProduct,
                canSkipBusinessInfo: detectResult.canSkipBusinessInfo
              });
              
              // If we have an approved profile, we can skip to step 2 (campaign info)
              if (detectResult.canSkipBusinessInfo) {
                console.log('[A2P] Found existing approved profile on sub-account, skipping to campaign step');
                setCurrentStep(2);
                setShowHero(false);
                return;
              }
            }
          } catch (detectErr) {
            console.error('Failed to detect existing profiles:', detectErr);
          }
          
          // Pre-fill the form with saved business info if no approved profile found
          if (status.registration.trust_hub_business_name) {
            setBusinessInfo({
              businessName: status.registration.trust_hub_business_name || '',
              ein: status.registration.trust_hub_ein || '',
              address: status.registration.trust_hub_address || '',
              city: status.registration.trust_hub_city || '',
              state: status.registration.trust_hub_state || '',
              postalCode: status.registration.trust_hub_postal_code || '',
              country: status.registration.trust_hub_country || 'US',
              website: status.registration.trust_hub_website || '',
              vertical: status.registration.trust_hub_vertical || '',
              email: status.registration.trust_hub_email || '',
              phoneNumber: status.registration.trust_hub_phone || '',
              representativeFirstName: status.registration.representative_first_name || '',
              representativeLastName: status.registration.representative_last_name || '',
              representativeEmail: status.registration.representative_email || '',
              representativePhone: status.registration.representative_phone || '',
              representativeJobTitle: status.registration.representative_job_title || '',
            });
          }
          setCurrentStep(1);
          setShowHero(false);
        } else {
          setCurrentStep(4);
        }
        
        if (status.timeline) {
          setTimeline(status.timeline);
        }
      } else {
        // No existing registration - also check for existing profiles on sub-account
        try {
          const detectResult = await textingApi.a2p.detectExistingProfile();
          if (detectResult.success && detectResult.hasExistingCustomerProfile) {
            setExistingProfileDetected({
              customerProfile: detectResult.customerProfile,
              a2pTrustProduct: detectResult.a2pTrustProduct,
              hasExistingA2pTrustProduct: detectResult.hasExistingA2pTrustProduct,
              canSkipBusinessInfo: detectResult.canSkipBusinessInfo
            });
            
            if (detectResult.canSkipBusinessInfo) {
              console.log('[A2P] Found existing approved profile on sub-account (no registration), skipping to campaign step');
              setShowHero(false);
              setCurrentStep(2);
            }
          }
        } catch (detectErr) {
          console.error('Failed to detect existing profiles:', detectErr);
        }
      }
    } catch (err: any) {
      console.error('Failed to check status:', err);
    } finally {
      setCheckingStatus(false);
    }
  };

  const validateBusinessInfo = (): boolean => {
    const errors: Record<string, string> = {};

    if (!businessInfo.businessName.trim()) errors.businessName = 'Business name is required';
    if (!businessInfo.ein.trim()) errors.ein = 'EIN is required';
    if (businessInfo.ein.replace(/\D/g, '').length !== 9) errors.ein = 'EIN must be 9 digits';
    if (!businessInfo.address.trim()) errors.address = 'Address is required';
    if (!businessInfo.city.trim()) errors.city = 'City is required';
    if (!businessInfo.state) errors.state = 'State is required';
    if (!businessInfo.postalCode.trim()) errors.postalCode = 'Postal code is required';
    if (!businessInfo.website.trim()) errors.website = 'Website is required';
    if (!businessInfo.vertical) errors.vertical = 'Industry vertical is required';

    const urlPattern = /^https?:\/\/.+\..+/;
    if (businessInfo.website && !urlPattern.test(businessInfo.website)) {
      errors.website = 'Please enter a valid URL (must start with http:// or https://)';
    }

    if (!businessInfo.representativeFirstName.trim()) errors.representativeFirstName = 'First name is required';
    if (!businessInfo.representativeLastName.trim()) errors.representativeLastName = 'Last name is required';
    if (!businessInfo.representativeEmail.trim()) {
      errors.representativeEmail = 'Email is required';
    } else {
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailPattern.test(businessInfo.representativeEmail)) {
        errors.representativeEmail = 'Please enter a valid email address';
      }
    }
    if (!businessInfo.representativePhone.trim()) {
      errors.representativePhone = 'Phone number is required';
    } else {
      const phoneDigits = businessInfo.representativePhone.replace(/\D/g, '');
      if (phoneDigits.length < 10) {
        errors.representativePhone = 'Please enter a valid phone number';
      }
    }
    if (!businessInfo.representativeJobTitle.trim()) errors.representativeJobTitle = 'Job title is required';

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const validateCampaignInfo = (): boolean => {
    const errors: Record<string, string> = {};

    if (!campaignInfo.useCase) errors.useCase = 'Use case is required';
    if (!campaignInfo.description.trim()) {
      errors.description = 'Description is required';
    } else if (campaignInfo.description.trim().length < 40) {
      errors.description = 'Description must be at least 40 characters';
    }

    const validMessages = campaignInfo.sampleMessages.filter(msg => msg.trim());
    if (validMessages.length < 3) {
      errors.sampleMessages = 'At least 3 sample messages are required';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNext = () => {
    setError(null);
    
    if (currentStep === 1) {
      if (!validateBusinessInfo()) {
        setError('Please fix the validation errors before continuing');
        return;
      }
      saveData();
    } else if (currentStep === 2) {
      if (!validateCampaignInfo()) {
        setError('Please fix the validation errors before continuing');
        return;
      }
      saveData();
    }

    setCurrentStep(currentStep + 1);
  };

  const handleBack = () => {
    setError(null);
    setCurrentStep(currentStep - 1);
  };

  const handleSubmit = async () => {
    setError(null);
    setLoading(true);

    try {
      // Check if we have an approved profile we can reuse
      const hasApprovedProfile = existingProfileDetected?.canSkipBusinessInfo;
      const hasA2pTrustProduct = existingProfileDetected?.hasExistingA2pTrustProduct;
      
      // If we have an approved Customer Profile but no A2P Trust Product,
      // we still need to call registerBusiness to create the A2P Trust Product
      // The backend will detect the existing profile and reuse it
      if (!hasApprovedProfile) {
        // No approved profile - need full business registration
        await textingApi.a2p.registerBusiness({
          businessName: businessInfo.businessName,
          ein: businessInfo.ein,
          address: businessInfo.address,
          city: businessInfo.city,
          state: businessInfo.state,
          postalCode: businessInfo.postalCode,
          country: businessInfo.country,
          website: businessInfo.website,
          vertical: businessInfo.vertical,
          email: businessInfo.email || undefined,
          phoneNumber: businessInfo.phoneNumber || undefined,
          representativeFirstName: businessInfo.representativeFirstName,
          representativeLastName: businessInfo.representativeLastName,
          representativeEmail: businessInfo.representativeEmail,
          representativePhone: businessInfo.representativePhone,
          representativeJobTitle: businessInfo.representativeJobTitle,
        });
      } else if (!hasA2pTrustProduct) {
        // Have approved Customer Profile but no A2P Trust Product
        // Call backend to create A2P Trust Product using existing profile
        console.log('[A2P] Creating A2P Trust Product using existing approved Customer Profile');
        await textingApi.a2p.createA2pTrustProduct();
      } else {
        console.log('[A2P] Skipping registerBusiness - using existing approved profile and A2P Trust Product');
      }

      await textingApi.a2p.submitCampaign({
        useCase: campaignInfo.useCase,
        description: campaignInfo.description,
        sampleMessages: campaignInfo.sampleMessages.filter(msg => msg.trim()),
        optInMethod: campaignInfo.optInMethod,
        optInKeywords: campaignInfo.optInKeywords,
        optOutKeywords: campaignInfo.optOutKeywords,
        helpKeywords: campaignInfo.helpKeywords,
        helpMessage: campaignInfo.helpMessage,
        stopMessage: campaignInfo.stopMessage,
      });

      localStorage.removeItem(STORAGE_KEY);
      
      await checkExistingRegistration();
      setCurrentStep(4);
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to submit registration');
    } finally {
      setLoading(false);
    }
  };

  const handlePollStatus = async () => {
    console.log('[A2P] handlePollStatus called - starting poll');
    setPolling(true);
    try {
      console.log('[A2P] Calling textingApi.a2p.poll()...');
      const pollResult = await textingApi.a2p.poll();
      console.log('[A2P] Poll result:', pollResult);
      await checkExistingRegistration();
      console.log('[A2P] Registration check complete');
    } catch (err: any) {
      console.error('[A2P] Poll error:', err);
      setError(err.response?.data?.error || 'Failed to poll status');
    } finally {
      setPolling(false);
    }
  };

  const handleResubmit = async () => {
    setResubmitting(true);
    setError(null);
    try {
      await textingApi.a2p.resubmit();
      // Reload the registration to get the draft state and show proper UI
      await checkExistingRegistration();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to reset registration');
    } finally {
      setResubmitting(false);
    }
  };

  const formatEIN = (value: string) => {
    const digits = value.replace(/\D/g, '');
    if (digits.length <= 2) return digits;
    return `${digits.slice(0, 2)}-${digits.slice(2, 9)}`;
  };

  const handleBusinessChange = (field: keyof BusinessInfo, value: string) => {
    if (field === 'ein') {
      value = formatEIN(value);
    }
    setBusinessInfo({ ...businessInfo, [field]: value });
    if (validationErrors[field]) {
      const newErrors = { ...validationErrors };
      delete newErrors[field];
      setValidationErrors(newErrors);
    }
  };

  const handleCampaignChange = (field: keyof CampaignInfo, value: any) => {
    setCampaignInfo({ ...campaignInfo, [field]: value });
    if (validationErrors[field]) {
      const newErrors = { ...validationErrors };
      delete newErrors[field];
      setValidationErrors(newErrors);
    }
  };

  const handleSampleMessageChange = (index: number, value: string) => {
    const newMessages = [...campaignInfo.sampleMessages];
    newMessages[index] = value;
    setCampaignInfo({ ...campaignInfo, sampleMessages: newMessages });
    if (validationErrors.sampleMessages) {
      const newErrors = { ...validationErrors };
      delete newErrors.sampleMessages;
      setValidationErrors(newErrors);
    }
  };

  const addSampleMessage = () => {
    setCampaignInfo({
      ...campaignInfo,
      sampleMessages: [...campaignInfo.sampleMessages, ''],
    });
  };

  const removeSampleMessage = (index: number) => {
    const newMessages = campaignInfo.sampleMessages.filter((_, i) => i !== index);
    setCampaignInfo({ ...campaignInfo, sampleMessages: newMessages });
  };

  const getStepIcon = (step: number) => {
    if (step === 1) return Building2;
    if (step === 2) return MessageSquare;
    if (step === 3) return CheckCircle;
    return Clock;
  };

  const getStatusColor = (status: string) => {
    if (status?.includes('approved') || status?.includes('verified') || status === 'active') {
      return 'text-green-400';
    }
    if (status?.includes('rejected') || status?.includes('failed') || status === 'suspended') {
      return 'text-red-400';
    }
    if (status?.includes('pending') || status?.includes('in-review') || status?.includes('submitted')) {
      return 'text-yellow-400';
    }
    return 'text-slate-400';
  };

  const getStatusIcon = (status: string) => {
    if (status?.includes('approved') || status?.includes('verified') || status === 'active') {
      return CheckCircle2;
    }
    if (status?.includes('rejected') || status?.includes('failed') || status === 'suspended') {
      return XCircle;
    }
    if (status?.includes('pending') || status?.includes('in-review') || status?.includes('submitted')) {
      return Clock;
    }
    return AlertCircle;
  };

  // Animation variants
  const fadeInUp = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.4 } }
  };

  const staggerContainer = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const checklistItemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: { opacity: 1, x: 0 }
  };

  if (checkingStatus) {
    return (
      <div className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 p-12 flex flex-col items-center justify-center">
        <Loader2 className="w-12 h-12 text-blue-400 animate-spin mb-4" />
        <p className="text-slate-400">Checking registration status...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Status Overview - only when registration exists */}
      {existingRegistration && (
        <motion.section 
          className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 p-8"
          variants={fadeInUp}
          initial="hidden"
          animate="visible"
        >
          <div className="flex items-center gap-6">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
              statusSummary.color === 'green' ? 'bg-green-500/20' :
              statusSummary.color === 'yellow' ? 'bg-yellow-500/20' :
              statusSummary.color === 'blue' ? 'bg-blue-500/20' :
              statusSummary.color === 'red' ? 'bg-red-500/20' :
              'bg-slate-500/20'
            }`}>
              <statusSummary.icon className={`w-8 h-8 ${
                statusSummary.color === 'green' ? 'text-green-400' :
                statusSummary.color === 'yellow' ? 'text-yellow-400' :
                statusSummary.color === 'blue' ? 'text-blue-400' :
                statusSummary.color === 'red' ? 'text-red-400' :
                'text-slate-400'
              } ${statusSummary.icon === Loader2 ? 'animate-spin' : ''}`} />
            </div>
            <div className="flex-1">
              <h3 className={`text-2xl font-bold ${
                statusSummary.color === 'green' ? 'text-green-400' :
                statusSummary.color === 'yellow' ? 'text-yellow-400' :
                statusSummary.color === 'blue' ? 'text-blue-400' :
                statusSummary.color === 'red' ? 'text-red-400' :
                'text-slate-400'
              }`}>
                {statusSummary.title}
              </h3>
              <p className="text-slate-300 mt-1">{statusSummary.description}</p>
            </div>
          </div>
        </motion.section>
      )}

      {/* Compliance Checklist - always show */}
      <motion.section 
        className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 p-6"
        variants={staggerContainer}
        initial="hidden"
        animate="visible"
      >
        <h3 className="text-lg font-semibold text-white mb-4">Compliance Checklist</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {complianceChecklist.map((step) => {
            const StepIcon = step.icon;
            return (
              <motion.div 
                key={step.id}
                variants={checklistItemVariants}
                className={`bg-slate-800/30 backdrop-blur-sm rounded-lg p-4 border transition-all ${
                  step.status === 'completed' 
                    ? 'border-green-500/40 bg-green-500/5' 
                    : step.status === 'in_progress'
                    ? 'border-blue-500/40 bg-blue-500/5'
                    : 'border-slate-700/40'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${
                    step.status === 'completed'
                      ? 'bg-green-500/20'
                      : step.status === 'in_progress'
                      ? 'bg-blue-500/20 animate-pulse'
                      : 'bg-slate-700/40'
                  }`}>
                    {step.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-green-400" />
                    ) : (
                      <StepIcon className={`w-5 h-5 ${
                        step.status === 'in_progress' ? 'text-blue-400' : 'text-slate-400'
                      }`} />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className={`font-semibold text-sm ${
                      step.status === 'completed' ? 'text-green-400' :
                      step.status === 'in_progress' ? 'text-blue-400' :
                      'text-slate-400'
                    }`}>
                      {step.label}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1">{step.description}</p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </motion.section>

      {/* Main Wizard Card */}
      <div className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40">
        {currentStep < 4 && (
          <div className="p-6 border-b border-slate-700/40">
            <div className="flex items-center justify-between mb-6">
              {[1, 2, 3, 4].map((step) => {
                const Icon = getStepIcon(step);
                const isActive = currentStep === step;
                const isCompleted = currentStep > step;

                return (
                  <div key={step} className="flex items-center">
                    <div className={`flex items-center justify-center w-10 h-10 rounded-full transition-all ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : isCompleted
                        ? 'bg-green-500/20 text-green-400'
                        : 'bg-slate-700/40 text-slate-400'
                    }`}>
                      {isCompleted ? <CheckCircle className="w-5 h-5" /> : <Icon className="w-5 h-5" />}
                    </div>
                    {step < 4 && (
                      <div className={`w-24 h-1 mx-2 ${
                        currentStep > step ? 'bg-green-500/40' : 'bg-slate-700/40'
                      }`} />
                    )}
                  </div>
                );
              })}
            </div>

            <div className="text-center">
              <h2 className="text-2xl font-bold text-white mb-2">
                {currentStep === 1 && 'Business Information'}
                {currentStep === 2 && 'Campaign Use Case'}
                {currentStep === 3 && 'Review & Submit'}
                {currentStep === 4 && 'Status Tracking'}
              </h2>
              <p className="text-slate-400">
                {currentStep === 1 && 'Enter your business details for A2P registration'}
                {currentStep === 2 && 'Define your messaging campaign details'}
                {currentStep === 3 && 'Review your information before submitting'}
                {currentStep === 4 && 'Track your registration status'}
              </p>
            </div>
          </div>
        )}

        <div className="p-6">
          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Hero Empty State OR Wizard Steps */}
          {!existingRegistration && currentStep === 1 && showHero ? (
            <motion.section
              className="max-w-2xl mx-auto text-center py-12"
              variants={fadeInUp}
              initial="hidden"
              animate="visible"
            >
              <div className="bg-gradient-to-br from-blue-500/10 via-purple-500/10 to-blue-500/10 backdrop-blur-sm rounded-lg border border-blue-500/20 p-8">
                <div className="w-16 h-16 rounded-full bg-blue-500/20 flex items-center justify-center mx-auto mb-6">
                  <MessageSquare className="w-8 h-8 text-blue-400" />
                </div>
                <h2 className="text-3xl font-bold text-white mb-4">
                  Enable A2P Text Messaging
                </h2>
                <p className="text-slate-300 text-lg mb-8">
                  Get your business approved to send compliant text messages to your customers. 
                  Complete the registration process to unlock professional SMS capabilities with 
                  carrier-approved messaging.
                </p>
                <div className="space-y-4 mb-8 text-left">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0 mt-1" />
                    <div>
                      <h4 className="font-semibold text-white">Carrier Compliance</h4>
                      <p className="text-sm text-slate-400">Full compliance with A2P 10DLC regulations</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0 mt-1" />
                    <div>
                      <h4 className="font-semibold text-white">Higher Delivery Rates</h4>
                      <p className="text-sm text-slate-400">Improve message delivery and avoid filtering</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0 mt-1" />
                    <div>
                      <h4 className="font-semibold text-white">Brand Protection</h4>
                      <p className="text-sm text-slate-400">Protect your brand reputation with verified messaging</p>
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => setShowHero(false)}
                  className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 mx-auto text-lg font-semibold"
                >
                  Get Started
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            </motion.section>
          ) : (
            <motion.div
              key={currentStep}
              variants={fadeInUp}
              initial="hidden"
              animate="visible"
            >
              {currentStep === 1 && (
          <div className="space-y-6 max-w-3xl mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Business Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={businessInfo.businessName}
                  onChange={(e) => handleBusinessChange('businessName', e.target.value)}
                  className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    validationErrors.businessName ? 'border-red-500' : 'border-slate-600'
                  }`}
                  placeholder="Your Company Inc."
                />
                {validationErrors.businessName && (
                  <p className="mt-1 text-sm text-red-400">{validationErrors.businessName}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  EIN (Tax ID) <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={businessInfo.ein}
                  onChange={(e) => handleBusinessChange('ein', e.target.value)}
                  className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    validationErrors.ein ? 'border-red-500' : 'border-slate-600'
                  }`}
                  placeholder="12-3456789"
                  maxLength={10}
                />
                {validationErrors.ein && (
                  <p className="mt-1 text-sm text-red-400">{validationErrors.ein}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Street Address <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={businessInfo.address}
                onChange={(e) => handleBusinessChange('address', e.target.value)}
                className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                  validationErrors.address ? 'border-red-500' : 'border-slate-600'
                }`}
                placeholder="123 Main Street"
              />
              {validationErrors.address && (
                <p className="mt-1 text-sm text-red-400">{validationErrors.address}</p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  City <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={businessInfo.city}
                  onChange={(e) => handleBusinessChange('city', e.target.value)}
                  className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    validationErrors.city ? 'border-red-500' : 'border-slate-600'
                  }`}
                  placeholder="San Francisco"
                />
                {validationErrors.city && (
                  <p className="mt-1 text-sm text-red-400">{validationErrors.city}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  State <span className="text-red-400">*</span>
                </label>
                <select
                  value={businessInfo.state}
                  onChange={(e) => handleBusinessChange('state', e.target.value)}
                  className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    validationErrors.state ? 'border-red-500' : 'border-slate-600'
                  }`}
                >
                  <option value="">Select State</option>
                  {US_STATES.map((state) => (
                    <option key={state} value={state}>{state}</option>
                  ))}
                </select>
                {validationErrors.state && (
                  <p className="mt-1 text-sm text-red-400">{validationErrors.state}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Postal Code <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={businessInfo.postalCode}
                  onChange={(e) => handleBusinessChange('postalCode', e.target.value)}
                  className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    validationErrors.postalCode ? 'border-red-500' : 'border-slate-600'
                  }`}
                  placeholder="94102"
                  maxLength={10}
                />
                {validationErrors.postalCode && (
                  <p className="mt-1 text-sm text-red-400">{validationErrors.postalCode}</p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Website <span className="text-red-400">*</span>
              </label>
              <input
                type="url"
                value={businessInfo.website}
                onChange={(e) => handleBusinessChange('website', e.target.value)}
                className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                  validationErrors.website ? 'border-red-500' : 'border-slate-600'
                }`}
                placeholder="https://yourcompany.com"
              />
              {validationErrors.website && (
                <p className="mt-1 text-sm text-red-400">{validationErrors.website}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Industry Vertical <span className="text-red-400">*</span>
              </label>
              <select
                value={businessInfo.vertical}
                onChange={(e) => handleBusinessChange('vertical', e.target.value)}
                className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                  validationErrors.vertical ? 'border-red-500' : 'border-slate-600'
                }`}
              >
                <option value="">Select Industry</option>
                {VERTICALS.map((vertical) => (
                  <option key={vertical.value} value={vertical.value}>{vertical.label}</option>
                ))}
              </select>
              {validationErrors.vertical && (
                <p className="mt-1 text-sm text-red-400">{validationErrors.vertical}</p>
              )}
            </div>

            <div className="mt-8 pt-6 border-t border-slate-700">
              <h3 className="text-lg font-semibold text-white mb-4">Authorized Representative</h3>
              <p className="text-sm text-slate-400 mb-4">
                This person will be the point of contact for your A2P registration. They must be authorized to represent your business.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    First Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={businessInfo.representativeFirstName}
                    onChange={(e) => handleBusinessChange('representativeFirstName', e.target.value)}
                    className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      validationErrors.representativeFirstName ? 'border-red-500' : 'border-slate-600'
                    }`}
                    placeholder="John"
                  />
                  {validationErrors.representativeFirstName && (
                    <p className="mt-1 text-sm text-red-400">{validationErrors.representativeFirstName}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Last Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={businessInfo.representativeLastName}
                    onChange={(e) => handleBusinessChange('representativeLastName', e.target.value)}
                    className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      validationErrors.representativeLastName ? 'border-red-500' : 'border-slate-600'
                    }`}
                    placeholder="Smith"
                  />
                  {validationErrors.representativeLastName && (
                    <p className="mt-1 text-sm text-red-400">{validationErrors.representativeLastName}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Email <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="email"
                    value={businessInfo.representativeEmail}
                    onChange={(e) => handleBusinessChange('representativeEmail', e.target.value)}
                    className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      validationErrors.representativeEmail ? 'border-red-500' : 'border-slate-600'
                    }`}
                    placeholder="john.smith@yourcompany.com"
                  />
                  {validationErrors.representativeEmail && (
                    <p className="mt-1 text-sm text-red-400">{validationErrors.representativeEmail}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Phone Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="tel"
                    value={businessInfo.representativePhone}
                    onChange={(e) => handleBusinessChange('representativePhone', e.target.value)}
                    className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                      validationErrors.representativePhone ? 'border-red-500' : 'border-slate-600'
                    }`}
                    placeholder="+1 (555) 123-4567"
                  />
                  {validationErrors.representativePhone && (
                    <p className="mt-1 text-sm text-red-400">{validationErrors.representativePhone}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Job Title <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  value={businessInfo.representativeJobTitle}
                  onChange={(e) => handleBusinessChange('representativeJobTitle', e.target.value)}
                  className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                    validationErrors.representativeJobTitle ? 'border-red-500' : 'border-slate-600'
                  }`}
                  placeholder="CEO, Owner, Director, etc."
                />
                {validationErrors.representativeJobTitle && (
                  <p className="mt-1 text-sm text-red-400">{validationErrors.representativeJobTitle}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {currentStep === 2 && (
          <div className="space-y-6 max-w-3xl mx-auto">
            {/* Show info banner when existing profile was detected */}
            {existingProfileDetected?.canSkipBusinessInfo && existingProfileDetected.customerProfile && (
              <div className="p-4 bg-green-500/10 border border-green-500/30 rounded-lg">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-5 h-5 text-green-400 mt-0.5 flex-shrink-0" />
                  <div>
                    <h4 className="font-medium text-green-400">Business Profile Found</h4>
                    <p className="text-sm text-slate-300 mt-1">
                      We detected an existing approved business profile on your account: 
                      <span className="font-medium text-white ml-1">
                        {existingProfileDetected.customerProfile.friendlyName}
                      </span>
                    </p>
                    <p className="text-sm text-slate-400 mt-1">
                      Status: <span className="text-green-400 font-medium">{existingProfileDetected.customerProfile.status}</span>
                    </p>
                    <p className="text-sm text-slate-400 mt-2">
                      You don't need to re-enter your business information. Simply complete the campaign details below.
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-3">
                Primary Use Case <span className="text-red-400">*</span>
              </label>
              <div className="space-y-3">
                {USE_CASES.map((useCase) => (
                  <label
                    key={useCase.value}
                    className={`flex items-start p-4 border rounded-lg cursor-pointer transition-all ${
                      campaignInfo.useCase === useCase.value
                        ? 'bg-blue-500/10 border-blue-500'
                        : 'bg-slate-800/30 border-slate-600 hover:border-slate-500'
                    }`}
                  >
                    <input
                      type="radio"
                      checked={campaignInfo.useCase === useCase.value}
                      onChange={() => handleCampaignChange('useCase', useCase.value)}
                      className="mt-1 mr-3"
                    />
                    <div>
                      <div className="font-medium text-white">{useCase.label}</div>
                      <div className="text-sm text-slate-400">{useCase.description}</div>
                    </div>
                  </label>
                ))}
              </div>
              {validationErrors.useCase && (
                <p className="mt-2 text-sm text-red-400">{validationErrors.useCase}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Campaign Description <span className="text-red-400">*</span>
                <span className="text-slate-500 font-normal ml-2">(min 40 characters)</span>
              </label>
              <textarea
                value={campaignInfo.description}
                onChange={(e) => handleCampaignChange('description', e.target.value)}
                rows={4}
                className={`w-full px-4 py-2 bg-slate-800/50 border rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent ${
                  validationErrors.description ? 'border-red-500' : 'border-slate-600'
                }`}
                placeholder="Describe how you'll use text messaging in your business..."
              />
              <div className="flex items-center justify-between mt-1">
                {validationErrors.description ? (
                  <p className="text-sm text-red-400">{validationErrors.description}</p>
                ) : (
                  <p className="text-sm text-slate-500">
                    {campaignInfo.description.length} / 40 characters
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Sample Messages <span className="text-red-400">*</span>
                <span className="text-slate-500 font-normal ml-2">(min 3 messages)</span>
              </label>
              <div className="space-y-3">
                {campaignInfo.sampleMessages.map((message, index) => (
                  <div key={index} className="flex gap-2">
                    <div className="flex-1">
                      <textarea
                        value={message}
                        onChange={(e) => handleSampleMessageChange(index, e.target.value)}
                        rows={2}
                        className="w-full px-4 py-2 bg-slate-800/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder={`Sample message ${index + 1}...`}
                      />
                    </div>
                    {campaignInfo.sampleMessages.length > 3 && (
                      <button
                        onClick={() => removeSampleMessage(index)}
                        className="px-3 py-2 bg-red-500/20 text-red-300 rounded-lg hover:bg-red-500/30 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {validationErrors.sampleMessages && (
                <p className="mt-2 text-sm text-red-400">{validationErrors.sampleMessages}</p>
              )}
              <button
                onClick={addSampleMessage}
                className="mt-3 px-4 py-2 bg-slate-700/40 text-slate-300 rounded-lg hover:bg-slate-700/60 transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Add Another Message
              </button>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-300 mb-2">
                Opt-in Method
              </label>
              <input
                type="text"
                value={campaignInfo.optInMethod}
                onChange={(e) => handleCampaignChange('optInMethod', e.target.value)}
                className="w-full px-4 py-2 bg-slate-800/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="How users opt-in to receive messages"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Help Message
                </label>
                <textarea
                  value={campaignInfo.helpMessage}
                  onChange={(e) => handleCampaignChange('helpMessage', e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 bg-slate-800/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Message shown when user texts HELP"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">
                  Stop Message
                </label>
                <textarea
                  value={campaignInfo.stopMessage}
                  onChange={(e) => handleCampaignChange('stopMessage', e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2 bg-slate-800/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Message shown when user texts STOP"
                />
              </div>
            </div>
          </div>
        )}

        {currentStep === 3 && (
          <div className="space-y-6 max-w-3xl mx-auto">
            <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/40">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-blue-400" />
                  Business Information
                </h3>
                <button
                  onClick={() => setCurrentStep(1)}
                  className="text-blue-400 hover:text-blue-300 text-sm flex items-center gap-1"
                >
                  <Edit className="w-4 h-4" />
                  Edit
                </button>
              </div>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-slate-400">Business Name:</span>
                  <p className="text-white font-medium">{businessInfo.businessName}</p>
                </div>
                <div>
                  <span className="text-slate-400">EIN:</span>
                  <p className="text-white font-medium">{businessInfo.ein}</p>
                </div>
                <div>
                  <span className="text-slate-400">Address:</span>
                  <p className="text-white font-medium">
                    {businessInfo.address}, {businessInfo.city}, {businessInfo.state} {businessInfo.postalCode}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Website:</span>
                  <p className="text-white font-medium">{businessInfo.website}</p>
                </div>
                <div>
                  <span className="text-slate-400">Industry:</span>
                  <p className="text-white font-medium">
                    {VERTICALS.find(v => v.value === businessInfo.vertical)?.label}
                  </p>
                </div>
                {businessInfo.email && (
                  <div>
                    <span className="text-slate-400">Email:</span>
                    <p className="text-white font-medium">{businessInfo.email}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/40">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white flex items-center gap-2">
                  <MessageSquare className="w-5 h-5 text-blue-400" />
                  Campaign Details
                </h3>
                <button
                  onClick={() => setCurrentStep(2)}
                  className="text-blue-400 hover:text-blue-300 text-sm flex items-center gap-1"
                >
                  <Edit className="w-4 h-4" />
                  Edit
                </button>
              </div>
              <div className="space-y-4 text-sm">
                <div>
                  <span className="text-slate-400">Use Case:</span>
                  <p className="text-white font-medium">
                    {USE_CASES.find(uc => uc.value === campaignInfo.useCase)?.label}
                  </p>
                </div>
                <div>
                  <span className="text-slate-400">Description:</span>
                  <p className="text-white font-medium">{campaignInfo.description}</p>
                </div>
                <div>
                  <span className="text-slate-400">Sample Messages:</span>
                  <div className="mt-2 space-y-2">
                    {campaignInfo.sampleMessages.filter(m => m.trim()).map((msg, idx) => (
                      <div key={idx} className="bg-slate-900/50 p-3 rounded border border-slate-700/40">
                        <p className="text-white">{msg}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-4">
              <div className="flex gap-3">
                <AlertCircle className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-yellow-200">
                  <p className="font-semibold mb-1">Important Note</p>
                  <p>
                    Once submitted, your registration will be reviewed by Twilio and carrier networks.
                    This process can take 5-7 business days. You'll be able to track the status on the next screen.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {currentStep === 4 && existingRegistration && (
          <div className="space-y-6 max-w-4xl mx-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-semibold text-white">Registration Status</h3>
              <button
                onClick={handlePollStatus}
                disabled={polling}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <RefreshCw className={`w-4 h-4 ${polling ? 'animate-spin' : ''}`} />
                {polling ? 'Updating...' : 'Refresh Status'}
              </button>
            </div>

            {existingRegistration.texting_enabled ? (
              <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center">
                    <Sparkles className="w-6 h-6 text-green-400" />
                  </div>
                  <div>
                    <h4 className="text-xl font-semibold text-green-400">Texting Enabled!</h4>
                    <p className="text-green-200 mt-1">
                      Your A2P registration is approved. You can now send text messages to your customers.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-800/30 rounded-lg p-4 border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    {(() => {
                      const Icon = getStatusIcon(existingRegistration.trust_hub_brand_status);
                      return <Icon className={`w-5 h-5 ${getStatusColor(existingRegistration.trust_hub_brand_status)}`} />;
                    })()}
                    <h4 className="font-semibold text-white">Brand Status</h4>
                  </div>
                  <p className={`text-sm capitalize ${getStatusColor(existingRegistration.trust_hub_brand_status)}`}>
                    {existingRegistration.trust_hub_brand_status?.replace(/-/g, ' ') || 'Pending'}
                  </p>
                </div>

                <div className="bg-slate-800/30 rounded-lg p-4 border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    {(() => {
                      const Icon = getStatusIcon(existingRegistration.campaign_status);
                      return <Icon className={`w-5 h-5 ${getStatusColor(existingRegistration.campaign_status)}`} />;
                    })()}
                    <h4 className="font-semibold text-white">Campaign Status</h4>
                  </div>
                  <p className={`text-sm capitalize ${getStatusColor(existingRegistration.campaign_status)}`}>
                    {existingRegistration.campaign_status?.replace(/-/g, ' ') || 'Pending'}
                  </p>
                </div>

                <div className="bg-slate-800/30 rounded-lg p-4 border border-slate-700/40">
                  <div className="flex items-center gap-2 mb-2">
                    {(() => {
                      const Icon = getStatusIcon(existingRegistration.overall_status);
                      return <Icon className={`w-5 h-5 ${getStatusColor(existingRegistration.overall_status)}`} />;
                    })()}
                    <h4 className="font-semibold text-white">Overall Status</h4>
                  </div>
                  <p className={`text-sm capitalize ${getStatusColor(existingRegistration.overall_status)}`}>
                    {existingRegistration.overall_status?.replace(/_/g, ' ') || 'Pending'}
                  </p>
                </div>
              </div>
            )}

            {timeline && timeline.length > 0 && (
              <div className="bg-slate-800/30 rounded-lg p-6 border border-slate-700/40">
                <h4 className="text-lg font-semibold text-white mb-4">Timeline</h4>
                <div className="space-y-4">
                  {timeline.map((event: any, index: number) => {
                    const Icon = getStatusIcon(event.status);
                    return (
                      <div key={index} className="flex gap-4">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                          event.status?.includes('approved') || event.status?.includes('verified')
                            ? 'bg-green-500/20'
                            : event.status?.includes('rejected') || event.status?.includes('failed')
                            ? 'bg-red-500/20'
                            : 'bg-yellow-500/20'
                        }`}>
                          <Icon className={`w-4 h-4 ${getStatusColor(event.status)}`} />
                        </div>
                        <div className="flex-1">
                          <p className="text-white font-medium">{event.title}</p>
                          <p className="text-sm text-slate-400">{event.description}</p>
                          {event.timestamp && (
                            <p className="text-xs text-slate-500 mt-1">
                              {new Date(event.timestamp).toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {existingRegistration.trust_hub_brand_failure_reason && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                <div className="flex gap-3">
                  <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold text-red-300 mb-1">Brand Registration Failed</p>
                    <p className="text-sm text-red-200">{existingRegistration.trust_hub_brand_failure_reason}</p>
                    <div className="mt-3">
                      <button
                        onClick={handleResubmit}
                        disabled={resubmitting}
                        className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {resubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Resetting...
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-4 h-4" />
                            Re-Submit Registration
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {existingRegistration.campaign_failure_reason && (
              <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4">
                <div className="flex gap-3">
                  <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-semibold text-red-300 mb-1">Campaign Registration Failed</p>
                    <p className="text-sm text-red-200">{existingRegistration.campaign_failure_reason}</p>
                    {(existingRegistration.campaign_failure_reason === 'Unknown' || 
                      existingRegistration.campaign_failure_reason === 'Campaign verification failed') && (
                      <p className="text-xs text-red-300/70 mt-2">
                        Click "Refresh Status" above to fetch the latest rejection details from Twilio, 
                        or contact support for assistance with your campaign registration.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
            </motion.div>
          )}
        </div>

        {currentStep < 4 && (
          <div className="flex items-center justify-between mt-8 pt-6 border-t border-slate-700/40">
            <button
              onClick={handleBack}
              disabled={currentStep === 1}
              className="px-6 py-2 bg-slate-700/40 text-slate-300 rounded-lg hover:bg-slate-700/60 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {currentStep < 3 ? (
              <button
                onClick={handleNext}
                className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
              >
                Next
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={loading}
                className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    Submit Registration
                  </>
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
