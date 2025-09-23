import { supabase } from './supabase';

// Decode JWT token to get expiry time
export function parseJWT(token: string): any {
  try {
    const base64Url = token.split('.')[1];
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map(function(c) {
          return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        })
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch (error) {
    console.error('[TokenRefresh] Failed to parse JWT:', error);
    return null;
  }
}

// Get token expiry time in milliseconds
export function getTokenExpiry(token: string): number | null {
  const payload = parseJWT(token);
  if (!payload || !payload.exp) {
    return null;
  }
  // JWT exp is in seconds, convert to milliseconds
  return payload.exp * 1000;
}

// Check if token is expired or about to expire
export function isTokenExpiringSoon(token: string, bufferMinutes: number = 5): boolean {
  const expiry = getTokenExpiry(token);
  if (!expiry) {
    return true; // If we can't determine expiry, assume it's expired
  }
  
  const now = Date.now();
  const bufferMs = bufferMinutes * 60 * 1000;
  
  // Token is expired or will expire within the buffer period
  return expiry <= (now + bufferMs);
}

// Refresh the authentication token
export async function refreshAuthToken(): Promise<string | null> {
  console.log('[TokenRefresh] Attempting to refresh authentication token...');
  
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error || !session) {
      console.error('[TokenRefresh] Failed to refresh session:', error);
      return null;
    }
    
    // Check if we got a new token
    if (session.access_token) {
      console.log('[TokenRefresh] Successfully refreshed token');
      
      // Store the new token
      localStorage.setItem('jwt_token', session.access_token);
      
      // Store additional user data if available
      if (session.user) {
        localStorage.setItem('user_id', session.user.id);
        localStorage.setItem('user_email', session.user.email || '');
        localStorage.setItem('user_fullname', session.user.user_metadata?.full_name || session.user.email?.split('@')[0] || '');
      }
      
      return session.access_token;
    }
    
    return null;
  } catch (error) {
    console.error('[TokenRefresh] Error refreshing token:', error);
    return null;
  }
}

// Set up automatic token refresh
export function setupTokenRefresh(): () => void {
  let refreshTimer: NodeJS.Timeout | null = null;
  
  const scheduleRefresh = () => {
    // Clear any existing timer
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    
    const token = localStorage.getItem('jwt_token');
    if (!token) {
      console.log('[TokenRefresh] No token found, skipping refresh setup');
      return;
    }
    
    const expiry = getTokenExpiry(token);
    if (!expiry) {
      console.log('[TokenRefresh] Could not determine token expiry');
      return;
    }
    
    const now = Date.now();
    const expiryDate = new Date(expiry);
    const timeUntilExpiry = expiry - now;
    
    // Refresh 5 minutes before expiry
    const refreshBuffer = 5 * 60 * 1000; // 5 minutes in milliseconds
    const timeUntilRefresh = timeUntilExpiry - refreshBuffer;
    
    if (timeUntilRefresh <= 0) {
      // Token is already expired or about to expire, refresh immediately
      console.log('[TokenRefresh] Token expired or expiring soon, refreshing immediately...');
      refreshAuthToken().then(newToken => {
        if (newToken) {
          // Successfully refreshed, schedule next refresh
          scheduleRefresh();
        } else {
          // Refresh failed, user needs to re-authenticate
          console.error('[TokenRefresh] Token refresh failed, user needs to re-authenticate');
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
        }
      });
    } else {
      // Schedule refresh before expiry
      console.log(`[TokenRefresh] Scheduling token refresh in ${Math.round(timeUntilRefresh / 1000 / 60)} minutes (token expires at ${expiryDate.toLocaleString()})`);
      
      refreshTimer = setTimeout(() => {
        console.log('[TokenRefresh] Token refresh timer triggered');
        refreshAuthToken().then(newToken => {
          if (newToken) {
            // Successfully refreshed, schedule next refresh
            scheduleRefresh();
            
            // Dispatch event to notify components of token refresh
            window.dispatchEvent(new CustomEvent('auth:token-refreshed', { 
              detail: { token: newToken } 
            }));
          } else {
            // Refresh failed, user needs to re-authenticate
            console.error('[TokenRefresh] Scheduled token refresh failed');
            window.dispatchEvent(new CustomEvent('auth:session-expired'));
          }
        });
      }, timeUntilRefresh);
    }
  };
  
  // Start the refresh schedule
  scheduleRefresh();
  
  // Listen for sign-in events to restart the refresh schedule
  const handleSignIn = () => {
    console.log('[TokenRefresh] Sign-in detected, restarting refresh schedule');
    scheduleRefresh();
  };
  
  window.addEventListener('auth:signin-success', handleSignIn);
  
  // Return cleanup function
  return () => {
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    window.removeEventListener('auth:signin-success', handleSignIn);
  };
}