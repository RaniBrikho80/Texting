import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowRight, ArrowLeft, Crown, Sparkles, CheckCircle2, Shield, Zap } from 'lucide-react';
import { ServiceTypeSelector } from './ServiceTypeSelector';
import { PlanTierSelector } from './PlanTierSelector';
import { PaymentForm } from './PaymentForm';
import { OrganizationSetup } from './OrganizationSetup';
import { OnboardingSuccess } from './OnboardingSuccess';
import { OrganizationApprovalPending } from './OrganizationApprovalPending';
import { OrganizationApprovalRejected } from './OrganizationApprovalRejected';
import { EnterpriseInterestForm } from './EnterpriseInterestForm';
import { EnterprisePendingScreen } from './EnterprisePendingScreen';
import { useApprovalPolling } from '../../hooks/useApprovalPolling';
import { SubscriptionContext, ServiceType, SubscriptionPlan } from '../../types/subscription';
import { useAuth } from '../../lib/auth';

interface SubscriptionOnboardingProps {
  onComplete: () => void;
  userProfile: {
    system_role: string;
    organizations: any[];
    hasActiveSubscription: boolean;
    bypassedDueToRole: boolean;
  };
  isRenewalFlow?: boolean;
  organizationId?: string;
  organizationName?: string;
  subscriptionId?: string; // Add subscription ID prop
  initialStep?: number;
}

const steps = [
  { id: 1, name: 'Service', title: 'Choose Your Service' },
  { id: 2, name: 'Plan', title: 'Select Your Plan' },
  { id: 3, name: 'Payment', title: 'Payment Details' },
  { id: 4, name: 'Organization', title: 'Setup Organization' },
  { id: 5, name: 'Success', title: 'Welcome Aboard!' }
];

const renewalSteps = [
  { id: 1, name: 'Service', title: 'Choose Your Service' },
  { id: 2, name: 'Plan', title: 'Select Your Plan' },
  { id: 3, name: 'Payment', title: 'Payment Details' },
  { id: 4, name: 'Success', title: 'Welcome Back!' }
];

export function SubscriptionOnboarding({ 
  onComplete, 
  userProfile, 
  isRenewalFlow = false,
  organizationId,
  organizationName,
  subscriptionId, // Accept subscription ID prop
  initialStep = 1
}: SubscriptionOnboardingProps) {
  const { signOut } = useAuth();
  const currentSteps = isRenewalFlow ? renewalSteps : steps;
  const maxSteps = currentSteps.length;
  const [isTransitioning, setIsTransitioning] = useState(false);
  
  // Approval polling for pending organizations
  const { setShouldPoll, isPolling, lastChecked } = useApprovalPolling(
    userProfile?.approval_status === 'pending_approval'
  );

  // Initialize context with initialStep taking precedence
  const [context, setContext] = useState<SubscriptionContext>({
    selectedService: null,
    selectedPlan: null,
    billingCycle: 'monthly',
    currentStep: initialStep, // Use initialStep directly without fallback
    subscriptionId: subscriptionId, // Set subscription ID in context
    organizationData: {
      name: organizationName || '',
      type: 'mortgage'
    },
    approval_status: userProfile?.approval_status,
    submitted_at: userProfile?.submitted_at,
    rejection_reason: userProfile?.rejection_reason
  });

  // State for payment processing and errors
  const [isPaymentProcessing, setIsPaymentProcessing] = useState(false);
  const [paymentErrorMessage, setPaymentErrorMessage] = useState<string | null>(null);
  
  // State for enterprise flow
  const [enterpriseSubmitted, setEnterpriseSubmitted] = useState(false);

  // Effect to save progress to localStorage (but not restore from it)
  useEffect(() => {
    const progressKey = isRenewalFlow ? 'renewal_progress' : 'subscription_progress';
    localStorage.setItem(progressKey, JSON.stringify(context));
  }, [context, isRenewalFlow]);

  // Log when initialStep changes to help debug
  useEffect(() => {
    console.log('[SubscriptionOnboarding] INITIAL STEP RECEIVED:', {
      initialStep,
      currentStep: context.currentStep,
      isRenewalFlow,
      organizationName,
      timestamp: new Date().toISOString()
    });
    
    // Update context if initialStep changes and is different from current step
    if (initialStep !== context.currentStep) {
      console.log('[SubscriptionOnboarding] UPDATING STEP to match initialStep:', {
        from: context.currentStep,
        to: initialStep
      });
      setContext(prev => ({
        ...prev,
        currentStep: initialStep
      }));
    }
  }, [initialStep]);

  const handleStepChange = async (direction: 'next' | 'prev', newStep?: number) => {
    const oldStep = context.currentStep;
    const targetStep = newStep || (direction === 'next' ? context.currentStep + 1 : context.currentStep - 1);
    
    console.log('[SubscriptionOnboarding] STEP CHANGE - Starting transition:', {
      direction,
      oldStep,
      targetStep,
      isTransitioning,
      timestamp: new Date().toISOString()
    });
    
    setIsTransitioning(true);
    
    await new Promise(resolve => setTimeout(resolve, 150)); // Smooth transition
    
    setContext(prev => ({
      ...prev,
      currentStep: targetStep
    }));
    
    console.log('[SubscriptionOnboarding] STEP CHANGE - Completed transition:', {
      newStep: targetStep,
      timestamp: new Date().toISOString()
    });
    
    setIsTransitioning(false);
  };

  const handleServiceSelect = (service: ServiceType) => {
    setContext(prev => ({
      ...prev,
      selectedService: service,
      selectedPlan: null // Reset plan when service changes
    }));
    
    // For enterprise service, go directly to enterprise form (step 2 becomes enterprise form)
    if (service.isEnterprise) {
      handleStepChange('next');
    } else {
      handleStepChange('next');
    }
  };
  
  const handleEnterpriseSubmitSuccess = () => {
    setEnterpriseSubmitted(true);
  };
  
  const handleEnterpriseBack = () => {
    setContext(prev => ({
      ...prev,
      selectedService: null
    }));
    handleStepChange('prev');
  };

  const handlePlanSelect = (plan: SubscriptionPlan) => {
    setContext(prev => ({
      ...prev,
      selectedPlan: plan
    }));
  };

  const handlePaymentSuccess = (subscriptionId: string, organizationId?: string) => {
    console.log('[SubscriptionOnboarding] PAYMENT SUCCESS - Handler called:', {
      subscriptionId,
      organizationId,
      isRenewalFlow,
      currentStep: context.currentStep,
      timestamp: new Date().toISOString()
    });
    
    setIsPaymentProcessing(false);
    setPaymentErrorMessage(null);
    setContext(prev => ({
      ...prev,
      subscriptionId,
      organizationId
    }));
    
    console.log('[SubscriptionOnboarding] STEP TRANSITION - About to change step');
    // Small delay to ensure Stripe has fully completed
    setTimeout(() => {
      console.log('[SubscriptionOnboarding] STEP CHANGE - Executing:', {
        isRenewalFlow,
        targetStep: isRenewalFlow ? maxSteps : 'next',
        timestamp: new Date().toISOString()
      });
      
      if (isRenewalFlow) {
        // For renewal, skip organization setup and go directly to success
        handleStepChange('next', maxSteps);
      } else {
        // For new users, proceed to organization setup
        handleStepChange('next');
      }
    }, 100);
  };

  const handlePaymentStartProcessing = () => {
    setIsPaymentProcessing(true);
    setPaymentErrorMessage(null);
  };

  const handlePaymentError = (errorMessage: string) => {
    setIsPaymentProcessing(false);
    setPaymentErrorMessage(errorMessage);
  };
  
  const handleOrganizationComplete = () => {
    // Clear saved progress
    const progressKey = isRenewalFlow ? 'renewal_progress' : 'subscription_progress';
    localStorage.removeItem(progressKey);
    handleStepChange('next', maxSteps);
  };

  const handleFinalComplete = () => {
    const progressKey = isRenewalFlow ? 'renewal_progress' : 'subscription_progress';
    localStorage.removeItem(progressKey);
    onComplete();
  };

  // Container animation variants
  const containerVariants = {
    initial: { opacity: 0 },
    animate: { 
      opacity: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    exit: { 
      opacity: 0,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const stepContentVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { 
      opacity: 1, 
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    exit: { 
      opacity: 0, 
      x: -20,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <>
      <motion.div
        variants={containerVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        className="min-h-screen relative overflow-hidden"
      >
        {/* Video Background */}
        <div className="absolute inset-0">
          <video
            autoPlay
            muted
            loop
            playsInline
            className="w-full h-full object-cover"
          >
            <source
              src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/HeroVideoLojiqLoginVideo.mp4"
              type="video/mp4"
            />
          </video>
          
          {/* Dark Overlay for Readability */}
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm"></div>
        </div>

        {/* Background Effects */}
        <div className="absolute inset-0 overflow-hidden z-10">
          {Array.from({ length: 8 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute rounded-full opacity-5"
              style={{
                background: `linear-gradient(45deg, #3B82F6, #6366F1)`,
                width: `${Math.random() * 400 + 200}px`,
                height: `${Math.random() * 400 + 200}px`,
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
              }}
              animate={{
                x: [0, Math.random() * 100 - 50],
                y: [0, Math.random() * 100 - 50],
                scale: [1, 1.1, 1],
              }}
              transition={{
                duration: 10 + Math.random() * 10,
                repeat: Infinity,
                repeatType: "reverse",
                ease: "easeInOut"
              }}
            />
          ))}
        </div>

        {/* Logo */}
        <div className="absolute top-6 left-6 z-20">
          <img 
            src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/lojiq_logo_web.png"
            alt="Lojiq AI" 
            className="h-24 w-auto object-contain drop-shadow-lg"
          />
        </div>

        {/* Modern Header with Progress Steps - Top Right */}
        <div className="absolute top-6 right-6 z-20">
          <div className="max-w-6xl mx-auto">
            {/* Progress Steps Container */}
            <div className="relative bg-white/10 backdrop-blur-md rounded-full px-6 py-3 border border-white/20
                          shadow-lg">
              <div className="flex items-center justify-between">
                {currentSteps.map((step, index) => (
                  <React.Fragment key={step.id}>
                    <motion.div
                      className={`relative z-10 w-10 h-10 rounded-full flex items-center justify-center
                                font-semibold text-sm transition-all duration-300 ${
                        context.currentStep >= step.id
                          ? 'bg-gradient-to-r from-cyan-400 to-blue-500 text-white shadow-lg shadow-blue-500/50'
                          : 'bg-white/30 text-white/70 backdrop-blur-sm border border-white/30'
                      }`}
                      whileHover={{ scale: 1.05 }}
                    >
                      {context.currentStep > step.id ? (
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 300 }}
                        >
                          <CheckCircle2 className="w-5 h-5" />
                        </motion.div>
                      ) : (
                        step.id
                      )}
                    </motion.div>
                    
                    {index < currentSteps.length - 1 && (
                      <div className="flex-1 h-1 mx-3 bg-white/20 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full"
                          initial={{ width: '0%' }}
                          animate={{ 
                            width: context.currentStep > step.id ? '100%' : '0%' 
                          }}
                          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Modern Sign Out Button - Bottom Right */}
        <motion.button
          onClick={async () => {
            try {
              await signOut();
              window.location.href = '/login';
            } catch (error) {
              console.error('Error signing out:', error);
            }
          }}
          whileHover={{ scale: 1.05, y: -2 }}
          whileTap={{ scale: 0.95 }}
          className="fixed bottom-6 right-6 z-20 px-8 py-4 bg-white/10 hover:bg-white/20
                   text-white border border-white/30 hover:border-white/40
                   rounded-full transition-all duration-300 shadow-xl hover:shadow-2xl
                   backdrop-blur-md font-semibold tracking-wide
                   hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                   backdrop-saturate-150 font-medium text-sm
                   shadow-lg hover:shadow-xl
                   transform hover:-translate-y-0.5 transition-all duration-200"
        >
          Sign Out
        </motion.button>

        <div className="relative z-10 max-w-6xl mx-auto px-6 pt-32 pb-12">
          <AnimatePresence mode="wait">
            {!isTransitioning && (
              <motion.div
                key={context.currentStep}
                variants={stepContentVariants}
                initial="initial"
                animate="animate"
                exit="exit"
              >
                {/* Handle approval states first */}
                {userProfile?.approval_status === 'pending_approval' && (
                  <OrganizationApprovalPending
                    data={{
                      organization_name: organizationName || context.organizationData.name,
                      submitted_at: userProfile.submitted_at || new Date().toISOString(),
                      organization_id: organizationId || ''
                    }}
                  />
                )}
                
                {userProfile?.approval_status === 'rejected' && (
                  <OrganizationApprovalRejected
                    data={{
                      organization_name: organizationName || context.organizationData.name,
                      rejection_reason: userProfile.rejection_reason || 'Please contact support for details',
                      organization_id: organizationId || ''
                    }}
                  />
                )}
                
                {/* Normal onboarding flow */}
                {!userProfile?.approval_status || userProfile.approval_status === 'approved' ? (
                  <>
                {context.currentStep === 1 && (
                  <ServiceTypeSelector 
                    onServiceSelect={handleServiceSelect}
                    selectedService={context.selectedService}
                  />
                )}
                
                {context.currentStep === 2 && context.selectedService && !context.selectedService.isEnterprise && (
                  <PlanTierSelector
                    service={context.selectedService}
                    selectedPlan={context.selectedPlan}
                    billingCycle={context.billingCycle}
                    onPlanSelect={handlePlanSelect}
                    onBillingCycleChange={(cycle) => setContext(prev => ({ ...prev, billingCycle: cycle }))}
                    onNext={() => context.selectedPlan && handleStepChange('next')}
                    onBack={() => handleStepChange('prev')}
                    isRenewalFlow={isRenewalFlow}
                    organizationName={organizationName}
                  />
                )}
                
                {context.currentStep === 2 && context.selectedService?.isEnterprise && !enterpriseSubmitted && (
                  <EnterpriseInterestForm
                    service={context.selectedService}
                    onBack={handleEnterpriseBack}
                    onSubmitSuccess={handleEnterpriseSubmitSuccess}
                  />
                )}
                
                {context.currentStep === 2 && context.selectedService?.isEnterprise && enterpriseSubmitted && (
                  <EnterprisePendingScreen
                    onBackToHome={handleFinalComplete}
                  />
                )}
                
                {context.currentStep === 3 && context.selectedPlan && (
                  <PaymentForm
                    plan={context.selectedPlan}
                    billingCycle={context.billingCycle}
                    onSuccess={handlePaymentSuccess}
                    onBack={() => handleStepChange('prev')}
                    isRenewalFlow={isRenewalFlow}
                    organizationId={organizationId}
                    isPaymentProcessing={isPaymentProcessing}
                    paymentErrorMessage={paymentErrorMessage}
                    onPaymentStartProcessing={handlePaymentStartProcessing}
                    onPaymentError={handlePaymentError}
                  />
                )}
                
                {context.currentStep === 4 && !isRenewalFlow && (
                  <OrganizationSetup
                    subscriptionId={context.subscriptionId}
                    selectedService={context.selectedService}
                    organizationData={context.organizationData}
                    onOrganizationDataChange={(data) => setContext(prev => ({ 
                      ...prev, 
                      organizationData: { ...prev.organizationData, ...data }
                    }))}
                    onComplete={handleOrganizationComplete}
                    onBack={() => handleStepChange('prev')}
                  />
                )}
                
                {context.currentStep === maxSteps && (
                  <OnboardingSuccess
                    service={context.selectedService}
                    plan={context.selectedPlan}
                    organizationName={context.organizationData.name}
                    isRenewalFlow={isRenewalFlow}
                    onComplete={handleFinalComplete}
                  />
                )}
                  </>
                ) : null}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Decorative Elements */}
        <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-blue-50/50 to-transparent" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-indigo-100/30 to-transparent rounded-full blur-3xl" />
        <div className="absolute bottom-0 left-0 w-96 h-96 bg-gradient-to-tr from-blue-100/30 to-transparent rounded-full blur-3xl" />
      </motion.div>
    </>
  );
}