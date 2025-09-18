import React, { useState, useEffect } from 'react';
import { X, Phone, Loader2, AlertCircle, Settings, ChevronDown, ChevronUp, Users } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ManualDialModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: {
    phoneNumber: string;
    leadData: {
      full_name: string;
      email_address?: string;
      notes?: string;
    };
    transfer_mode?: string;
    transfer_number?: string;
  }) => Promise<void>;
}

export function ManualDialModal({ isOpen, onClose, onSubmit }: ManualDialModalProps) {
  const [leadName, setLeadName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [transferMode, setTransferMode] = useState('');
  const [transferNumber, setTransferNumber] = useState('');
  const [showTransferSettings, setShowTransferSettings] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setLeadName('');
      setPhoneNumber('');
      setEmail('');
      setNotes('');
      setTransferMode('');
      setTransferNumber('');
      setShowTransferSettings(false);
      setError(null);
      setSuccess(false);
    }
  }, [isOpen]);

  // Animation variants
  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { duration: 0.2, ease: "easeOut" }
    },
    exit: { 
      opacity: 0,
      transition: { duration: 0.15, ease: "easeIn" }
    }
  };

  const modalVariants = {
    hidden: { 
      opacity: 0,
      scale: 0.95,
      y: 20
    },
    visible: { 
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { 
        duration: 0.3, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      opacity: 0,
      scale: 0.95,
      y: 20,
      transition: { duration: 0.2, ease: "easeIn" }
    }
  };

  const formFieldVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" }
    }
  };

  const successVariants = {
    hidden: { scale: 0, opacity: 0 },
    visible: { 
      scale: 1, 
      opacity: 1,
      transition: { 
        type: "spring",
        stiffness: 200,
        damping: 20
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Validate phone number
      const cleanedPhone = phoneNumber.replace(/\D/g, '');
      if (cleanedPhone.length !== 10) {
        throw new Error('Please enter a valid 10-digit phone number');
      }

      // Validate email if provided
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new Error('Please enter a valid email address');
      }

      // Validate transfer settings if provided
      if (transferMode && !transferNumber) {
        throw new Error('Please enter a transfer number when transfer mode is selected');
      }

      // Build submission data
      const submissionData: any = {
        phoneNumber: cleanedPhone,
        leadData: {
          full_name: leadName,
          email_address: email || undefined,
          notes: notes || undefined
        }
      };

      // Add transfer settings if configured
      if (transferMode && transferNumber) {
        submissionData.transfer_mode = transferMode;
        submissionData.transfer_number = transferNumber.replace(/\D/g, '');
      }

      await onSubmit(submissionData);

      // Show success animation
      setSuccess(true);
      
      // Close modal after success animation
      setTimeout(() => {
        onClose();
      }, 1500);

    } catch (error) {
      setError(error instanceof Error ? error.message : 'Failed to initiate call');
    } finally {
      setLoading(false);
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

  const handlePhoneNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setPhoneNumber(formatted);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        variants={overlayVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          variants={modalVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="bg-white rounded-3xl shadow-[0_24px_64px_rgba(0,0,0,0.15)] 
                   w-full max-w-lg border-2 border-gray-100/60 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <motion.div 
            variants={formFieldVariants}
            className="p-6 border-b-2 border-gray-100/60 bg-gradient-to-r from-blue-50/50 to-indigo-50/30"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <motion.div 
                  className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 
                           rounded-xl flex items-center justify-center
                           shadow-[0_8px_24px_rgba(59,130,246,0.25)]"
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                >
                  <Phone className="w-6 h-6 text-white" />
                </motion.div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Manual Dial</h2>
                  <p className="text-sm text-gray-600 font-medium">Make an outbound call</p>
                </div>
              </div>
              <motion.button
                onClick={onClose}
                className="group p-3 rounded-xl hover:bg-gray-100/80 active:bg-gray-200/80
                         transition-all duration-200"
                whileHover={{ scale: 1.05, rotate: 90 }}
                whileTap={{ scale: 0.95 }}
              >
                <X className="w-6 h-6 text-gray-400 group-hover:text-gray-600 
                           transition-transform duration-200" />
              </motion.button>
            </div>
          </motion.div>

          {/* Success Animation Overlay */}
          <AnimatePresence>
            {success && (
              <motion.div
                variants={overlayVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="absolute inset-0 bg-emerald-50/95 backdrop-blur-sm z-10 
                         flex items-center justify-center"
              >
                <motion.div 
                  variants={successVariants}
                  className="text-center"
                >
                  <motion.div
                    className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center mx-auto mb-4"
                    animate={{ 
                      scale: [1, 1.1, 1],
                      rotate: [0, 10, -10, 0]
                    }}
                    transition={{ duration: 0.6 }}
                  >
                    <Phone className="w-10 h-10 text-white" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-emerald-800 mb-2">Call Initiated!</h3>
                  <p className="text-emerald-700">Your call has been successfully started.</p>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {/* Main Form Fields */}
            <div className="space-y-4">
              <motion.div variants={formFieldVariants}>
                <label htmlFor="leadName" className="block text-sm font-semibold text-gray-700 mb-2">
                  Lead Name <span className="text-red-500">*</span>
                </label>
                <motion.input
                  type="text"
                  id="leadName"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  className="block w-full px-4 py-3 rounded-xl border-2 border-gray-200/60 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                           bg-white/80 backdrop-blur-sm text-base font-medium
                           shadow-sm hover:border-gray-300/60 transition-all duration-200
                           placeholder-gray-400"
                  placeholder="Enter lead's full name"
                  required
                  whileFocus={{ scale: 1.02 }}
                />
              </motion.div>

              <motion.div variants={formFieldVariants}>
                <label htmlFor="phoneNumber" className="block text-sm font-semibold text-gray-700 mb-2">
                  Phone Number <span className="text-red-500">*</span>
                </label>
                <motion.input
                  type="tel"
                  id="phoneNumber"
                  value={phoneNumber}
                  onChange={handlePhoneNumberChange}
                  className="block w-full px-4 py-3 rounded-xl border-2 border-gray-200/60 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                           bg-white/80 backdrop-blur-sm text-base font-medium font-mono
                           shadow-sm hover:border-gray-300/60 transition-all duration-200
                           placeholder-gray-400"
                  placeholder="(555) 123-4567"
                  required
                  whileFocus={{ scale: 1.02 }}
                />
              </motion.div>

              <motion.div variants={formFieldVariants}>
                <label htmlFor="email" className="block text-sm font-semibold text-gray-700 mb-2">
                  Email Address
                </label>
                <motion.input
                  type="email"
                  id="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="block w-full px-4 py-3 rounded-xl border-2 border-gray-200/60 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                           bg-white/80 backdrop-blur-sm text-base font-medium
                           shadow-sm hover:border-gray-300/60 transition-all duration-200
                           placeholder-gray-400"
                  placeholder="lead@example.com"
                  whileFocus={{ scale: 1.02 }}
                />
              </motion.div>

              <motion.div variants={formFieldVariants}>
                <label htmlFor="notes" className="block text-sm font-semibold text-gray-700 mb-2">
                  Notes
                </label>
                <motion.textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={4}
                  className="block w-full px-4 py-3 rounded-xl border-2 border-gray-200/60 
                           focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                           bg-white/80 backdrop-blur-sm text-base
                           shadow-sm hover:border-gray-300/60 transition-all duration-200
                           placeholder-gray-400 resize-none"
                  placeholder="Add any notes about this lead..."
                  whileFocus={{ scale: 1.02 }}
                />
              </motion.div>
            </div>

            {/* Transfer Settings Section */}
            <motion.div variants={formFieldVariants}>
              <motion.button
                type="button"
                onClick={() => setShowTransferSettings(!showTransferSettings)}
                className="w-full flex items-center justify-between p-4 rounded-xl 
                         bg-gradient-to-r from-gray-50 to-blue-50/30 border-2 border-gray-100/60
                         hover:from-gray-100 hover:to-blue-50/50 hover:border-gray-200/60
                         transition-all duration-200 group mb-4"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.99 }}
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-gradient-to-br from-blue-100 to-blue-200 
                               rounded-xl flex items-center justify-center
                               group-hover:from-blue-200 group-hover:to-blue-300
                               transition-all duration-200">
                    <Settings className="w-5 h-5 text-blue-600" />
                  </div>
                  <div className="text-left">
                    <p className="text-base font-semibold text-gray-900">Transfer Settings</p>
                    <p className="text-sm text-gray-600">Configure call transfer options</p>
                  </div>
                </div>
                <motion.div
                  animate={{ rotate: showTransferSettings ? 180 : 0 }}
                  transition={{ duration: 0.2 }}
                >
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                </motion.div>
              </motion.button>

              <AnimatePresence>
                {showTransferSettings && (
                  <motion.div
                    initial={{ height: 0, opacity: 0, marginTop: 0 }}
                    animate={{ height: 'auto', opacity: 1, marginTop: 16 }}
                    exit={{ height: 0, opacity: 0, marginTop: 0 }}
                    transition={{ duration: 0.3, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-3 p-4 bg-gradient-to-br from-white via-gray-50/30 to-blue-50/20 
                                  rounded-xl border-2 border-gray-100/60">
                      <div>
                        <label htmlFor="transferMode" className="block text-sm font-semibold text-gray-700 mb-2">
                          Transfer Mode
                        </label>
                        <select
                          id="transferMode"
                          value={transferMode}
                          onChange={(e) => setTransferMode(e.target.value)}
                          className="block w-full px-3 py-2 rounded-lg border-2 border-gray-200/60 
                                   focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                                   bg-white/80 backdrop-blur-sm text-sm font-medium
                                   shadow-sm hover:border-gray-300/60 transition-all duration-200"
                        >
                          <option value="">Use Default</option>
                          <option value="phone">Phone Transfer</option>
                          <option value="softphone">Softphone Transfer</option>
                        </select>
                      </div>

                      {transferMode && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          <label htmlFor="transferNumber" className="block text-sm font-semibold text-gray-700 mb-2">
                            {transferMode === 'phone' ? 'Transfer Phone Number' : 'Transfer Extension'}
                          </label>
                          <input
                            type="text"
                            id="transferNumber"
                            value={transferNumber}
                            onChange={(e) => setTransferNumber(e.target.value)}
                            className="block w-full px-3 py-2 rounded-lg border-2 border-gray-200/60 
                                     focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500
                                     bg-white/80 backdrop-blur-sm text-sm font-medium
                                     shadow-sm hover:border-gray-300/60 transition-all duration-200
                                     placeholder-gray-400"
                            placeholder={transferMode === 'phone' ? '(555) 123-4567' : 'Extension 1001'}
                          />
                        </motion.div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>

            {/* Error Message */}
            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                  className="mt-4 flex items-center gap-3 p-4 bg-gradient-to-r from-red-50 to-red-100/50 
                           text-red-700 rounded-xl border-2 border-red-200/60 shadow-sm"
                >
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm font-medium">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Action Buttons */}
            <motion.div 
              variants={formFieldVariants}
              className="flex justify-end gap-3 pt-4"
            >
              <motion.button
                type="button"
                onClick={onClose}
                className="px-6 py-3 text-gray-700 bg-gray-100/80 hover:bg-gray-200/80 
                         rounded-xl transition-all duration-200 font-medium
                         shadow-sm hover:shadow-md backdrop-blur-sm"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Cancel
              </motion.button>
              <motion.button
                type="submit"
                disabled={loading || success}
                className="relative px-8 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 
                         text-white rounded-xl hover:from-blue-700 hover:to-indigo-700
                         transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                         flex items-center gap-3 shadow-lg hover:shadow-xl
                         transform hover:-translate-y-0.5 active:translate-y-0 font-semibold
                         min-w-[140px] justify-center"
                whileHover={{ scale: loading ? 1 : 1.02 }}
                whileTap={{ scale: loading ? 1 : 0.98 }}
              >
                <AnimatePresence mode="wait">
                  {loading ? (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2"
                    >
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Dialing...</span>
                    </motion.div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2"
                    >
                      <Phone className="w-5 h-5" />
                      <span>Make Call</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.button>
            </motion.div>
          </form>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}