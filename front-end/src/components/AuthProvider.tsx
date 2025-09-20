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
        }, 15000); // Increased timeout to 15 seconds

        // Check active sessions
        console.log('[Auth] Checking Supabase session...');
        const { data: { session }, error } = await withTimeout(
          supabase.auth.getSession(),
          6000 // 6 second timeout for session check
        );
        
        // Check for JWT token as fallback if Supabase session check fails
        const jwtToken = localStorage.getItem('jwt_token');
        const storedSystemRole = localStorage.getItem('system_role');
        
        if (error && !jwtToken) {
          console.error('Session error and no JWT token:', error);
          localStorage.removeItem('jwt_token');
          localStorage.removeItem('system_role');
          if (mounted) {
            setUser(null);
            setSystemRole(null);
          }
          return;
        }
        
        if (mounted) {
          // If we have a JWT token but no Supabase session, try to restore session from JWT
          if (!session?.user && jwtToken) {
            console.log('[Auth] No Supabase session but found JWT token, attempting to restore session...');
            try {
              // Try to get user info using the JWT token
              const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/users/me`, {
                headers: {
                  'Authorization': `Bearer ${jwtToken}`,
                  'Accept': 'application/json'
                }
              });
              
              if (response.ok) {
                const userData = await response.json();
                console.log('[Auth] Successfully fetched user data with JWT token:', userData.email);
                
                // Create a minimal user object from the API response
                const minimalUser = {
                  id: userData.id,
                  email: userData.email,
                  user_metadata: userData.user_metadata || {},
                  app_metadata: userData.app_metadata || {},
                  aud: 'authenticated',
                  created_at: userData.created_at
                } as User;
                
                setUser(minimalUser);
                setSystemRole(userData.system_role || storedSystemRole || 'user');
                localStorage.setItem('system_role', userData.system_role || storedSystemRole || 'user');
                return; // Exit early since we've successfully authenticated with JWT
              } else {
                console.error('[Auth] Failed to fetch user data with JWT token');
                localStorage.removeItem('jwt_token');
                localStorage.removeItem('system_role');
                setUser(null);
                setSystemRole(null);
                return;
              }
            } catch (jwtError) {
              console.error('[Auth] Error restoring session from JWT:', jwtError);
              localStorage.removeItem('jwt_token');
              localStorage.removeItem('system_role');
              setUser(null);
              setSystemRole(null);
              return;
            }
          }
          
          if (session?.user) {
            console.log('[Auth] Found session user:', session.user.email);
            // Get user's system role
            if (session.access_token) {
              localStorage.setItem('jwt_token', session.access_token);
            }
            
            console.log('[Auth] Fetching user data from database...');
            const { data: userData, error: userError } = await withTimeout(
              supabase
              .from('users')
              .select('system_role, full_name, username, status, last_login, created_at')
              .eq('id', session.user.id)
              .single(),
              4000 // 4 second timeout for user data fetch
            );
            
            if (!userError && userData) {
              console.log('[Auth] Fetched user data:', {
                system_role: userData.system_role,
                full_name: userData.full_name,
                username: userData.username,
                userId: session.user.id
              });
              
              // Create enhanced user object with custom fields
              const enhancedUser = createEnhancedUser(session.user, userData);
              setUser(enhancedUser);
              setSystemRole(userData.system_role ?? null);
              localStorage.setItem('system_role', userData.system_role || '');
            } else {
              console.warn('[Auth] Failed to fetch user data, using session user:', userError);
              setUser(session.user);
              setSystemRole(null);
            }
          } else {
            console.log('[Auth] No active session found');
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

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (mounted) {
          
          // Handle auth events
          if (event === 'SIGNED_OUT' || event === 'USER_DELETED' || !session) {
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('system_role');
            setUser(null);
            setSystemRole(null);
          } else if (session?.access_token) {
            // Update JWT token on any auth state change that includes a valid session
            localStorage.setItem('jwt_token', session.access_token);
            
            // Fetch enhanced user data from custom users table
            const { data: userData, error: userError } = await withTimeout(
              supabase
                .from('users')
                .select('system_role, full_name, username, status, last_login, created_at')
                .eq('id', session.user.id)
                .single(),
              4000 // 4 second timeout for user data fetch
            );
            
            if (!userError && userData) {
              console.log('[Auth] Auth state change - fetched user data:', {
                system_role: userData.system_role,
                full_name: userData.full_name,
                username: userData.username,
                event
              });
              
              // Create enhanced user object with custom fields
              const enhancedUser = createEnhancedUser(session.user, userData);
              setUser(enhancedUser);
              setSystemRole(userData.system_role ?? null);
              localStorage.setItem('system_role', userData.system_role || '');
            } else {
              console.warn('[Auth] Auth state change - failed to fetch user data:', userError);
              setUser(session.user);
              setSystemRole(null);
            }
          }
        }
      }
    );
    

    return () => {
      mounted = false;
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
      subscription.unsubscribe();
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