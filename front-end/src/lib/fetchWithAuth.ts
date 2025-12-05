import { supabase } from './supabase';

interface FetchOptions extends RequestInit {
  skipAuth?: boolean;
  timeout?: number;
}

const DEFAULT_TIMEOUT_MS = 30000;
const TOKEN_REFRESH_TIMEOUT_MS = 10000;
const MUTEX_TIMEOUT_MS = 10000;

let isRefreshing = false;
let refreshPromise: Promise<string | null> | null = null;
let refreshStartTime: number = 0;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, errorMessage: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(errorMessage));
    }, timeoutMs);

    promise
      .then((result) => {
        clearTimeout(timer);
        resolve(result);
      })
      .catch((error) => {
        clearTimeout(timer);
        reject(error);
      });
  });
}

function checkAndResetStaleMutex(): void {
  if (isRefreshing && refreshStartTime > 0) {
    const elapsed = Date.now() - refreshStartTime;
    if (elapsed > MUTEX_TIMEOUT_MS) {
      console.warn('[FetchWithAuth] Resetting stale token refresh mutex after', elapsed, 'ms');
      isRefreshing = false;
      refreshPromise = null;
      refreshStartTime = 0;
    }
  }
}

async function refreshToken(): Promise<string | null> {
  checkAndResetStaleMutex();
  
  if (!isRefreshing) {
    isRefreshing = true;
    refreshStartTime = Date.now();
    refreshPromise = doRefreshToken();
  }
  return refreshPromise;
}

async function doRefreshToken(): Promise<string | null> {
  try {
    console.log('[FetchWithAuth] Attempting to refresh token...');
    
    const sessionPromise = supabase.auth.getSession();
    const { data: { session }, error } = await withTimeout(
      sessionPromise,
      TOKEN_REFRESH_TIMEOUT_MS,
      'Token refresh timed out after ' + TOKEN_REFRESH_TIMEOUT_MS + 'ms'
    );
    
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
    refreshStartTime = 0;
  }
}

async function fetchWithTimeout(
  url: string, 
  options: RequestInit, 
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal
    });
    return response;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchWithAuth(url: string, options: FetchOptions = {}): Promise<Response> {
  const { skipAuth = false, timeout = DEFAULT_TIMEOUT_MS, ...fetchOptions } = options;
  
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
  
  let response: Response;
  try {
    response = await fetchWithTimeout(url, fetchOptions, timeout);
  } catch (error) {
    console.error('[FetchWithAuth] Request failed:', error);
    throw error;
  }
  
  if ((response.status === 401 || response.status === 403) && !skipAuth) {
    console.log('[FetchWithAuth] Got 401/403, attempting token refresh...');
    
    let newToken: string | null = null;
    try {
      newToken = await withTimeout(
        refreshToken(),
        TOKEN_REFRESH_TIMEOUT_MS + 2000,
        'Token refresh process timed out'
      );
    } catch (refreshError) {
      console.error('[FetchWithAuth] Token refresh timed out:', refreshError);
      isRefreshing = false;
      refreshPromise = null;
      refreshStartTime = 0;
    }
    
    if (newToken) {
      const headers = fetchOptions.headers as Record<string, string>;
      headers['Authorization'] = `Bearer ${newToken}`;
      
      console.log('[FetchWithAuth] Retrying request with refreshed token...');
      try {
        response = await fetchWithTimeout(url, fetchOptions, timeout);
        
        if (response.ok) {
          console.log('[FetchWithAuth] Request succeeded with refreshed token');
        }
      } catch (retryError) {
        console.error('[FetchWithAuth] Retry request failed:', retryError);
        throw retryError;
      }
    } else {
      console.error('[FetchWithAuth] Token refresh failed, redirecting to login...');
      localStorage.removeItem('jwt_token');
      localStorage.removeItem('system_role');
      localStorage.removeItem('current_organization_id');
      
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
      
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
  }
  
  return response;
}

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

export function resetTokenRefreshState(): void {
  isRefreshing = false;
  refreshPromise = null;
  refreshStartTime = 0;
  console.log('[FetchWithAuth] Token refresh state reset');
}
