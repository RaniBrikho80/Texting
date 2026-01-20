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

  useEffect(() => {
    console.log('[CheckoutForm] Mounted with stripe:', !!stripe, 'elements:', !!elements);
  }, [stripe, elements]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!stripe || !elements) {
      console.error('Stripe or Elements not loaded');
      return;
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
          <p className="text-slate-300">
            ${amount.toFixed(2)} has been added to your account
          </p>
        </motion.div>
      ) : (
        <>
          <div className="billing-card rounded-lg p-3 border admin-border">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Amount to add:</span>
              <span className="text-2xl font-bold text-slate-900 dark:text-white">${amount.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <PaymentElement 
              onReady={() => console.log('[PaymentElement] Successfully mounted and ready!')}
              onLoadError={(error) => console.error('[PaymentElement] Load error:', error)}
              options={{
                layout: 'auto',
                // Remove paymentMethodOrder to allow saved payment methods to show
                fields: {
                  billingDetails: 'auto',
                }
              }}
            />
          </div>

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
              className="flex-1 px-4 py-2.5 billing-muted hover:billing-skeleton text-white 
                       rounded-lg font-medium transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!stripe || processing}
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
  onSuccess 
}) => {
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [customerSessionSecret, setCustomerSessionSecret] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Reset state when modal closes to prevent stale data on next open
  useEffect(() => {
    if (!isOpen) {
      setClientSecret(null);
      setCustomerSessionSecret(null);
      setCustomerId(null);
      setLoading(true);
      setError(null);
    }
  }, [isOpen]);

  useEffect(() => {
    console.log('[PaymentModal] useEffect triggered:', { isOpen, amount });
    if (isOpen && amount > 0) {
      createPaymentIntent();
    }
  }, [isOpen, amount]);

  const createPaymentIntent = async () => {
    console.log('[PaymentModal] Creating payment intent for amount:', amount);
    setLoading(true);
    setError(null);

    try {
      // Organization context is required by backend for payment intent creation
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
    }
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
                <p className="text-slate-300">Initializing secure payment...</p>
              </div>
            ) : error ? (
              <div className="text-center py-8">
                <AlertCircle className="w-16 h-16 text-red-400 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Payment Error</h3>
                <p className="text-slate-300 mb-6">{error}</p>
                <button
                  onClick={onClose}
                  className="px-6 py-2 billing-muted hover:billing-skeleton text-white rounded-lg 
                           font-medium transition-colors"
                >
                  Close
                </button>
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
                  <CheckoutForm amount={amount} onSuccess={onSuccess} onClose={onClose} />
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
