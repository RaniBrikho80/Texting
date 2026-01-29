import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Loader2, Sparkles, ArrowRight, AlertCircle } from 'lucide-react';
import { SubscriptionOnboarding } from './SubscriptionOnboarding';
import { OrganizationApprovalPending } from './OrganizationApprovalPending';
import { OrganizationApprovalRejected } from './OrganizationApprovalRejected';
import { useAuth } from '../../lib/auth';
import { SubscriptionStatus } from '../../types/subscription';

interface SubscriptionGateProps {
  children: React.ReactNode;
  onSubscriptionComplete: () => void;
}

export function SubscriptionGate({ children, onSubscriptionComplete }: SubscriptionGateProps) {
  const { user } = useAuth();
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRenewalFlow, setIsRenewalFlow] = useState(false);
  const [initialOnboardingStep, setInitialOnboardingStep] = useState(1); // New state for initial step

  useEffect(() => {
    checkSubscriptionStatus();
  }, [user]);

  // Notify ProtectedRoute when subscription gate is active
  useEffect(() => {
    const isActive = subscriptionStatus?.requiresSubscription || false;
    
    console.log('[SubscriptionGate] STATUS BROADCAST - Dispatching subscription gate status:', {
      isActive,
      subscriptionStatus: subscriptionStatus?.status,
      requiresSubscription: subscriptionStatus?.requiresSubscription,
      timestamp: new Date().toISOString()
    });
    
    // Dispatch custom event to notify ProtectedRoute
    window.dispatchEvent(new CustomEvent('subscriptionGateStatus', {
      detail: { active: isActive }
    }));

    console.log('[SubscriptionGate] EVENT DISPATCHED - Gate status changed:', { 
      active: isActive,
      timestamp: new Date().toISOString()
    });
  }, [subscriptionStatus?.requiresSubscription]);
  const checkUserSubscriptionStatus = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/status`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        // Handle 500 errors gracefully - might be due to missing Twilio config in development
        if (response.status === 500) {
          console.error('[SubscriptionGate] Server error checking subscription status, assuming active for development');
          // Check if this is a development organization
          const orgId = localStorage.getItem('current_organization_id');
          const orgName = localStorage.getItem('current_organization_name');
          
          // For development organizations, allow access with a warning
          if (orgName?.includes('Development') || orgName?.includes('lojiq')) {
            setSubscriptionStatus({
              requiresSubscription: false,
              status: 'development_bypass',
              reason: null,
              userProfile: {
                system_role: 'user',
                organizations: [],
                hasActiveSubscription: true,
                bypassedDueToRole: false
              },
              organization_id: orgId || undefined,
              organization_name: orgName || undefined
            });
            setLoading(false);
            return;
          }
        }
        
        // Check if this is a server/network error (502, 503, 504)
        if (response.status >= 502 && response.status <= 504) {
          throw new Error('SERVER_DOWN');
        }
        
        throw new Error(`Failed to check user subscription status: ${response.status}`);
      }

      const { data } = await response.json();
      
      console.log('[SubscriptionGate] USER STATUS CHECK - Complete:', {
        userStatus: data.status,
        userEmail: user?.email,
        hasOrganizations: data.userProfile?.organizations?.length > 0,
        organizationId: data.organization_id,
        organizationName: data.organization_name,
        isMasterAdmin: data.is_master_admin,
        bypassSubscription: data.bypass_subscription,
        timestamp: new Date().toISOString()
      });
      
      switch (data.status) {
        case 'master_admin_access':
          console.log('[SubscriptionGate] FLOW DECISION - Master admin detected, bypassing subscription requirements');
          console.log('[SubscriptionGate] MASTER ADMIN BYPASS - Setting subscription status:', {
            requiresSubscription: false,
            bypassedDueToRole: true,
            userEmail: user?.email,
            timestamp: new Date().toISOString()
          });
          setSubscriptionStatus({
            requiresSubscription: false, // Master admin does not require subscription
            status: 'master_admin_access',
            reason: null, // No specific reason for paywall
            userProfile: {
              ...(data.userProfile || {}), // Keep existing userProfile data
              system_role: 'master_admin', // Ensure role is set
              organizations: data.userProfile?.organizations || [],
              hasActiveSubscription: true, // Treat as having active access
              bypassedDueToRole: true // Explicitly mark as bypassed
            },
            organization_id: data.organization_id, // Include organization info if available
            organization_name: data.organization_name
          });
          setInitialOnboardingStep(1); // Reset to default for master admin bypass
          setIsRenewalFlow(false); // Not a renewal flow
          console.log('[SubscriptionGate] MASTER ADMIN BYPASS - Complete, should bypass subscription gate');
          break;
        
        // Also handle the explicit bypass flag from backend
        default:
          // Check if backend explicitly says to bypass subscription
          if (data.bypass_subscription === true || data.is_master_admin === true) {
            console.log('[SubscriptionGate] FLOW DECISION - Explicit bypass detected from backend:', {
              bypass_subscription: data.bypass_subscription,
              is_master_admin: data.is_master_admin,
              status: data.status
            });
            setSubscriptionStatus({
              requiresSubscription: false,
              status: data.status || 'master_admin_access',
              reason: null,
              userProfile: {
                ...(data.userProfile || {}),
                system_role: 'master_admin',
                organizations: data.userProfile?.organizations || [],
                hasActiveSubscription: true,
                bypassedDueToRole: true
              },
              organization_id: data.organization_id,
              organization_name: data.organization_name
            });
            setInitialOnboardingStep(1); // Reset to default for explicit bypass
            setIsRenewalFlow(false);
            return; // Exit early to prevent fallthrough
          }
          
        case 'promo_signup_pending_payment':
          // Promo signup user - skip directly to payment step (step 3) with promo code pre-filled
          console.log('[SubscriptionGate] FLOW DECISION - Setting promo_signup_pending_payment flow', {
            promoCode: data.promo_code,
            desiredPlan: data.desired_plan,
            serviceType: data.service_type,
            planTier: data.plan_tier
          });
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'promo_signup_pending_payment',
            reason: 'promo_signup',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: false,
              bypassedDueToRole: false
            },
            promo_code: data.promo_code,
            desired_plan: data.desired_plan,
            service_type: data.service_type,
            plan_tier: data.plan_tier,
            promo_source: data.promo_source
          });
          setInitialOnboardingStep(3); // Skip to payment step (step 3)
          setIsRenewalFlow(false);
          break;
          
        case 'new_user':
          // Show new subscription flow
          console.log('[SubscriptionGate] FLOW DECISION - Setting new_user flow');
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'new_user',
            reason: 'no_organization',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: false,
              bypassedDueToRole: false
            }
          });
          setInitialOnboardingStep(1); // Start from step 1 for new users
          setIsRenewalFlow(false);
          break;
          
        case 'active_subscriber':
          // User has active subscriptions - allow access
          console.log('[SubscriptionGate] FLOW DECISION - User has active subscription, allowing access');
          setSubscriptionStatus({
            requiresSubscription: false,
            status: 'active_subscriber',
            reason: null,
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: true,
              bypassedDueToRole: false
            }
          });
          setInitialOnboardingStep(1); // Active subscribers go to dashboard, so step 1 is fine
          break;
          
        case 'needs_renewal':
          // Show renewal flow for existing org admin
          console.log('[SubscriptionGate] FLOW DECISION - Setting renewal flow');
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'needs_renewal',
            reason: 'no_subscription',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: false,
              bypassedDueToRole: false
            },
            organization_id: data.organization_id,
            organization_name: data.organization_name
          });
          setInitialOnboardingStep(1); // Renewal flow starts from step 1
          setIsRenewalFlow(true);
          break;

        case 'incomplete_organization_setup':
          // User has paid, organization exists but setup is incomplete
          console.log('[SubscriptionGate] FLOW DECISION - Setting incomplete_organization_setup flow');
          
          // Extract subscription ID from active_subscriptions array
          const subscriptionId = data.active_subscriptions && data.active_subscriptions.length > 0 
            ? data.active_subscriptions[0].subscription_id 
            : null;
          
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'incomplete_organization_setup',
            reason: 'incomplete_organization_setup',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: true, // User has paid, so consider them active
              bypassedDueToRole: false
            },
            organization_id: data.organization_id,
            organization_name: data.organization_name,
            subscriptionId: subscriptionId // Pass subscription ID directly in the status
          });
          
          setInitialOnboardingStep(4); // Advance to step 4 for organization setup
          setIsRenewalFlow(false);
          break;

        case 'paid_needs_organization':
          // User has paid but needs to create an organization
          console.log('[SubscriptionGate] FLOW DECISION - Setting paid_needs_organization flow');
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'paid_needs_organization',
            reason: 'paid_needs_organization',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: true, // User has paid
              bypassedDueToRole: false
            },
            organization_id: data.organization_id,
            organization_name: data.organization_name
          });
          setInitialOnboardingStep(4); // Advance to step 4 for organization creation
          setIsRenewalFlow(true);
          break;

        case 'requires_org_approval':
          // Organization is pending approval
          console.log('[SubscriptionGate] FLOW DECISION - Setting requires_org_approval flow');
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'requires_org_approval',
            reason: 'requires_org_approval',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: true,
              bypassedDueToRole: false
            },
            organization_id: data.organization_id,
            organization_name: data.organization_name,
            approval_status: data.approval_status,
            submitted_at: data.submitted_at
          });
          setInitialOnboardingStep(1); // Not used for approval screens
          setIsRenewalFlow(false);
          break;

        case 'org_approval_rejected':
          // Organization approval was rejected
          console.log('[SubscriptionGate] FLOW DECISION - Setting org_approval_rejected flow');
          setSubscriptionStatus({
            requiresSubscription: true,
            status: 'org_approval_rejected',
            reason: 'org_approval_rejected',
            userProfile: data.userProfile || {
              system_role: 'user',
              organizations: [],
              hasActiveSubscription: true,
              bypassedDueToRole: false
            },
            organization_id: data.organization_id,
            organization_name: data.organization_name,
            approval_status: data.approval_status,
            rejection_reason: data.rejection_reason
          });
          setInitialOnboardingStep(1); // Not used for approval screens
          setIsRenewalFlow(false);
          break;
      }
    } catch (error) {
      console.error('Error checking user subscription status:', error);
      
      // Check if this is a network/server error
      const errorMessage = error instanceof Error ? error.message : String(error);
      const isNetworkError = errorMessage === 'SERVER_DOWN' || 
                            errorMessage.includes('Failed to fetch') || 
                            errorMessage.includes('NetworkError') ||
                            errorMessage.includes('ECONNREFUSED') ||
                            errorMessage.includes('ERR_CONNECTION_REFUSED');
      
      // For development organizations, allow access even if there's an error
      const orgName = localStorage.getItem('current_organization_name');
      if (orgName?.includes('Development') || orgName?.includes('lojiq')) {
        console.log('[SubscriptionGate] ERROR FALLBACK - Development organization detected, allowing access');
        setSubscriptionStatus({
          requiresSubscription: false,
          status: 'development_bypass',
          reason: null,
          userProfile: {
            system_role: 'user',
            organizations: [],
            hasActiveSubscription: true,
            bypassedDueToRole: false
          },
          organization_id: localStorage.getItem('current_organization_id') || undefined,
          organization_name: orgName || undefined
        });
        setError(null);
      } else {
        console.log('[SubscriptionGate] ERROR FALLBACK - Setting subscription required due to error');
        
        // Set user-friendly error message for network issues
        if (isNetworkError) {
          setError('The server is experiencing network issues, and they will be resolved shortly. Please try again shortly.');
        } else {
          setError(errorMessage);
        }
        
        // Set a fallback that shows subscription gate
        setSubscriptionStatus({
          requiresSubscription: true,
          status: 'new_user',
          reason: 'no_organization',
          userProfile: {
            system_role: 'user',
            organizations: [],
            hasActiveSubscription: false,
            bypassedDueToRole: false
          }
        });
      }
    } finally {
      setLoading(false);
    }
  };

  // Keep the original function name for compatibility
  const checkSubscriptionStatus = checkUserSubscriptionStatus;

  // Handle approval states directly, before checking requiresSubscription
  if (subscriptionStatus) {
    // Handle approval pending state
    if (subscriptionStatus.status === 'requires_org_approval') {
      console.log('[SubscriptionGate] APPROVAL PENDING - Rendering approval pending screen:', {
        organizationName: subscriptionStatus.organization_name,
        organizationId: subscriptionStatus.organization_id,
        submittedAt: subscriptionStatus.submitted_at,
        timestamp: new Date().toISOString()
      });
      
      return (
        <OrganizationApprovalPending
          data={{
            organization_name: subscriptionStatus.organization_name || 'Your Organization',
            submitted_at: subscriptionStatus.submitted_at || new Date().toISOString(),
            organization_id: subscriptionStatus.organization_id || ''
          }}
        />
      );
    }

    // Handle approval rejected state
    if (subscriptionStatus.status === 'org_approval_rejected') {
      console.log('[SubscriptionGate] APPROVAL REJECTED - Rendering approval rejected screen:', {
        organizationName: subscriptionStatus.organization_name,
        rejectionReason: subscriptionStatus.rejection_reason,
        timestamp: new Date().toISOString()
      });
      
      return (
        <OrganizationApprovalRejected
          data={{
            organization_name: subscriptionStatus.organization_name || 'Your Organization',
            rejection_reason: subscriptionStatus.rejection_reason || 'Please contact support for details',
            organization_id: subscriptionStatus.organization_id || ''
          }}
        />
      );
    }
  }

  // Error state
  if (error) {
    const isAuthError = error.toLowerCase().includes('invalid or expired token') || 
                       error.toLowerCase().includes('authentication') ||
                       error.toLowerCase().includes('401') ||
                       error.toLowerCase().includes('bad_jwt');
    
    const handleReLogin = () => {
      // Clear all auth data
      localStorage.removeItem('jwt_token');
      localStorage.removeItem('system_role');
      localStorage.removeItem('current_organization_id');
      localStorage.removeItem('current_organization_name');
      
      // Dispatch event to notify AuthProvider
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
      
      // Redirect to login
      window.location.href = '/login';
    };
    
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 via-orange-50/30 to-red-50/20 
                    flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white rounded-2xl border border-red-200 p-8 max-w-md w-full text-center shadow-xl"
        >
          <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-10 h-10 text-red-600" />
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-3">
            {isAuthError ? 'Session Expired' : 'Connection Issue'}
          </h3>
          <p className="text-gray-600 mb-6">
            {isAuthError 
              ? 'Your session has expired. Please log in again to continue.'
              : error}
          </p>
          {isAuthError ? (
            <button
              onClick={handleReLogin}
              className="w-full px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 
                       text-white rounded-xl hover:from-blue-700 hover:to-blue-800 
                       transition-all duration-200 font-semibold"
            >
              Log In Again
            </button>
          ) : (
            <button
              onClick={checkUserSubscriptionStatus}
              className="w-full px-6 py-3 bg-gradient-to-r from-red-600 to-red-700 
                       text-white rounded-xl hover:from-red-700 hover:to-red-800 
                       transition-all duration-200 font-semibold"
            >
              Try Again
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  // Show subscription onboarding if required
  if (subscriptionStatus?.requiresSubscription && 
      subscriptionStatus.status !== 'requires_org_approval' && 
      subscriptionStatus.status !== 'org_approval_rejected') {
    console.log('[SubscriptionGate] ONBOARDING FLOW - Rendering subscription onboarding:', {
      status: subscriptionStatus.status,
      isRenewalFlow,
      initialStep: initialOnboardingStep,
      timestamp: new Date().toISOString()
    });
    
    return (
      <SubscriptionOnboarding 
        onComplete={onSubscriptionComplete}
        userProfile={subscriptionStatus.userProfile}
        isRenewalFlow={isRenewalFlow}
        organizationId={subscriptionStatus.organization_id}
        organizationName={subscriptionStatus.organization_name}
        subscriptionId={subscriptionStatus.subscriptionId} // Pass the subscription ID
        initialStep={initialOnboardingStep} // Pass the determined initial step
        promoCode={subscriptionStatus.promo_code} // Pass promo code for promo signups
        preSelectedService={subscriptionStatus.service_type} // Pass pre-selected service type
        preSelectedPlanTier={subscriptionStatus.plan_tier} // Pass pre-selected plan tier
      />
    );
  }

  // User has access - show children (organization selector or dashboard)
  console.log('[SubscriptionGate] ACCESS GRANTED - Rendering children:', {
    status: subscriptionStatus?.status,
    hasUser: !!user,
    timestamp: new Date().toISOString()
  });
  return <>{children}</>;
}