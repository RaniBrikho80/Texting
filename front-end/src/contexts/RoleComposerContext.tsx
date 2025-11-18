import { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { Role } from '../types';
import { Permission } from '../services/permissionsApi';

export interface DraftRole {
  name: string;
  description: string;
  is_active: boolean;
  organization_id: string;
  templateId?: string;
  templateName?: string;
  selectedPermissions: Set<string>;
}

interface RoleComposerContextType {
  currentStep: number;
  setCurrentStep: (step: number) => void;
  draftRole: DraftRole | null;
  setDraftRole: (draft: DraftRole | null) => void;
  updateDraft: (updates: Partial<DraftRole>) => void;
  resetDraft: () => void;
  isValid: (step: number) => boolean;
  saveDraft: () => void;
  loadDraft: () => DraftRole | null;
  clearSavedDraft: () => void;
}

const RoleComposerContext = createContext<RoleComposerContextType | undefined>(undefined);

const STORAGE_KEY = 'lojiq_draft_role';

export function RoleComposerProvider({ children, organizationId }: { children: ReactNode; organizationId: string }) {
  const [currentStep, setCurrentStep] = useState(0);
  const [draftRole, setDraftRole] = useState<DraftRole | null>(null);

  const updateDraft = useCallback((updates: Partial<DraftRole>) => {
    setDraftRole(prev => {
      if (!prev) return null;
      return { ...prev, ...updates };
    });
  }, []);

  const resetDraft = useCallback(() => {
    setDraftRole({
      name: '',
      description: '',
      is_active: true,
      organization_id: organizationId,
      selectedPermissions: new Set<string>()
    });
    setCurrentStep(0);
  }, [organizationId]);

  const isValid = useCallback((step: number): boolean => {
    if (!draftRole) return false;

    switch (step) {
      case 0: // Template selection - always valid (can skip)
        return true;
      case 1: // Role details
        return draftRole.name.trim().length >= 3;
      case 2: // Permissions
        return draftRole.selectedPermissions.size > 0;
      case 3: // Review
        return draftRole.name.trim().length >= 3 && draftRole.selectedPermissions.size > 0;
      default:
        return false;
    }
  }, [draftRole]);

  const saveDraft = useCallback(() => {
    if (draftRole) {
      const serializedDraft = {
        ...draftRole,
        selectedPermissions: Array.from(draftRole.selectedPermissions)
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializedDraft));
    }
  }, [draftRole]);

  const loadDraft = useCallback((): DraftRole | null => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) return null;

      const parsed = JSON.parse(saved);
      return {
        ...parsed,
        selectedPermissions: new Set(parsed.selectedPermissions || [])
      };
    } catch (error) {
      console.error('Failed to load draft:', error);
      return null;
    }
  }, []);

  const clearSavedDraft = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  return (
    <RoleComposerContext.Provider
      value={{
        currentStep,
        setCurrentStep,
        draftRole,
        setDraftRole,
        updateDraft,
        resetDraft,
        isValid,
        saveDraft,
        loadDraft,
        clearSavedDraft
      }}
    >
      {children}
    </RoleComposerContext.Provider>
  );
}

export function useRoleComposer() {
  const context = useContext(RoleComposerContext);
  if (!context) {
    throw new Error('useRoleComposer must be used within RoleComposerProvider');
  }
  return context;
}
