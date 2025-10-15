import React, { useState, useEffect, useCallback } from "react";
import {
  Phone,
  PhoneCall,
  Building2,
  Settings,
  LogOut,
  Plus,
  Zap,
} from "lucide-react";
import { Device } from "@twilio/voice-sdk";
import { useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../lib/auth";
import { DashboardLayout } from "../components/DashboardLayout";
import { CampaignDashboard } from "../components/CampaignDashboard";
import { ManualDialModal } from "../components/ManualDialModal";
import { CreateCampaignModal } from "../components/CreateCampaignModal";
import ActiveCallsDisplay from "../components/ActiveCallsDisplay";
import { ActiveCallsDetailedViewModal } from "../components/ActiveCallsDetailedViewModal";
import { Lead, CallLead, CallParameters } from "../types";
import { useOrganization } from "../lib/context";
import { fetchWithAuth } from "../lib/fetchWithAuth";

interface OutboundCallingPageProps {
  onDeviceRegistrationChange?: (isRegistered: boolean) => void;
  initialHeartbeatState?: boolean;
}

export function OutboundCallingPage({
  onDeviceRegistrationChange,
  initialHeartbeatState,
}: OutboundCallingPageProps) {
  const [device, setDevice] = useState<Device | null>(null);
  const [connection, setConnection] = useState<any>(null);
  const [extension, setExtension] = useState<string | null>(null);
  const [phoneNumber] = useState("(586) 930-6478");
  const [error, setError] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [isDeviceRegistered, setIsDeviceRegistered] = useState(false);
  const [isUnregistering, setIsUnregistering] = useState(false);
  const [lastHeartbeat, setLastHeartbeat] = useState<Date | null>(null);
  const [isDeviceReady, setIsDeviceReady] = useState<boolean>(true);
  const [isAdminView, setIsAdminView] = useState(false);
  const [activeTab, setActiveTab] = useState("call_transfers");
  const [isHeartbeatActive, setIsHeartbeatActive] = useState(
    initialHeartbeatState || false,
  );
  const [activeSection, setActiveSection] = useState("Outbound");
  const [callLead, setCallLead] = useState<CallLead>({
    lead: null,
    loading: false,
    error: null,
  });

  // State for outbound functionality
  const [isManualDialOpen, setIsManualDialOpen] = useState(false);
  const [fullActiveCallsList, setFullActiveCallsList] = useState<any[]>([]);
  const [showDetailedActiveCalls, setShowDetailedActiveCalls] = useState(false);
  const [showCreateCampaignModal, setShowCreateCampaignModal] = useState(false);
  const [campaignsRefreshTrigger, setCampaignsRefreshTrigger] =
    useState<number>(0);

  const { user, signOut } = useAuth();
  const { organization } = useOrganization();
  const navigate = useNavigate();
  const location = useLocation();
  const isAdmin = user?.email === "zoomvoice@clearvoice.ai";

  // Open create modal if navigated from dashboard CTA
  useEffect(() => {
    if (location.state?.openCreateModal) {
      setShowCreateCampaignModal(true);
      // Clear the state to prevent reopening on refresh
      navigate(location.pathname, { replace: true });
    }
  }, [location.state, navigate, location.pathname]);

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

  const cardVariants = {
    initial: { opacity: 0, y: 20 },
    animate: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
      },
    },
  };

  // Handle extension initialization
  const handleExtensionInitialized = useCallback((newExtension: string) => {
    console.log("[Extension] Initialized:", newExtension);
    setExtension(newExtension);
  }, []);

  // Handle device initialization
  const initializeDevice = useCallback(() => {
    if (!extension) {
      setError("Extension not available");
      return;
    }
    setIsDeviceRegistered(true);
    onDeviceRegistrationChange?.(true);
  }, [extension, onDeviceRegistrationChange]);

  // Handle manual dial
  const handleManualDial = async (data: any) => {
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
  };

  // Handle view all active calls
  const handleViewAllActiveCalls = (activeCalls: any[]) => {
    setFullActiveCallsList(activeCalls);
    setShowDetailedActiveCalls(true);
  };

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="min-h-screen relative overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `,
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 30 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-white/10 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.1, 0.6, 0.1],
              scale: [1, 2, 1],
            }}
            transition={{
              duration: 6 + Math.random() * 4,
              repeat: Infinity,
              delay: Math.random() * 8,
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
                  className="w-12 h-12 bg-slate-700/50 
                           rounded-2xl flex items-center justify-center 
                           shadow-lg
                           hover:shadow-xl
                           transition-all duration-300"
                >
                  <img
                    src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/images/megaphone%20(2).png?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJpbWFnZXMvbWVnYXBob25lICgyKS5wbmciLCJpYXQiOjE3NTk4NDYyMzEsImV4cCI6MzM2ODE4MjIzMX0.BefHEOY_G9OiCjOvgTW6APG5Bo7697JBwmQNY13ChL0"
                    alt="Lightning Bolt Icon"
                    className="w-8 h-8"
                  />
                </motion.div>

                <div>
                  <motion.h1
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="text-3xl font-bold text-white leading-tight"
                  >
                    Outbound Campaigns
                  </motion.h1>
                  <motion.p
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4, duration: 0.4 }}
                    className="text-white/70 mt-1"
                  >
                    AI-powered campaign management & dialing
                  </motion.p>
                </div>
              </div>

              {/* New Campaign Button */}
              <motion.button
                onClick={() => setShowCreateCampaignModal(true)}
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
            </motion.div>

            {/* Active Calls Section */}
            <div>
              <ActiveCallsDisplay
                onViewAllActiveCalls={handleViewAllActiveCalls}
                organizationId={organization?.id}
              />
            </div>

            {/* Campaign Dashboard */}
            <div className="mt-3 md:mt-4">
              <CampaignDashboard />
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
                    src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/loginpage.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvbG9naW5wYWdlLm1wNCIsImlhdCI6MTc1MTkzNjIwNSwiZXhwIjoxOTA5NjE2MjA1fQ.HdT9xgqpg6gLQZkh0LYFZ0FR4akX2T0aHlS26PNr0Kw"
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
      </DashboardLayout>
    </motion.div>
  );
}
