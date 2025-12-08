import { createContext, useContext } from 'react';
import { Organization } from '../types';

interface OrganizationContextType {
  organization: Organization | null;
  setOrganization: (org: Organization | null) => void;
  features: string[]; 
  setFeatures: (features: string[]) => void;
  featuresLoaded: boolean;
  setFeaturesLoaded: (loaded: boolean) => void;
  currentOrganizationId: string | null;
  setCurrentOrganizationId: (orgId: string | null) => void;
  clearOrganization: () => void;
  providerLoading: boolean;
}

export const OrganizationContext = createContext<OrganizationContextType | undefined>(undefined);

export function useOrganization() {
  const context = useContext(OrganizationContext);
  if (context === undefined) {
    throw new Error('useOrganization must be used within an OrganizationProvider');
  }
  return context;
}

// Helper to store current organization ID in localStorage for portal API
export function setCurrentOrganizationForPortal(organizationId: string) {
  localStorage.setItem('current_organization_id', organizationId);
}

// Helper to clear all organization data
export function clearCurrentOrganization() {
  localStorage.removeItem('current_organization_id');
}