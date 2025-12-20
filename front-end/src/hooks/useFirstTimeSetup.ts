import { useState, useEffect, useCallback } from 'react';

interface FirstTimeSetupState {
  isFirstTime: boolean;
  setupService: string | null;
  currentStep: number;
  totalSteps: number;
}

export function useFirstTimeSetup() {
  const [state, setState] = useState<FirstTimeSetupState>({
    isFirstTime: false,
    setupService: null,
    currentStep: 1,
    totalSteps: 4
  });

  useEffect(() => {
    const isFirstTime = localStorage.getItem('lojiq_first_time_setup') === 'true';
    const setupService = localStorage.getItem('lojiq_setup_service');
    const currentStep = parseInt(localStorage.getItem('lojiq_setup_step') || '1', 10);
    
    setState({
      isFirstTime,
      setupService,
      currentStep,
      totalSteps: 4
    });
  }, []);

  const advanceStep = useCallback(() => {
    setState(prev => {
      const nextStep = Math.min(prev.currentStep + 1, prev.totalSteps);
      localStorage.setItem('lojiq_setup_step', String(nextStep));
      return { ...prev, currentStep: nextStep };
    });
  }, []);

  const goToStep = useCallback((step: number) => {
    setState(prev => {
      const validStep = Math.max(1, Math.min(step, prev.totalSteps));
      localStorage.setItem('lojiq_setup_step', String(validStep));
      return { ...prev, currentStep: validStep };
    });
  }, []);

  const completeSetup = useCallback(() => {
    localStorage.removeItem('lojiq_first_time_setup');
    localStorage.removeItem('lojiq_setup_service');
    localStorage.removeItem('lojiq_setup_step');
    setState({
      isFirstTime: false,
      setupService: null,
      currentStep: 1,
      totalSteps: 4
    });
  }, []);

  const skipSetup = useCallback(() => {
    completeSetup();
  }, [completeSetup]);

  return {
    ...state,
    advanceStep,
    goToStep,
    completeSetup,
    skipSetup
  };
}
