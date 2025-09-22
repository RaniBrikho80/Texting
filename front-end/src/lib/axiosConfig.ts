import axios from 'axios';
import { supabase } from './supabase';

// Create axios instance with base configuration
const axiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '', // Use relative URLs to work with Vite proxy
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'application/json'
  }
});

// Track if we're currently refreshing the token to prevent multiple refresh attempts
let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string | null) => void;
  reject: (error: any) => void;
}> = [];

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

// Request interceptor to add the JWT token to all requests
axiosInstance.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('jwt_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    
    // Add organization ID if available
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

// Response interceptor to handle token refresh
axiosInstance.interceptors.response.use(
  (response) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    
    // If the error is 401 or 403 and we haven't already tried to refresh
    if ((error.response?.status === 401 || error.response?.status === 403) && !originalRequest._retry) {
      if (isRefreshing) {
        // If we're already refreshing, queue this request
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          originalRequest.headers['Authorization'] = `Bearer ${token}`;
          return axiosInstance(originalRequest);
        }).catch(err => {
          return Promise.reject(err);
        });
      }
      
      originalRequest._retry = true;
      isRefreshing = true;
      
      console.log('[Axios] Token expired/invalid, attempting to refresh...');
      
      try {
        // Try to get a fresh session from Supabase
        const { data: { session }, error: refreshError } = await supabase.auth.getSession();
        
        if (session?.access_token && !refreshError) {
          console.log('[Axios] Successfully refreshed token');
          localStorage.setItem('jwt_token', session.access_token);
          
          // Update the authorization header for the original request
          originalRequest.headers['Authorization'] = `Bearer ${session.access_token}`;
          
          // Process any queued requests
          processQueue(null, session.access_token);
          
          // Retry the original request with the new token
          return axiosInstance(originalRequest);
        } else {
          // Refresh failed
          console.error('[Axios] Token refresh failed:', refreshError);
          processQueue(refreshError, null);
          
          // Clear authentication and redirect to login
          localStorage.removeItem('jwt_token');
          localStorage.removeItem('system_role');
          localStorage.removeItem('current_organization_id');
          
          // Dispatch event to notify AuthProvider
          window.dispatchEvent(new CustomEvent('auth:session-expired'));
          
          // Only redirect if we're not already on the login page
          if (!window.location.pathname.includes('/login')) {
            window.location.href = '/login';
          }
          
          return Promise.reject(error);
        }
      } catch (refreshError) {
        console.error('[Axios] Error during token refresh:', refreshError);
        processQueue(refreshError, null);
        
        // Clear authentication
        localStorage.removeItem('jwt_token');
        localStorage.removeItem('system_role');
        localStorage.removeItem('current_organization_id');
        
        // Dispatch event to notify AuthProvider
        window.dispatchEvent(new CustomEvent('auth:session-expired'));
        
        // Redirect to login
        if (!window.location.pathname.includes('/login')) {
          window.location.href = '/login';
        }
        
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }
    
    return Promise.reject(error);
  }
);

export default axiosInstance;