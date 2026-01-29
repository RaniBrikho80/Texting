import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { X, CreditCard, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import axios from '../../lib/axiosConfig';

// Initialize Stripe outside of component to avoid recreating on every render
const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

interface StripePaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  amount: number;
  onSuccess: () => void;
  organizationId?: string;
}

const CheckoutForm: React.FC<{ amount: number; onSuccess: () => void; onClose: () => void }> = ({ 
  amount, 
  onSuccess, 
  onClose 
}) => {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [elementReady, setElementReady] = useState(false);
  const [elementLoadError, setElementLoadError] = useState<string | null>(null);

  useEffect(() => {
    console.log('[CheckoutForm] State update - stripe:', !!stripe, 'elements:', !!elements, 'elementReady:', elementReady, 'error:', elementLoadError);
  }, [stripe, elements, elementReady, elementLoadError]);

  // Add timeout for element initialization - if not ready after 30 seconds, show error
  useEffect(() => {
    if (!elementReady && !elementLoadError) {
      const timeout = setTimeout(() => {
        if (!elementReady) {
          console.error('[CheckoutForm] PaymentElement initialization timeout after 30 seconds');
          setElementLoadError('Payment form took too long to load. Please close and try again.');
        }
      }, 30000);
      return () => clearTimeout(timeout);
    }
  }, [elementReady, elementLoadError]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('[CheckoutForm] handleSubmit called!', {
      hasStripe: !!stripe,
      hasElements: !!elements,
      elementReady,
      elementLoadError,
      processing
    });

    // If stripe or elements not yet loaded, wait briefly and retry
    if (!stripe || !elements) {
      console.warn('[CheckoutForm] Stripe or Elements not loaded yet - waiting briefly...');
      setProcessing(true);
      setError(null);
      
      // Wait up to 3 seconds for stripe/elements to be available
      let attempts = 0;
      const maxAttempts = 30;
      
      const waitForStripe = (): Promise<boolean> => {
        return new Promise((resolve) => {
          const checkInterval = setInterval(() => {
            attempts++;
            if (stripe && elements) {
              clearInterval(checkInterval);
              resolve(true);
            } else if (attempts >= maxAttempts) {
              clearInterval(checkInterval);
              resolve(false);
            }
          }, 100);
        });
      };
      
      const stripeReady = await waitForStripe();
      if (!stripeReady || !stripe || !elements) {
        console.error('[CheckoutForm] Stripe or Elements not loaded after waiting');
        setError('Payment system is not ready. Please close this dialog and try again.');
        setProcessing(false);
        return;
      }
    }

    setProcessing(true);
    setError(null);

    try {
      // Submit the PaymentElement to create the payment method
      const { error: submitError } = await elements.submit();
      
      if (submitError) {
        setError(submitError.message || 'Failed to process payment details');
        setProcessing(false);
        return;
      }

      // Confirm the payment with the server
      const { error: confirmError } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          return_url: `${window.location.origin}/billing`,
        },
        redirect: 'if_required',
      });

      if (confirmError) {
        setError(confirmError.message || 'Payment failed');
        setProcessing(false);
      } else {
        setSuccess(true);
        setTimeout(() => {
          onSuccess();
          onClose();
        }, 2000);
      }
    } catch (err: any) {
      console.error('Payment error:', err);
      setError(err.message || 'An error occurred during payment');
      setProcessing(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {success ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center py-8"
        >
          <CheckCircle className="w-16 h-16 text-green-400 mx-auto mb-4" />
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Payment Successful!</h3>
          <p className="text-slate-600 dark:text-slate-300">
            ${amount.toFixed(2)} has been added to your account
          </p>
        </motion.div>
      ) : (
        <>
          <div className="billing-card rounded-lg p-3 border admin-border">
            <div className="flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">Amount to add:</span>
              <span className="text-2xl font-bold text-slate-900 dark:text-white">${amount.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <PaymentElement 
              onReady={() => {
                console.log('[PaymentElement] Successfully mounted and ready!');
                setElementReady(true);
                setElementLoadError(null);
              }}
              onLoadError={(event) => {
                console.error('[PaymentElement] Load error:', event.error);
                setElementLoadError(event.error?.message || 'Failed to load payment form');
              }}
              options={{
                layout: 'auto',
                fields: {
                  billingDetails: 'auto',
                }
              }}
            />
          </div>

          {elementLoadError && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-red-500/10 border border-red-400/30 rounded-lg p-3 flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-red-300 text-sm">{elementLoadError}</p>
            </motion.div>
          )}

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-red-500/10 border border-red-400/30 rounded-lg p-3 flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-red-300 text-sm">{error}</p>
            </motion.div>
          )}

          <div className="flex gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="flex-1 px-4 py-2.5 billing-muted hover:billing-skeleton text-slate-700 dark:text-white 
                       rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!elementReady || processing || !!elementLoadError}
              className="flex-1 px-4 py-2.5 bg-gradient-to-r from-indigo-500 to-purple-600 
                       hover:from-indigo-600 hover:to-purple-700 text-white rounded-lg 
                       font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed
                       flex items-center justify-center gap-2"
            >
              {processing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Processing...
                </>
              ) : elementLoadError ? (
                <>
                  <AlertCircle className="w-5 h-5" />
                  Cannot Pay
                </>
              ) : !elementReady ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Loading...
                </>
              ) : (
                <>
                  <CreditCard className="w-5 h-5" />
                  Pay ${amount.toFixed(2)}
                </>
              )}
            </button>
          </div>
        </>
      )}
    </form>
  );
};

const StripePaymentModal: React.FC<StripePaymentModalProps> = ({ 
  isOpen, 
  onClose, 
  amount,
  onSuccess,
  organizationId
}) => {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [customerSessionSecret, setCustomerSessionSecret] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastOrgId, setLastOrgId] = useState<string | undefined>(undefined);
  
  // Track if we're currently creating an intent to prevent duplicate requests
  const isCreatingIntentRef = React.useRef(false);
  const wasOpenRef = React.useRef(false);

  // Reset state when modal opens OR closes - ensures fresh state every time
  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    const justClosed = !isOpen && wasOpenRef.current;
    
    if (justOpened) {
      console.log('[PaymentModal] Modal OPENED - resetting state for fresh payment');
      setClientSecret(null);
      setCustomerSessionSecret(null);
      setCustomerId(null);
      setLoading(true);
      setError(null);
      isCreatingIntentRef.current = false;
    }
    
    if (justClosed) {
      console.log('[PaymentModal] Modal closed - resetting state');
      setClientSecret(null);
      setCustomerSessionSecret(null);
      setCustomerId(null);
      setLoading(true);
      setError(null);
      isCreatingIntentRef.current = false;
      setLastOrgId(undefined);
    }
    
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Reset state when organization changes while modal is open
  useEffect(() => {
    if (isOpen && organizationId && lastOrgId && organizationId !== lastOrgId) {
      console.log('[PaymentModal] Organization changed - resetting for new org:', { from: lastOrgId, to: organizationId });
      setClientSecret(null);
      setCustomerSessionSecret(null);
      setCustomerId(null);
      setLoading(true);
      setError(null);
      isCreatingIntentRef.current = false;
    }
    if (organizationId) {
      setLastOrgId(organizationId);
    }
  }, [organizationId, isOpen, lastOrgId]);

  // Create payment intent when modal is open, amount is valid, and we don't have a clientSecret yet
  // This runs on open AND whenever amount changes while open
  useEffect(() => {
    console.log('[PaymentModal] Effect check:', { isOpen, amount, hasClientSecret: !!clientSecret, isCreating: isCreatingIntentRef.current });
    
    // Only create intent if:
    // 1. Modal is open
    // 2. Amount is valid (> 0)
    // 3. We don't already have a clientSecret
    // 4. We're not currently creating one
    // 5. No error state (would need manual retry)
    if (isOpen && amount > 0 && !clientSecret && !isCreatingIntentRef.current && !error) {
      console.log('[PaymentModal] Triggering payment intent creation');
      createPaymentIntentAsync();
    }
  }, [isOpen, amount, clientSecret, error]);
  
  const createPaymentIntentAsync = async () => {
    if (isCreatingIntentRef.current) {
      console.log('[PaymentModal] Already creating intent, skipping');
      return;
    }
    
    isCreatingIntentRef.current = true;
    setLoading(true);
    setError(null);
    
    console.log('[PaymentModal] Creating payment intent for amount:', amount);
    
    try {
      const response = await axios.post('/api/v1/payments/create-payment-intent', {
        amount: amount,
      });

      console.log('[PaymentModal] Payment intent response:', {
        hasClientSecret: !!response.data.clientSecret,
        clientSecretLength: response.data.clientSecret?.length,
        hasCustomerSession: !!response.data.customerSessionSecret,
        customerId: response.data.customerId
      });
      
      setClientSecret(response.data.clientSecret);
      setCustomerSessionSecret(response.data.customerSessionSecret);
      setCustomerId(response.data.customerId);
    } catch (err: any) {
      console.error('[PaymentModal] Create payment intent error:', err);
      console.error('[PaymentModal] Error response:', err.response?.data);
      setError(err.response?.data?.error || 'Failed to initialize payment');
    } finally {
      setLoading(false);
      isCreatingIntentRef.current = false;
    }
  };
  
  // Retry function for error state
  const retryPaymentIntent = () => {
    console.log('[PaymentModal] Retrying payment intent creation');
    setError(null);
    setClientSecret(null);
    // The effect will trigger automatically once error is cleared
  };

  // Lock body scroll and scroll to top when modal is open
  React.useEffect(() => {
    if (isOpen) {
      // Scroll page to top to ensure modal is visible
      window.scrollTo({ top: 0, behavior: 'smooth' });
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[9999] flex items-start justify-center p-4 overflow-y-auto">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        />

        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
          className="relative billing-surface border admin-border 
                   rounded-2xl shadow-2xl w-full max-w-lg mt-40"
        >
          <div className="p-5 border-b admin-border">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-600 
                              rounded-lg flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">Add Funds</h2>
                  <p className="text-sm text-slate-400">Secure payment via Stripe</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:billing-muted rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
          </div>

          <div className="p-5">
            {loading ? (
              <div className="flex flex-col items-center justify-center py-8">
                <Loader2 className="w-10 h-10 text-indigo-400 animate-spin mb-4" />
                <p className="text-slate-600 dark:text-slate-300">Initializing secure payment...</p>
              </div>
            ) : error ? (
              <div className="text-center py-8">
                <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Payment Error</h3>
                <p className="text-slate-600 dark:text-slate-300 mb-6">{error}</p>
                <div className="flex gap-3 justify-center">
                  <button
                    onClick={onClose}
                    className="px-6 py-2 billing-muted hover:billing-skeleton text-slate-700 dark:text-white rounded-lg 
                             font-medium transition-colors"
                  >
                    Close
                  </button>
                  <button
                    onClick={retryPaymentIntent}
                    className="px-6 py-2 bg-gradient-to-r from-indigo-500 to-purple-600 
                             hover:from-indigo-600 hover:to-purple-700 text-white rounded-lg 
                             font-medium transition-all"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            ) : clientSecret ? (
              <>
                {console.log('[PaymentModal] Rendering Elements with:', {
                  clientSecret: clientSecret.substring(0, 20) + '...',
                  customerSessionClientSecret: customerSessionSecret ? customerSessionSecret.substring(0, 20) + '...' : 'MISSING',
                  hasCustomerSession: !!customerSessionSecret,
                  customerId: customerId,
                  fullOptions: {
                    clientSecret,
                    customerSessionClientSecret: customerSessionSecret
                  }
                })}
                <Elements 
                  key={clientSecret + customerSessionSecret} 
                  stripe={stripePromise} 
                  options={{ 
                    clientSecret,
                    customerSessionClientSecret: customerSessionSecret || undefined,
                    appearance: {
                      theme: 'night',
                      variables: {
                        colorPrimary: '#6366f1',
                        colorBackground: '#1e293b',
                        colorText: '#f1f5f9',
                        colorDanger: '#ef4444',
                        fontFamily: 'Inter, system-ui, sans-serif',
                        spacingUnit: '4px',
                        borderRadius: '8px',
                      },
                    },
                  }}
                >
                  <CheckoutForm key={clientSecret} amount={amount} onSuccess={onSuccess} onClose={onClose} />
                </Elements>
              </>
            ) : (
              <>
                {console.log('[PaymentModal] No clientSecret yet, current state:', { loading, error, clientSecret })}
                <div className="text-center py-8 text-slate-400">Waiting for payment setup...</div>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default StripePaymentModal;
