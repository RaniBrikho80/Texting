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
  const MAX_RETRIES = 3;
  const RETRY_DELAYS = [2000, 4000, 6000]; // Progressive delays
  
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    try {
      console.log(`[Auth] Sign in attempt ${attempt + 1}/${MAX_RETRIES} for:`, email);
      
      if (attempt > 0) {
        console.log(`[Auth] Waiting ${RETRY_DELAYS[attempt - 1]}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, RETRY_DELAYS[attempt - 1]));
      }
      
      console.log('[Auth] Attempting Supabase authentication...');
      console.log('[Auth] Supabase URL:', import.meta.env.VITE_SUPABASE_URL);
      
      // Step 1: Authenticate with Supabase with increased timeout
      const { data: authData, error: authError } = await withTimeout(
        supabase.auth.signInWithPassword({
          email,
          password,
        }),
        45000 // 45 second timeout for auth
      );
      
      if (authError) {
        console.error(`[Auth] Authentication failed on attempt ${attempt + 1}:`, {
          message: authError.message,
          status: authError.status,
          code: authError.code,
          details: authError
        });
        
        // If it's not a timeout and it's the last attempt, throw immediately
        if (!authError.message?.includes('timeout') && attempt === MAX_RETRIES - 1) {
          throw authError;
        }
        
        // If it's not the last attempt, continue to retry
        if (attempt < MAX_RETRIES - 1) {
          console.log(`[Auth] Will retry authentication...`);
          continue;
        }
        
        // Last attempt failed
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
            (async () => {
              const result = await supabase
                .from('users')
                .select('system_role')
                .eq('id', authData.session.user.id)
                .single();
              return result;
            })(),
            10000 // 10 second timeout for user data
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
              (async () => {
                const result = await supabase
                  .from('users')
                  .update({ last_login: new Date().toISOString() })
                  .eq('id', authData.session.user.id);
                return result;
              })(),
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
  
  // Final fallback - try direct authentication without timeout wrapper
  console.log('[Auth] All timeout attempts failed. Trying direct authentication without timeout wrapper...');
  
  try {
    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    if (authError) {
      console.error('[Auth] Direct authentication also failed:', authError);
      throw authError;
    }
    
    console.log('[Auth] Direct authentication successful!');
    
    // Store JWT token
    if (authData.session?.access_token) {
      localStorage.setItem('jwt_token', authData.session.access_token);
      console.log('[Auth] JWT token stored');
    }
    
    // Try to get user data but don't fail if it times out
    if (authData.session?.user) {
      try {
        const { data: userData } = await supabase
          .from('users')
          .select('system_role')
          .eq('id', authData.session.user.id)
          .single();
        
        if (userData) {
          localStorage.setItem('system_role', userData.system_role);
        } else {
          localStorage.setItem('system_role', 'user');
        }
      } catch {
        localStorage.setItem('system_role', 'user');
      }
    }
    
    console.log('[Auth] Sign in completed via direct fallback');
    return;
    
  } catch (finalError) {
    console.error('[Auth] All authentication attempts failed:', finalError);
    localStorage.removeItem('jwt_token');
    localStorage.removeItem('system_role');
    throw new Error('Unable to sign in. Please check your credentials and try again.');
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