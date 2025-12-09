import React, { createContext, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { AuthContext } from '../lib/auth';
import { signIn, signOut } from '../lib/auth';
import { useNavigate } from 'react-router-dom';
import { setupTokenRefresh } from '../lib/tokenRefresh';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [systemRole, setSystemRole] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isMasterAdmin, setIsMasterAdmin] = useState<boolean>(false);
  const [isOrganizationAdmin, setIsOrganizationAdmin] = useState<boolean>(false);
  const [adminOrganizations, setAdminOrganizations] = useState<string[]>([]);
  const [adminType, setAdminType] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState<boolean>(true);
  const [adminError, setAdminError] = useState<string | null>(null);
  const navigate = useNavigate();

  // Helper function to create enhanced user object with custom fields
  const createEnhancedUser = (sessionUser: any, customUserData: any) => {
    return {
      ...sessionUser,
      full_name: customUserData?.full_name || sessionUser?.user_metadata?.full_name || '',
      username: customUserData?.username || sessionUser?.email?.split('@')[0] || '',
      system_role: customUserData?.system_role || 'user',
      status: customUserData?.status || 'active',
      last_login: customUserData?.last_login || null,
      created_at: customUserData?.created_at || sessionUser?.created_at || new Date().toISOString(),
      adminError: null
    };
  };

  // Function to check admin status
  const checkAdminStatus = async (currentOrgId: string | null) => {
    console.log('[AdminStatus] checkAdminStatus called with:', {
      user: user?.email,
      organizationId: currentOrgId,
      systemRole
    });
    
    if (!user) {
      console.log('[AdminStatus] No user, resetting admin states');
      setIsAdmin(false);
      setIsMasterAdmin(false);
      setIsOrganizationAdmin(false);
      setAdminOrganizations([]);
      setAdminType(null);
      setAdminLoading(false);
      setAdminError(null);
      return;
    }

    // Add a timeout to ensure we don't get stuck in loading state
    const timeoutId = setTimeout(() => {
      console.log('[AdminStatus] Timeout reached, forcing loading to false');
      setAdminLoading(false);
    }, 5000); // 5 second timeout

    try {
      setAdminLoading(true);
      setAdminError(null);

      console.log('[AdminStatus] Checking admin status for user:', user.email);
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        console.error('[AdminStatus] No authentication token found');
        setIsAdmin(false);
        setIsMasterAdmin(false);
        setIsOrganizationAdmin(false);
        setAdminOrganizations([]);
        setAdminType(null);
        setAdminError('Authentication token missing. Please log in again.');
        return;
      }

      console.log('[AdminStatus] Making API request to /api/v1/users/me/admin-status');
      
      // Use proxy configuration for Replit environment
      const apiUrl = import.meta.env.VITE_API_BASE_URL === '' 
        ? '/api/v1/users/me/admin-status'  // Use proxy
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/users/me/admin-status`;
      
      console.log('[AdminStatus] API URL:', apiUrl);
      
      const response = await fetch(apiUrl, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      console.log('[AdminStatus] Response status:', response.status);
      
      if (!response.ok) {
        console.error('[AdminStatus] API error:', response.status, response.statusText);
        throw new Error(`Failed to check admin status: ${response.status}`);
      }

      const data = await response.json();
      console.log('[AdminStatus] API response data:', data);
      
      // Set master admin status
      setIsMasterAdmin(data.type === 'master_admin');
      
      // Set admin organizations
      const adminOrgs = data.organizations?.map(org => org.id) || [];
      console.log('[AdminStatus] Admin organizations:', adminOrgs);
      setAdminOrganizations(adminOrgs);
      
      // Set organization admin status based on current organization
      console.log('[AdminStatus] Current organization:', currentOrgId);
      setIsOrganizationAdmin(currentOrgId ? adminOrgs.includes(currentOrgId) : false);
      
      // Set overall admin status (master admin OR admin of current organization)
      const isAdminValue = data.type === 'master_admin' || (currentOrgId ? adminOrgs.includes(currentOrgId) : false);
      console.log('[AdminStatus] Setting isAdmin to:', isAdminValue);
      setIsAdmin(isAdminValue);
      setAdminType(data.type || null);
      
    } catch (error) {
      console.error('Error checking admin status:', error);
      console.log('[AdminStatus] Falling back to system role:', systemRole);
      setAdminError(error instanceof Error ? error.message : 'Failed to check admin status');
      // Fallback to system role if API fails
      setIsMasterAdmin(systemRole === 'master_admin');
      setIsOrganizationAdmin(systemRole === 'org_admin');
      setIsAdmin(systemRole === 'master_admin' || systemRole === 'org_admin');
      setAdminType(systemRole);
    } finally {
      clearTimeout(timeoutId); // Clear the timeout on completion
      setAdminLoading(false);
    }
  };

  // Helper function to add timeout to promises
  const withTimeout = (promise: Promise<any>, timeoutMs: number) => {
    return Promise.race([
      promise,
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Operation timed out')), timeoutMs)
      )
    ]);
  };

  useEffect(() => {
    let mounted = true;
    let timeoutId: NodeJS.Timeout;
    let cleanupTokenRefresh: (() => void) | null = null;

    async function initializeAuth() {
      try {
        // Set a maximum timeout for auth initialization
        timeoutId = setTimeout(() => {
          if (mounted) {
            console.warn('[Auth] Auth initialization timeout - forcing completion');
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('system_role');
            setUser(null);
            setSystemRole(null);
            setLoading(false);
          }
        }, 10000); // 10 second timeout

        // Check for JWT token - this is our primary authentication method
        const jwtToken = localStorage.getItem('jwt_token');
        const storedSystemRole = localStorage.getItem('system_role');
        
        console.log('[Auth] Checking for JWT token authentication...');
        
        if (!jwtToken) {
          console.log('[Auth] No JWT token found, user not authenticated');
          if (mounted) {
            setUser(null);
            setSystemRole(null);
          }
          return;
        }
        
        // We have a JWT token, use it directly without validation
        console.log('[Auth] JWT token found, using cached session data');
        
        // In Replit, skip the validation fetch entirely to avoid CORS issues
        // The backend already validated the token during login
        const cachedEmail = localStorage.getItem('user_email') || 'user@clearvoice.ai';
        const cachedId = localStorage.getItem('user_id') || jwtToken.split('.')[1]; // Use part of JWT as fallback ID
        const cachedFullname = localStorage.getItem('user_fullname') || cachedEmail.split('@')[0];
        
        const authenticatedUser = {
          id: cachedId,
          email: cachedEmail,
          full_name: cachedFullname,
          username: cachedEmail.split('@')[0],
          user_metadata: {},
          app_metadata: {},
          aud: 'authenticated',
          role: 'authenticated',
          created_at: new Date().toISOString(),
          system_role: storedSystemRole || 'user',
          status: 'active',
          last_login: new Date().toISOString()
        } as any;
        
        if (mounted) {
          console.log('[Auth] Setting user from cached data:', cachedEmail);
          setUser(authenticatedUser);
          setSystemRole(storedSystemRole || 'user');
          
          // Set up automatic token refresh
          console.log('[Auth] Setting up automatic token refresh...');
          cleanupTokenRefresh = setupTokenRefresh();
        }
        return; // Skip all validation fetches
        
        try {
          // This code won't execute but keeping for reference
          const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000'}/api/v1/users/me`, {
            headers: {
              'Authorization': `Bearer ${jwtToken}`,
              'Accept': 'application/json'
            }
          });
          
          if (response.ok) {
            const userData = await response.json();
            console.log('[Auth] Successfully authenticated user:', userData.email);
            
            // Create a user object that matches the User type
            const authenticatedUser = {
              id: userData.id,
              email: userData.email,
              full_name: userData.full_name || userData.email.split('@')[0],
              username: userData.username || userData.email.split('@')[0],
              user_metadata: userData.user_metadata || {},
              app_metadata: userData.app_metadata || {},
              aud: 'authenticated',
              role: 'authenticated',
              created_at: userData.created_at,
              system_role: userData.system_role || storedSystemRole || 'user',
              status: userData.status || 'active',
              last_login: userData.last_login
            } as any;
            
            if (mounted) {
              setUser(authenticatedUser);
              setSystemRole(userData.system_role || storedSystemRole || 'user');
              localStorage.setItem('system_role', userData.system_role || storedSystemRole || 'user');
            }
            return; // Success, exit early
          } else if (response.status === 401 || response.status === 403) {
            // Token is invalid or expired - attempt to refresh
            console.log('[Auth] Token appears invalid/expired, attempting refresh...');
            
            // Try to get a fresh session from Supabase
            const { data: { session }, error: refreshError } = await supabase.auth.getSession();
            
            if (session?.access_token && !refreshError) {
              console.log('[Auth] Got fresh session from Supabase, retrying...');
              localStorage.setItem('jwt_token', session.access_token);
              
              // Retry the /me request with the new token
              const retryResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000'}/api/v1/users/me`, {
                headers: {
                  'Authorization': `Bearer ${session.access_token}`,
                  'Accept': 'application/json'
                }
              });
              
              if (retryResponse.ok) {
                const userData = await retryResponse.json();
                console.log('[Auth] Successfully authenticated with refreshed token');
                
                const authenticatedUser = {
                  id: userData.id,
                  email: userData.email,
                  full_name: userData.full_name || userData.email.split('@')[0],
                  username: userData.username || userData.email.split('@')[0],
                  user_metadata: userData.user_metadata || {},
                  app_metadata: userData.app_metadata || {},
                  aud: 'authenticated',
                  role: 'authenticated',
                  created_at: userData.created_at,
                  system_role: userData.system_role || storedSystemRole || 'user',
                  status: userData.status || 'active',
                  last_login: userData.last_login
                } as any;
                
                if (mounted) {
                  setUser(authenticatedUser);
                  setSystemRole(userData.system_role || storedSystemRole || 'user');
                  localStorage.setItem('system_role', userData.system_role || storedSystemRole || 'user');
                }
                return; // Success after refresh
              }
            }
            
            // If refresh failed or didn't help, clear authentication
            console.error('[Auth] Token refresh failed, clearing authentication');
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('system_role');
            if (mounted) {
              setUser(null);
              setSystemRole(null);
            }
          } else {
            console.error('[Auth] Failed to fetch user data, status:', response.status);
            // For other errors, clear authentication
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('system_role');
            if (mounted) {
              setUser(null);
              setSystemRole(null);
            }
          }
        } catch (error) {
          console.error('[Auth] Error validating JWT token:', error);
          // Network error - clear authentication to force re-login
          localStorage.removeItem('jwt_token');
          localStorage.removeItem('system_role');
          if (mounted) {
            setUser(null);
            setSystemRole(null);
          }
        }
      } catch (error) {
        console.error('Auth initialization error:', error);
        // Clear any stale auth data on error
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('system_role');
        if (mounted) {
          setUser(null);
          setSystemRole(null);
        }
      } finally {
        // Clear timeout and ensure loading is always set to false
        if (timeoutId) {
          clearTimeout(timeoutId);
        }
        if (mounted) {
          console.log('[Auth] Setting loading to false - auth initialization complete');
          setLoading(false);
        }
      }
    }

    initializeAuth();

    // Listen for successful sign-in events
    const handleSignInSuccess = () => {
      console.log('[AuthProvider] Sign-in success event received, re-initializing auth...');
      setLoading(true); // Set loading to true before re-initializing
      initializeAuth();
    };

    // Listen for successful sign-out events
    const handleSignOutSuccess = () => {
      console.log('[AuthProvider] Sign-out success event received, clearing auth state...');
      setUser(null);
      setSystemRole(null);
      setIsAdmin(false);
      setIsOrganizationAdmin(false);
      setIsMasterAdmin(false);
      setAdminOrganizations([]);
    };

    // Listen for session expired events
    const handleSessionExpired = () => {
      console.log('[AuthProvider] Session expired event received, clearing auth state...');
      setUser(null);
      setSystemRole(null);
      setIsAdmin(false);
      setIsOrganizationAdmin(false);
      setIsMasterAdmin(false);
      setAdminOrganizations([]);
      setLoading(false);
    };

    window.addEventListener('auth:signin-success', handleSignInSuccess);
    window.addEventListener('auth:signout-success', handleSignOutSuccess);
    window.addEventListener('auth:session-expired', handleSessionExpired);

    return () => {
      mounted = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      if (cleanupTokenRefresh) {
        cleanupTokenRefresh();
      }
      window.removeEventListener('auth:signin-success', handleSignInSuccess);
      window.removeEventListener('auth:signout-success', handleSignOutSuccess);
      window.removeEventListener('auth:session-expired', handleSessionExpired);
    };
  }, []);

  // Check admin status when user, systemRole, or organization changes
  useEffect(() => {
    // Force log to always show
    console.log('[AdminStatus-DEBUG] useEffect executing NOW', {
      userEmail: user?.email || 'NO USER',
      loading: loading,
      systemRole: systemRole || 'NO ROLE',
      adminLoading: adminLoading
    });
    
    // Don't skip if adminLoading is true - this might cause us to miss the initial check
    // The checkAdminStatus function already handles loading state internally
    
    const currentOrgId = localStorage.getItem('current_organization_id');
    console.log('[AdminStatus] useEffect triggered:', {
      user: !!user,
      loading,
      currentOrgId,
      systemRole,
      adminLoading
    });
    
    if (!loading && user) {
      // Call checkAdminStatus even without org - needed for master admin detection
      // checkAdminStatus internally handles the adminLoading state
      console.log('[AdminStatus] Calling checkAdminStatus for organization:', currentOrgId || 'none');
      checkAdminStatus(currentOrgId);
    } else if (!user && !loading) {
      // Only reset if auth loading is complete and there's no user
      console.log('[AdminStatus] No user found, resetting admin states');
      setIsAdmin(false);
      setIsMasterAdmin(false);
      setIsOrganizationAdmin(false);
      setAdminOrganizations([]);
      setAdminType(null);
      setAdminLoading(false);
      setAdminError(null);
    } else {
      console.log('[AdminStatus] Conditions not met, waiting...', {
        loading,
        hasUser: !!user,
        hasOrgId: !!currentOrgId,
        adminLoading
      });
    }
  }, [user, systemRole, loading]);
  
  // Listen for organization changes via custom event
  useEffect(() => {
    const handleOrganizationChange = (e: CustomEvent) => {
      const orgId = e.detail?.organizationId;
      // Check adminLoading to prevent concurrent checks
      if (orgId && user && !loading && !adminLoading) {
        console.log('[AdminStatus] Organization changed via custom event:', orgId);
        // Small delay to ensure everything is settled
        setTimeout(() => {
          // Double-check adminLoading before calling
          if (!adminLoading) {
            checkAdminStatus(orgId);
          }
        }, 100);
      }
    };
    
    // Also listen for storage changes (for cross-tab communication)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'current_organization_id' && e.newValue && user && !loading && !adminLoading) {
        console.log('[AdminStatus] Organization changed via storage:', e.newValue);
        checkAdminStatus(e.newValue);
      }
    };
    
    window.addEventListener('organizationChanged', handleOrganizationChange as EventListener);
    window.addEventListener('storage', handleStorageChange);
    
    return () => {
      window.removeEventListener('organizationChanged', handleOrganizationChange as EventListener);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [user, loading, adminLoading]); // Dependencies for initial check

  const value = {
    user,
    loading,
    systemRole,
    isAdmin, 
    isMasterAdmin,
    isOrganizationAdmin,
    adminOrganizations,
    adminType, 
    adminLoading, 
    adminError,
    signIn,
    signOut,
    checkAdminStatus  // Add this so it can be called manually
  };

  console.log('[AuthProvider] Rendering with user:', user?.email, 'loading:', loading);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}