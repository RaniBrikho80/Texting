import React, { useState, useEffect } from 'react';
import { Organization } from '../types';
import { OrganizationContext, setCurrentOrganizationForPortal } from '../lib/context';
import { withTimeout } from '../lib/auth';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../lib/auth';

export function OrganizationProvider({ children }: { children: React.ReactNode }) {
  const [organization, setOrganization] = useState<Organization | null | undefined>(undefined);
  const [features, setFeatures] = useState<string[]>([]);
  const [featuresLoaded, setFeaturesLoaded] = useState(false);
  const [currentOrganizationId, setCurrentOrganizationId] = useState<string | null>(null);
  const [providerLoading, setProviderLoading] = useState(true);
  const { user, loading: authLoading } = useAuth();

  // Load organization from localStorage on mount
  useEffect(() => {
    console.log('[OrganizationProvider] Effect triggered');
    let isMounted = true; // Prevent state updates if component unmounts

    const loadPersistedOrganization = async () => {
      if (!isMounted) return; // Early return if component unmounted
      
      // Wait for auth to complete before loading organization
      if (authLoading) {
        console.log('[OrganizationProvider] Auth still loading, waiting...');
        return;
      }
      
      // If no user, complete loading with no organization
      if (!user) {
        console.log('[OrganizationProvider] No user found, completing with no organization');
        if (isMounted) {
          setOrganization(null);
          setFeatures([]);
          setFeaturesLoaded(true);
          setCurrentOrganizationId(null);
          setProviderLoading(false);
        }
        return;
      }
      
      try {
        console.log('[OrganizationProvider] Loading persisted organization...');
        const savedOrgId = localStorage.getItem('current_organization_id');
        console.log('[OrganizationProvider] Saved org ID:', savedOrgId);
        
        if (!savedOrgId) {
          console.log('[OrganizationProvider] No saved organization ID found');
          if (isMounted) {
            setOrganization(null);
            setFeatures([]);
            setFeaturesLoaded(true);
            setCurrentOrganizationId(null);
            setProviderLoading(false);
          }
          return;
        }

        const token = localStorage.getItem('jwt_token');
        if (!token) {
          console.log('[OrganizationProvider] No JWT token found');
          if (isMounted) {
            setOrganization(null);
            setFeatures([]);
            setFeaturesLoaded(true);
            setCurrentOrganizationId(null);
            setProviderLoading(false);
          }
          return;
        }

        // Fetch organization from backend API (secure - no sensitive data exposed)
        const orgResponse = await withTimeout(
          fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${savedOrgId}`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/json',
              'Content-Type': 'application/json'
            }
          }),
          15000 // 15 second timeout
        );

        if (!orgResponse.ok) {
          console.error('Error fetching organization:', orgResponse.status);
          localStorage.removeItem('current_organization_id');
          if (isMounted) {
            setOrganization(null);
            setFeatures([]);
            setFeaturesLoaded(true);
            setCurrentOrganizationId(null);
            setProviderLoading(false);
          }
          return;
        }

        const orgData = await orgResponse.json();
        console.log('[OrganizationProvider] Fetched organization:', orgData);
        
        // Fetch features from API
        const response = await withTimeout(
          fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${savedOrgId}/features`, {
            headers: {
              'Authorization': `Bearer ${token}`,
              'Accept': 'application/json',
              'Content-Type': 'application/json'
            }
          }),
          15000 // 15 second timeout
        );

        if (!response.ok) {
          console.error('Error fetching features:', response.status);
          // Don't clear the organization if features API fails - just continue with no features
          // The user still has access to the organization even if features API fails
          console.log('[OrganizationProvider] Features API failed, continuing with no features enabled');
          
          if (isMounted) {
            // Set the organization anyway, just with empty features
            setOrganization(orgData);
            setFeatures([]);
            setFeaturesLoaded(true);
            setCurrentOrganizationId(savedOrgId);
            setProviderLoading(false);
          }
          return;
        }

        const featuresData = await response.json();
        const enabledFeatures = Array.isArray(featuresData) ? featuresData.map(f => f.feature_key) : [];

        console.log('[OrganizationProvider] Setting organization and features:', {
          org: orgData.name,
          features: enabledFeatures
        });
        
        // Set all the context data only if component is still mounted
        if (isMounted) {
          setOrganization(orgData);
          setFeatures(enabledFeatures);
          setFeaturesLoaded(true);
          setCurrentOrganizationId(savedOrgId);
          setProviderLoading(false);
          
          // Dispatch event to trigger admin status check on initial load
          console.log('[OrganizationProvider] Dispatching organizationChanged event for initial load');
          window.dispatchEvent(new CustomEvent('organizationChanged', { 
            detail: { organizationId: savedOrgId } 
          }));
        }
      } catch (error) {
        console.error('Error loading persisted organization:', error);
        localStorage.removeItem('current_organization_id');
        if (isMounted) {
          setOrganization(null);
          setFeatures([]);
          setFeaturesLoaded(true);
          setCurrentOrganizationId(null);
          setProviderLoading(false);
        }
      } finally {
        console.log('[OrganizationProvider] Provider loading complete');
        if (isMounted) {
          setProviderLoading(false);
        }
      }
    };

    loadPersistedOrganization();
    
    // Cleanup function to prevent state updates after unmount
    return () => {
      isMounted = false;
    };
  }, [authLoading, user]); // Run when auth loading completes or user changes

  const setOrganizationWithPortalSync = (org: Organization | null) => {
    console.log('[OrganizationProvider] Setting organization:', org?.name);
    setOrganization(org);
    if (org) {
      localStorage.setItem('current_organization_id', org.id);
      setCurrentOrganizationForPortal(org.id);
      // Dispatch a custom event to notify other components about organization change
      window.dispatchEvent(new CustomEvent('organizationChanged', { detail: { organizationId: org.id } }));
    } else {
      localStorage.removeItem('current_organization_id');
      window.dispatchEvent(new CustomEvent('organizationChanged', { detail: { organizationId: null } }));
    }
  };

  const setCurrentOrganizationIdWithPortalSync = (orgId: string | null) => {
    console.log('[OrganizationProvider] Setting organization ID:', orgId);
    setCurrentOrganizationId(orgId);
    if (orgId) {
      localStorage.setItem('current_organization_id', orgId);
      setCurrentOrganizationForPortal(orgId);
    } else {
      localStorage.removeItem('current_organization_id');
    }
  };

  const clearOrganization = () => {
    console.log('[OrganizationProvider] Clearing organization data');
    setOrganization(null);
    setFeatures([]);
    setFeaturesLoaded(false);
    setCurrentOrganizationId(null);
    localStorage.removeItem('current_organization_id');
  };

  // Debug log when organization or features change
  useEffect(() => {
    console.log('[OrganizationProvider] Context updated:', {
      organization: organization?.name,
      organizationId: organization?.id,
      currentOrganizationId,
      featuresCount: features.length,
      features: features.slice(0, 3), // Show first 3 features for debugging
      featuresLoaded,
      providerLoading,
      organizationState: organization === undefined ? 'undefined' : organization === null ? 'null' : 'loaded'
    });
  }, [organization, features, featuresLoaded, currentOrganizationId, providerLoading]);

  return (
    <OrganizationContext.Provider value={{ 
      organization, 
      setOrganization: setOrganizationWithPortalSync, 
      features, 
      setFeatures,
      featuresLoaded,
      setFeaturesLoaded,
      currentOrganizationId,
      setCurrentOrganizationId: setCurrentOrganizationIdWithPortalSync,
      clearOrganization,
      providerLoading
    }}>
      {children}
    </OrganizationContext.Provider>
  );
}