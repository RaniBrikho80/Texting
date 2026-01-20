import { createContext, useContext, useState, useCallback, ReactNode } from 'react';

interface WizardNavigationState {
  isWizardOpen: boolean;
  currentStep: number;
  wizardType: 'receptionist' | 'custom_agent' | null;
  hasUnsavedProgress: boolean;
}

interface WizardNavigationContextType {
  state: WizardNavigationState;
  setWizardState: (state: Partial<WizardNavigationState>) => void;
  clearWizardState: () => void;
  shouldBlockNavigation: () => boolean;
  showConfirmation: boolean;
  setShowConfirmation: (show: boolean) => void;
  pendingNavigation: (() => void) | null;
  setPendingNavigation: (fn: (() => void) | null) => void;
  confirmNavigation: () => void;
  cancelNavigation: () => void;
}

const defaultState: WizardNavigationState = {
  isWizardOpen: false,
  currentStep: 0,
  wizardType: null,
  hasUnsavedProgress: false
};

const WizardNavigationContext = createContext<WizardNavigationContextType | null>(null);

export function WizardNavigationProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WizardNavigationState>(defaultState);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<(() => void) | null>(null);

  const setWizardState = useCallback((updates: Partial<WizardNavigationState>) => {
    setState(prev => ({ ...prev, ...updates }));
  }, []);

  const clearWizardState = useCallback(() => {
    setState(defaultState);
    setShowConfirmation(false);
    setPendingNavigation(null);
  }, []);

  const shouldBlockNavigation = useCallback(() => {
    const AI_CONSULTATION_STEP = 2;
    return state.isWizardOpen && state.currentStep >= AI_CONSULTATION_STEP;
  }, [state.isWizardOpen, state.currentStep]);

  const confirmNavigation = useCallback(() => {
    if (pendingNavigation) {
      pendingNavigation();
    }
    clearWizardState();
  }, [pendingNavigation, clearWizardState]);

  const cancelNavigation = useCallback(() => {
    setShowConfirmation(false);
    setPendingNavigation(null);
  }, []);

  return (
    <WizardNavigationContext.Provider 
      value={{ 
        state, 
        setWizardState, 
        clearWizardState, 
        shouldBlockNavigation,
        showConfirmation,
        setShowConfirmation,
        pendingNavigation,
        setPendingNavigation,
        confirmNavigation,
        cancelNavigation
      }}
    >
      {children}
    </WizardNavigationContext.Provider>
  );
}

export function useWizardNavigation() {
  const context = useContext(WizardNavigationContext);
  if (!context) {
    throw new Error('useWizardNavigation must be used within a WizardNavigationProvider');
  }
  return context;
}

export function useNavigationGuard() {
  const { shouldBlockNavigation, setShowConfirmation, setPendingNavigation } = useWizardNavigation();

  const guardNavigation = useCallback((navigationFn: () => void) => {
    if (shouldBlockNavigation()) {
      setPendingNavigation(() => navigationFn);
      setShowConfirmation(true);
      return false;
    }
    navigationFn();
    return true;
  }, [shouldBlockNavigation, setPendingNavigation, setShowConfirmation]);

  return { guardNavigation, shouldBlockNavigation };
}
