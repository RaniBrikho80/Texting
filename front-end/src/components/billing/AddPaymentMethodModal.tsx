import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CreditCard, Loader2, CheckCircle2, AlertCircle, Shield } from 'lucide-react';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import { loadStripe } from '@stripe/stripe-js';
import axios from '../../lib/axiosConfig';

// Initialize Stripe outside of component
const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLIC_KEY);

interface AddPaymentMethodModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  organizationId: string;
}

// Inner form component that uses Stripe Elements
const PaymentMethodForm: React.FC<{
  onClose: () => void;
  onSuccess: () => void;
  organizationId: string;
}> = ({ onClose, onSuccess, organizationId }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    
    if (!stripe || !elements) {
      return;
    }

    setIsProcessing(true);
    setError(null);

    try {
      // Get the card element
      const cardElement = elements.getElement(CardElement);
      
      if (!cardElement) {
        throw new Error('Card element not found');
      }

      // Create payment method with Stripe
      const { error: stripeError, paymentMethod } = await stripe.createPaymentMethod({
        type: 'card',
        card: cardElement,
      });

      if (stripeError) {
        throw new Error(stripeError.message);
      }

      if (!paymentMethod) {
        throw new Error('Failed to create payment method');
      }

      // Attach payment method to organization's Stripe customer
      const response = await axios.post(
        '/api/v1/payments/payment-methods',
        { paymentMethodId: paymentMethod.id },
        {
          headers: {
            'X-Organization-ID': organizationId
          }
        }
      );

      if (response.data.success || response.data.paymentMethod) {
        setSuccess(true);
        
        // Wait a moment to show success message, then close and refresh
        setTimeout(() => {
          onSuccess();
          onClose();
          setSuccess(false);
        }, 1500);
      } else {
        throw new Error('Failed to save payment method');
      }

    } catch (err: any) {
      console.error('Add payment method error:', err);
      setError(err.response?.data?.error || err.message || 'Failed to add payment method');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <>
      {success ? (
            // Success State
            <div className="py-8 text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4"
              >
                <CheckCircle2 className="w-8 h-8 text-green-400" />
              </motion.div>
              <h4 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Payment Method Added!</h4>
              <p className="text-slate-400">Your card has been securely saved.</p>
            </div>
          ) : (
            // Form
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Security Notice */}
              <div className="p-3 bg-blue-500/10 border border-blue-400/30 rounded-lg">
                <div className="flex items-start gap-2">
                  <Shield className="w-4 h-4 text-blue-400 mt-0.5" />
                  <div>
                    <p className="text-blue-300 text-sm font-medium mb-0.5">
                      Secure Payment Processing
                    </p>
                    <p className="text-blue-200/80 text-xs">
                      Your card information is encrypted and processed securely by Stripe. 
                      We never store your full card details.
                    </p>
                  </div>
                </div>
              </div>

              {/* Card Element */}
              <div>
                <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">
                  Card Information
                </label>
                <div className="p-3 billing-surface border admin-border rounded-lg">
                  <CardElement
                    options={{
                      style: {
                        base: {
                          fontSize: '16px',
                          color: '#ffffff',
                          '::placeholder': {
                            color: '#94a3b8',
                          },
                          iconColor: '#10b981',
                        },
                        invalid: {
                          color: '#ef4444',
                          iconColor: '#ef4444',
                        },
                      },
                      hidePostalCode: false,
                    }}
                  />
                </div>
              </div>

              {/* Error Message */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 bg-red-500/10 border border-red-400/30 rounded-lg"
                >
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-400 mt-0.5" />
                    <div>
                      <p className="text-red-300 text-sm font-medium">Failed to add payment method</p>
                      <p className="text-red-200/80 text-xs mt-1">{error}</p>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* Action Buttons */}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isProcessing}
                  className="flex-1 py-2.5 billing-muted hover:billing-skeleton text-slate-600 dark:text-slate-300 
                           rounded-lg font-medium transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!stripe || isProcessing}
                  className="flex-1 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 
                           hover:from-emerald-600 hover:to-teal-700 text-white rounded-lg 
                           font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed
                           flex items-center justify-center gap-2"
                >
                  {isProcessing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      Add Card
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
    </>
  );
};

// Main modal component that provides Stripe context
const AddPaymentMethodModal: React.FC<AddPaymentMethodModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  organizationId
}) => {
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
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-start justify-center p-4 overflow-y-auto"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="billing-surface border admin-border rounded-2xl p-5 max-w-md w-full 
                   shadow-2xl mt-40"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500 to-teal-600 
                            rounded-xl flex items-center justify-center">
                <CreditCard className="w-6 h-6 text-white" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">Add Payment Method</h3>
                <p className="text-sm text-slate-400">Securely store your card</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:billing-muted rounded-lg transition-colors"
            >
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>

          {/* Wrap form in Stripe Elements provider */}
          <Elements stripe={stripePromise}>
            <PaymentMethodForm 
              onClose={onClose}
              onSuccess={onSuccess}
              organizationId={organizationId}
            />
          </Elements>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
};

export default AddPaymentMethodModal;
