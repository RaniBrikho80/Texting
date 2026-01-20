import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { ArrowRight, ArrowLeft, CreditCard, Shield, Lock, CheckCircle2, Loader2, AlertCircle, Tag, Gift, X } from 'lucide-react';
import { loadStripe } from '@stripe/stripe-js';
import StripeCardElementWrapper from './StripeCardElementWrapper'; // Import the new component
import { SubscriptionPlan } from '../../types/subscription';

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

interface PaymentFormProps {
  plan: SubscriptionPlan;
  billingCycle: 'monthly' | 'annual';
  onSuccess: (subscriptionId: string) => void;
  onBack: () => void;
  isRenewalFlow?: boolean;
  organizationId?: string;
  isPaymentProcessing: boolean;
  paymentErrorMessage: string | null;
  onPaymentStartProcessing: () => void;
  onPaymentError: (errorMessage: string) => void;
  initialPromoCode?: string; // Pre-filled promo code for promo signups
}

const cardElementOptions = {
  style: {
    base: {
      fontSize: '16px',
      color: '#374151',
      fontFamily: 'Inter, sans-serif',
      fontSmoothing: 'antialiased',
      '::placeholder': {
        color: '#9CA3AF',
      },
      iconColor: '#6B7280',
    },
    invalid: {
      color: '#EF4444',
      iconColor: '#EF4444',
    },
  },
};

function PaymentFormContent({ 
  plan, 
  billingCycle, 
  onSuccess, 
  onBack,
  isRenewalFlow,
  organizationId,
  isPaymentProcessing,
  paymentErrorMessage,
  onPaymentStartProcessing,
  onPaymentError,
  initialPromoCode
}: PaymentFormProps) {
  const stripe = useStripe();
  const elements = useElements();
  const [cardComplete, setCardComplete] = useState(false);
  const [elementMounted, setElementMounted] = useState(false);
  
  const [promoCode, setPromoCode] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState(initialPromoCode || '');
  const [promoCodeValidating, setPromoCodeValidating] = useState(false);
  const [promoCodeError, setPromoCodeError] = useState<string | null>(null);
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    type: 'trial' | 'discount' | 'credits';
    trial_days?: number;
    discount_percent?: number;
    discount_amount?: number;
    credits_amount?: number;
    description?: string;
  } | null>(null);
  const [autoApplyAttempted, setAutoApplyAttempted] = useState(false);

  // Log Stripe and Elements availability
  useEffect(() => {
    console.log('[PaymentForm] STRIPE INSTANCES - Status changed:', {
      stripeReady: !!stripe,
      elementsReady: !!elements,
      timestamp: new Date().toISOString()
    });
  }, [stripe, elements]); // Keep this useEffect for overall Stripe/Elements readiness

  // Auto-apply promo code on mount when initialPromoCode is provided
  useEffect(() => {
    if (initialPromoCode && !autoApplyAttempted && !appliedPromo) {
      console.log('[PaymentForm] AUTO-APPLYING promo code:', initialPromoCode);
      setAutoApplyAttempted(true);
      
      // Trigger promo code validation
      const autoApplyPromo = async () => {
        setPromoCodeValidating(true);
        setPromoCodeError(null);
        
        try {
          const serviceType = plan.id.includes('receptionist') ? 'receptionist' :
                             plan.id.includes('outbound') ? 'outbound' : 
                             plan.id.includes('custom') ? 'custom_agents' : 'receptionist';
          
          const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/promotional-codes/validate`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              code: initialPromoCode.trim().toUpperCase(),
              serviceType: serviceType,
              planTier: plan.tier
            })
          });

          const result = await response.json();

          if (response.ok && result.success) {
            setAppliedPromo({
              code: result.data.code,
              type: result.data.type,
              trial_days: result.data.trial_days,
              discount_percent: result.data.discount_percent,
              discount_amount: result.data.discount_amount,
              credits_amount: result.data.credits_amount,
              description: result.data.description
            });
            setPromoCode(result.data.code);
            setPromoCodeInput(''); // Clear input after successful apply
            console.log('[PaymentForm] Promo code auto-applied successfully:', result.data);
          } else {
            console.warn('[PaymentForm] Auto-apply promo failed:', result.error);
            // Keep the code in the input for manual retry
            setPromoCodeInput(initialPromoCode);
          }
        } catch (error) {
          console.error('[PaymentForm] Auto-apply promo error:', error);
          // Keep the code in the input for manual retry
          setPromoCodeInput(initialPromoCode);
        } finally {
          setPromoCodeValidating(false);
        }
      };
      
      autoApplyPromo();
    }
  }, [initialPromoCode, autoApplyAttempted, appliedPromo, plan.id, plan.tier]);

  // Memoize the onChange handler to prevent unnecessary re-renders of the wrapper
  const handleCardElementChange = useCallback((e: any) => {
    setCardComplete(e.complete);
    if (e.error?.message) {
      onPaymentError(e.error.message);
    } else if (paymentErrorMessage) {
      // Clear error when user fixes the card
      onPaymentError('');
    }
  }, [setCardComplete, onPaymentError, paymentErrorMessage]);

  const formatPrice = (price: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
    }).format(price);
  };

  const currentPrice = billingCycle === 'annual' ? plan.annualPrice : plan.price;

  const handleApplyPromoCode = async () => {
    if (!promoCodeInput.trim()) {
      setPromoCodeError('Please enter a promo code');
      return;
    }

    setPromoCodeValidating(true);
    setPromoCodeError(null);

    try {
      // Extract service type from plan ID for validation
      const serviceType = plan.id.includes('receptionist') ? 'receptionist' :
                         plan.id.includes('outbound') ? 'outbound' : 
                         plan.id.includes('custom') ? 'custom_agents' : 'receptionist';
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/promotional-codes/validate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          code: promoCodeInput.trim().toUpperCase(),
          serviceType: serviceType,
          planTier: plan.tier
        })
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        setPromoCodeError(result.error || 'Invalid promo code');
        return;
      }

      setAppliedPromo({
        code: result.data.code,
        type: result.data.type,
        trial_days: result.data.trial_days,
        discount_percent: result.data.discount_percent,
        discount_amount: result.data.discount_amount,
        credits_amount: result.data.credits_amount,
        description: result.data.description
      });
      setPromoCode(result.data.code);
      setPromoCodeInput('');
    } catch (error) {
      console.error('[PaymentForm] Promo code validation error:', error);
      setPromoCodeError('Failed to validate promo code. Please try again.');
    } finally {
      setPromoCodeValidating(false);
    }
  };

  const handleRemovePromoCode = () => {
    setAppliedPromo(null);
    setPromoCode('');
    setPromoCodeError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('[PaymentForm] PAYMENT SUBMISSION - Starting process:', {
      stripeReady: !!stripe, elementsReady: !!elements, timestamp: new Date().toISOString()
    });
    if (!stripe || !elements) {
      console.error('[PaymentForm] PAYMENT ERROR - Stripe not ready:', {
        stripeReady: !!stripe,
        elementsReady: !!elements,
      });
      onPaymentError('Payment system not ready. Please refresh and try again.');
      return;
    }

    const cardElement = elements.getElement(CardElement);
    console.log('[PaymentForm] CARD ELEMENT - Pre-payment check:', {
      cardElementExists: !!cardElement,
      timestamp: new Date().toISOString()
    });
    
    if (!cardElement) {
      console.error('[PaymentForm] PAYMENT ERROR - Card element not found:', {
        elementsReady: !!elements,
        timestamp: new Date().toISOString()
      });
      onPaymentError('Card element not found. Please refresh and try again.');
      return;
    }

    try {
      console.log('[PaymentForm] PAYMENT SUBMISSION - Starting process:', {
        stripeReady: !!stripe, elementsReady: !!elements, timestamp: new Date().toISOString()
      });
      // Create payment method
      console.log('[PaymentForm] STRIPE API CALL - Creating payment method with card element');
      const { error: paymentMethodError, paymentMethod } = await stripe.createPaymentMethod({
        type: 'card',
        card: cardElement,
      });

      console.log('[PaymentForm] PAYMENT METHOD - Creation result:', {
        success: !paymentMethodError,
        hasPaymentMethod: !!paymentMethod,
        errorMessage: paymentMethodError?.message,
        timestamp: new Date().toISOString()
      });

      if (paymentMethodError) {
        throw new Error(paymentMethodError.message);
      }

      onPaymentStartProcessing(); // Move this here
      // Extract service type from plan ID
      const serviceType = plan.id.includes('receptionist') ? 'receptionist' :
                         plan.id.includes('outbound') ? 'outbound' : 
                         plan.id.includes('custom') ? 'custom_agents' : 'receptionist';

      console.log('[PaymentForm] BACKEND API CALL - Creating subscription:', {
        serviceType,
        planTier: plan.tier,
        billingCycle,
        paymentMethodId: paymentMethod.id,
        promoCode: promoCode || undefined,
        timestamp: new Date().toISOString()
      });

      // Create subscription via new backend API
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication required');
      }

      const subscriptionPayload: any = {
        service_type: serviceType,
        plan_tier: plan.tier, 
        billing_cycle: billingCycle,
        payment_method_id: paymentMethod.id
      };

      if (promoCode) {
        subscriptionPayload.promo_code = promoCode;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(subscriptionPayload)
      });

      console.log('[PaymentForm] BACKEND API RESPONSE - Subscription creation:', {
        responseOk: response.ok,
        status: response.status,
        timestamp: new Date().toISOString()
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('[PaymentForm] BACKEND API ERROR:', {
          status: response.status,
          error: errorData,
          timestamp: new Date().toISOString()
        });
        throw new Error(errorData.error || 'Failed to create subscription');
      }

      const result = await response.json();
      
      console.log('[PaymentForm] SUBSCRIPTION RESULT:', {
        success: result.success,
        requiresAction: result.data?.requires_action,
        hasClientSecret: !!result.data?.client_secret,
        subscriptionId: result.data?.subscription_id,
        timestamp: new Date().toISOString()
      });
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to create subscription');
      }
      
      // Handle 3D Secure authentication if required
      if (result.data.requires_action && result.data.client_secret) {
        console.log('[PaymentForm] 3DS AUTHENTICATION - Confirming card payment');
        const { error: confirmError } = await stripe.confirmCardPayment(result.data.client_secret);
        console.log('[PaymentForm] 3DS RESULT:', {
          success: !confirmError,
          errorMessage: confirmError?.message,
          timestamp: new Date().toISOString()
        });
        if (confirmError) {
          throw new Error(confirmError.message);
        }
      }

      // Ensure we wait for Stripe to fully complete before calling success
      console.log('[PaymentForm] PAYMENT SUCCESS - Waiting before callback');
      await new Promise(resolve => setTimeout(resolve, 500));

      console.log('[PaymentForm] CALLING SUCCESS CALLBACK:', {
        subscriptionId: result.data.subscription_id,
        organizationId: result.data.organization_id,
        timestamp: new Date().toISOString()
      });
      
      setTimeout(() => {
        onSuccess(result.data.subscription_id, result.data.organization_id);
      }, 100);

    } catch (error) {
      console.error('[PaymentForm] PAYMENT ERROR - Full details:', {
        error: error instanceof Error ? error.message : String(error),
        errorStack: error instanceof Error ? error.stack : undefined,
        stripeReady: !!stripe,
        elementsReady: !!elements,
        cardElementExists: !!(elements?.getElement(CardElement)),
        elementMounted,
        timestamp: new Date().toISOString()
      });
      
      // Enhanced error messages for common Stripe errors
      let errorMessage = 'Payment failed';
      if (error instanceof Error) {
        if (error.message.includes('card_declined')) {
          errorMessage = 'Your card was declined. Please try a different payment method.';
        } else if (error.message.includes('insufficient_funds')) {
          errorMessage = 'Insufficient funds on your card. Please try a different payment method.';
        } else if (error.message.includes('authentication_required')) {
          errorMessage = 'Authentication required. Please complete the verification process.';
        } else {
          errorMessage = error.message;
        }
      }
      onPaymentError(errorMessage);
    }
  };

  if (isPaymentProcessing) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center space-y-6"
        >
          <div className="relative w-32 h-20 mx-auto">
            {/* Infinity Symbol SVG */}
            <motion.svg
              width="128"
              height="80"
              viewBox="0 0 128 80"
              className="absolute inset-0"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.8 }}
            >
              {/* Infinity Path */}
              <motion.path
                d="M20,40 C20,25 30,15 45,15 C55,15 60,20 64,25 C68,20 73,15 83,15 C98,15 108,25 108,40 C108,55 98,65 83,65 C73,65 68,60 64,55 C60,60 55,65 45,65 C30,65 20,55 20,40 Z"
                fill="none"
                stroke="url(#infinityGradient)"
                strokeWidth="3"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 1.5, ease: "easeInOut" }}
              />
              
              {/* Gradient Definition */}
              <defs>
                <motion.linearGradient
                  id="infinityGradient"
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                  animate={{
                    x1: ["0%", "100%", "0%"],
                    x2: ["100%", "0%", "100%"],
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                >
                  <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.8" />
                  <stop offset="25%" stopColor="#8B5CF6" stopOpacity="1" />
                  <stop offset="50%" stopColor="#06B6D4" stopOpacity="1" />
                  <stop offset="75%" stopColor="#8B5CF6" stopOpacity="1" />
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.8" />
                </motion.linearGradient>
                
                {/* Glow Effect */}
                <filter id="glow">
                  <feGaussianBlur stdDeviation="4" result="coloredBlur"/>
                  <feMerge> 
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                  </feMerge>
                </filter>
              </defs>
            </motion.svg>

            {/* Flowing Particles */}
            {Array.from({ length: 12 }).map((_, i) => (
              <motion.div
                key={i}
                className="absolute w-2 h-2 bg-gradient-to-r from-cyan-400 to-blue-500 rounded-full"
                style={{
                  filter: 'drop-shadow(0 0 4px rgba(59, 130, 246, 0.8))'
                }}
                animate={{
                  offsetDistance: ["0%", "100%"],
                  scale: [0.8, 1.2, 0.8],
                  opacity: [0.6, 1, 0.6]
                }}
                transition={{
                  duration: 4,
                  repeat: Infinity,
                  delay: i * 0.3,
                  ease: "linear"
                }}
                style={{
                  offsetPath: "path('M20,40 C20,25 30,15 45,15 C55,15 60,20 64,25 C68,20 73,15 83,15 C98,15 108,25 108,40 C108,55 98,65 83,65 C73,65 68,60 64,55 C60,60 55,65 45,65 C30,65 20,55 20,40 Z')",
                  offsetRotate: "0deg"
                }}
              />
            ))}

            {/* Central Glow */}
            <motion.div
              className="absolute inset-0 flex items-center justify-center"
              animate={{
                scale: [1, 1.1, 1],
                opacity: [0.4, 0.8, 0.4]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              <div className="w-8 h-8 bg-gradient-to-r from-cyan-400 to-purple-500 rounded-full blur-sm" />
            </motion.div>

            {/* Ripple Effects */}
            {Array.from({ length: 3 }).map((_, i) => (
              <motion.div
                key={`ripple-${i}`}
                className="absolute inset-0 border-2 border-blue-400/30 rounded-full"
                animate={{
                  scale: [0.8, 2, 0.8],
                  opacity: [0.8, 0, 0.8]
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  delay: i * 0.6,
                  ease: "easeOut"
                }}
              />
            ))}
          </div>
          <div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">
              Processing Payment
            </h3>
            <motion.p 
              className="text-gray-600 font-medium"
              animate={{
                opacity: [0.7, 1, 0.7]
              }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              Please wait while we securely process your payment...
            </motion.p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="text-center space-y-4"
      >
        <h1 className="text-3xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          Complete Your Subscription
        </h1>
        <p className="text-lg text-white/90 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]">
          You're subscribing to <strong>{plan.name}</strong> plan
        </p>
      </motion.div>

      {/* Processing Overlay */}
      <AnimatePresence>
        {isPaymentProcessing && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-white/90 backdrop-blur-sm z-10 flex items-center justify-center rounded-2xl"
          >
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 20 }}
              className="text-center space-y-6"
            >
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                className="w-20 h-20 bg-gradient-to-r from-blue-500 to-indigo-600 
                         rounded-2xl flex items-center justify-center mx-auto shadow-lg"
              >
                <CreditCard className="w-10 h-10 text-white" />
              </motion.div>
              <div>
                <h3 className="text-2xl font-bold text-gray-900 mb-2">
                  Processing Payment
                </h3>
                <p className="text-gray-600">
                  Please wait while we securely process your payment...
                </p>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Order Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xl"
      >
        <h3 className="text-lg font-bold text-gray-900 mb-4">Order Summary</h3>
        
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-gray-800 font-medium">{plan.name} Plan</span>
            <span className="text-xl font-bold text-gray-900">{formatPrice(currentPrice)}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-gray-600">Billing Cycle</span>
            <span className="text-gray-800 font-medium capitalize">{billingCycle}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-gray-600">Calls Included</span>
            <span className="text-gray-800 font-medium">{plan.callsIncluded.toLocaleString()}</span>
          </div>

          {/* Promo Code Section */}
          <div className="border-t border-gray-200 pt-4 mt-4">
            <div className="flex items-center gap-2 mb-3">
              <Tag className="w-4 h-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Promo Code</span>
            </div>
            
            {appliedPromo ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-xl"
              >
                <div className="flex items-center gap-2">
                  <Gift className="w-5 h-5 text-green-600" />
                  <div>
                    <span className="font-semibold text-green-700">{appliedPromo.code}</span>
                    {appliedPromo.type === 'trial' && appliedPromo.trial_days && (
                      <p className="text-sm text-green-600">
                        {appliedPromo.trial_days}-day free trial applied
                      </p>
                    )}
                    {appliedPromo.type === 'discount' && appliedPromo.discount_percent && (
                      <p className="text-sm text-green-600">
                        {appliedPromo.discount_percent}% off applied
                      </p>
                    )}
                    {appliedPromo.type === 'credits' && appliedPromo.credits_amount && (
                      <p className="text-sm text-green-600">
                        ${(appliedPromo.credits_amount / 100).toFixed(2)} credits applied
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemovePromoCode}
                  className="p-1 text-gray-400 hover:text-red-500 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </motion.div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => {
                      setPromoCodeInput(e.target.value.toUpperCase());
                      setPromoCodeError(null);
                    }}
                    placeholder="Enter promo code"
                    className="flex-1 px-4 py-2 border-2 border-gray-200 rounded-xl text-sm
                             focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10
                             transition-all duration-200 uppercase"
                    disabled={promoCodeValidating || isPaymentProcessing}
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromoCode}
                    disabled={promoCodeValidating || isPaymentProcessing || !promoCodeInput.trim()}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-200
                              ${promoCodeValidating || !promoCodeInput.trim()
                                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                                : 'bg-blue-500 text-white hover:bg-blue-600'
                              }`}
                  >
                    {promoCodeValidating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      'Apply'
                    )}
                  </button>
                </div>
                {promoCodeError && (
                  <motion.p
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="text-sm text-red-500 flex items-center gap-1"
                  >
                    <AlertCircle className="w-4 h-4" />
                    {promoCodeError}
                  </motion.p>
                )}
              </div>
            )}
          </div>
          
          <div className="border-t-2 border-gray-200 pt-4 mt-4">
            <div className="flex justify-between items-center">
              <span className="text-lg font-bold text-gray-900">Total</span>
              <div className="text-right">
                {appliedPromo?.type === 'trial' && appliedPromo.trial_days ? (
                  <div>
                    <span className="text-2xl font-bold text-green-600">$0.00 today</span>
                    <p className="text-sm text-gray-600 mt-1">
                      Then {formatPrice(currentPrice)}/{billingCycle === 'annual' ? 'year' : 'month'} after {appliedPromo.trial_days} days
                    </p>
                  </div>
                ) : (
                  <span className="text-2xl font-bold text-gray-900">
                    {formatPrice(currentPrice)}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </motion.div>

      {/* Payment Form - Always mounted, disabled when processing */}
      <form
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-white/80 backdrop-blur-xl rounded-2xl border border-gray-200/60 
                     p-8 shadow-lg"
          style={{ pointerEvents: isPaymentProcessing ? 'none' : 'auto' }}
        >
            <div className="flex items-center gap-3 mb-6">
              <Shield className="w-6 h-6 text-green-500" />
              <div>
                <h3 className="text-lg font-bold text-gray-900">Secure Payment</h3>
                <p className="text-sm text-gray-600">Your payment information is encrypted and secure</p>
              </div>
            </div>

            {/* Card Element */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-3">
                Card Information
              </label>
              <div className="p-4 border-2 border-gray-200 rounded-xl focus-within:border-blue-500 
                            focus-within:ring-4 focus-within:ring-blue-500/10 transition-all duration-200
                            bg-white shadow-sm">
                <StripeCardElementWrapper
                  options={cardElementOptions} // Pass options
                  onChange={handleCardElementChange} // Pass onChange handler
                  disabled={isPaymentProcessing} // Disable when processing
                />
              </div>
            </div>

            {/* Error Display */}
            {paymentErrorMessage && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-xl border border-red-200"
              >
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p className="text-sm">{paymentErrorMessage}</p>
              </motion.div>
            )}

            {/* Security Notice */}
            <div className="flex items-center justify-center gap-2 text-sm text-gray-500">
              <Lock className="w-4 h-4" />
              <span>Secured by Stripe • SSL Encrypted • PCI Compliant</span>
            </div>

            {/* Navigation Buttons */}
            <div className="flex items-center justify-between pt-6">
              <motion.button
                type="button"
                onClick={onBack}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-6 py-3 text-gray-600 bg-white/80 
                         hover:bg-white border-2 border-gray-200 hover:border-gray-300 
                         rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                         backdrop-blur-sm font-semibold"
              >
                <ArrowLeft className="w-5 h-5" />
                Back to Plans
              </motion.button>

              <motion.button
                type="submit" // Submit button
                disabled={!cardComplete || isPaymentProcessing}
                whileHover={{ scale: !cardComplete || isPaymentProcessing ? 1 : 1.02 }}
                whileTap={{ scale: !cardComplete || isPaymentProcessing ? 1 : 0.98 }}
                className={`flex items-center gap-2 px-8 py-3 rounded-xl font-bold 
                          transition-all duration-200 shadow-lg hover:shadow-xl
                          ${cardComplete && !isPaymentProcessing
                            ? 'bg-gradient-to-r from-green-500 to-emerald-600 text-white hover:from-green-600 hover:to-emerald-700'
                            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                          }`}
              >
                {isPaymentProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CreditCard className="w-5 h-5" />
                    Complete Payment
                  </>
                )}
              </motion.button>
            </div> {/* End of button container */}
        </motion.div>
      </form> {/* End of form */}
    </div>
  );
}

export function PaymentForm(props: PaymentFormProps) {
  return (
    <Elements stripe={stripePromise}>
      <PaymentFormContent {...props} />
    </Elements>
  );
}