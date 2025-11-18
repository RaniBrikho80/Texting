import { useState, useEffect } from 'react';
import { X, ArrowLeft, ArrowRight, Save, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';
import { RoleComposerProvider, useRoleComposer } from '../contexts/RoleComposerContext';
import { TemplateSelection } from './roleComposer/TemplateSelection';
import { RoleDetailsStep } from './roleComposer/RoleDetailsStep';
import { PermissionsStep } from './roleComposer/PermissionsStep';
import { ReviewStep} from './roleComposer/ReviewStep';

interface RoleComposerProps {
  isOpen: boolean;
  onClose: () => void;
  onComplete: () => void;
  organizationId: string;
}

const steps = [
  { id: 0, name: 'Template', description: 'Choose a starting point' },
  { id: 1, name: 'Details', description: 'Name and describe role' },
  { id: 2, name: 'Permissions', description: 'Configure access' },
  { id: 3, name: 'Review', description: 'Confirm and create' }
];

function RoleComposerContent({ isOpen, onClose, onComplete, organizationId }: RoleComposerProps) {
  const { currentStep, setCurrentStep, draftRole, isValid, resetDraft, loadDraft, saveDraft, clearSavedDraft } = useRoleComposer();
  const [showRecoveryPrompt, setShowRecoveryPrompt] = useState(false);

  // Check for saved draft on mount
  useEffect(() => {
    if (isOpen && !draftRole) {
      const savedDraft = loadDraft();
      if (savedDraft) {
        setShowRecoveryPrompt(true);
      } else {
        resetDraft();
      }
    }
  }, [isOpen]);

  // Auto-save draft every 30 seconds
  useEffect(() => {
    if (!isOpen || !draftRole) return;

    const interval = setInterval(() => {
      saveDraft();
    }, 30000);

    return () => clearInterval(interval);
  }, [isOpen, draftRole, saveDraft]);

  const handleRecoverDraft = () => {
    const savedDraft = loadDraft();
    if (savedDraft) {
      // setDraftRole is already handled through provider
      setShowRecoveryPrompt(false);
    }
  };

  const handleDiscardDraft = () => {
    clearSavedDraft();
    setShowRecoveryPrompt(false);
    resetDraft();
  };

  const handleClose = () => {
    saveDraft();
    onClose();
  };

  const handleNext = () => {
    if (currentStep < steps.length - 1 && isValid(currentStep)) {
      setCurrentStep(currentStep + 1);
      saveDraft();
    }
  };

  const handleBack = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleStepClick = (stepId: number) => {
    // Allow clicking on previous steps or current step
    if (stepId <= currentStep) {
      setCurrentStep(stepId);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-0 sm:p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 
                   sm:rounded-3xl shadow-2xl border border-slate-700/50 
                   w-full h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:max-w-5xl
                   flex flex-col overflow-hidden"
      >
        {/* Recovery Prompt Modal */}
        <AnimatePresence>
          {showRecoveryPrompt && (
            <div className="absolute inset-0 bg-black/70 backdrop-blur-sm z-10 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="bg-slate-800 rounded-2xl border border-slate-700/50 p-6 max-w-md"
              >
                <h3 className="text-lg font-semibold text-white mb-2">
                  Recover Draft Role?
                </h3>
                <p className="text-sm text-slate-400 mb-6">
                  You have an unsaved draft role. Would you like to continue where you left off?
                </p>
                <div className="flex gap-3">
                  <button
                    onClick={handleDiscardDraft}
                    className="flex-1 px-4 py-2 bg-slate-700/50 hover:bg-slate-600/50 
                             text-slate-300 hover:text-white rounded-lg transition-all"
                  >
                    Start Fresh
                  </button>
                  <button
                    onClick={handleRecoverDraft}
                    className="flex-1 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 
                             text-white rounded-lg transition-all"
                  >
                    Recover Draft
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Header with Step Indicator */}
        <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-xl border-b border-slate-700/50">
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-2xl font-bold bg-gradient-to-r from-white via-indigo-200 to-purple-300 
                             bg-clip-text text-transparent">
                  Create Custom Role
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  {steps[currentStep].description}
                </p>
              </div>
              <button
                onClick={handleClose}
                className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 
                         rounded-lg transition-all"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Progress */}
            <div className="flex items-center gap-2">
              {steps.map((step, index) => (
                <div key={step.id} className="flex items-center flex-1">
                  <button
                    onClick={() => handleStepClick(step.id)}
                    disabled={step.id > currentStep}
                    className={`flex items-center gap-2 w-full p-3 rounded-lg transition-all ${
                      step.id === currentStep
                        ? 'bg-indigo-500/20 border-2 border-indigo-500/50'
                        : step.id < currentStep
                        ? 'bg-emerald-500/10 border border-emerald-500/30 cursor-pointer hover:bg-emerald-500/20'
                        : 'bg-slate-800/50 border border-slate-700/30 cursor-not-allowed opacity-50'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-semibold ${
                        step.id === currentStep
                          ? 'bg-indigo-500 text-white'
                          : step.id < currentStep
                          ? 'bg-emerald-500 text-white'
                          : 'bg-slate-700 text-slate-400'
                      }`}
                    >
                      {step.id < currentStep ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        step.id + 1
                      )}
                    </div>
                    <div className="text-left flex-1 min-w-0">
                      <div className={`text-sm font-medium truncate ${
                        step.id === currentStep ? 'text-white' : 'text-slate-400'
                      }`}>
                        {step.name}
                      </div>
                    </div>
                  </button>
                  {index < steps.length - 1 && (
                    <div className={`w-8 h-0.5 mx-1 ${
                      step.id < currentStep ? 'bg-emerald-500' : 'bg-slate-700'
                    }`} />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Step Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              {currentStep === 0 && <TemplateSelection organizationId={organizationId} />}
              {currentStep === 1 && <RoleDetailsStep organizationId={organizationId} />}
              {currentStep === 2 && <PermissionsStep organizationId={organizationId} />}
              {currentStep === 3 && <ReviewStep organizationId={organizationId} onComplete={onComplete} />}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer Navigation */}
        <div className="sticky bottom-0 z-10 bg-slate-900/95 backdrop-blur-xl border-t border-slate-700/50 p-6">
          <div className="flex items-center justify-between">
            <button
              onClick={handleBack}
              disabled={currentStep === 0}
              className="flex items-center gap-2 px-6 py-3 text-slate-300 hover:text-white 
                       bg-slate-700/50 hover:bg-slate-600/50 border border-slate-600/50 
                       hover:border-slate-500/50 rounded-xl transition-all disabled:opacity-50 
                       disabled:cursor-not-allowed"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>

            {currentStep < steps.length - 1 ? (
              <button
                onClick={handleNext}
                disabled={!isValid(currentStep)}
                className="flex items-center gap-2 px-6 py-3 text-white 
                         bg-gradient-to-r from-indigo-600 to-purple-600 
                         hover:from-indigo-700 hover:to-purple-700 
                         disabled:from-slate-600 disabled:to-slate-600 
                         rounded-xl transition-all shadow-lg hover:shadow-indigo-500/25 
                         disabled:cursor-not-allowed font-semibold"
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : null}
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}

export function RoleComposer(props: RoleComposerProps) {
  return (
    <RoleComposerProvider organizationId={props.organizationId}>
      <RoleComposerContent {...props} />
    </RoleComposerProvider>
  );
}
