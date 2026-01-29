import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Headphones,
  Phone,
  Settings,
  BarChart3,
  RefreshCcw,
  Loader2,
  AlertCircle,
  Eye,
  TestTube,
  Edit2,
  X,
  CheckCircle2,
  TrendingUp,
  Users,
  Clock,
  Bot,
  Target,
  Voicemail,
  History,
  Wrench,
} from "lucide-react";
import { useOrganization } from "../lib/context";
import { useAuth } from "../lib/auth";
import axios from "../lib/axiosConfig";
import { ReceptionistCreationWizard } from "./ReceptionistCreationWizard";
import { ReceptionistConfigurationModal } from "./ReceptionistConfigurationModal";
import { ReceptionistAnalytics } from "./ReceptionistAnalytics";
import { VoicemailModal } from "./VoicemailModal";
import { ReceptionistCallHistoryModal } from "./ReceptionistCallHistoryModal";
import { ReceptionistSkeleton } from "./ReceptionistSkeleton";
import { ConfigureAgentModal } from "./ConfigureAgentModal";
import aiReceptionistIcon from "../assets/ai-receptionist-icon.png";

interface Voice {
  id: string;
  voice_id: string;
  name: string;
  gender: "male" | "female";
  age: number;
  description: string;
  language: string;
  personality_traits: {
    traits: string[];
  };
  is_active: boolean;
}

interface ReceptionistConfigSummary {
  id: string;
  agent_id: string;
  receptionist_name: string;
  business_name: string;
  industry_type?: string;
  formality_level?: number;
  voice_id?: string;
  transcript_summary_enabled?: boolean;
  allow_delete?: boolean;
}

interface ReceptionistConfig {
  id: string;
  name: string;
  organization_id: string;
  phone_number?: string;
  voice_id: string;
  prompt: string;
  greeting_variations: string[];
  transfer_settings: object;
  status: "active" | "inactive";
  created_at: string;
  updated_at: string;
  calls_today: number;
  avg_duration: number;
  total_calls: number;
  business_hours?: { [key: string]: { open?: string; close?: string; closed: boolean } };
  business_hours_grid?: boolean[][];
  receptionist_operation_hours?: boolean[][];
  behavior_schedule?: string[][];
  after_hours_action?: string;
  after_hours_message?: string;
  after_hours_transfer_number?: string;
  timezone?: string;
  voice?: Voice;
  configuration_status?: 'draft' | 'pending_review' | 'published' | 'approved';
  agent_configured?: boolean;
  approval_notes?: string;
  library_agent_id?: string;
  assigned_prompt_engineer_id?: string;
  receptionist_config_summary?: ReceptionistConfigSummary;
}

export function ReceptionistManager() {
  const { organization } = useOrganization();
  const { systemRole, isOrganizationAdmin } = useAuth();
  const navigate = useNavigate();
  const [receptionists, setReceptionists] = useState<ReceptionistConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [configuringReceptionist, setConfiguringReceptionist] =
    useState<ReceptionistConfig | null>(null);
  const [editingReceptionist, setEditingReceptionist] =
    useState<ReceptionistConfig | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [analyticsReceptionist, setAnalyticsReceptionist] =
    useState<ReceptionistConfig | null>(null);
  const [voicemailReceptionist, setVoicemailReceptionist] =
    useState<ReceptionistConfig | null>(null);
  const [showVoicemail, setShowVoicemail] = useState(false);
  const [callHistoryReceptionist, setCallHistoryReceptionist] =
    useState<ReceptionistConfig | null>(null);
  const [showCallHistory, setShowCallHistory] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [receptionistToConfig, setReceptionistToConfig] = useState<ReceptionistConfig | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [showRequirementsModal, setShowRequirementsModal] = useState(false);
  
  // Change Phone Number Modal State
  const [changePhoneReceptionist, setChangePhoneReceptionist] = useState<ReceptionistConfig | null>(null);
  const [showChangePhoneModal, setShowChangePhoneModal] = useState(false);
  const [availablePhoneNumbers, setAvailablePhoneNumbers] = useState<{ id: string; phone_number: string; friendly_name?: string }[]>([]);
  const [loadingPhoneNumbers, setLoadingPhoneNumbers] = useState(false);
  const [selectedNewPhoneId, setSelectedNewPhoneId] = useState<string>('');
  const [changingPhone, setChangingPhone] = useState(false);
  const [changePhoneError, setChangePhoneError] = useState<string | null>(null);
  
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
  
  // Check if user can configure agents (master_admin or prompt_engineer only - NOT organization admins)
  const canConfigureAgent = systemRole === 'master_admin' || systemRole === 'prompt_engineer';

  const formatPhoneNumber = (phone: string) => {
    if (!phone) return "N/A";

    // Handle E.164 format (+1XXXXXXXXXX)
    if (phone.startsWith("+1")) {
      const number = phone.substring(2); // Remove "+1" to get the 10-digit number
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }

    const cleaned = phone.replace(/\D/g, "");
    // Handle 10-digit format
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }

    return phone;
  };

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100,
      });
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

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
          
          // Only check payment method if bypass is not enabled
          const needsPaymentMethod = !data.bypassPayment && !data.hasPaymentMethod;
          
          if (needsPaymentMethod && !data.hasMinimumBalance) {
            message = 'Payment method and $20 minimum balance required';
          } else if (needsPaymentMethod) {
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

  useEffect(() => {
    console.log("[ReceptionistManager] useEffect triggered:", {
      hasOrganization: !!organization,
      organizationId: organization?.id,
      organizationName: organization?.name,
    });
    if (organization?.id) {
      fetchReceptionists();
    }
  }, [organization?.id]);

  const fetchReceptionists = async () => {
    if (!organization?.id) {
      console.log("[ReceptionistManager] No organization ID, skipping fetch");
      return;
    }

    console.log(
      "[ReceptionistManager] Fetching receptionists for org:",
      organization.id,
    );

    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem("jwt_token");

      if (!token) {
        throw new Error("No authentication token found");
      }

      console.log(
        "[ReceptionistManager] Making API request to /api/v1/ai-agents",
      );

      const response = await axios.get("/api/v1/ai-agents", {
        params: {
          agent_type: "receptionist",
        },
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Organization-ID": organization.id,
          Accept: "application/json",
        },
      });

      console.log(
        "[ReceptionistManager] API response received:",
        response.data,
      );

      const data = response.data;

      // Check for success status and extract agents array
      if (data.status !== "success") {
        throw new Error(data.message || "Failed to fetch receptionists");
      }

      const agents = data.agents || [];
      console.log("[ReceptionistManager] Found agents:", agents.length);
      const transformedReceptionists: ReceptionistConfig[] = agents.map(
        (agent: any) => ({
          id: agent.agent_id || agent.id,
          name: agent.agent_name || agent.name,
          organization_id: agent.organization_id,
          phone_number: agent.phone_number,
          voice_id: agent.voice_persona || agent.voice_id || "default_voice",
          prompt:
            agent.prompt ||
            `You are a professional AI receptionist for ${organization.name}. Handle calls warmly and professionally.`,
          greeting_variations: ["Hello, thank you for calling!"], // Default greeting
          transfer_settings: agent.transfer_settings || {
            transferTimeout: 30,
            voicemailEnabled: true,
          },
          status: agent.status || "active",
          created_at: agent.created_at,
          updated_at: agent.updated_at || agent.created_at,
          calls_today: agent.calls_today ?? 0,
          avg_duration: agent.avg_duration ?? null,
          total_calls: agent.total_calls ?? 0,
          business_hours: agent.receptionist_config_summary?.business_hours || agent.business_hours || {
            monday: { open: "09:00", close: "17:00", closed: false },
            tuesday: { open: "09:00", close: "17:00", closed: false },
            wednesday: { open: "09:00", close: "17:00", closed: false },
            thursday: { open: "09:00", close: "17:00", closed: false },
            friday: { open: "09:00", close: "17:00", closed: false },
            saturday: { closed: true },
            sunday: { closed: true },
          },
          business_hours_grid: agent.receptionist_config_summary?.business_hours_grid,
          receptionist_operation_hours: agent.receptionist_config_summary?.receptionist_operation_hours,
          behavior_schedule: agent.receptionist_config_summary?.behavior_schedule,
          after_hours_action: agent.receptionist_config_summary?.after_hours_action,
          after_hours_message: agent.receptionist_config_summary?.after_hours_message,
          after_hours_transfer_number: agent.receptionist_config_summary?.after_hours_transfer_number,
          timezone: agent.receptionist_config_summary?.timezone,
          voice: agent.voice || {
            id: (agent.agent_id || agent.id) + "_voice",
            voice_id: agent.voice_persona || agent.voice_id || "default_voice",
            name:
              agent.voice_persona === "FRIENDLY"
                ? "Sarah"
                : agent.voice_persona === "FORMAL"
                  ? "Professional Voice"
                  : agent.voice_persona === "AUTHORITATIVE"
                    ? "Executive Voice"
                    : agent.voice_persona === "WARM_EMPATHETIC"
                      ? "Caring Voice"
                      : "Sarah",
            gender: "female",
            age: 28,
            description: `${agent.voice_persona || "FRIENDLY"} voice for customer service`,
            language: "en-US",
            personality_traits: {
              traits: agent.voice_persona
                ? [agent.voice_persona.toLowerCase().replace("_", " ")]
                : ["friendly"],
            },
            is_active: true,
          },
          configuration_status: agent.configuration_status,
          agent_configured: agent.agent_configured,
          approval_notes: agent.approval_notes,
          library_agent_id: agent.library_agent_id,
          assigned_prompt_engineer_id: agent.assigned_prompt_engineer_id,
          receptionist_config_summary: agent.receptionist_config_summary,
        }),
      );

      setReceptionists(transformedReceptionists);
      console.log(
        "[ReceptionistManager] Set receptionists state:",
        transformedReceptionists.length,
      );
    } catch (error: any) {
      console.error(
        "[ReceptionistManager] Error fetching receptionists:",
        error,
      );
      console.error("[ReceptionistManager] Error details:", {
        message: error?.message,
        response: error?.response?.data,
        status: error?.response?.status,
      });
      setError(
        error?.response?.data?.message ||
          error?.message ||
          "Failed to load AI receptionists",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteReceptionist = async (receptionistId: string) => {
    if (!organization?.id) return;

    const receptionistToDelete = receptionists.find(
      (r) => r.id === receptionistId,
    );
    if (!receptionistToDelete) return;

    // Check if deletion is allowed
    if (receptionistToDelete.receptionist_config_summary?.allow_delete === false) {
      setError('This receptionist is protected from deletion by an administrator.');
      return;
    }

    if (
      !confirm(
        `Are you sure you want to delete the receptionist "${receptionistToDelete.name}"? This action cannot be undone.`,
      )
    ) {
      return;
    }

    try {
      const token = localStorage.getItem("jwt_token");
      if (!token) {
        throw new Error("No authentication token found");
      }

      const response = await axios.delete(
        `/api/v1/ai-agents/${receptionistId}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Organization-ID": organization.id,
            "Content-Type": "application/json",
          },
        },
      );

      const result = response.data;

      if (result.status !== "success") {
        throw new Error(result.message || "Failed to delete receptionist");
      }

      // Remove from local state immediately for better UX
      setReceptionists((prev) => prev.filter((r) => r.id !== receptionistId));

      // Optionally refresh the full list to ensure consistency
      await fetchReceptionists();
    } catch (error) {
      console.error("Error deleting receptionist:", error);
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete receptionist",
      );
    }
  };

  const handleCreationSuccess = async (newReceptionist: ReceptionistConfig) => {
    await fetchReceptionists();
    setIsCreating(false);
    setEditingReceptionist(null);
  };

  const handleConfigureReceptionist = (receptionist: ReceptionistConfig) => {
    setConfiguringReceptionist(receptionist);
  };

  const handleCreateReceptionist = () => {
    // Check if requirements are met before allowing receptionist creation
    // Only check after loading is complete to avoid false positives
    if (!requirementsCheck.loading && !requirementsCheck.meetsAllRequirements) {
      setShowRequirementsModal(true);
      return;
    }
    
    setEditingReceptionist(null);
    setIsCreating(true);
  };

  const handleEditReceptionist = (receptionist: ReceptionistConfig) => {
    setEditingReceptionist(receptionist);
    setIsCreating(true);
  };

  const handleConfigurationSuccess = async (
    updatedReceptionist: ReceptionistConfig,
  ) => {
    await fetchReceptionists();
    setConfiguringReceptionist(null);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-emerald-100 text-emerald-800 border-emerald-200";
      case "inactive":
        return "bg-gray-100 text-gray-800 border-gray-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  // Fetch available phone numbers for changing
  const fetchAvailablePhoneNumbers = async () => {
    if (!organization?.id) return;
    
    setLoadingPhoneNumbers(true);
    setChangePhoneError(null);
    
    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/phone-numbers/available?organizationId=${organization.id}`,
        {
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          }
        }
      );
      
      if (!response.ok) {
        throw new Error('Failed to fetch available phone numbers');
      }
      
      const data = await response.json();
      setAvailablePhoneNumbers(data.phoneNumbers || []);
    } catch (err) {
      console.error('Error fetching phone numbers:', err);
      setChangePhoneError('Failed to load available phone numbers');
    } finally {
      setLoadingPhoneNumbers(false);
    }
  };

  // Open change phone number modal
  const handleOpenChangePhoneModal = (receptionist: ReceptionistConfig) => {
    setChangePhoneReceptionist(receptionist);
    setSelectedNewPhoneId('');
    setChangePhoneError(null);
    setShowChangePhoneModal(true);
    fetchAvailablePhoneNumbers();
  };

  // Handle phone number change
  const handleChangePhoneNumber = async () => {
    if (!changePhoneReceptionist || !selectedNewPhoneId || !organization?.id) return;
    
    setChangingPhone(true);
    setChangePhoneError(null);
    
    try {
      // Get the receptionist config ID from the receptionist_config_summary
      const receptionistConfigId = changePhoneReceptionist.receptionist_config_summary?.id;
      
      if (!receptionistConfigId) {
        throw new Error('Receptionist configuration not found');
      }
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistConfigId}/change-phone-number`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
            'Content-Type': 'application/json',
            'X-Organization-ID': organization.id
          },
          body: JSON.stringify({
            phoneNumberId: selectedNewPhoneId,
            organizationId: organization.id
          })
        }
      );
      
      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'Failed to change phone number');
      }
      
      // Refresh receptionists list to show updated phone number
      await fetchReceptionists();
      
      // Close modal
      setShowChangePhoneModal(false);
      setChangePhoneReceptionist(null);
      setSelectedNewPhoneId('');
    } catch (err) {
      console.error('Error changing phone number:', err);
      setChangePhoneError(err instanceof Error ? err.message : 'Failed to change phone number');
    } finally {
      setChangingPhone(false);
    }
  };

  if (loading) {
    return (
      <div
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
        {/* Background particles */}
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 30 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 bg-indigo-400/20 rounded-full"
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

        <div className="relative z-10 p-8">
          <ReceptionistSkeleton />
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen relative overflow-hidden"
      style={{
        background: `
             radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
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
            className="absolute w-2 h-2 bg-blue-400/20 rounded-full"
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

      {/* Ambient lighting effects */}
      <motion.div
        className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
        style={{
          background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
        }}
        animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.3, 0.1] }}
        transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
      />
      <motion.div
        className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
        style={{
          background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
        }}
        animate={{ scale: [1.2, 1, 1.2], opacity: [0.15, 0.25, 0.15] }}
        transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
      />

      <div className="relative z-10 space-y-4 sm:space-y-8 p-3 sm:p-8">
        {/* Premium Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-slate-700/50 p-4 sm:p-8 
                   shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                   hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                   transition-all duration-300"
        >
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 sm:mb-8 gap-4 sm:gap-0">
            <div className="flex items-center gap-3 sm:gap-6">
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
                className="relative"
              >
                <div
                  className="w-14 h-14 sm:w-20 sm:h-20 bg-gradient-to-br from-indigo-500 to-purple-600 
                             rounded-2xl sm:rounded-3xl flex items-center justify-center 
                             shadow-[0_12px_32px_rgba(79,70,229,0.25)]
                             hover:shadow-[0_16px_40px_rgba(79,70,229,0.35)]
                             transition-all duration-300"
                >
                  <Headphones className="w-7 h-7 sm:w-10 sm:h-10 text-white" />
                </div>
              </motion.div>
              <div>
                <motion.h1
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className="text-2xl sm:text-4xl font-bold mb-1 sm:mb-2 leading-tight"
                  style={{
                    background: `linear-gradient(135deg, 
                      #ffffff 0%, 
                      #e0e7ff 25%, 
                      #c7d2fe 50%, 
                      #a5b4fc 75%, 
                      #8b5cf6 100%
                    )`,
                    WebkitBackgroundClip: "text",
                    WebkitTextFillColor: "transparent",
                    backgroundClip: "text",
                  }}
                >
                  AI Receptionists
                </motion.h1>
                <motion.p
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.4, duration: 0.4 }}
                  className="text-sm sm:text-lg text-blue-100/80 font-light leading-relaxed"
                >
                  Intelligent virtual assistants that handle calls with
                  human-like precision
                </motion.p>
              </div>
            </div>

            <div className="flex flex-row items-center gap-2 sm:gap-6 w-full sm:w-auto">
              {/* Enhanced Create Receptionist Button - Primary CTA */}
              <motion.button
                onClick={handleCreateReceptionist}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5, duration: 0.3 }}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                className="group relative flex items-center justify-center gap-2 sm:gap-3 px-4 sm:px-8 py-3 sm:py-4 
                         bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500
                         text-white rounded-xl sm:rounded-2xl
                         shadow-lg hover:shadow-[0_12px_32px_rgba(99,102,241,0.4)] font-semibold sm:font-bold text-sm sm:text-lg border border-indigo-500/20
                         overflow-hidden flex-1 sm:flex-initial transition-all duration-200"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 
                             -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                <div className="relative z-10 flex items-center gap-3">
                  <div>
                    <Plus className="w-5 h-5 sm:w-6 sm:h-6" />
                  </div>
                  <span className="hidden sm:inline">
                    Create AI Receptionist
                  </span>
                  <span className="sm:hidden">Create</span>
                </div>
              </motion.button>

              <motion.button
                onClick={fetchReceptionists}
                disabled={loading}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.6, duration: 0.3 }}
                whileHover={{ scale: 1.02, y: -2 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center justify-center gap-1 sm:gap-2 px-3 sm:px-6 py-3 text-slate-300 bg-slate-700/50 
                         hover:bg-slate-600/50 hover:text-white border border-slate-600/50 hover:border-slate-500/50 
                         rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                         backdrop-blur-sm font-semibold text-sm sm:text-base"
              >
                <RefreshCcw
                  className={`w-4 h-4 sm:w-5 sm:h-5 ${loading ? "animate-spin" : ""}`}
                />
                <span className="hidden sm:inline">Refresh</span>
              </motion.button>
            </div>
          </div>

          {/* Enhanced Stats Cards */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
            {[
              {
                icon: Headphones,
                label: "Active Receptionists",
                value: receptionists
                  .filter((r) => r.status === "active")
                  .length.toString(),
                gradient: "from-indigo-500 to-purple-600",
                glow: "shadow-[0_0_20px_rgba(79,70,229,0.5)]",
                tooltip:
                  "Receptionists currently handling calls and ready to serve customers",
              },
              {
                icon: Phone,
                label: "Calls Today",
                value: (() => {
                  const hasData = receptionists.some(
                    (r) => r.calls_today !== null,
                  );
                  if (hasData) {
                    const total = receptionists.reduce(
                      (sum, r) => sum + (r.calls_today || 0),
                      0,
                    );
                    return total.toString();
                  }
                  return "0";
                })(),
                placeholder: receptionists.length > 0 && !receptionists.some((r) => r.calls_today !== null)
                  ? "Getting ready"
                  : undefined,
                placeholderColor: "text-blue-400",
                gradient: "from-emerald-500 to-teal-600",
                glow: "shadow-[0_0_20px_rgba(16,185,129,0.5)]",
                tooltip: receptionists.some((r) => r.calls_today !== null)
                  ? "Total calls handled today across all active receptionists"
                  : "Call tracking will begin once receptionists start handling calls",
              },
              {
                icon: Clock,
                label: "Avg Duration",
                value: (() => {
                  const hasData = receptionists.some(
                    (r) => r.avg_duration !== null,
                  );
                  if (hasData) {
                    const avgDuration =
                      receptionists.reduce(
                        (sum, r) => sum + (r.avg_duration || 0),
                        0,
                      ) / receptionists.length;
                    const minutes = Math.round(avgDuration / 60);
                    return minutes > 0 ? `${minutes}m` : "< 1m";
                  }
                  return "0m";
                })(),
                placeholder: receptionists.length > 0 && !receptionists.some((r) => r.avg_duration !== null)
                  ? "Analyzing"
                  : undefined,
                placeholderColor: "text-purple-400",
                gradient: "from-purple-500 to-violet-600",
                glow: "shadow-[0_0_20px_rgba(147,51,234,0.5)]",
                tooltip: receptionists.some((r) => r.avg_duration !== null)
                  ? "Average call duration across all receptionists"
                  : "AI is learning call patterns to provide duration insights",
              },
              {
                icon: TrendingUp,
                label: "Total Calls",
                value: (() => {
                  const hasData = receptionists.some(
                    (r) => r.total_calls !== null,
                  );
                  if (hasData) {
                    const total = receptionists.reduce(
                      (sum, r) => sum + (r.total_calls || 0),
                      0,
                    );
                    return total.toLocaleString();
                  }
                  return "0";
                })(),
                placeholder: receptionists.length > 0 && !receptionists.some((r) => r.total_calls !== null)
                  ? "Awaiting"
                  : undefined,
                placeholderColor: "text-amber-400",
                gradient: "from-amber-500 to-orange-600",
                glow: "shadow-[0_0_20px_rgba(245,158,11,0.5)]",
                tooltip: receptionists.some((r) => r.total_calls !== null)
                  ? "Lifetime call count across all receptionists"
                  : "Call counting begins when receptionists are deployed and active",
              },
            ].map((stat, index) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 20, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{
                  delay: index * 0.1 + 0.7,
                  duration: 0.6,
                  ease: [0.22, 1, 0.36, 1],
                }}
                whileHover={{ scale: 1.02, y: -3 }}
                title={stat.tooltip}
                className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-4 sm:p-6 border border-slate-700/50
                         shadow-sm hover:shadow-lg hover:border-slate-600/50 transition-all duration-300 group"
              >
                <div className="flex items-center justify-between mb-3 sm:mb-4">
                  <div
                    className={`w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl bg-gradient-to-r ${stat.gradient} 
                                flex items-center justify-center ${stat.glow}
                                group-hover:scale-105 transition-transform duration-300`}
                  >
                    <stat.icon className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                  </div>
                  {/* Info icon with enhanced tooltip */}
                  <motion.div
                    className="relative group/tooltip"
                    whileHover={{ scale: 1.1 }}
                  >
                    <div
                      className="w-5 h-5 rounded-full bg-slate-600/50 flex items-center justify-center 
                                 hover:bg-slate-500/50 transition-all duration-200 cursor-help"
                    >
                      <div className="w-2 h-2 bg-slate-400 rounded-full" />
                    </div>

                    {/* Enhanced tooltip */}
                    <div
                      className="absolute bottom-full right-0 mb-2 opacity-0 group-hover/tooltip:opacity-100 
                                 transition-opacity duration-200 pointer-events-none z-50"
                    >
                      <div
                        className="bg-slate-900/95 backdrop-blur-xl text-white text-xs rounded-lg p-3 
                                   shadow-2xl border border-slate-600/50 max-w-xs"
                      >
                        <p className="font-medium mb-1">{stat.label}</p>
                        <p className="text-slate-300">{stat.tooltip}</p>
                        <div className="absolute top-full right-4 w-2 h-2 bg-slate-900/95 rotate-45 -mt-1" />
                      </div>
                    </div>
                  </motion.div>
                </div>

                {/* Enhanced value display with contextual states */}
                <div className="mb-2">
                  {stat.placeholder ? (
                    <div className="space-y-1">
                      <motion.div
                        className={`text-lg sm:text-2xl font-bold ${stat.placeholderColor} flex items-center gap-1 sm:gap-2`}
                        animate={{ opacity: [0.7, 1, 0.7] }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                      >
                        <span>{stat.placeholder}</span>
                        <motion.div
                          animate={{ rotate: 360 }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "linear",
                          }}
                          className="w-5 h-5"
                        >
                          <div className="w-1 h-1 bg-current rounded-full" />
                        </motion.div>
                      </motion.div>
                      <div className="text-xs text-slate-500 font-medium">
                        Data initializing...
                      </div>
                    </div>
                  ) : (
                    <motion.div
                      className="text-xl sm:text-3xl font-bold text-white"
                      key={stat.value}
                      initial={{ scale: 1.1, opacity: 0.8 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.3, ease: "easeOut" }}
                    >
                      {stat.value}
                    </motion.div>
                  )}
                </div>
                <div className="text-xs sm:text-sm text-slate-400 font-medium">
                  {stat.label}
                </div>

                {/* Shimmer effect on card */}
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                           rounded-2xl opacity-0 group-hover:opacity-100 pointer-events-none"
                  animate={{
                    x: ["-100%", "100%"],
                  }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    repeatDelay: 5,
                    ease: "easeInOut",
                  }}
                />
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Receptionists List */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.9, duration: 0.6 }}
          className="space-y-6"
        >
          {receptionists.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 1, duration: 0.8 }}
              className="bg-slate-800/50 backdrop-blur-xl rounded-3xl border border-slate-700/50 
                       shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                       hover:shadow-[0_16px_48px_rgba(79,70,229,0.3)]
                       transition-all duration-300 p-12 text-center relative overflow-hidden"
            >
              {/* Animated background elements */}
              <div className="absolute inset-0 overflow-hidden">
                {Array.from({ length: 6 }).map((_, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{
                      opacity: [0.1, 0.2, 0.1],
                      scale: [1, 1.2, 1],
                      x: [0, Math.random() * 20 - 10, 0],
                      y: [0, Math.random() * 20 - 10, 0],
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 4 + Math.random() * 2,
                      delay: Math.random() * 2,
                    }}
                    className="absolute rounded-full bg-blue-400/10"
                    style={{
                      width: `${Math.random() * 100 + 50}px`,
                      height: `${Math.random() * 100 + 50}px`,
                      left: `${Math.random() * 100}%`,
                      top: `${Math.random() * 100}%`,
                      transform: "translate(-50%, -50%)",
                    }}
                  />
                ))}
              </div>

              <div className="relative z-10">
                <motion.div
                  animate={{
                    y: [0, -8, 0],
                    rotate: [0, 2, -2, 0],
                    scale: [1, 1.02, 1],
                  }}
                  transition={{
                    duration: 4,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  whileHover={{ scale: 1.05 }}
                  className="w-28 h-28 bg-gradient-to-br from-slate-700/50 to-slate-600/50 
                           rounded-3xl flex items-center justify-center mx-auto mb-8
                           shadow-[0_12px_32px_rgba(0,0,0,0.3)] group"
                >
                  <Headphones className="w-14 h-14 text-slate-400 group-hover:text-indigo-400 transition-colors duration-300" />
                </motion.div>

                <h3 className="text-4xl font-bold text-white mb-4">
                  No AI Receptionists Yet
                </h3>
                <p className="text-slate-300 mb-12 max-w-lg mx-auto text-xl leading-relaxed">
                  Deploy your first AI receptionist to transform your customer
                  service with intelligent call handling, natural conversations,
                  and seamless escalation to your team.
                </p>

                {/* Enhanced Primary CTA */}
                <motion.button
                  onClick={handleCreateReceptionist}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="group relative inline-flex items-center gap-4 px-12 py-5 bg-gradient-to-r from-indigo-600 to-purple-600
                           hover:from-indigo-500 hover:to-purple-500
                           text-white rounded-2xl
                           transition-all duration-300 shadow-2xl
                           hover:shadow-[0_12px_40px_rgba(99,102,241,0.4)]
                           text-xl font-bold border border-indigo-500/20
                           overflow-hidden"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 
                               -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                  <div className="relative z-10 flex items-center gap-4">
                    <div className="w-8 h-8 bg-white/10 rounded-xl flex items-center justify-center group-hover:bg-white/20 transition-colors">
                      <Plus className="w-5 h-5" />
                    </div>
                    <span>Create Your First AI Receptionist</span>
                  </div>
                </motion.button>

                {/* Subtitle encouragement */}
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8, duration: 0.6 }}
                  className="text-slate-500 text-sm mt-6 max-w-md mx-auto"
                >
                  Setup takes less than 3 minutes • No technical knowledge
                  required
                </motion.p>
              </div>
            </motion.div>
          ) : (
            receptionists.map((receptionist, index) => (
              <motion.div
                key={receptionist.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.1, duration: 0.6 }}
                whileHover={{ scale: 1.02, y: -5 }}
                className="relative bg-slate-800/50 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-slate-700/50 overflow-hidden
                         shadow-[0_8px_32px_rgba(0,0,0,0.3)]
                         hover:shadow-[0_12px_40px_rgba(79,70,229,0.3)] transition-all duration-300"
              >
                {/* Status Badge - Top Right (only show ONE badge) */}
                <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 items-end">
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.3, type: "spring", stiffness: 200 }}
                    whileHover={{ scale: 1.05 }}
                  >
                    {/* Show Live & Ready ONLY if customer has approved */}
                    {receptionist.configuration_status === 'approved' ? (
                      <motion.span
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-emerald-500 to-emerald-600 
                                 text-white rounded-lg text-xs font-bold border border-emerald-400/30 shadow-lg"
                        animate={{
                          boxShadow: [
                            "0 0 0 rgba(16, 185, 129, 0)",
                            "0 0 15px rgba(16, 185, 129, 0.6)",
                            "0 0 0 rgba(16, 185, 129, 0)",
                          ],
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut",
                        }}
                      >
                        <motion.div
                          className="w-2 h-2 bg-emerald-300 rounded-full"
                          animate={{
                            scale: [1, 1.2, 1],
                            opacity: [0.8, 1, 0.8],
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "easeInOut",
                          }}
                        />
                        <span>Live & Ready</span>
                      </motion.span>
                    ) : receptionist.configuration_status === 'published' && !receptionist.library_agent_id ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-500/20 
                                     text-indigo-400 rounded-lg text-xs font-semibold border border-indigo-400/50">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M10 12a2 2 0 100-4 2 2 0 000 4z"/>
                          <path fillRule="evenodd" d="M.458 10C1.732 5.943 5.522 3 10 3s8.268 2.943 9.542 7c-1.274 4.057-5.064 7-9.542 7S1.732 14.057.458 10zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd"/>
                        </svg>
                        <span>Ready to Test</span>
                      </span>
                    ) : receptionist.configuration_status === 'draft' ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-yellow-500/20 
                                     text-yellow-400 rounded-lg text-xs font-semibold border border-yellow-400/50">
                        <Clock className="w-3 h-3" />
                        <span>Draft</span>
                      </span>
                    ) : receptionist.configuration_status === 'pending_review' ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-500/20 
                                     text-blue-400 rounded-lg text-xs font-semibold border border-blue-400/50">
                        <Clock className="w-3 h-3" />
                        <span>In Review</span>
                      </span>
                    ) : receptionist.configuration_status === 'published' && receptionist.library_agent_id ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-500/20 
                                     text-purple-400 rounded-lg text-xs font-semibold border border-purple-400/50">
                        <Bot className="w-3 h-3" />
                        <span>From Library</span>
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-600/50 
                                     text-slate-300 rounded-lg text-xs font-semibold border border-slate-500/50"
                      >
                        <div className="w-2 h-2 bg-slate-400 rounded-full" />
                        <span>Offline</span>
                      </span>
                    )}
                  </motion.div>
                </div>

                <div className="p-4 sm:p-8">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 sm:mb-6 gap-4">
                    <div className="flex items-start sm:items-center gap-3 sm:gap-6 w-full sm:w-auto">
                      <motion.div
                        whileHover={{ scale: 1.1, rotate: 5 }}
                        className="w-24 h-24 sm:w-32 sm:h-32 rounded-xl overflow-hidden flex-shrink-0 bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700/50 p-2"
                      >
                        <img
                          src={aiReceptionistIcon}
                          alt="AI Receptionist"
                          className="w-full h-full object-contain"
                        />
                      </motion.div>
                      <div className="flex-1">
                        <div className="mb-2">
                          <h3 className="text-xl sm:text-2xl font-bold text-white">
                            {receptionist.name}
                          </h3>
                        </div>

                        {/* Phone Number & Status */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <Phone className="w-4 h-4 text-cyan-400" />
                            <span className="font-mono text-base sm:text-lg text-white font-semibold">
                              {formatPhoneNumber(
                                receptionist.phone_number ||
                                  "+1 (800) 555-0123",
                              )}
                            </span>
                            {/* Change Phone Number Button */}
                            <motion.button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenChangePhoneModal(receptionist);
                              }}
                              whileHover={{ scale: 1.1 }}
                              whileTap={{ scale: 0.9 }}
                              className="p-1 rounded-md hover:bg-white/10 text-gray-400 hover:text-cyan-400 transition-colors"
                              title="Change phone number"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </motion.button>
                          </div>

                          {/* Performance indicator */}
                          {receptionist.status === "active" && (
                            <motion.p
                              className="text-sm text-emerald-400 font-medium flex items-center gap-2"
                              animate={{ opacity: [0.7, 1, 0.7] }}
                              transition={{
                                duration: 2,
                                repeat: Infinity,
                                ease: "easeInOut",
                              }}
                            >
                              <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                              <span>Monitoring calls and ready to assist</span>
                            </motion.p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Enhanced Action Buttons */}
                    <div className="grid grid-cols-3 sm:flex items-center gap-2 sm:gap-4">
                      {/* Admin/Engineer Configure Button - NEW BUTTON */}
                      {canConfigureAgent && (
                        <motion.button
                          onClick={() => {
                            setReceptionistToConfig(receptionist);
                            setShowConfigureModal(true);
                          }}
                          whileHover={{ scale: 1.02, y: -1 }}
                          whileTap={{ scale: 0.98 }}
                          className="group flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 text-purple-400 bg-purple-500/20 
                                   hover:bg-purple-500/30 border border-purple-400/50 rounded-lg sm:rounded-xl transition-all duration-200
                                   shadow-lg hover:shadow-xl text-xs sm:text-sm font-medium"
                          title="Configure agent prompt & tools"
                        >
                          <motion.div
                            whileHover={{ rotate: 15 }}
                            transition={{ type: "spring", stiffness: 300 }}
                          >
                            <Wrench className="w-4 h-4" />
                          </motion.div>
                          <span className="hidden sm:inline">Agent Config</span>
                          <span className="sm:hidden">Config</span>
                        </motion.button>
                      )}

                      {/* Configure Button */}
                      <motion.button
                        onClick={() => handleConfigureReceptionist(receptionist)}
                        whileHover={{ scale: 1.02, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        className="group flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 text-indigo-400 bg-indigo-500/20 
                                 hover:bg-indigo-500/30 border border-indigo-400/50 rounded-lg sm:rounded-xl transition-all duration-200
                                 shadow-lg hover:shadow-xl text-xs sm:text-sm font-medium"
                      >
                        <motion.div
                          whileHover={{ rotate: 15 }}
                          transition={{ type: "spring", stiffness: 300 }}
                        >
                          <Edit2 className="w-4 h-4" />
                        </motion.div>
                        <span className="hidden sm:inline">Configure</span>
                        <span className="sm:hidden">Edit</span>
                      </motion.button>

                      <motion.button
                        onClick={() => {
                          setCallHistoryReceptionist(receptionist);
                          setShowCallHistory(true);
                        }}
                        whileHover={{ scale: 1.02, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        className="group flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 text-cyan-400 bg-cyan-500/20 
                                 hover:bg-cyan-500/30 border border-cyan-400/50 rounded-lg sm:rounded-xl transition-all duration-200
                                 shadow-lg hover:shadow-xl text-xs sm:text-sm font-medium"
                      >
                        <motion.div
                          whileHover={{ rotate: -15 }}
                          transition={{ type: "spring", stiffness: 300 }}
                        >
                          <History className="w-4 h-4" />
                        </motion.div>
                        <span className="whitespace-nowrap">Call History</span>
                      </motion.button>

                      <motion.button
                        onClick={() => {
                          setVoicemailReceptionist(receptionist);
                          setShowVoicemail(true);
                        }}
                        whileHover={{ scale: 1.02, y: -1 }}
                        whileTap={{ scale: 0.98 }}
                        className="group flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 text-purple-400 bg-purple-500/20 
                                 hover:bg-purple-500/30 border border-purple-400/50 rounded-lg sm:rounded-xl transition-all duration-200
                                 shadow-lg hover:shadow-xl text-xs sm:text-sm font-medium"
                      >
                        <motion.div
                          whileHover={{ rotate: 15 }}
                          transition={{ type: "spring", stiffness: 300 }}
                        >
                          <Voicemail className="w-4 h-4" />
                        </motion.div>
                        <span>Voicemail</span>
                      </motion.button>

                      <motion.button
                        disabled
                        className="flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 text-emerald-400/50 bg-emerald-500/10 
                                 border border-emerald-400/30 rounded-lg sm:rounded-xl
                                 shadow-lg text-xs sm:text-sm font-medium opacity-50 cursor-not-allowed"
                      >
                        <div>
                          <BarChart3 className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        Analytics
                      </motion.button>

                      <motion.button
                        onClick={() => handleDeleteReceptionist(receptionist.id)}
                        disabled={receptionist.receptionist_config_summary?.allow_delete === false}
                        whileHover={receptionist.receptionist_config_summary?.allow_delete !== false ? { scale: 1.02, y: -1 } : undefined}
                        whileTap={receptionist.receptionist_config_summary?.allow_delete !== false ? { scale: 0.98 } : undefined}
                        className={`group flex items-center gap-1 sm:gap-2 px-3 sm:px-5 py-2 sm:py-2.5 rounded-lg sm:rounded-xl transition-all duration-200
                                 shadow-lg text-xs sm:text-sm font-medium ${
                                   receptionist.receptionist_config_summary?.allow_delete === false
                                     ? 'text-red-400/50 bg-red-500/10 border border-red-400/30 opacity-50 cursor-not-allowed'
                                     : 'text-red-400 bg-red-500/20 hover:bg-red-500/30 border border-red-400/50'
                                 }`}
                        title={receptionist.receptionist_config_summary?.allow_delete === false 
                          ? 'Deletion disabled by administrator' 
                          : 'Delete this receptionist'}
                      >
                        <div>
                          <X className="w-4 h-4" />
                        </div>
                        <span className="hidden sm:inline">Delete</span>
                      </motion.button>
                    </div>
                  </div>

                  {/* Enhanced Quick Stats with contextual placeholders */}
                  <div className="grid grid-cols-3 gap-2 sm:gap-6 mt-4 sm:mt-8">
                    {/* Calls Today */}
                    <div className="text-center p-2 sm:p-4 bg-slate-700/30 rounded-lg sm:rounded-xl border border-slate-600/30">
                      <div className="text-lg sm:text-2xl font-bold mb-1">
                        {receptionist.calls_today !== null ? (
                          <motion.span
                            className="text-emerald-400"
                            key={receptionist.calls_today}
                            initial={{ scale: 1.1, opacity: 0.8 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                          >
                            {receptionist.calls_today}
                          </motion.span>
                        ) : (
                          <motion.div
                            className="text-blue-400 flex items-center justify-center gap-1"
                            animate={{ opacity: [0.6, 1, 0.6] }}
                            transition={{
                              duration: 2,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                            title="Call tracking starts when receptionist begins handling calls"
                          >
                            <span className="text-xs sm:text-lg">
                              Starting up
                            </span>
                            <motion.div
                              animate={{ scale: [1, 1.2, 1] }}
                              transition={{
                                duration: 1,
                                repeat: Infinity,
                                ease: "easeInOut",
                              }}
                              className="w-2 h-2 bg-blue-400 rounded-full"
                            />
                          </motion.div>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-medium text-slate-300">
                        Calls Today
                      </div>
                    </div>

                    {/* Avg Duration */}
                    <div className="text-center p-2 sm:p-4 bg-slate-700/30 rounded-lg sm:rounded-xl border border-slate-600/30">
                      <div className="text-lg sm:text-2xl font-bold mb-1">
                        {receptionist.avg_duration ? (
                          <motion.span
                            className="text-purple-400"
                            key={receptionist.avg_duration}
                            initial={{ scale: 1.1, opacity: 0.8 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                          >
                            {(() => {
                              const minutes = Math.round(receptionist.avg_duration / 60);
                              return minutes > 0 ? `${minutes}m` : "< 1m";
                            })()}
                          </motion.span>
                        ) : (
                          <motion.div
                            className="text-purple-400 flex items-center justify-center gap-1"
                            animate={{ opacity: [0.6, 1, 0.6] }}
                            transition={{
                              duration: 2,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                            title="AI is analyzing call patterns to provide duration insights"
                          >
                            <span className="text-xs sm:text-lg">Learning</span>
                            <motion.div
                              animate={{ rotate: 360 }}
                              transition={{
                                duration: 3,
                                repeat: Infinity,
                                ease: "linear",
                              }}
                              className="w-3 h-3"
                            >
                              <div className="w-1 h-1 bg-purple-400 rounded-full" />
                            </motion.div>
                          </motion.div>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-medium text-slate-300">
                        Avg Duration
                      </div>
                    </div>

                    {/* Total Calls */}
                    <div className="text-center p-2 sm:p-4 bg-slate-700/30 rounded-lg sm:rounded-xl border border-slate-600/30">
                      <div className="text-lg sm:text-2xl font-bold mb-1">
                        {receptionist.total_calls !== null && receptionist.total_calls !== undefined ? (
                          <motion.span
                            className="text-pink-400"
                            key={receptionist.total_calls}
                            initial={{ scale: 1.1, opacity: 0.8 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: 0.3, ease: "easeOut" }}
                          >
                            {receptionist.total_calls}
                          </motion.span>
                        ) : (
                          <motion.div
                            className="text-pink-400 flex items-center justify-center gap-1"
                            animate={{ opacity: [0.6, 1, 0.6] }}
                            transition={{
                              duration: 2,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                            title="Total call count builds as calls are processed"
                          >
                            <span className="text-xs sm:text-lg">Counting</span>
                            <motion.div
                              animate={{ scale: [1, 1.3, 1] }}
                              transition={{
                                duration: 1.5,
                                repeat: Infinity,
                                ease: "easeInOut",
                              }}
                              className="w-2 h-2 bg-pink-400 rounded-full"
                            />
                          </motion.div>
                        )}
                      </div>
                      <div className="text-xs sm:text-sm font-medium text-slate-300">
                        Total Calls
                      </div>
                    </div>
                  </div>

                  {/* Inline Workflow Section - Only show if receptionist is NOT yet approved/live */}
                  {receptionist.configuration_status && receptionist.configuration_status !== 'approved' && (() => {
                    const isPromptEngineerAssigned = Boolean(receptionist.assigned_prompt_engineer_id);
                    const isAgentConfigured = receptionist.agent_configured || false;
                    const isConfigurationInProgress = isPromptEngineerAssigned && !isAgentConfigured;
                    const isReadyForTesting = isAgentConfigured && receptionist.configuration_status === 'published';

                    return (
                      <div className="mt-6 bg-gradient-to-br from-slate-700/40 to-slate-800/40 backdrop-blur-sm rounded-2xl p-6 border border-slate-600/50 shadow-lg">
                        <h4 className="text-lg font-bold text-white mb-4 flex items-center gap-3">
                          <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center">
                            <Bot className="w-4 h-4 text-white" />
                          </div>
                          Receptionist Setup
                        </h4>
                        
                        <div className="space-y-3 relative">
                          {/* Connecting Line */}
                          <div className="absolute left-[20px] top-6 bottom-6 w-0.5 bg-gradient-to-b from-blue-500/50 to-indigo-500/50" />
                          
                          {/* Step 1: Agent Configuration */}
                          <div className={`relative pl-12 pr-4 py-3 rounded-xl transition-all duration-300 ${
                            isAgentConfigured 
                              ? 'bg-green-500/10 border border-green-500/30' 
                              : isConfigurationInProgress
                                ? 'bg-amber-500/10 border border-amber-500/30'
                                : 'bg-amber-500/10 border border-amber-500/30'
                          }`}>
                            <div className={`absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm border-2 transition-all duration-300 ${
                              isAgentConfigured 
                                ? 'bg-green-500 border-green-400 text-white' 
                                : 'bg-amber-500 border-amber-400 text-white'
                            }`}>
                              1
                              {isAgentConfigured && (
                                <div className="absolute -top-1 -right-1 w-4 h-4 bg-green-400 rounded-full flex items-center justify-center">
                                  <CheckCircle2 className="w-2.5 h-2.5 text-white" />
                                </div>
                              )}
                              {!isAgentConfigured && (
                                <div className="absolute -top-1 -right-1 w-4 h-4 bg-amber-400 rounded-full flex items-center justify-center">
                                  <Loader2 className="w-2 h-2 text-white animate-spin" />
                                </div>
                              )}
                            </div>
                            <div className="flex items-center justify-between">
                              <div>
                                <h5 className={`text-sm font-semibold mb-0.5 ${
                                  isAgentConfigured ? 'text-green-300' : 'text-amber-300'
                                }`}>
                                  Agent Configuration
                                </h5>
                                <p className="text-xs text-slate-400">
                                  {isAgentConfigured 
                                    ? 'Configuration complete' 
                                    : isConfigurationInProgress
                                      ? 'Your agent is being configured'
                                      : 'Waiting for configuration to begin'}
                                </p>
                              </div>
                              {isAgentConfigured && (
                                <div className="flex items-center gap-1.5 px-2 py-1 bg-green-500/20 text-green-300 border border-green-400/30 rounded-lg">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span className="text-xs font-semibold">Complete</span>
                                </div>
                              )}
                              {!isAgentConfigured && isConfigurationInProgress && (
                                <div className="flex items-center gap-1.5 px-2 py-1 bg-amber-500/20 text-amber-300 border border-amber-400/30 rounded-lg">
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span className="text-xs font-semibold">In Progress</span>
                                </div>
                              )}
                              {!isAgentConfigured && !isConfigurationInProgress && (
                                <div className="flex items-center gap-1.5 px-2 py-1 bg-amber-500/20 text-amber-300 border border-amber-400/30 rounded-lg">
                                  <Clock className="w-3 h-3" />
                                  <span className="text-xs font-semibold">Pending</span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Step 2: Testing */}
                          <div className={`relative pl-12 pr-4 py-3 rounded-xl transition-all duration-300 ${
                            !isAgentConfigured 
                              ? 'bg-slate-800/50 border border-slate-700/50 opacity-60' 
                              : 'bg-blue-500/10 border border-blue-500/30'
                          }`}>
                            <div className={`absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm border-2 transition-all duration-300 ${
                              !isAgentConfigured 
                                ? 'bg-slate-800 border-slate-700 text-slate-500' 
                                : 'bg-blue-600 border-blue-500 text-white'
                            }`}>
                              2
                            </div>
                            <div className="flex flex-col gap-3">
                              <div>
                                <h5 className={`text-sm font-semibold mb-0.5 ${
                                  !isAgentConfigured ? 'text-slate-500' : 'text-blue-300'
                                }`}>
                                  Test Your Receptionist
                                </h5>
                                <p className="text-xs text-slate-400">
                                  {isReadyForTesting 
                                    ? 'Ready for testing - call the number below' 
                                    : 'Complete Step 1 first'}
                                </p>
                              </div>
                              {isReadyForTesting && (
                                <div className="flex flex-col gap-3">
                                  <div className="flex items-center gap-2 p-3 bg-blue-500/10 border border-blue-400/30 rounded-lg">
                                    <Phone className="w-4 h-4 text-blue-300" />
                                    <div>
                                      <div className="text-xs text-blue-300 font-medium">Test Number</div>
                                      <div className="font-mono text-sm text-white font-bold">{formatPhoneNumber(receptionist.phone_number || '')}</div>
                                    </div>
                                  </div>
                                  <div className="text-xs text-blue-300 font-medium">
                                    Please call this number to test your receptionist
                                  </div>
                                  <div className="flex gap-2">
                                    <button
                                      onClick={async () => {
                                        try {
                                          const token = localStorage.getItem("jwt_token");
                                          await axios.post(
                                            `/api/v1/telephony/receptionists/${receptionist.id}/approve`,
                                            { organizationId: organization.id },
                                            {
                                              headers: {
                                                Authorization: `Bearer ${token}`,
                                                "X-Organization-ID": organization.id,
                                              },
                                            }
                                          );
                                          fetchReceptionists();
                                        } catch (error) {
                                          console.error("Error approving receptionist:", error);
                                        }
                                      }}
                                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-500 border border-green-500 transition-all duration-200"
                                    >
                                      <CheckCircle2 className="w-4 h-4" />
                                      <span className="text-sm font-semibold">Approve</span>
                                    </button>
                                    <button
                                      onClick={async () => {
                                        const notes = prompt("Please describe what changes you'd like:");
                                        if (!notes) return;
                                        
                                        try {
                                          const token = localStorage.getItem("jwt_token");
                                          await axios.post(
                                            `/api/v1/telephony/receptionists/${receptionist.id}/request-changes`,
                                            { organizationId: organization.id, notes },
                                            {
                                              headers: {
                                                Authorization: `Bearer ${token}`,
                                                "X-Organization-ID": organization.id,
                                              },
                                            }
                                          );
                                          fetchReceptionists();
                                        } catch (error) {
                                          console.error("Error requesting changes:", error);
                                        }
                                      }}
                                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-amber-500/20 text-amber-300 rounded-lg hover:bg-amber-500/30 border border-amber-400/30 transition-all duration-200"
                                    >
                                      <AlertCircle className="w-4 h-4" />
                                      <span className="text-sm font-semibold">Request Changes</span>
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </motion.div>
            ))
          )}
        </motion.div>

        {/* Creation Wizard */}
        <AnimatePresence>
          {isCreating && (
            <ReceptionistCreationWizard
              organization={organization}
              editingReceptionist={editingReceptionist}
              onClose={() => {
                setIsCreating(false);
                setEditingReceptionist(null);
              }}
              onSuccess={handleCreationSuccess}
            />
          )}
        </AnimatePresence>

        {/* Configuration Modal */}
        <AnimatePresence>
          {configuringReceptionist && (
            <ReceptionistConfigurationModal
              isOpen={!!configuringReceptionist}
              onClose={() => setConfiguringReceptionist(null)}
              receptionist={configuringReceptionist}
              onSuccess={handleConfigurationSuccess}
            />
          )}
        </AnimatePresence>

        {/* Analytics Modal */}
        <ReceptionistAnalytics
          isOpen={showAnalytics}
          onClose={() => setShowAnalytics(false)}
          receptionistId={analyticsReceptionist?.id}
          receptionistName={analyticsReceptionist?.name}
        />

        {/* Voicemail Modal */}
        <AnimatePresence>
          {showVoicemail && voicemailReceptionist && (
            <VoicemailModal
              isOpen={showVoicemail}
              onClose={() => {
                setShowVoicemail(false);
                setVoicemailReceptionist(null);
              }}
              receptionist={voicemailReceptionist}
            />
          )}
        </AnimatePresence>

        {/* Call History Modal */}
        <AnimatePresence>
          {showCallHistory && callHistoryReceptionist && (
            <ReceptionistCallHistoryModal
              isOpen={showCallHistory}
              onClose={() => {
                setShowCallHistory(false);
                setCallHistoryReceptionist(null);
              }}
              receptionistId={callHistoryReceptionist.id}
              receptionistName={callHistoryReceptionist.name}
              transcriptSummaryEnabled={callHistoryReceptionist.receptionist_config_summary?.transcript_summary_enabled ?? true}
            />
          )}
        </AnimatePresence>

        {/* Configure Agent Modal */}
        {receptionistToConfig && (
          <ConfigureAgentModal
            isOpen={showConfigureModal}
            onClose={() => {
              setShowConfigureModal(false);
              setReceptionistToConfig(null);
            }}
            campaign={{
              id: receptionistToConfig.id,
              name: receptionistToConfig.name,
              organization: {
                id: receptionistToConfig.organization_id,
                name: organization?.name || '',
                industry: ''
              }
            }}
            entityType="receptionist"
            onSuccess={() => {
              setShowConfigureModal(false);
              setReceptionistToConfig(null);
              fetchReceptionists();
            }}
          />
        )}

        {/* Enhanced Error Message */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            className="flex items-center gap-3 p-6 bg-red-500/20 border border-red-400/50
                     text-red-300 rounded-2xl backdrop-blur-sm shadow-lg"
          >
            <motion.div
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 0.5 }}
            >
              <AlertCircle className="w-6 h-6 flex-shrink-0" />
            </motion.div>
            <p className="text-base font-medium">{error}</p>
            <motion.button
              onClick={() => setError(null)}
              whileHover={{ scale: 1.1, rotate: 90 }}
              whileTap={{ scale: 0.9 }}
              className="ml-auto p-2 hover:bg-red-500/30 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </motion.button>
          </motion.div>
        )}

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
                      You need to meet the following requirements before creating an AI receptionist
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

        {/* Change Phone Number Modal */}
        {showChangePhoneModal && changePhoneReceptionist && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl border border-slate-700 shadow-2xl w-full max-w-md overflow-hidden"
            >
              {/* Header */}
              <div className="px-6 py-4 border-b border-slate-700 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center">
                    <Phone className="w-5 h-5 text-cyan-400" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">Change Phone Number</h3>
                    <p className="text-sm text-slate-400">{changePhoneReceptionist.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setShowChangePhoneModal(false);
                    setChangePhoneReceptionist(null);
                  }}
                  className="p-2 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Content */}
              <div className="p-6">
                {/* Current Number */}
                <div className="mb-4">
                  <label className="block text-sm font-medium text-slate-400 mb-1">Current Number</label>
                  <div className="px-4 py-2.5 bg-slate-700/50 border border-slate-600 rounded-xl font-mono text-white">
                    {formatPhoneNumber(changePhoneReceptionist.phone_number || '')}
                  </div>
                </div>

                {/* New Number Selection */}
                <div className="mb-6">
                  <label className="block text-sm font-medium text-slate-400 mb-1">Select New Number</label>
                  {loadingPhoneNumbers ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
                    </div>
                  ) : availablePhoneNumbers.length === 0 ? (
                    <div className="px-4 py-6 bg-amber-500/10 border border-amber-500/30 rounded-xl text-center">
                      <AlertCircle className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                      <p className="text-amber-200 font-medium">No Available Numbers</p>
                      <p className="text-amber-200/70 text-sm mt-1">
                        All phone numbers are currently assigned. Purchase more numbers to continue.
                      </p>
                    </div>
                  ) : (
                    <select
                      value={selectedNewPhoneId}
                      onChange={(e) => setSelectedNewPhoneId(e.target.value)}
                      className="w-full px-4 py-2.5 bg-slate-700 border border-slate-600 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500"
                    >
                      <option value="">Select a phone number...</option>
                      {availablePhoneNumbers.map((phone) => (
                        <option key={phone.id} value={phone.id}>
                          {formatPhoneNumber(phone.phone_number)}
                          {phone.friendly_name ? ` - ${phone.friendly_name}` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Error Message */}
                {changePhoneError && (
                  <div className="mb-4 px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
                    <p className="text-red-200 text-sm">{changePhoneError}</p>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={() => {
                      setShowChangePhoneModal(false);
                      setChangePhoneReceptionist(null);
                    }}
                    className="flex-1 px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleChangePhoneNumber}
                    disabled={!selectedNewPhoneId || changingPhone}
                    className="flex-1 px-4 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-700 hover:to-blue-700 
                             disabled:from-slate-600 disabled:to-slate-600 disabled:cursor-not-allowed
                             text-white font-semibold rounded-xl transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
                  >
                    {changingPhone ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Changing...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Change Number</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
}
