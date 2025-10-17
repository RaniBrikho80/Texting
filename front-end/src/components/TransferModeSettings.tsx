import React from 'react';
import { Phone, Users, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface TransferModeSettingsProps {
  transferMode: 'softphone' | 'phone';
  transferNumber: string;
  onTransferModeChange: (mode: 'softphone' | 'phone') => void;
  onTransferNumberChange: (number: string) => void;
  callerIdMode?: 'lojiq_number' | 'customer_number';
  onCallerIdModeChange?: (mode: 'lojiq_number' | 'customer_number') => void;
  disabled?: boolean;
  showActiveNotice?: boolean;
}

export function TransferModeSettings({ 
  transferMode, 
  transferNumber, 
  onTransferModeChange, 
  onTransferNumberChange,
  callerIdMode = 'lojiq_number',
  onCallerIdModeChange,
  disabled = false,
  showActiveNotice = false
}: TransferModeSettingsProps) {
  
  const formatPhoneNumber = (value: string) => {
    // Remove all non-digits
    const phoneNumber = value.replace(/\D/g, '');
    
    // Format as US phone number
    if (phoneNumber.length <= 3) {
      return phoneNumber;
    } else if (phoneNumber.length <= 6) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3)}`;
    } else if (phoneNumber.length <= 10) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6)}`;
    } else {
      return `+${phoneNumber.slice(0, 1)} (${phoneNumber.slice(1, 4)}) ${phoneNumber.slice(4, 7)}-${phoneNumber.slice(7, 11)}`;
    }
  };

  const handlePhoneNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    onTransferNumberChange(formatted);
  };

  const isValidPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length === 10 || cleaned.length === 11;
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="flex items-center gap-3 mb-6">
          <Phone className="w-6 h-6 text-purple-400" />
          <h3 className="text-xl font-bold text-purple-200">Transfer Configuration</h3>
        </div>
        
        {showActiveNotice && (
          <div className="mb-6 p-4 bg-blue-500/20 border border-blue-400/50 rounded-xl backdrop-blur-sm">
            <p className="text-sm text-blue-200 font-medium">
              <strong>Note:</strong> Changes to transfer settings will apply to all new transfers immediately.
            </p>
          </div>
        )}
        
        <div className="mb-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <motion.button
              type="button"
              onClick={() => onTransferModeChange('phone')}
              disabled={disabled}
              whileHover={{ scale: 1.02, y: -2 }}
              whileTap={{ scale: 0.98 }}
              className={`relative p-6 rounded-2xl border-2 text-left transition-all duration-300 group overflow-hidden ${
                transferMode === 'phone'
                  ? 'border-purple-400 bg-purple-500/20 text-purple-100 shadow-[0_8px_24px_rgba(168,85,247,0.3)]'
                  : 'border-white/20 bg-slate-700/30 text-slate-300 hover:border-white/30 hover:bg-slate-600/30'
              } ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:shadow-md'}`}
            >
              {/* Selection glow effect */}
              {transferMode === 'phone' && (
                <motion.div
                  className="absolute inset-0 bg-gradient-to-br from-purple-500/20 to-pink-500/20 rounded-2xl"
                  animate={{
                    opacity: [0.3, 0.6, 0.3]
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                />
              )}
              
              <div className="relative z-10">
                <div className="flex items-center gap-4 mb-3">
                  <motion.div 
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-lg ${
                      transferMode === 'phone' 
                        ? 'bg-purple-500/40 border border-purple-400/50' 
                        : 'bg-slate-600/50 border border-slate-500/50'
                    }`}
                    whileHover={{ scale: 1.1, rotate: 5 }}
                  >
                    <Phone className={`w-6 h-6 ${
                      transferMode === 'phone' ? 'text-purple-200' : 'text-slate-400'
                    }`} />
                  </motion.div>
                  <div>
                    <span className="font-bold text-lg">Direct Cell Transfer</span>
                    {transferMode === 'phone' && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        className="flex items-center gap-1 mt-1"
                      >
                        <div className="w-2 h-2 bg-purple-400 rounded-full" />
                        <span className="text-xs text-purple-300 font-medium">SELECTED</span>
                      </motion.div>
                    )}
                  </div>
                </div>
                <p className="text-sm text-slate-400 leading-relaxed">
                  Connect qualified leads directly to your personal phone or cell number
                </p>
              </div>
            </motion.button>
            
            <motion.button
              type="button"
              onClick={() => {}}
              disabled={true}
              className={`relative p-6 rounded-2xl border-2 text-left transition-all duration-300 group overflow-hidden
                border-white/10 bg-slate-700/20 text-slate-400 opacity-60 cursor-not-allowed`}
            >
              <div className="relative z-10">
                <div className="flex items-center gap-4 mb-3">
                  <motion.div 
                    className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg bg-slate-600/30 border border-slate-500/30"
                  >
                    <Users className="w-6 h-6 text-slate-500" />
                  </motion.div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-bold text-lg">Panel-Based Transfer</span>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-400/30">
                        Coming Soon
                      </span>
                    </div>
                  </div>
                </div>
                <p className="text-sm text-slate-500 leading-relaxed">
                  Route qualified leads to available agents through the intelligent panel system
                </p>
              </div>
            </motion.button>
          </div>
        </div>
        
        <AnimatePresence>
          {transferMode === 'phone' && (
            <motion.div 
              initial={{ opacity: 0, height: 0, y: -20 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -20 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-4"
            >
              <div className="bg-gradient-to-br from-slate-600/30 via-purple-900/20 to-slate-700/30 
                           rounded-2xl p-6 border border-purple-400/30 backdrop-blur-sm">
                <label htmlFor="transferNumber" className="block text-sm font-bold text-slate-200 mb-4 uppercase tracking-wider">
                  Transfer Phone Number <span className="text-red-400">*</span>
                </label>
                <motion.div
                  whileFocus={{ scale: 1.02 }}
                  className="relative group max-w-sm"
                >
                  <input
                    type="tel"
                    id="transferNumber"
                    value={transferNumber}
                    onChange={handlePhoneNumberChange}
                    placeholder="+1 (555) 123-4567"
                    disabled={disabled}
                    className={`w-full px-6 py-4 border-2 rounded-xl focus:outline-none focus:ring-4 transition-all duration-300
                             bg-slate-700/50 border-white/20 text-white font-mono text-lg text-left
                             shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]
                             focus:ring-purple-500/20 focus:border-purple-400
                             ${transferMode === 'phone' && transferNumber && !isValidPhoneNumber(transferNumber)
                               ? 'border-red-400/50 bg-red-500/10 focus:ring-red-500/20 focus:border-red-400'
                               : 'hover:border-white/30'
                             } ${disabled ? 'bg-gray-50 cursor-not-allowed' : ''}`}
                    required={transferMode === 'phone'}
                  />
                  <motion.div
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-purple-500/20 to-pink-500/20 
                             opacity-0 group-focus-within:opacity-100 transition-opacity duration-300 -z-10 blur"
                  />
                </motion.div>
                
                {transferMode === 'phone' && transferNumber && !isValidPhoneNumber(transferNumber) && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 mt-3 p-3 bg-red-500/20 rounded-lg border border-red-400/50"
                  >
                    <AlertCircle className="w-4 h-4 text-red-400" />
                    <p className="text-sm text-red-300 font-medium">
                      Please enter a valid 10 or 11-digit phone number
                    </p>
                  </motion.div>
                )}
                
                <p className="text-sm text-slate-400 mt-3 leading-relaxed">
                  All qualified leads will be transferred to this number when requesting to speak with a manager
                </p>
              </div>

              {/* Caller ID Mode Selection */}
              {onCallerIdModeChange && (
                <div className="bg-gradient-to-br from-slate-600/30 via-purple-900/20 to-slate-700/30 
                             rounded-2xl p-6 border border-purple-400/30 backdrop-blur-sm">
                  <label className="block text-sm font-bold text-slate-200 mb-4 uppercase tracking-wider">
                    Caller ID Display
                  </label>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => onCallerIdModeChange('lojiq_number')}
                      disabled={disabled}
                      className={`p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                        callerIdMode === 'lojiq_number'
                          ? 'border-purple-400 bg-purple-500/20 text-purple-100'
                          : 'border-white/20 bg-slate-700/30 text-slate-300 hover:border-white/30'
                      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                          callerIdMode === 'lojiq_number' ? 'bg-purple-500/40' : 'bg-slate-600/50'
                        }`}>
                          <Phone className={`w-5 h-5 ${
                            callerIdMode === 'lojiq_number' ? 'text-purple-200' : 'text-slate-400'
                          }`} />
                        </div>
                        <div>
                          <div className="font-semibold">Show Lojiq Number</div>
                          <div className="text-xs text-slate-400 mt-1">Display your business line</div>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onCallerIdModeChange('customer_number')}
                      disabled={disabled}
                      className={`p-4 rounded-xl border-2 text-left transition-all duration-200 ${
                        callerIdMode === 'customer_number'
                          ? 'border-purple-400 bg-purple-500/20 text-purple-100'
                          : 'border-white/20 bg-slate-700/30 text-slate-300 hover:border-white/30'
                      } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                          callerIdMode === 'customer_number' ? 'bg-purple-500/40' : 'bg-slate-600/50'
                        }`}>
                          <Phone className={`w-5 h-5 ${
                            callerIdMode === 'customer_number' ? 'text-purple-200' : 'text-slate-400'
                          }`} />
                        </div>
                        <div>
                          <div className="font-semibold">Show Customer Number</div>
                          <div className="text-xs text-slate-400 mt-1">Display the caller's number</div>
                        </div>
                      </div>
                    </button>
                  </div>

                  <p className="text-sm text-slate-400 mt-4 leading-relaxed">
                    Choose which number appears on your phone when you receive the transfer
                  </p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}