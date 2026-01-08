import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Phone, X, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';

interface PhoneSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type RequestStatus = 'idle' | 'loading' | 'success' | 'error';

const PhoneSupportModal: React.FC<PhoneSupportModalProps> = ({ isOpen, onClose }) => {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [status, setStatus] = useState<RequestStatus>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const { user } = useAuth();
  const { currentOrganizationId: organizationId } = useOrganization();

  const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';

  const formatPhoneNumber = (value: string) => {
    const cleaned = value.replace(/\D/g, '');
    
    if (cleaned.length <= 3) {
      return cleaned;
    } else if (cleaned.length <= 6) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3)}`;
    } else {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6, 10)}`;
    }
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setPhoneNumber(formatted);
  };

  const getCleanPhoneNumber = () => {
    return phoneNumber.replace(/\D/g, '');
  };

  const isValidPhoneNumber = () => {
    const cleaned = getCleanPhoneNumber();
    return cleaned.length === 10;
  };

  const requestCall = async () => {
    if (!isValidPhoneNumber()) {
      setErrorMessage('Please enter a valid 10-digit phone number');
      return;
    }

    setStatus('loading');
    setErrorMessage('');

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${API_BASE_URL}/api/v1/support/phone-support/request-call`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organizationId || ''
        },
        body: JSON.stringify({
          phoneNumber: `+1${getCleanPhoneNumber()}`,
          userEmail: user?.email,
          userId: user?.id
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to request call');
      }

      setStatus('success');
      
      setTimeout(() => {
        onClose();
        setStatus('idle');
        setPhoneNumber('');
      }, 3000);
    } catch (error) {
      setStatus('error');
      setErrorMessage(error instanceof Error ? error.message : 'Failed to request call. Please try again.');
    }
  };

  const handleClose = () => {
    if (status !== 'loading') {
      onClose();
      setStatus('idle');
      setPhoneNumber('');
      setErrorMessage('');
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
          onClick={handleClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            onClick={(e) => e.stopPropagation()}
            className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden border border-slate-700"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-orange-500 to-amber-500 p-6 relative">
              <button
                onClick={handleClose}
                className="absolute top-4 right-4 text-white/80 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center">
                  <Phone className="w-7 h-7 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-white">Phone Support</h2>
                  <p className="text-white/80 text-sm">Speak with our AI Support Agent</p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="p-6">
              {status === 'success' ? (
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className="text-center py-8"
                >
                  <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
                  <h3 className="text-xl font-semibold text-white mb-2">Call Requested!</h3>
                  <p className="text-slate-400">
                    Our AI Support Agent will call you at<br />
                    <span className="text-white font-medium">{phoneNumber}</span><br />
                    within the next minute.
                  </p>
                </motion.div>
              ) : (
                <>
                  <div className="mb-6">
                    <p className="text-slate-300 text-sm mb-4">
                      Enter your phone number and our AI Support Agent will call you immediately. 
                      Available 24/7 to help with any questions about lojiq.
                    </p>
                    
                    <label className="block text-sm font-medium text-slate-400 mb-2">
                      Phone Number
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 flex items-center pl-4 pointer-events-none">
                        <span className="text-slate-500">+1</span>
                      </div>
                      <input
                        type="tel"
                        value={phoneNumber}
                        onChange={handlePhoneChange}
                        placeholder="(555) 123-4567"
                        disabled={status === 'loading'}
                        className="w-full pl-12 pr-4 py-3 bg-slate-800 border border-slate-600 rounded-lg 
                                 text-white placeholder-slate-500 focus:ring-2 focus:ring-orange-500 
                                 focus:border-transparent outline-none transition-all disabled:opacity-50"
                        maxLength={14}
                      />
                    </div>
                    
                    {errorMessage && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="flex items-center gap-2 mt-2 text-red-400 text-sm"
                      >
                        <AlertCircle className="w-4 h-4" />
                        {errorMessage}
                      </motion.div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <button
                      onClick={requestCall}
                      disabled={!isValidPhoneNumber() || status === 'loading'}
                      className="w-full py-3 bg-gradient-to-r from-orange-500 to-amber-500 text-white 
                               font-semibold rounded-lg hover:from-orange-600 hover:to-amber-600 
                               transition-all disabled:opacity-50 disabled:cursor-not-allowed
                               flex items-center justify-center gap-2"
                    >
                      {status === 'loading' ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Requesting Call...
                        </>
                      ) : (
                        <>
                          <Phone className="w-5 h-5" />
                          Call Me Now
                        </>
                      )}
                    </button>
                    
                    <button
                      onClick={handleClose}
                      disabled={status === 'loading'}
                      className="w-full py-3 text-slate-400 hover:text-white transition-colors"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="mt-6 pt-4 border-t border-slate-700">
                    <p className="text-xs text-slate-500 text-center">
                      By requesting a call, you agree to receive a phone call from our AI Support Agent.
                      Standard carrier rates may apply.
                    </p>
                  </div>
                </>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PhoneSupportModal;
