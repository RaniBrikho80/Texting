import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight } from 'lucide-react';

interface OutboundUpsellModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContactSales?: () => void;
}

const CrownIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="w-10 h-10">
    <path d="M3 18L5 9L9 12L12 5L15 12L19 9L21 18H3Z" fill="white" stroke="white" strokeWidth="1.5" strokeLinejoin="round"/>
    <path d="M5 9L3 18H21L19 9" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="12" cy="5" r="1.5" fill="white"/>
    <circle cx="5" cy="9" r="1.5" fill="white"/>
    <circle cx="19" cy="9" r="1.5" fill="white"/>
  </svg>
);

const AIDialingIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
    <path d="M22 16.92v3a2 2 0 01-2.18 2 19.79 19.79 0 01-8.63-3.07 19.5 19.5 0 01-6-6 19.79 19.79 0 01-3.07-8.67A2 2 0 014.11 2h3a2 2 0 012 1.72 12.84 12.84 0 00.7 2.81 2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45 12.84 12.84 0 002.81.7A2 2 0 0122 16.92z" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M14.5 2C15.9 2.5 17.1 3.3 18 4.5" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <path d="M17 2C18.8 2.8 20.2 4.2 21 6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <circle cx="18" cy="6" r="1.5" fill="white">
      <animate attributeName="opacity" values="1;0.3;1" dur="1.5s" repeatCount="indefinite"/>
    </circle>
  </svg>
);

const AnalyticsIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
    <rect x="3" y="14" width="4" height="7" rx="1" fill="white" opacity="0.6"/>
    <rect x="10" y="10" width="4" height="11" rx="1" fill="white" opacity="0.8"/>
    <rect x="17" y="5" width="4" height="16" rx="1" fill="white"/>
    <path d="M4 8L10 5L16 7L21 3" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="4" cy="8" r="1.5" fill="white"/>
    <circle cx="10" cy="5" r="1.5" fill="white"/>
    <circle cx="16" cy="7" r="1.5" fill="white"/>
    <circle cx="21" cy="3" r="1.5" fill="white"/>
  </svg>
);

const TargetingIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6">
    <circle cx="12" cy="12" r="10" stroke="white" strokeWidth="2" opacity="0.4"/>
    <circle cx="12" cy="12" r="6" stroke="white" strokeWidth="2" opacity="0.7"/>
    <circle cx="12" cy="12" r="2" fill="white"/>
    <path d="M12 2V6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <path d="M12 18V22" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <path d="M2 12H6" stroke="white" strokeWidth="2" strokeLinecap="round"/>
    <path d="M18 12H22" stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>
);

const SparkleIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className || "w-5 h-5"}>
    <path d="M12 2L13.5 8.5L20 10L13.5 11.5L12 18L10.5 11.5L4 10L10.5 8.5L12 2Z" fill="currentColor"/>
    <path d="M19 15L19.75 17.25L22 18L19.75 18.75L19 21L18.25 18.75L16 18L18.25 17.25L19 15Z" fill="currentColor" opacity="0.7"/>
    <path d="M5 2L5.5 3.5L7 4L5.5 4.5L5 6L4.5 4.5L3 4L4.5 3.5L5 2Z" fill="currentColor" opacity="0.5"/>
  </svg>
);

const RocketIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
    <path d="M4.5 16.5C3 18 3 20.5 3 20.5C3 20.5 5.5 20.5 7 19C7.8 18.2 7.8 16.9 7 16.1C6.2 15.3 4.9 15.3 4.5 16.5Z" fill="currentColor" opacity="0.6"/>
    <path d="M14.5 3.5C18 0 22 1 22 1C22 1 23 5 19.5 8.5L16 12L11 7L14.5 3.5Z" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M16 12L19 15C19 15 17.5 19 14 20L11 17" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M11 7L8 4C8 4 4 5.5 3 9L6 12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
    <circle cx="17" cy="6" r="1.5" fill="currentColor"/>
  </svg>
);

const ZapIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5">
    <path d="M13 2L4 14H11L10 22L19 10H12L13 2Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
  </svg>
);

export function OutboundUpsellModal({ isOpen, onClose, onContactSales }: OutboundUpsellModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const features = [
    {
      icon: AIDialingIcon,
      title: 'AI-Powered Dialing',
      description: 'Intelligent call routing and automated conversations',
      gradient: 'from-blue-500 to-cyan-500'
    },
    {
      icon: AnalyticsIcon,
      title: 'Real-time Analytics',
      description: 'Track performance and optimize campaigns instantly',
      gradient: 'from-emerald-500 to-green-500'
    },
    {
      icon: TargetingIcon,
      title: 'Smart Targeting',
      description: 'Reach the right prospects at the optimal time',
      gradient: 'from-orange-500 to-amber-500'
    }
  ];

  const handleContactSales = () => {
    if (onContactSales) {
      onContactSales();
    } else {
      window.open('https://lojiq.ai/enterprise', '_blank');
    }
    onClose();
  };

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 flex items-center justify-center p-4"
          style={{ zIndex: 99999 }}
        >
          <motion.div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            style={{ zIndex: 99998 }}
            onClick={onClose}
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="relative w-full max-w-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 
                       rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
            style={{ zIndex: 100000 }}
          >
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 
                       text-white/70 hover:text-white transition-all z-20"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="absolute -top-24 -right-24 w-48 h-48 bg-gradient-to-br from-orange-500/20 to-amber-500/10 rounded-full blur-3xl" />
              <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-gradient-to-br from-blue-500/20 to-cyan-500/10 rounded-full blur-3xl" />
            </div>

            <div className="relative p-6 sm:p-8">
              <div className="text-center mb-8">
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.1 }}
                  className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500
                            flex items-center justify-center shadow-lg shadow-orange-500/25"
                >
                  <CrownIcon />
                </motion.div>

                <motion.div
                  initial={{ y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.2 }}
                >
                  <div className="flex items-center justify-center gap-2 mb-3">
                    <SparkleIcon className="w-5 h-5 text-orange-400" />
                    <span className="text-orange-400 font-semibold text-sm uppercase tracking-wide">
                      Enterprise Feature
                    </span>
                    <SparkleIcon className="w-5 h-5 text-orange-400" />
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-white mb-3">
                    Unlock Outbound Campaigns
                  </h2>
                  <p className="text-slate-300 text-lg max-w-md mx-auto leading-relaxed">
                    Supercharge your sales with AI-powered outbound calling that automatically 
                    engages leads and drives conversions.
                  </p>
                </motion.div>
              </div>

              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.3 }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8"
              >
                {features.map((feature, index) => {
                  const Icon = feature.icon;
                  return (
                    <motion.div
                      key={feature.title}
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.4 + index * 0.1 }}
                      className="p-4 rounded-xl bg-white/5 border border-white/10 
                               hover:bg-white/10 transition-all duration-300 text-center"
                    >
                      <div className={`w-12 h-12 mx-auto mb-3 rounded-xl bg-gradient-to-br ${feature.gradient}
                                    flex items-center justify-center shadow-lg`}>
                        <Icon />
                      </div>
                      <h3 className="text-white font-semibold mb-1">{feature.title}</h3>
                      <p className="text-slate-400 text-sm">{feature.description}</p>
                    </motion.div>
                  );
                })}
              </motion.div>

              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="p-4 rounded-xl bg-gradient-to-r from-orange-500/10 to-amber-500/10 
                         border border-orange-500/20 mb-6"
              >
                <div className="flex items-start gap-3">
                  <span className="text-orange-400 flex-shrink-0 mt-0.5"><ZapIcon /></span>
                  <div>
                    <h4 className="text-white font-semibold mb-1">Enterprise Benefits</h4>
                    <ul className="text-slate-300 text-sm space-y-1">
                      <li>• Unlimited outbound campaigns</li>
                      <li>• Priority support and dedicated account manager</li>
                      <li>• Custom AI training for your industry</li>
                      <li>• Advanced analytics and reporting</li>
                    </ul>
                  </div>
                </div>
              </motion.div>

              <motion.div
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.7 }}
                className="flex flex-col sm:flex-row gap-3 justify-center"
              >
                <motion.button
                  onClick={handleContactSales}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="inline-flex items-center justify-center gap-2 px-8 py-4 
                           bg-gradient-to-r from-orange-500 to-amber-500 
                           text-white rounded-xl font-semibold text-lg
                           shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40
                           transition-all duration-200"
                >
                  <RocketIcon />
                  Upgrade to Enterprise
                  <ArrowRight className="w-5 h-5" />
                </motion.button>

                <motion.button
                  onClick={onClose}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="inline-flex items-center justify-center gap-2 px-6 py-4
                           bg-white/10 text-white rounded-xl font-medium
                           hover:bg-white/20 transition-all duration-200
                           border border-white/10"
                >
                  Maybe Later
                </motion.button>
              </motion.div>

              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.8 }}
                className="text-center text-slate-500 text-sm mt-4"
              >
                Have questions? Contact our sales team for a personalized demo.
              </motion.p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (!mounted) return null;

  return createPortal(modalContent, document.body);
}
