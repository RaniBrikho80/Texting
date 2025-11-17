import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useOrganization } from '../lib/context';
import { Loader2 } from 'lucide-react';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { hasPortalAccess, getPortalAccessDeniedMessage } from '../lib/portalAccessControl';

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { organization, setOrganization, providerLoading } = useOrganization();
  const location = useLocation();
  const [subscriptionGateActive, setSubscriptionGateActive] = useState(false);

  // Check if SubscriptionGate is handling the user
  useEffect(() => {
    // Listen for subscription gate status
    const handleSubscriptionGateStatus = (event: CustomEvent) => {
      setSubscriptionGateActive(event.detail.active);
    };

    window.addEventListener('subscriptionGateStatus', handleSubscriptionGateStatus as EventListener);
    return () => window.removeEventListener('subscriptionGateStatus', handleSubscriptionGateStatus as EventListener);
  }, []);

  // Check if OrganizationProvider is still loading by looking at the context state
  const isOrganizationLoading = providerLoading;

  // Debug logging
  console.log('[ProtectedRoute] Current state:', {
    user: user?.email,
    organization: organization?.name,
    organizationState: organization === undefined ? 'undefined' : organization === null ? 'null' : 'loaded',
    pathname: location.pathname,
    loading,
    isOrganizationLoading: providerLoading,
    subscriptionGateActive,
    hasAuth: !!user,
    hasOrg: !!organization
  });

  if (loading || isOrganizationLoading) {
    console.log('[ProtectedRoute] Loading (auth or organization), showing video');
    return (
      <AnimatePresence mode="wait">
        <motion.div 
          key="loading-screen"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="min-h-screen flex items-center justify-center bg-black relative overflow-hidden"
        >
          <motion.video
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 w-full h-full object-contain sm:object-cover"
            src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/lojiq_loading_screen.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvbG9qaXFfbG9hZGluZ19zY3JlZW4ubXA0IiwiaWF0IjoxNzU3OTYwOTQ3LCJleHAiOjMzNjYyOTY5NDd9.oWUYYzLcX46ehCMyBbujC1b6dCB-7sSkOeCJYAZMSYg"
            autoPlay
            loop
            muted
            playsInline
          />
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1], delay: 0.3 }}
            className="relative z-10 text-white text-lg font-semibold"
          >
            {/* You can add a small loading text or logo here if desired */}
          </motion.div>
        </motion.div>
      </AnimatePresence>
    );
  }

  if (!user) {
    console.log('[ProtectedRoute] No user, redirecting to login');
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Portal access control - check if user is trying to access portal routes
  if (location.pathname.includes('/portal')) {
    const userHasPortalAccess = hasPortalAccess(user);
    
    if (!userHasPortalAccess) {
      console.log('[ProtectedRoute] Portal access denied - user lacks required role');
      
      // Store error message in session storage to show on dashboard
      sessionStorage.setItem('portal_access_error', getPortalAccessDeniedMessage());
      
      // Redirect to dashboard with error state
      return <Navigate to="/dashboard" state={{ 
        error: getPortalAccessDeniedMessage(),
        from: location 
      }} replace />;
    }
    
    console.log('[ProtectedRoute] Portal access granted for user with system_role:', (user as any).system_role);
  }

  // If user is authenticated but hasn't selected an organization
  // and isn't already on the select-org page or master-admin page
  // and SubscriptionGate is not handling the user
  if (!organization && 
      !subscriptionGateActive &&
      !location.pathname.includes('/select-org') && 
      !location.pathname.includes('/master-admin') &&
      !location.pathname.includes('/portal')) {
    console.log('[ProtectedRoute] REDIRECT DECISION - No organization, redirecting to select-org:', {
      hasOrganization: !!organization,
      subscriptionGateActive,
      currentPath: location.pathname,
      timestamp: new Date().toISOString()
    });
    console.log('[ProtectedRoute] No organization, redirecting to select-org');
    return <Navigate to="/select-org" replace />;
  }

  console.log('[ProtectedRoute] FINAL STATE - All checks passed, rendering children:', {
    hasUser: !!user,
    hasOrganization: !!organization,
    subscriptionGateActive,
    currentPath: location.pathname,
    timestamp: new Date().toISOString()
  });
  console.log('[ProtectedRoute] All checks passed, rendering children');
  return <>{children}</>;
}