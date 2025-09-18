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
  try {
    console.log('[Auth] Starting sign in process for:', email);
    console.log('[Auth] Using Supabase URL:', import.meta.env.VITE_SUPABASE_URL?.substring(0, 30) + '...');
    
    // Step 1: Authenticate with Supabase
    const { data: authData, error: authError } = await withTimeout(
      supabase.auth.signInWithPassword({
        email,
        password,
      }),
      30000 // 30 second timeout for auth
    );
    
    if (authError) {
      console.error('[Auth] Authentication failed:', {
        message: authError.message,
        status: authError.status,
        code: authError.code || 'UNKNOWN'
      });
      throw authError;
    }
    
    console.log('[Auth] Authentication successful, session established');
    
    // Step 2: Store JWT token immediately
    if (authData.session?.access_token) {
      localStorage.setItem('jwt_token', authData.session.access_token);
      console.log('[Auth] JWT token stored');
    }
    
    // Step 3: Fetch user data with timeout (optional - don't fail the whole process if this times out)
    if (authData.session?.user) {
      try {
        console.log('[Auth] Fetching user system role...');
        const { data: userData, error: userError } = await withTimeout(
          supabase
            .from('users')
            .select('system_role')
            .eq('id', authData.session.user.id)
            .single(),
          8000 // 8 second timeout for user data
        );
        
        if (!userError && userData) {
          console.log('[Auth] Setting system role:', {
            role: userData.system_role,
            userId: authData.session.user.id
          });
          localStorage.setItem('system_role', userData.system_role);
        } else {
          console.warn('[Auth] Could not fetch user role, using default');
          localStorage.setItem('system_role', 'user');
        }
        
        // Step 4: Update last_login (also optional)
        try {
          await withTimeout(
            supabase
              .from('users')
              .update({ last_login: new Date().toISOString() })
              .eq('id', authData.session.user.id),
            5000 // 5 second timeout for last_login update
          );
          console.log('[Auth] Last login updated');
        } catch (loginUpdateError) {
          console.warn('[Auth] Could not update last login:', loginUpdateError);
          // Don't fail the whole sign-in process for this
        }
        
      } catch (userDataError) {
        console.warn('[Auth] User data fetch failed, but auth succeeded:', userDataError);
        // Set default system role if user data fetch fails
        localStorage.setItem('system_role', 'user');
      }
    }
    
    console.log('[Auth] Sign in process completed successfully');
    
  } catch (error) {
    console.error('[Auth] Sign in process failed:', error);
    // Clear any stale auth data on error
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('system_role');
    throw error;
  }
}

export async function signOut() {
  try {
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('system_role');
    localStorage.removeItem('current_organization_id');
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  } catch (error) {
    console.error('Sign out error:', error);
    throw error;
  }
}