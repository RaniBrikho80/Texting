import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, DollarSign, CreditCard } from 'lucide-react';

interface TopUpAmountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProceed: (amount: number) => void;
}

const TopUpAmountModal: React.FC<TopUpAmountModalProps> = ({ 
  isOpen, 
  onClose, 
  onProceed 
}) => {
  const [customAmount, setCustomAmount] = useState<string>('200');

  const presetAmounts = [
    { value: 50, label: '$50' },
    { value: 200, label: '$200' },
    { value: 500, label: '$500' },
    { value: 1000, label: '$1000' },
  ];

  const handleProceed = () => {
    const amount = parseFloat(customAmount);
    if (amount >= 1 && amount <= 10000) {
      onProceed(amount);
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
      <div className="fixed inset-0 z-[9998] flex items-start justify-center p-4 overflow-y-auto">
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
                <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 
                              rounded-lg flex items-center justify-center">
                  <DollarSign className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">Top Up Account</h2>
                  <p className="text-sm text-slate-400">Select or enter amount</p>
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

          <div className="p-5 space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">
                Quick Select
              </label>
              <div className="grid grid-cols-4 gap-2">
                {presetAmounts.map((preset) => (
                  <button
                    key={preset.value}
                    onClick={() => setCustomAmount(preset.value.toString())}
                    className={`py-2.5 rounded-lg text-sm font-medium transition-all ${
                      customAmount === preset.value.toString()
                        ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg'
                        : 'billing-muted hover:billing-skeleton text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">
                Custom Amount (USD)
              </label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="number"
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 billing-surface border admin-border rounded-lg
                           text-slate-900 dark:text-white focus:border-emerald-500 focus:outline-none focus:ring-2 
                           focus:ring-emerald-500/20 transition-all"
                  placeholder="200"
                  min="1"
                  max="10000"
                  step="1"
                />
              </div>
              <p className="text-xs text-slate-400 mt-1.5">
                Minimum: $1 • Maximum: $10,000 per transaction
              </p>
            </div>

            <div className="billing-card rounded-lg p-3 border admin-border">
              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">Amount to add:</span>
                <span className="text-2xl font-bold text-slate-900 dark:text-white">
                  ${parseFloat(customAmount) || 0}
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2.5 billing-muted hover:billing-skeleton text-slate-700 dark:text-white 
                         rounded-lg font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleProceed}
                disabled={!customAmount || parseFloat(customAmount) < 1 || parseFloat(customAmount) > 10000}
                className="flex-1 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 
                         hover:from-emerald-600 hover:to-teal-700 text-white rounded-lg 
                         font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed
                         flex items-center justify-center gap-2"
              >
                <CreditCard className="w-5 h-5" />
                Continue to Payment
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default TopUpAmountModal;
