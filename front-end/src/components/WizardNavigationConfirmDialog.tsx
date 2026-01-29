import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import { useWizardNavigation } from '../contexts/WizardNavigationContext';
import { createPortal } from 'react-dom';

export function WizardNavigationConfirmDialog() {
  const { showConfirmation, confirmNavigation, cancelNavigation } = useWizardNavigation();

  if (!showConfirmation) return null;

  return createPortal(
    <AnimatePresence>
      {showConfirmation && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[99999] flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={cancelNavigation}
          />
          
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="relative bg-slate-800 rounded-2xl border border-slate-700/50 shadow-2xl 
                     max-w-md w-full overflow-hidden"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-amber-500/5 via-transparent to-red-500/5" />
            
            <div className="relative p-6">
              <button
                onClick={cancelNavigation}
                className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 
                         hover:text-white hover:bg-slate-700/50 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>

              <div className="flex flex-col items-center text-center">
                <div className="w-16 h-16 bg-gradient-to-br from-amber-500/20 to-orange-500/20 
                             rounded-2xl flex items-center justify-center mb-4 border border-amber-400/30">
                  <AlertTriangle className="w-8 h-8 text-amber-400" />
                </div>
                
                <h3 className="text-xl font-bold text-white mb-2">
                  Leave Wizard?
                </h3>
                
                <p className="text-slate-400 mb-6 leading-relaxed">
                  You have unsaved progress in the receptionist creation wizard. 
                  Switching tabs will cause you to lose your progress. Are you sure you want to leave?
                </p>
                
                <div className="flex gap-3 w-full">
                  <button
                    onClick={cancelNavigation}
                    className="flex-1 px-4 py-3 bg-slate-700/50 hover:bg-slate-700 
                             text-white font-semibold rounded-xl border border-slate-600/50
                             transition-all duration-200"
                  >
                    Stay
                  </button>
                  <button
                    onClick={confirmNavigation}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-red-500 to-orange-500 
                             hover:from-red-600 hover:to-orange-600 text-white font-semibold 
                             rounded-xl shadow-lg transition-all duration-200"
                  >
                    Leave Anyway
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
