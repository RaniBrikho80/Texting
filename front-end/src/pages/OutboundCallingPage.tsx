import { useState, useEffect, useMemo, useCallback } from "react";
import { Plus, AlertCircle } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { DashboardLayout } from "../components/DashboardLayout";
import { CampaignDashboard } from "../components/CampaignDashboard";
import { ManualDialModal } from "../components/ManualDialModal";
import { CreateCampaignModal } from "../components/CreateCampaignModal";
import ActiveCallsDisplay from "../components/ActiveCallsDisplay";
import { ActiveCallsDetailedViewModal } from "../components/ActiveCallsDetailedViewModal";
import { OutboundUpsellModal } from "../components/OutboundUpsellModal";
import { useOrganization } from "../lib/context";
import { useTheme } from "../contexts/ThemeContext";
import { preloadVoiceVideos } from "../utils/videoPreloader";
import { planDetectionAPI } from "../services/planDetectionApi";

export function OutboundCallingPage() {
  const { theme } = useTheme();
  
  // State for outbound functionality
  const [isManualDialOpen, setIsManualDialOpen] = useState(false);
  const [fullActiveCallsList, setFullActiveCallsList] = useState<any[]>([]);
  const [showDetailedActiveCalls, setShowDetailedActiveCalls] = useState(false);
  const [showCreateCampaignModal, setShowCreateCampaignModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [campaignsSuspended, setCampaignsSuspended] = useState(false);
  const [loadingSuspensionStatus, setLoadingSuspensionStatus] = useState(true);
  const [showRequirementsModal, setShowRequirementsModal] = useState(false);
  const [hasOngoingCampaign, setHasOngoingCampaign] = useState(true); // Default to true to hide button until we know
  const [campaignStatusLoaded, setCampaignStatusLoaded] = useState(false); // Track when we've received campaign status
  const [showUpsellModal, setShowUpsellModal] = useState(false);
  const [hasOutboundAccess, setHasOutboundAccess] = useState<boolean | null>(null);
  
  // Balance Requirements Check
  const [requirementsCheck, setRequirementsCheck] = useState<{
    loading: boolean;
    meetsAllRequirements: boolean;
    hasPaymentMethod: boolean;
    hasMinimumBalance: boolean;
    currentBalance: number;
    minimumBalance: number;
    message: string;
  }>({
    loading: true,
    meetsAllRequirements: false,
    hasPaymentMethod: false,
    hasMinimumBalance: false,
    currentBalance: 0,
    minimumBalance: 20,
    message: ''
  });

  const { organization } = useOrganization();
  const navigate = useNavigate();

  // Check balance requirements
  useEffect(() => {
    const checkRequirements = async () => {
      if (!organization?.id) {
        setRequirementsCheck(prev => ({ ...prev, loading: false, meetsAllRequirements: true }));
        return;
      }
      
      setRequirementsCheck(prev => ({ ...prev, loading: true }));
      
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/payments/balance-requirements`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organization.id
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          let message = '';
          
          if (!data.hasPaymentMethod && !data.hasMinimumBalance) {
            message = 'Payment method and $20 minimum balance required';
          } else if (!data.hasPaymentMethod) {
            message = 'Payment method required';
          } else if (!data.hasMinimumBalance) {
            const shortfall = data.balanceShortfall || (data.minimumBalance - data.currentBalance);
            message = `Insufficient balance (need $${shortfall.toFixed(2)} more)`;
          }
          
          setRequirementsCheck({
            loading: false,
            meetsAllRequirements: data.meetsAllRequirements,
            hasPaymentMethod: data.hasPaymentMethod,
            hasMinimumBalance: data.hasMinimumBalance,
            currentBalance: data.currentBalance,
            minimumBalance: data.minimumBalance,
            message
          });
        } else {
          console.error('Balance requirements check failed:', response.status);
          // On error, assume requirements aren't met
          setRequirementsCheck(prev => ({ ...prev, loading: false, meetsAllRequirements: false }));
        }
      } catch (error) {
        console.error('Error checking balance requirements:', error);
        // On error, assume requirements aren't met
        setRequirementsCheck(prev => ({ ...prev, loading: false, meetsAllRequirements: false }));
      }
    };
    
    checkRequirements();
  }, [organization?.id]);

  // Check if user has outbound campaign access
  useEffect(() => {
    const checkOutboundAccess = async () => {
      if (!organization?.id) {
        setHasOutboundAccess(false);
        return;
      }

      try {
        const planOverview = await planDetectionAPI.getPlanOverview(organization.id);
        if (planOverview.success && planOverview.data) {
          const { ui_configuration, active_services } = planOverview.data;
          const hasEnterprise = ui_configuration.enterprise_features_enabled;
          const hasOutboundService = active_services.some(
            (s) => s.service_type === 'outbound' && s.status === 'active'
          );
          setHasOutboundAccess(hasEnterprise || hasOutboundService);
        } else {
          setHasOutboundAccess(false);
        }
      } catch (error) {
        console.error('Error checking outbound access:', error);
        setHasOutboundAccess(false);
      }
    };

    checkOutboundAccess();
  }, [organization?.id]);

  // Check campaign suspension status
  useEffect(() => {
    const checkSuspensionStatus = async () => {
      if (!organization?.id) return;
      
      setLoadingSuspensionStatus(true);
      try {
        const token = localStorage.getItem("jwt_token");
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/billing/suspension-status`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              "X-Organization-ID": organization.id,
            },
          }
        );

        if (response.ok) {
          const data = await response.json();
          setCampaignsSuspended(data.campaignsSuspended || false);
        }
      } catch (error) {
        console.error("Error checking suspension status:", error);
      } finally {
        setLoadingSuspensionStatus(false);
      }
    };

    checkSuspensionStatus();
  }, [organization?.id]);

  useEffect(() => {
    preloadVoiceVideos();
  }, []);

  // Callback to receive campaign status from CampaignDashboard (single source of truth)
  const handleCampaignStatusChange = useCallback((hasOngoing: boolean) => {
    setHasOngoingCampaign(hasOngoing);
    setCampaignStatusLoaded(true); // Mark that we've received the campaign status
  }, []);

  // Animation variants
  const pageVariants = {
    initial: {
      opacity: 0,
      x: 20,
      scale: 0.98,
    },
    animate: {
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1,
      },
    },
    exit: {
      opacity: 0,
      x: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };

  // Handle manual dial
  const handleManualDial = useCallback(async (data: any) => {
    const token = localStorage.getItem("jwt_token");

    if (!token) {
      console.error("No authentication token found");
      setError("Authentication required. Please log in again.");
      return;
    }

    if (!organization?.id) {
      console.error("No organization ID found");
      setError("Please select an organization to continue.");
      return;
    }

    try {
      // Build the payload with transfer settings if provided
      const payload: any = {
        phoneNumber: data.phoneNumber.replace(/\D/g, ""),
        leadData: {
          ...data.leadData,
          source: "Manual Entry",
        },
        manualDial: true,
      };

      // Include transfer settings if provided
      if (data.transfer_mode) {
        payload.transfer_mode = data.transfer_mode;
        if (data.transfer_number) {
          payload.transfer_number = data.transfer_number.replace(/\D/g, "");
        }
      }

      console.log("Manual dial payload with transfer settings:", payload);

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/make-call`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
            "X-Organization-ID": organization.id,
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to initiate call");
      }

      const responseData = await response.json();
      console.log("Manual call initiated:", responseData);
      setIsManualDialOpen(false);
    } catch (error) {
      console.error("Error initiating call:", error);
      setError(
        error instanceof Error ? error.message : "Failed to initiate call",
      );
      throw error; // Re-throw the error so the modal can catch it
    }
  }, [organization?.id]);

  // Handle view all active calls
  const handleViewAllActiveCalls = useCallback((activeCalls: any[]) => {
    setFullActiveCallsList(activeCalls);
    setShowDetailedActiveCalls(true);
  }, []);

  // Handle create campaign button click
  const handleCreateCampaignClick = useCallback(() => {
    // First check if user has outbound access (enterprise or outbound subscription)
    // Block if still loading (null) or explicitly no access (false)
    if (hasOutboundAccess !== true) {
      // If still loading, don't show upsell yet - just block
      if (hasOutboundAccess === null) {
        return;
      }
      setShowUpsellModal(true);
      return;
    }
    
    // Then check balance requirements
    if (!requirementsCheck.loading && !requirementsCheck.meetsAllRequirements) {
      setShowRequirementsModal(true);
    } else {
      setShowCreateCampaignModal(true);
    }
  }, [hasOutboundAccess, requirementsCheck.loading, requirementsCheck.meetsAllRequirements]);

  // Memoize particles to prevent re-randomization on every render
  const particles = useMemo(() => 
    Array.from({ length: 30 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      top: Math.random() * 100,
      duration: 6 + Math.random() * 4,
      delay: Math.random() * 8,
    }))
  , []);

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="min-h-screen relative overflow-hidden"
      style={{
        background: theme === 'dark'
          ? `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
             linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)`
          : `radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.08) 0%, transparent 50%),
             linear-gradient(135deg, #F5F0EA 0%, #EAE1D8 25%, #E5DBD1 50%, #EAE1D8 75%, #F5F0EA 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.06) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.06) 0%, transparent 50%)`,
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {particles.map((particle) => (
          <motion.div
            key={particle.id}
            className={`absolute w-1 h-1 rounded-full ${theme === 'dark' ? 'bg-white/10' : 'bg-indigo-500/15'}`}
            style={{
              left: `${particle.left}%`,
              top: `${particle.top}%`,
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.1, 0.6, 0.1],
              scale: [1, 2, 1],
            }}
            transition={{
              duration: particle.duration,
              repeat: Infinity,
              delay: particle.delay,
              ease: "easeInOut",
            }}
          />
        ))}
      </div>

      <DashboardLayout>
        <div className="px-4 sm:px-6 lg:px-8 relative z-10 pt-6">
          <div className="space-y-6">
            {/* Modern Header Section */}
            <motion.div
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="flex items-center justify-between mb-8"
            >
              <div className="flex items-center gap-4">
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{
                    delay: 0.2,
                    duration: 0.5,
                    type: "spring",
                    stiffness: 200,
                    damping: 15,
                  }}
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center 
                           shadow-lg hover:shadow-xl transition-all duration-300
                           ${theme === 'dark' ? 'bg-slate-700/50' : 'bg-slate-200/70'}`}
                >
                  <img
                    src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/megaphone%20(2).png"
                    alt="Lightning Bolt Icon"
                    className="w-8 h-8"
                  />
                </motion.div>

                <div>
                  <motion.h1
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-3xl font-bold leading-tight text-theme-primary"
                  >
                    Outbound Campaigns
                  </motion.h1>
                  <motion.p
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4, duration: 0.4 }}
                    className="mt-1 text-theme-secondary"
                  >
                    AI-powered campaign management & dialing
                  </motion.p>
                </div>
              </div>

              {/* New Campaign Button - Only show after status loaded and no ongoing campaign */}
              {campaignStatusLoaded && !hasOngoingCampaign && (
                <motion.button
                  onClick={handleCreateCampaignClick}
                  className="inline-flex items-center gap-3 px-6 py-3.5
                           bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-700 hover:to-blue-700
                           text-white font-semibold rounded-2xl
                           shadow-lg hover:shadow-xl
                           transition-all duration-200
                           focus:outline-none focus:ring-2 focus:ring-emerald-500/50
                           border border-white/10 cursor-pointer"
                  title="Create a new campaign"
                >
                  <Plus className="w-5 h-5" />
                  New Campaign
                </motion.button>
              )}
            </motion.div>

            {/* Suspended Campaigns Banner */}
            {!loadingSuspensionStatus && campaignsSuspended && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="bg-gradient-to-r from-red-900/40 to-orange-900/40 border-2 border-red-500/50 rounded-2xl p-6 shadow-xl"
              >
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className="p-3 bg-red-500/20 rounded-xl">
                      <svg
                        className="w-8 h-8 text-red-400"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                        />
                      </svg>
                    </div>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-xl font-bold text-red-300 mb-2">
                      ⚠️ Campaigns Suspended - Payment Required
                    </h3>
                    <p className="text-red-100 mb-4">
                      All outbound campaigns have been automatically suspended due to payment issues. 
                      To resume calling, please update your payment method or resolve any outstanding balance.
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <a
                        href="/billing"
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl"
                      >
                        <svg
                          className="w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z"
                          />
                        </svg>
                        Go to Billing
                      </a>
                      <button
                        onClick={() => window.location.reload()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-medium rounded-xl transition-all duration-200 border border-white/20"
                      >
                        <svg
                          className="w-5 h-5"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                          />
                        </svg>
                        Refresh Status
                      </button>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Active Calls Section */}
            <div>
              <ActiveCallsDisplay
                onViewAllActiveCalls={handleViewAllActiveCalls}
                organizationId={organization?.id}
              />
            </div>

            {/* Campaign Dashboard */}
            <div className="mt-3 md:mt-4">
              <CampaignDashboard onCampaignStatusChange={handleCampaignStatusChange} />
            </div>

            {/* Manual Dial Section - Hidden */}
            {/* <div
              className="bg-gradient-to-br from-slate-800/50 via-blue-900/20 to-indigo-900/30 
                          rounded-2xl border border-white/10 flex items-center gap-8 p-4 md:p-5 
                          shadow-md hover:shadow-lg
                          transition-shadow duration-200 backdrop-blur-xl"
            >
              <div className="flex-shrink-0">
                <div
                  className="relative w-48 pb-[60%] rounded-2xl overflow-hidden
                             shadow-md border border-white/10"
                >
                  <video
                    src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/loginpage.mp4"
                    autoPlay
                    loop
                    muted
                    playsInline
                    preload="auto"
                    className="absolute inset-0 w-full h-full object-cover [image-rendering:auto]"
                  />
                </div>
              </div>

              <div className="flex-1 flex flex-col justify-center">
                <div className="mb-6">
                  <h3 className="text-2xl md:text-3xl font-bold text-white mb-3">
                    Quick Call
                  </h3>
                  <p className="text-base md:text-lg text-slate-300 leading-relaxed">
                    Initiate an immediate call to any lead with our advanced
                    AI-powered dialing system
                  </p>
                </div>

                <motion.button
                  onClick={() => setIsManualDialOpen(true)}
                  className="inline-flex items-center justify-center gap-3 px-5 md:px-8 py-3 md:py-4
                           bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700
                           text-white font-semibold rounded-2xl text-base md:text-lg
                           shadow-md hover:shadow-lg
                           transition-all duration-200
                           focus:outline-none focus:ring-2 focus:ring-blue-500/50
                           max-w-xs border border-white/10 h-10 md:h-11 cursor-pointer"
                  title="Start a manual call to any lead"
                >
                  <Phone className="w-5 h-5" />
                  Manual Dial
                </motion.button>
              </div>
            </div> */}
          </div>
        </div>

        <ManualDialModal
          isOpen={isManualDialOpen}
          onClose={() => setIsManualDialOpen(false)}
          onSubmit={handleManualDial}
        />

        <CreateCampaignModal
          isOpen={showCreateCampaignModal}
          onClose={() => setShowCreateCampaignModal(false)}
          onSuccess={() => {
            setShowCreateCampaignModal(false);
            // Refresh campaigns in the dashboard
          }}
        />

        <ActiveCallsDetailedViewModal
          isOpen={showDetailedActiveCalls}
          onClose={() => setShowDetailedActiveCalls(false)}
          activeCalls={fullActiveCallsList}
          onRefresh={() => {
            // This would trigger a refresh of the active calls data
            // The actual refresh logic would depend on how ActiveCallsDisplay fetches data
          }}
        />

        {/* Requirements Not Met Modal */}
        {showRequirementsModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.2 }}
              className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl shadow-2xl max-w-md w-full border border-red-500/50"
            >
              <div className="p-6">
                {/* Header */}
                <div className="flex items-start gap-4 mb-6">
                  <div className="flex-shrink-0">
                    <div className="p-3 bg-red-500/20 rounded-xl">
                      <AlertCircle className="w-8 h-8 text-red-400" />
                    </div>
                  </div>
                  <div className="flex-1">
                    <h3 className="text-2xl font-bold text-white mb-2">
                      Requirements Not Met
                    </h3>
                    <p className="text-slate-300 text-sm">
                      You need to meet the following requirements before creating a campaign
                    </p>
                  </div>
                </div>

                {/* Requirements List */}
                <div className="bg-red-900/20 border border-red-500/30 rounded-xl p-4 mb-6">
                  <div className="space-y-3">
                    {!requirementsCheck.hasPaymentMethod && (
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 mt-0.5">
                          <div className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-red-400"></div>
                          </div>
                        </div>
                        <div>
                          <p className="text-white font-semibold">Payment Method Required</p>
                          <p className="text-red-200/80 text-sm">Add a default payment method to your account</p>
                        </div>
                      </div>
                    )}
                    
                    {!requirementsCheck.hasMinimumBalance && (
                      <div className="flex items-start gap-3">
                        <div className="flex-shrink-0 mt-0.5">
                          <div className="w-5 h-5 rounded-full bg-red-500/20 flex items-center justify-center">
                            <div className="w-2 h-2 rounded-full bg-red-400"></div>
                          </div>
                        </div>
                        <div>
                          <p className="text-white font-semibold">Minimum Balance Required</p>
                          <p className="text-red-200/80 text-sm">
                            You need ${requirementsCheck.minimumBalance.toFixed(2)} minimum balance 
                            {requirementsCheck.currentBalance > 0 && (
                              <span> (currently ${requirementsCheck.currentBalance.toFixed(2)})</span>
                            )}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => setShowRequirementsModal(false)}
                    className="flex-1 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      setShowRequirementsModal(false);
                      navigate('/admin', { state: { tab: 'Billing' } });
                    }}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-emerald-600 to-blue-600 hover:from-emerald-700 hover:to-blue-700 text-white font-semibold rounded-xl transition-all shadow-lg hover:shadow-xl"
                  >
                    Go to Billing
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}

        {/* Outbound Upsell Modal for non-enterprise users */}
        <OutboundUpsellModal
          isOpen={showUpsellModal}
          onClose={() => setShowUpsellModal(false)}
        />
      </DashboardLayout>
    </motion.div>
  );
}
