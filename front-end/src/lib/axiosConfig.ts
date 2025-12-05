import axios from 'axios';
import { supabase } from './supabase';

const TOKEN_REFRESH_TIMEOUT_MS = 10000;
const MUTEX_TIMEOUT_MS = 10000;

const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }
});

let isRefreshing = false;
let refreshStartTime: number = 0;
let failedQueue: Array<{
  resolve: (token: string | null) => void;
  reject: (error: any) => void;
}> = [];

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
      console.warn('[Axios] Resetting stale token refresh mutex after', elapsed, 'ms');
      isRefreshing = false;
      refreshStartTime = 0;
      processQueue(new Error('Token refresh mutex timeout'), null);
    }
  }
}

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach(prom => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  
  failedQueue = [];
};

axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('jwt_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    
    const orgId = localStorage.getItem('current_organization_id');
    if (orgId) {
      config.headers['X-Organization-ID'] = orgId;
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    
    if ((error.response?.status === 401 || error.response?.status === 403) && !originalRequest._retry) {
      checkAndResetStaleMutex();
      
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
          
          setTimeout(() => {
            const index = failedQueue.findIndex(item => item.resolve === resolve);
            if (index !== -1) {
              failedQueue.splice(index, 1);
              reject(new Error('Token refresh queue timeout'));
            }
          }, TOKEN_REFRESH_TIMEOUT_MS + 5000);
        }).then(token => {
          originalRequest.headers['Authorization'] = `Bearer ${token}`;
          return axiosInstance(originalRequest);
        }).catch(err => {
          return Promise.reject(err);
        });
      }
      
      originalRequest._retry = true;
      isRefreshing = true;
      refreshStartTime = Date.now();
      
      console.log('[Axios] Token expired/invalid, attempting to refresh...');
      
      try {
        const sessionPromise = supabase.auth.getSession();
        const { data: { session }, error: refreshError } = await withTimeout(
          sessionPromise,
          TOKEN_REFRESH_TIMEOUT_MS,
          'Token refresh timed out after ' + TOKEN_REFRESH_TIMEOUT_MS + 'ms'
        );
        
        if (session?.access_token && !refreshError) {
          console.log('[Axios] Successfully refreshed token');
          localStorage.setItem('jwt_token', session.access_token);
          
          originalRequest.headers['Authorization'] = `Bearer ${session.access_token}`;
          
          processQueue(null, session.access_token);
          
          return axiosInstance(originalRequest);
        } else {
          console.error('[Axios] Token refresh failed:', refreshError);
          processQueue(refreshError, null);
          
          localStorage.removeItem('jwt_token');
          localStorage.removeItem('system_role');
          localStorage.removeItem('current_organization_id');
          
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
          
          if (!window.location.pathname.includes('/login')) {
            window.location.href = '/login';
          }
          
          return Promise.reject(error);
        }
      } catch (refreshError) {
        console.error('[Axios] Error during token refresh:', refreshError);
        processQueue(refreshError, null);
        
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('system_role');
        localStorage.removeItem('current_organization_id');
        
        window.dispatchEvent(new CustomEvent('auth:session-expired'));
        
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login';
        }
        
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
        refreshStartTime = 0;
      }
    }
    
    return Promise.reject(error);
  }
);

export function resetAxiosTokenRefreshState(): void {
  isRefreshing = false;
  refreshStartTime = 0;
  failedQueue = [];
  console.log('[Axios] Token refresh state reset');
}

export default axiosInstance;
