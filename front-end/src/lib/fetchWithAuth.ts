import { supabase } from './supabase';

interface FetchOptions extends RequestInit {
  skipAuth?: boolean;
}

// Track if we're currently refreshing the token
let isRefreshing = false;
let refreshPromise: Promise<string | null> | null = null;

async function refreshToken(): Promise<string | null> {
  if (!isRefreshing) {
    isRefreshing = true;
    refreshPromise = doRefreshToken();
  }
  return refreshPromise;
}

async function doRefreshToken(): Promise<string | null> {
  try {
    console.log('[FetchWithAuth] Attempting to refresh token...');
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (session?.access_token && !error) {
      console.log('[FetchWithAuth] Successfully refreshed token');
      localStorage.setItem('jwt_token', session.access_token);
      return session.access_token;
    }
    
    console.error('[FetchWithAuth] Token refresh failed:', error);
    return null;
  } catch (error) {
    console.error('[FetchWithAuth] Error during token refresh:', error);
    return null;
  } finally {
    isRefreshing = false;
    refreshPromise = null;
  }
}

/**
 * Enhanced fetch wrapper with automatic token refresh on 401/403
 */
export async function fetchWithAuth(url: string, options: FetchOptions = {}): Promise<Response> {
  const { skipAuth = false, ...fetchOptions } = options;
  
  // Add auth headers if not skipping auth
  if (!skipAuth) {
    const token = localStorage.getItem('jwt_token');
    const orgId = localStorage.getItem('current_organization_id');
    
    if (!fetchOptions.headers) {
      fetchOptions.headers = {};
    }
    
    const headers = fetchOptions.headers as Record<string, string>;
    
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    if (orgId) {
      headers['X-Organization-ID'] = orgId;
    }
  }
  
  // Make the initial request
  let response = await fetch(url, fetchOptions);
  
  // If we get a 401 or 403, try to refresh the token and retry once
  if ((response.status === 401 || response.status === 403) && !skipAuth) {
    console.log('[FetchWithAuth] Got 401/403, attempting token refresh...');
    
    const newToken = await refreshToken();
    
    if (newToken) {
      // Update the authorization header with the new token
      const headers = fetchOptions.headers as Record<string, string>;
      headers['Authorization'] = `Bearer ${newToken}`;
      
      // Retry the request
      console.log('[FetchWithAuth] Retrying request with refreshed token...');
      response = await fetch(url, fetchOptions);
      
      if (response.ok) {
        console.log('[FetchWithAuth] Request succeeded with refreshed token');
      }
    } else {
      // Token refresh failed, clear auth and redirect to login
      console.error('[FetchWithAuth] Token refresh failed, redirecting to login...');
      localStorage.removeItem('jwt_token');
      localStorage.removeItem('system_role');
      localStorage.removeItem('current_organization_id');
      
      // Dispatch event to notify AuthProvider
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
      
      // Only redirect if we're not already on the login page
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
  }
  
  return response;
}

/**
 * Convenience method for JSON requests with automatic token refresh
 */
export async function fetchJsonWithAuth<T = any>(
  url: string, 
  options: FetchOptions = {}
): Promise<T> {
  const defaultHeaders = {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    ...(options.headers || {})
  };
  
  const response = await fetchWithAuth(url, {
    ...options,
    headers: defaultHeaders
  });
  
  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ 
      error: `HTTP ${response.status}: ${response.statusText}` 
    }));
    throw new Error(errorData.error || errorData.message || `Request failed: ${response.status}`);
  }
  
  return response.json();
}