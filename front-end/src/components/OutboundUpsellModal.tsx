import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Rocket, BarChart3, Target, Phone, Zap, ArrowRight, Crown, Sparkles } from 'lucide-react';

interface OutboundUpsellModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContactSales?: () => void;
}

export function OutboundUpsellModal({ isOpen, onClose, onContactSales }: OutboundUpsellModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return () => setMounted(false);
  }, []);

  const features = [
    {
      icon: Phone,
      title: 'AI-Powered Dialing',
      description: 'Intelligent call routing and automated conversations',
      gradient: 'from-blue-500 to-cyan-500'
    },
    {
      icon: BarChart3,
      title: 'Real-time Analytics',
      description: 'Track performance and optimize campaigns instantly',
      gradient: 'from-emerald-500 to-green-500'
    },
    {
      icon: Target,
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
                  <Crown className="w-10 h-10 text-white" />
                </motion.div>

                <motion.div
                  initial={{ y: 10, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ delay: 0.2 }}
                >
                  <div className="flex items-center justify-center gap-2 mb-3">
                    <Sparkles className="w-5 h-5 text-orange-400" />
                    <span className="text-orange-400 font-semibold text-sm uppercase tracking-wide">
                      Enterprise Feature
                    </span>
                    <Sparkles className="w-5 h-5 text-orange-400" />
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
                        <Icon className="w-6 h-6 text-white" />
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
                  <Zap className="w-5 h-5 text-orange-400 flex-shrink-0 mt-0.5" />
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
                  <Rocket className="w-5 h-5" />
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
