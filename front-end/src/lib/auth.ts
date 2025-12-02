import { createContext, useContext } from 'react';
import { supabase } from './supabase';
import { User } from '@supabase/supabase-js';

// Utility function to add timeout to promises
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Request timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    promise
      .then(resolve)
      .catch(reject)
      .finally(() => clearTimeout(timer));
  });
}

// Refresh token helper
async function refreshSession() {
  const { data: { session }, error } = await withTimeout(
    supabase.auth.getSession(),
    20000 // 20 second timeout
  );
  if (error) throw error;
  return session;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  systemRole: string | null;
  isAdmin: boolean;
  isMasterAdmin: boolean;
  isOrganizationAdmin: boolean;
  adminOrganizations: string[];
  adminType: string | null;
  adminLoading: boolean;
  adminError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}
export const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export async function signIn(email: string, password: string) {
  const MAX_RETRIES = 3;
  const RETRY_DELAYS = [2000, 4000, 6000]; // Progressive delays
  
  // Get the backend API URL - in Replit, we need to use the public domain
  const getBackendUrl = () => {
    const currentUrl = window.location.origin;
    // Replace frontend port 5000 with backend port 6000
    const backendUrl = currentUrl.replace(':5000', ':6000');
    return backendUrl;
  };
  
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      console.log(`[Auth] Sign in attempt ${attempt + 1}/${MAX_RETRIES} for:`, email);
      
      if (attempt > 0) {
        console.log(`[Auth] Waiting ${RETRY_DELAYS[attempt - 1]}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS[attempt - 1]));
      }
      
      console.log('[Auth] Attempting backend proxy authentication...');
      
      // Step 1: Authenticate via backend proxy (bypasses browser Supabase connectivity issues)
      const backendUrl = getBackendUrl();
      const response = await withTimeout(
        fetch(`${backendUrl}/api/v1/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email,
            password,
          }),
        }),
        30000 // 30 second timeout for backend auth
      );
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Network error' }));
        throw new Error(errorData.error || `Authentication failed: ${response.status}`);
      }
      
      const authResult = await response.json();
      
      if (!authResult.success) {
        throw new Error(authResult.error || 'Authentication failed');
      }
      
      console.log('[Auth] Backend authentication successful, session established');
      
      // Step 2: Store JWT token and user data from backend response
      if (authResult.session?.access_token) {
        localStorage.setItem('jwt_token', authResult.session.access_token);
        console.log('[Auth] JWT token stored');
      }
      
      if (authResult.user) {
        // Store user data for AuthProvider to use
        localStorage.setItem('user_id', authResult.user.id);
        localStorage.setItem('user_email', authResult.user.email);
        localStorage.setItem('user_fullname', authResult.user.full_name || authResult.user.email);
        localStorage.setItem('system_role', authResult.user.system_role || 'user');
        console.log('[Auth] User data stored:', authResult.user.email);
      } else {
        localStorage.setItem('system_role', 'user');
      }
      
      // Step 3: Set the session in Supabase client for API calls
      if (authResult.session) {
        try {
          const { error } = await supabase.auth.setSession({
            access_token: authResult.session.access_token,
            refresh_token: authResult.session.refresh_token || '',
          });
          if (error) {
            console.warn('[Auth] Error setting Supabase session:', error);
          } else {
            console.log('[Auth] Supabase session set successfully from backend response');
          }
        } catch (sessionError) {
          console.warn('[Auth] Could not set Supabase session, but auth succeeded:', sessionError);
          // Don't fail the authentication process if this fails
        }
      }
      
      console.log('[Auth] Sign in process completed successfully via backend proxy');
      
      // Dispatch a custom event to notify AuthProvider of successful login
      window.dispatchEvent(new CustomEvent('auth:signin-success'));
      
      return; // Success - exit the retry loop
      
    } catch (error) {
      console.error(`[Auth] Sign in attempt ${attempt + 1} failed with error:`, error);
      
      // If this is the last attempt, clear auth and throw
      if (attempt === MAX_RETRIES - 1) {
        console.error('[Auth] All sign in attempts failed');
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('system_role');
        throw error;
      }
      
      // Continue to next retry
      console.log(`[Auth] Will retry in ${RETRY_DELAYS[attempt]}ms...`);
    }
  }
}

export async function signOut() {
  try {
    // Clear all auth-related data from localStorage
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('system_role');
    localStorage.removeItem('current_organization_id');
    
    // Clear cached organizations count (prevents stale data for next user)
    localStorage.removeItem('organizationsCount');
    localStorage.removeItem('organizationsCountUserId');
    
    // Sign out from Supabase (if there's a session)
    const { error } = await supabase.auth.signOut();
    if (error) {
      console.warn('Supabase signOut error:', error);
      // Don't throw - we've already cleared local data
    }
    
    // Dispatch a custom event to notify AuthProvider
    window.dispatchEvent(new CustomEvent('auth:signout-success'));
  } catch (error) {
    console.error('Sign out error:', error);
    throw error;
  }
}