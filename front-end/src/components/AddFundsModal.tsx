import React, { useState, useEffect } from 'react';
import { X, DollarSign, CreditCard, Loader2, AlertCircle, CheckCircle2, Plus } from 'lucide-react';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
import stripePromise from '../utils/stripe';
import { useOrganization } from '../lib/context';

interface AddFundsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  organizationId: string;
}

interface PaymentMethod {
  id: string;
  brand: string;
  last4: string;
  expMonth: number;
  expYear: number;
  isDefault: boolean;
}

const cardElementOptions = {
  style: {
    base: {
      fontSize: '16px',
      color: '#374151',
      fontFamily: 'Inter, sans-serif',
      '::placeholder': {
        color: '#9CA3AF',
      },
    },
    invalid: {
      color: '#EF4444',
    },
  },
};

function AddFundsForm({ onClose, onSuccess, organizationId }: Omit<AddFundsModalProps, 'isOpen'>) {
  const stripe = useStripe();
  const elements = useElements();
  const { organization } = useOrganization();
  
  const [amount, setAmount] = useState('');
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<string>('');
  const [showAddNewMethod, setShowAddNewMethod] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMethods, setIsLoadingMethods] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [processingStep, setProcessingStep] = useState<string>('');

  useEffect(() => {
    fetchPaymentMethods();
  }, []);

  const fetchPaymentMethods = async () => {
    try {
      setIsLoadingMethods(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/payments/payment-methods`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organization?.id || ''
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch payment methods');
      }

      const data = await response.json();
      setPaymentMethods(data.paymentMethods || []);
      
      // If no payment methods, show add new method form
      if (data.paymentMethods?.length === 0) {
        setShowAddNewMethod(true);
      } else {
        // Select default method or first method
        const defaultMethod = data.paymentMethods.find(pm => pm.isDefault);
        setSelectedPaymentMethod(defaultMethod?.id || data.paymentMethods[0]?.id || '');
      }
    } catch (error) {
      console.error('Error fetching payment methods:', error);
      // If we can't fetch methods, assume none exist and show add form
      setShowAddNewMethod(true);
    } finally {
      setIsLoadingMethods(false);
    }
  };

  const addNewPaymentMethod = async () => {
    if (!stripe || !elements) {
      setError('Stripe is not ready. Please try again.');
      return null;
    }

    const cardElement = elements.getElement(CardElement);
    if (!cardElement) {
      setError('Card element not found. Please refresh and try again.');
      return null;
    }

    try {
      setProcessingStep('Creating payment method...');
      
      // Create payment method with Stripe
      const { error: stripeError, paymentMethod } = await stripe.createPaymentMethod({
        type: 'card',
        card: cardElement,
        billing_details: {
          name: organization?.name || 'Organization',
        },
      });

      if (stripeError) {
        throw new Error(stripeError.message || 'Failed to create payment method');
      }

      if (!paymentMethod) {
        throw new Error('No payment method created');
      }

      // Save payment method to backend
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/payments/payment-methods`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organization?.id || ''
        },
        body: JSON.stringify({
          paymentMethodId: paymentMethod.id
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to save payment method');
      }

      const savedMethod = await response.json();
      
      // Add to local state and select it
      const newMethod = savedMethod.paymentMethod;
      setPaymentMethods(prev => [...prev, newMethod]);
      setSelectedPaymentMethod(newMethod.id);
      setShowAddNewMethod(false);
      
      return paymentMethod.id;
    } catch (error) {
      console.error('Error adding payment method:', error);
      throw error;
    }
  };

  const validateAmount = (value: string): string | null => {
    const numValue = parseFloat(value);
    if (!value || isNaN(numValue)) {
      return 'Please enter a valid amount';
    }
    if (numValue < 10) {
      return 'Minimum amount is $10.00';
    }
    if (numValue > 10000) {
      return 'Maximum amount is $10,000.00';
    }
    if (!/^\d+(\.\d{0,2})?$/.test(value)) {
      return 'Amount can only have up to 2 decimal places';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const amountError = validateAmount(amount);
    if (amountError) {
      setError(amountError);
      return;
    }

    if (!selectedPaymentMethod && !showAddNewMethod) {
      setError('Please select a payment method');
      return;
    }

    setIsLoading(true);
    setError(null);
    setSuccess(null);

    try {
      let paymentMethodId = selectedPaymentMethod;
      
      // If adding new method, create it first
      if (showAddNewMethod) {
        paymentMethodId = await addNewPaymentMethod();
        if (!paymentMethodId) return;
      }

      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication required. Please log in again.');
      }

      // Create payment intent
      setProcessingStep('Creating payment intent...');
      const amountCents = Math.round(parseFloat(amount) * 100);
      
      const paymentIntentResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/payments/create-payment-intent`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'X-Organization-ID': organization?.id || ''
        },
        body: JSON.stringify({
          amount: amountCents
        })
      });

      if (!paymentIntentResponse.ok) {
        const errorData = await paymentIntentResponse.json();
        throw new Error(errorData.error || 'Failed to create payment intent');
      }

      const { clientSecret, paymentIntentId } = await paymentIntentResponse.json();

      // Confirm payment with Stripe
      setProcessingStep('Processing payment...');
      if (!stripe) {
        throw new Error('Stripe is not ready');
      }

      const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: paymentMethodId
      });

      if (stripeError) {
        switch (stripeError.code) {
          case 'card_declined':
            throw new Error('Your card was declined. Please try a different payment method.');
          case 'insufficient_funds':
            throw new Error('Insufficient funds on your card. Please try a different payment method.');
          case 'authentication_required':
            throw new Error('Authentication required. Please complete the verification process.');
          default:
            throw new Error(stripeError.message || 'Payment failed. Please try again.');
        }
      }

      if (paymentIntent?.status !== 'succeeded') {
        throw new Error('Payment was not successful. Please try again.');
      }

      setSuccess(`Successfully added $${amount} to your account!`);
      setAmount('');
      
      // Wait a moment to show success message before closing
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2000);
      
    } catch (err) {
      console.error('Payment error:', err);
      setError(err instanceof Error ? err.message : 'An error occurred while processing your payment');
    } finally {
      setIsLoading(false);
      setProcessingStep('');
    }
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    // Allow only numbers and one decimal point
    if (/^\d*\.?\d{0,2}$/.test(value) || value === '') {
      setAmount(value);
      if (error) setError(null); // Clear error when user starts typing
    }
  };

  if (isLoadingMethods) {
    return (
      <div className="p-6 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading payment methods...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Amount Input */}
        <div>
          <label htmlFor="amount" className="block text-sm font-medium text-gray-700 mb-2">
            Amount to Add
          </label>
          <div className="relative">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <span className="text-gray-500 text-lg">$</span>
            </div>
            <input
              type="text"
              id="amount"
              value={amount}
              onChange={handleAmountChange}
              placeholder="0.00"
              required
              disabled={isLoading}
              className="block w-full pl-8 pr-4 py-3 border border-gray-200 rounded-lg shadow-sm 
                       focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500
                       disabled:bg-gray-50 disabled:text-gray-500"
            />
          </div>
          <p className="mt-2 text-sm text-gray-500">
            Minimum: $10.00 • Maximum: $10,000.00
          </p>
        </div>

        {/* Payment Method Selection */}
        {!showAddNewMethod && paymentMethods.length > 0 && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Payment Method
            </label>
            <div className="space-y-3">
              {paymentMethods.map((method) => (
                <div 
                  key={method.id}
                  className={`p-4 border rounded-lg cursor-pointer transition-colors ${
                    selectedPaymentMethod === method.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                  onClick={() => setSelectedPaymentMethod(method.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={method.id}
                        checked={selectedPaymentMethod === method.id}
                        onChange={() => setSelectedPaymentMethod(method.id)}
                        className="h-4 w-4 text-emerald-600"
                      />
                      <div>
                        <p className="font-medium text-gray-900">
                          {method.brand.toUpperCase()} ••••{method.last4}
                        </p>
                        <p className="text-sm text-gray-500">
                          Expires {method.expMonth.toString().padStart(2, '0')}/{method.expYear}
                        </p>
                      </div>
                    </div>
                    {method.isDefault && (
                      <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                        Default
                      </span>
                    )}
                  </div>
                </div>
              ))}
              
              <button
                type="button"
                onClick={() => setShowAddNewMethod(true)}
                className="w-full p-4 border-2 border-dashed border-gray-300 rounded-lg
                         hover:border-blue-400 hover:bg-blue-50/30 transition-colors
                         flex items-center justify-center gap-2 text-gray-600 hover:text-blue-700"
              >
                <Plus className="w-5 h-5" />
                Add New Payment Method
              </button>
            </div>
          </div>
        )}

        {/* New Payment Method Form */}
        {showAddNewMethod && (
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-medium text-gray-700">
                Card Details
              </label>
              {paymentMethods.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAddNewMethod(false)}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  Cancel
                </button>
              )}
            </div>
            <div className="p-3 border border-gray-200 rounded-lg focus-within:ring-2 focus-within:ring-emerald-500/20 focus-within:border-emerald-500">
              <CardElement
                options={cardElementOptions}
                disabled={isLoading}
              />
            </div>
            <p className="mt-2 text-sm text-gray-500">
              Your card information is securely processed by Stripe
            </p>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-lg">
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm">{error}</p>
          </div>
        )}

        {success && (
          <div className="flex items-center gap-2 p-4 bg-blue-50 text-blue-700 rounded-lg">
            <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
            <p className="text-sm">{success}</p>
          </div>
        )}

        {isLoading && processingStep && (
          <div className="flex items-center gap-2 p-4 bg-blue-50 text-blue-700 rounded-lg">
            <Loader2 className="w-5 h-5 animate-spin flex-shrink-0" />
            <p className="text-sm">{processingStep}</p>
          </div>
        )}

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || !amount || !!validateAmount(amount) || (!selectedPaymentMethod && !showAddNewMethod)}
            className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 
                     text-white rounded-lg hover:from-emerald-700 hover:to-teal-700
                     transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                     shadow-sm hover:shadow-md"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <CreditCard className="w-4 h-4" />
                Add Funds
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function AddFundsModal({ isOpen, onClose, onSuccess, organizationId }: AddFundsModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md">
        <div className="p-6 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                <DollarSign className="w-5 h-5 text-blue-600" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-gray-900">Add Funds</h2>
                <p className="text-sm text-gray-500">Add credit to your account balance</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        <Elements stripe={stripePromise}>
          <AddFundsForm 
            onClose={onClose} 
            onSuccess={onSuccess} 
            organizationId={organizationId} 
          />
        </Elements>
      </div>
    </div>
  );
}