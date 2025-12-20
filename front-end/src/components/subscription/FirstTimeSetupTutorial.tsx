import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, CheckCircle2, Phone, Settings, Sparkles, ArrowRight, Headphones } from 'lucide-react';
import { useFirstTimeSetup } from '../../hooks/useFirstTimeSetup';

interface FirstTimeSetupTutorialProps {
  onClose?: () => void;
}

export function FirstTimeSetupTutorial({ onClose }: FirstTimeSetupTutorialProps) {
  const { isFirstTime, setupService, currentStep, advanceStep, completeSetup, skipSetup } = useFirstTimeSetup();

  if (!isFirstTime || setupService !== 'receptionist') {
    return null;
  }

  const steps = [
    {
      id: 1,
      title: 'Welcome to Your AI Receptionist',
      description: 'Your subscription is now active! Let\'s get your AI receptionist set up so it can start handling calls.',
      icon: Sparkles,
      color: 'from-green-500 to-emerald-500'
    },
    {
      id: 2,
      title: 'Your Phone Number is Ready',
      description: 'A dedicated phone number has been automatically provisioned for your organization. You can view it in the settings below.',
      icon: Phone,
      color: 'from-blue-500 to-cyan-500'
    },
    {
      id: 3,
      title: 'Configure Your Receptionist',
      description: 'Customize how your AI receptionist greets callers, handles inquiries, and routes calls. Click on any receptionist card below to configure.',
      icon: Settings,
      color: 'from-purple-500 to-violet-500'
    },
    {
      id: 4,
      title: 'You\'re All Set!',
      description: 'Your AI receptionist is ready to handle calls professionally 24/7. Test it out by calling your number!',
      icon: Headphones,
      color: 'from-orange-500 to-amber-500'
    }
  ];

  const currentStepData = steps.find(s => s.id === currentStep) || steps[0];
  const Icon = currentStepData.icon;

  const handleNext = () => {
    if (currentStep >= steps.length) {
      completeSetup();
      onClose?.();
    } else {
      advanceStep();
    }
  };

  const handleSkip = () => {
    skipSetup();
    onClose?.();
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-4"
      >
        <motion.div
          className="absolute inset-0 bg-black/60 backdrop-blur-sm"
          onClick={handleSkip}
        />
        
        <motion.div
          initial={{ opacity: 0, scale: 0.9, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: 20 }}
          transition={{ type: 'spring', damping: 25, stiffness: 300 }}
          className="relative z-10 w-full max-w-lg bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 
                     rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
        >
          <button
            onClick={handleSkip}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 
                     text-white/70 hover:text-white transition-all z-20"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="p-6 sm:p-8">
            <div className="flex items-center gap-2 mb-6">
              {steps.map((step) => (
                <div
                  key={step.id}
                  className={`flex-1 h-1.5 rounded-full transition-all duration-300 ${
                    step.id <= currentStep
                      ? 'bg-gradient-to-r from-green-400 to-emerald-400'
                      : 'bg-white/10'
                  }`}
                />
              ))}
            </div>

            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="text-center space-y-6"
            >
              <motion.div
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', delay: 0.1 }}
                className={`w-20 h-20 mx-auto rounded-2xl bg-gradient-to-br ${currentStepData.color}
                          flex items-center justify-center shadow-lg`}
              >
                <Icon className="w-10 h-10 text-white" />
              </motion.div>

              <div className="space-y-3">
                <h2 className="text-2xl font-bold text-white">
                  {currentStepData.title}
                </h2>
                <p className="text-slate-300 leading-relaxed">
                  {currentStepData.description}
                </p>
              </div>

              {currentStep === 2 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/20"
                >
                  <div className="flex items-center gap-3 text-blue-300">
                    <Phone className="w-5 h-5" />
                    <span className="text-sm">Your phone number appears in the receptionist configuration below</span>
                  </div>
                </motion.div>
              )}

              {currentStep === 4 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 }}
                  className="flex items-center justify-center gap-2 text-green-400"
                >
                  <CheckCircle2 className="w-6 h-6" />
                  <span className="font-medium">Setup Complete!</span>
                </motion.div>
              )}
            </motion.div>

            <div className="flex items-center justify-between mt-8 pt-6 border-t border-white/10">
              <button
                onClick={handleSkip}
                className="text-slate-400 hover:text-white text-sm font-medium transition-colors"
              >
                Skip Tutorial
              </button>
              
              <motion.button
                onClick={handleNext}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className={`flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-white
                          bg-gradient-to-r ${currentStepData.color} shadow-lg hover:shadow-xl
                          transition-all duration-200`}
              >
                <span>{currentStep >= steps.length ? 'Get Started' : 'Continue'}</span>
                <ArrowRight className="w-5 h-5" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
