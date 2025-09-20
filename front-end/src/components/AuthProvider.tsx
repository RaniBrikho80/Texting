import React, { createContext, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { AuthContext } from '../lib/auth';
import { signIn, signOut } from '../lib/auth';
import { useNavigate } from 'react-router-dom';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [systemRole, setSystemRole] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isMasterAdmin, setIsMasterAdmin] = useState<boolean>(false);
  const [isOrganizationAdmin, setIsOrganizationAdmin] = useState<boolean>(false);
  const [adminOrganizations, setAdminOrganizations] = useState<string[]>([]);
  const [adminType, setAdminType] = useState<string | null>(null);
  const [adminLoading, setAdminLoading] = useState<boolean>(false);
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
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/me/admin-status`, {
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
        
        // We have a JWT token, validate it and fetch user data
        console.log('[Auth] Found JWT token, fetching user data...');
        
        try {
          // Validate token and get user info from backend
          const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/me`, {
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
          } else if (response.status === 401) {
            // Token is invalid or expired
            console.error('[Auth] JWT token is invalid or expired');
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('system_role');
            if (mounted) {
              setUser(null);
              setSystemRole(null);
            }
          } else {
            console.error('[Auth] Failed to fetch user data, status:', response.status);
            // Keep the token but couldn't fetch user data - still treat as authenticated
            // with minimal user info
            if (mounted && storedSystemRole) {
              const minimalUser = {
                id: 'unknown',
                email: 'user@clearvoice.ai',
                user_metadata: {},
                app_metadata: {},
                aud: 'authenticated',
                role: 'authenticated',
                created_at: new Date().toISOString()
              } as any;
              setUser(minimalUser);
              setSystemRole(storedSystemRole);
            }
          }
        } catch (error) {
          console.error('[Auth] Error validating JWT token:', error);
          // Network error or other issue - keep user logged in if we have a token
          if (mounted && jwtToken && storedSystemRole) {
            const minimalUser = {
              id: 'unknown',
              email: 'user@clearvoice.ai',
              user_metadata: {},
              app_metadata: {},
              aud: 'authenticated',
              role: 'authenticated',
              created_at: new Date().toISOString()
            } as any;
            setUser(minimalUser);
            setSystemRole(storedSystemRole);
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

    // Listen for storage changes (when JWT token is updated from login in another tab)
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'jwt_token' && mounted) {
        console.log('[Auth] JWT token changed in storage');
        if (e.newValue) {
          // Token was added - user logged in
          initializeAuth();
        } else {
          // Token was removed - user logged out
          setUser(null);
          setSystemRole(null);
          localStorage.removeItem('system_role');
        }
      }
    };
    
    // Listen for sign-in success event from the sign-in function
    const handleSignInSuccess = (e: CustomEvent) => {
      if (mounted) {
        console.log('[Auth] Sign-in success event received, re-initializing auth...');
        // Re-initialize auth to pick up the new JWT token
        initializeAuth();
      }
    };
    
    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('auth:signin-success', handleSignInSuccess as EventListener);

    return () => {
      mounted = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('auth:signin-success', handleSignInSuccess as EventListener);
    };
  }, []);

  // Check admin status when user, systemRole, or organization changes
  useEffect(() => {
    const currentOrgId = localStorage.getItem('current_organization_id');
    if (!loading && user) {
      checkAdminStatus(currentOrgId);
    } else if (!user) {
      console.log('[AdminStatus] No user found, resetting admin states');
      setIsAdmin(false);
      setIsMasterAdmin(false);
      setIsOrganizationAdmin(false);
      setAdminOrganizations([]);
      setAdminType(null);
      setAdminLoading(false);
      setAdminError(null);
    } else {
      console.log('[AdminStatus] Conditions not met, waiting...');
    }
  }, [user, systemRole, loading]);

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
    signOut
  };

  console.log('[AuthProvider] Rendering with user:', user?.email, 'loading:', loading);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}