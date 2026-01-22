import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Play,
  Pause,
  Square,
  Plus,
  BarChart3,
  Users,
  Phone,
  Clock,
  Settings,
  TrendingUp,
  AlertCircle,
  Loader2,
  RefreshCcw,
  Target,
  X,
  Rocket,
  ArrowRight,
  MessageCircle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Filter,
  ArrowUpDown,
  Wrench,
  DollarSign,
} from "lucide-react";
import { useOrganization } from "../lib/context";
import { useAuth } from "../lib/auth";
import { useTheme } from "../contexts/ThemeContext";
import axios from "../lib/axiosConfig";
import { motion } from "framer-motion";
import { CreateCampaignModal } from "./CreateCampaignModal";
import { CampaignTitle } from "./CampaignTitle";
import { KpiCard } from "./KpiCard";
import { CampaignSettingsModal } from "./CampaignSettingsModal";
import { useInterval } from "../hooks/useInterval";
import { CampaignAnalyticsModal } from "./CampaignAnalyticsModal";
import CampaignLeadsModal from "./CampaignLeadsModal";
import { DraftCampaignManager } from "./DraftCampaignManager";
import { normalizeAnalytics, DEFAULT_ANALYTICS } from "../models/analytics";
import { CampaignSkeleton } from "./CampaignSkeleton";
import { ConfigureAgentModal } from "./ConfigureAgentModal";
import { CampaignTransferHistoryModal } from "./CampaignTransferHistoryModal";
import { OutboundUpsellModal } from "./OutboundUpsellModal";
import { planDetectionAPI } from "../services/planDetectionApi";
import { io, Socket } from 'socket.io-client';

interface Campaign {
  id: string;
  name: string;
  description: string;
  status: "draft" | "active" | "paused" | "completed" | "cancelled";
  max_attempts: number;
  attempt_spacing_minutes: number;
  dialing_window_start: string;
  dialing_window_end: string;
  auto_flag_threshold: number;
  created_at: string;
  campaign_agent_id?: string | null;
}

interface CampaignProgress {
  totalLeads: number;
  leadsAttempted: number;
  leadsCompleted: number;
  leadsInProgress: number;
  leadsRemaining: number;
  maxAttempts: number;
  completionPercentage: number;
  totalCalls: number;
  averageCallDuration: number;
  intentIdentified: number;
  transfersCompleted: number;
}

interface CampaignStats {
  total_leads: number;
  leads_called: number;
  leads_contacted: number;
  success_rate: number;
  calls_today: number;
  active_calls: number;
  avg_call_duration: number;
  completion_percentage: number;
}

interface CampaignDashboardProps {
  onCampaignStatusChange?: (hasOngoing: boolean) => void;
}

export function CampaignDashboard({ onCampaignStatusChange }: CampaignDashboardProps = {}) {
  const navigate = useNavigate();
  const { organization } = useOrganization();
  const { systemRole } = useAuth();
  const { theme } = useTheme();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [draftCampaign, setDraftCampaign] = useState<Campaign | null>(null);
  const [activeCampaign, setActiveCampaign] = useState<Campaign | null>(null);
  const [campaignStats, setCampaignStats] = useState<CampaignStats | null>(
    null,
  );
  const [campaignProgress, setCampaignProgress] =
    useState<CampaignProgress | null>(null);
  const [progressLoading, setProgressLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [showLeadsModal, setShowLeadsModal] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [showTransferHistoryModal, setShowTransferHistoryModal] = useState(false);
  const [campaignToConfig, setCampaignToConfig] = useState<Campaign | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [showStopConfirmation, setShowStopConfirmation] = useState(false);
  const [campaignToStop, setCampaignToStop] = useState<string | null>(null);
  const [pendingResumeId, setPendingResumeId] = useState<string | null>(null);
  const [pendingPauseId, setPendingPauseId] = useState<string | null>(null);
  const [showRequirementsModal, setShowRequirementsModal] = useState(false);
  const [showBalanceErrorModal, setShowBalanceErrorModal] = useState(false);
  const [balanceErrorMessage, setBalanceErrorMessage] = useState<string>('');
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
  
  // Check if user can configure agents (master_admin or prompt_engineer)
  const canConfigureAgent = systemRole === 'master_admin' || systemRole === 'prompt_engineer';
  
  // Socket.IO for real-time campaign updates
  const socketRef = useRef<Socket | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const activeCampaignIdRef = useRef<string | null>(null);
  
  // Pagination, Search, and Filtering State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const searchTerm = "";
  const statusFilter = "all";
  const dateFilter = "all";
  const [sortBy, setSortBy] = useState<"name" | "created_at" | "status">("created_at");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);
  const [allCampaignsExpanded, setAllCampaignsExpanded] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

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
          setRequirementsCheck(prev => ({ ...prev, loading: false, meetsAllRequirements: false }));
        }
      } catch (error) {
        console.error('Error checking balance requirements:', error);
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

  // Socket.IO connection setup for real-time campaign updates
  useEffect(() => {
    const token = localStorage.getItem('jwt_token');
    if (!token) return;

    // Connect to Socket.IO with correct path
    const socketUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';
    const socket = io(socketUrl, {
      path: '/api/v1/socket.io/',
      auth: {
        token: token ? `Bearer ${token}` : ''
      },
      transports: ['websocket', 'polling']
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      console.log('[CampaignDashboard] Socket.IO connected');
      setSocketConnected(true);
    });

    socket.on('disconnect', (reason) => {
      console.log('[CampaignDashboard] Socket.IO disconnected:', reason);
      setSocketConnected(false);
    });

    socket.on('connect_error', (error) => {
      console.error('[CampaignDashboard] Socket.IO connection error:', error);
      setSocketConnected(false);
    });

    // Listen for campaign progress updates
    socket.on('campaign:progress', (data) => {
      console.log('[CampaignDashboard] Received campaign progress update:', data);
      if (activeCampaignIdRef.current === data.campaignId) {
        setCampaignProgress(data.progress);
      }
    });

    // Listen for campaign stats updates
    socket.on('campaign:stats', (data) => {
      console.log('[CampaignDashboard] Received campaign stats update:', data);
      if (activeCampaignIdRef.current === data.campaignId) {
        setCampaignStats(data.stats);
      }
    });

    // Listen for combined campaign updates
    socket.on('campaign:update', (data) => {
      console.log('[CampaignDashboard] Received campaign update:', data);
      if (activeCampaignIdRef.current === data.campaignId) {
        if (data.progress) setCampaignProgress(data.progress);
        if (data.stats) setCampaignStats(data.stats);
      }
    });

    // Listen for campaign status changes
    socket.on('campaign:status-change', (data) => {
      console.log('[CampaignDashboard] Campaign status changed:', data);
      if (activeCampaignIdRef.current === data.campaignId) {
        // Refresh campaigns to get latest status
        fetchCampaigns(false);
      }
    });

    // Cleanup on unmount
    return () => {
      console.log('[CampaignDashboard] Disconnecting Socket.IO');
      socket.disconnect();
      socketRef.current = null;
    };
  }, []); // Only run once on mount

  // Join/leave campaign rooms when active campaign changes
  useEffect(() => {
    // Update ref to track current active campaign ID for Socket.IO listeners
    activeCampaignIdRef.current = activeCampaign?.id || null;

    const socket = socketRef.current;
    if (!socket || !socket.connected) return;

    if (activeCampaign?.id) {
      console.log('[CampaignDashboard] Joining campaign room:', activeCampaign.id);
      socket.emit('join-campaign', activeCampaign.id);
      
      // Initial fetch when joining a campaign (parallel fetch)
      Promise.all([
        fetchCampaignProgress(activeCampaign.id),
        fetchCampaignStats(activeCampaign.id)
      ]);
    }

    // Cleanup: leave room when campaign changes or unmounts
    return () => {
      if (activeCampaign?.id) {
        console.log('[CampaignDashboard] Leaving campaign room:', activeCampaign.id);
        socket.emit('leave-campaign', activeCampaign.id);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCampaign?.id]);

  // Use custom interval hook for more reliable polling
  useEffect(() => {
    if (organization?.id) {
      fetchCampaigns();

      // Set up auto-refresh interval (every 60 seconds)
      const interval = setInterval(() => {
        fetchCampaigns(false);
      }, 60000);

      return () => {
        clearInterval(interval);
      };
    }
  }, [organization?.id]);

  // Fallback polling ONLY if Socket.IO is disconnected (30-second interval instead of 300ms)
  // This provides data continuity if WebSocket connection fails
  useInterval(
    () => {
      if (activeCampaign?.id && !socketConnected) {
        console.log('[CampaignDashboard] Socket.IO disconnected, using fallback polling');
        Promise.all([
          fetchCampaignProgress(activeCampaign.id),
          fetchCampaignStats(activeCampaign.id)
        ]);
      }
    },
    activeCampaign && !socketConnected ? 30000 : null,
  ); // Poll every 30 seconds ONLY when Socket.IO is disconnected

  // Clear pendingResumeId when database confirms campaign is active
  useEffect(() => {
    if (pendingResumeId && activeCampaign?.id === pendingResumeId && activeCampaign.status === 'active') {
      console.log('[CampaignDashboard] Database confirmed active, clearing pendingResumeId');
      setPendingResumeId(null);
      setActionLoading(null);
    }
  }, [activeCampaign?.status, pendingResumeId]);

  // Clear pendingPauseId when database confirms campaign is paused
  useEffect(() => {
    if (pendingPauseId && activeCampaign?.id === pendingPauseId && activeCampaign.status === 'paused') {
      console.log('[CampaignDashboard] Database confirmed paused, clearing pendingPauseId');
      setPendingPauseId(null);
      setActionLoading(null);
    }
  }, [activeCampaign?.status, pendingPauseId]);

  const fetchCampaigns = useCallback(async (showLoadingState = true) => {
    if (!organization?.id) return;

    try {
      if (showLoadingState) {
        setLoading(true);
      }
      setError(null);
      const token = localStorage.getItem("jwt_token");

      if (!token) {
        throw new Error("No authentication token found");
      }

      console.log(
        "[CampaignDashboard] Fetching campaigns for org:",
        organization.id,
      );

      // Create headers for all requests
      const headers = {
        Authorization: `Bearer ${token}`,
        "X-Organization-ID": organization.id,
        "Content-Type": "application/json",
      };

      // Create all fetch promises to run concurrently
      const fetchPromises = [
        // 1. Fetch draft campaigns (may fail for non-admin users - gracefully handle)
        axios.get("/api/v1/campaigns/draft/current", { headers }).catch(error => {
          // If 403 Forbidden, customer doesn't have access to drafts - return empty
          if (error.response?.status === 403) {
            console.log("[CampaignDashboard] Draft endpoint forbidden (customer user)");
            return { data: { success: true, draftCampaigns: [] } };
          }
          throw error;
        }),

        // 2. Fetch campaigns - use published endpoint for customers, all campaigns for admins
        // Try admin endpoint first, fallback to published if permission denied
        axios.get("/api/v1/campaigns", { headers }).catch(error => {
          // If 403 Forbidden, try customer endpoint
          if (error.response?.status === 403) {
            console.log("[CampaignDashboard] Admin endpoint forbidden, trying customer endpoint");
            return axios.get("/api/v1/campaigns/published", { headers });
          }
          throw error;
        }),
      ];

      // Execute all requests concurrently
      const results = await Promise.allSettled(fetchPromises);

      console.log(
        "[CampaignDashboard] All API requests completed:",
        results.map((r) => r.status),
      );

      // Process draft campaign result
      let draftCampaign = null;
      if (results[0].status === "fulfilled") {
        const draftResponse = results[0].value;
        console.log(
          "[CampaignDashboard] Draft response status:",
          draftResponse.status,
          "",
        );

        if (draftResponse.data) {
          const draftData = draftResponse.data;
          console.log("[CampaignDashboard] Draft campaign data:", draftData);

          // Handle the actual response structure: { success: true, draftCampaigns: [...] }
          if (
            draftData &&
            draftData.success &&
            draftData.draftCampaigns &&
            draftData.draftCampaigns.length > 0
          ) {
            draftCampaign = draftData.draftCampaigns[0]; // Get the first (and typically only) draft campaign
          }
        }
      } else {
        console.error(
          "[CampaignDashboard] Failed to fetch draft campaign:",
          results[0].reason,
        );
      }

      // Process all campaigns result
      let campaignsArray = [];
      if (results[1].status === "fulfilled") {
        const allCampaignsResponse = results[1].value;
        console.log(
          "[CampaignDashboard] All campaigns response status:",
          allCampaignsResponse.status,
          "",
        );

        if (allCampaignsResponse.data) {
          const allCampaignsData = allCampaignsResponse.data;
          console.log("[CampaignDashboard] Parsed data:", allCampaignsData);

          // Process campaign data
          if (Array.isArray(allCampaignsData)) {
            campaignsArray = allCampaignsData;
          } else if (
            allCampaignsData &&
            Array.isArray(allCampaignsData.campaigns)
          ) {
            campaignsArray = allCampaignsData.campaigns;
          } else if (allCampaignsData && Array.isArray(allCampaignsData.data)) {
            campaignsArray = allCampaignsData.data;
          } else {
            console.warn(
              "[CampaignDashboard] Unexpected data format:",
              allCampaignsData,
            );
            campaignsArray = [];
          }
        } else {
          throw new Error("Failed to fetch campaigns");
        }
      } else {
        console.error(
          "[CampaignDashboard] Failed to fetch all campaigns:",
          results[1].reason,
        );
        throw new Error("Failed to fetch campaigns");
      }

      setCampaigns(campaignsArray);

      // Set draft campaign - either from dedicated endpoint or fallback to finding in all campaigns
      if (draftCampaign) {
        setDraftCampaign(draftCampaign);
      } else {
        // Fallback: find draft in all campaigns
        const draft = campaignsArray.find(
          (c: Campaign) => c.status === "draft",
        );
        setDraftCampaign(draft || null);
      }

      // Find active campaign
      const active = campaignsArray.find(
        (c: Campaign) => c.status === "active" || c.status === "paused",
      );
      console.log(
        "[CampaignDashboard] Campaigns fetched. Active:",
        active?.name,
        "Draft:",
        draftCampaign?.name,
      );
      setActiveCampaign(active || null);

      if (active) {
        // Fetch stats and progress in parallel
        Promise.all([
          fetchCampaignProgress(active.id),
          fetchCampaignStats(active.id)
        ]);
      }
    } catch (error) {
      console.error("Error fetching campaigns:", error);
      setError(
        error instanceof Error ? error.message : "Failed to load campaigns",
      );
    } finally {
      setLoading(false);
    }
  }, [organization?.id]);

  const fetchCampaignProgress = useCallback(async (
    campaignId: string,
    showLoadingState = false,
  ) => {
    if (!organization?.id || !campaignId) return;

    // Use a lightweight fetch that doesn't trigger loading states
    try {
      if (showLoadingState) {
        setProgressLoading(true);
      }
      const token = localStorage.getItem("jwt_token");

      if (!token) {
        console.error("No authentication token found");
        return;
      }

      const response = await axios.get(
        `/api/v1/campaigns/${campaignId}/progress`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Organization-ID": organization.id,
            "Content-Type": "application/json",
          },
        },
      );

      const data = response.data;

      if (data.success && data.progress) {
        setCampaignProgress(data.progress);
      }
    } catch (error) {
      console.error("Error fetching campaign progress:", error);
    } finally {
      setProgressLoading(false);
    }
  }, [organization?.id]);

  const fetchCampaignStats = useCallback(async (
    campaignId?: string,
    showLoadingState = false,
  ) => {
    if (!activeCampaign && !campaignId) return;

    try {
      if (showLoadingState) {
        setLoading(true);
      }
      const token = localStorage.getItem("jwt_token");
      const id = campaignId || activeCampaign?.id;

      const response = await axios.get(`/api/v1/campaigns/${id}/stats`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Organization-ID": organization?.id || "",
          "Content-Type": "application/json",
        },
      });

      const rawStats = response.data;
      const normalizedStats = normalizeAnalytics(rawStats);
      setCampaignStats(normalizedStats);
    } catch (error) {
      console.error("Error fetching campaign stats:", error);
      setCampaignStats(DEFAULT_ANALYTICS);
    } finally {
      if (showLoadingState) {
        setLoading(false);
      }
    }
  }, [activeCampaign?.id, organization?.id]);

  const handleCampaignAction = useCallback(async (
    action: "launch" | "pause" | "resume" | "complete",
    campaignId: string,
  ) => {
    try {
      setActionLoading(action);
      const token = localStorage.getItem("jwt_token");

      const response = await axios.post(
        `/api/v1/campaigns/${campaignId}/${action}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "X-Organization-ID": organization?.id || "",
            "Content-Type": "application/json",
          },
          timeout: 60000, // 60 seconds for campaign actions (resume starts autodialer)
        },
      );

      await fetchCampaigns(false);
    } catch (error: any) {
      console.error(`Error ${action}ing campaign:`, error);
      // Extract the actual error message from the API response
      const errorMessage = error?.response?.data?.message || `Failed to ${action} campaign`;
      
      // Clear pending states on any failure to reset button animations
      if (action === 'resume') {
        setPendingResumeId(null);
      } else if (action === 'pause') {
        setPendingPauseId(null);
      }
      
      // Check if this is a balance-related error for resume/launch actions
      const isBalanceError = errorMessage.toLowerCase().includes('balance') || 
                             errorMessage.toLowerCase().includes('insufficient') ||
                             errorMessage.toLowerCase().includes('funds');
      
      if ((action === 'resume' || action === 'launch') && isBalanceError) {
        // Show the balance error modal instead of the generic error toast
        setBalanceErrorMessage(errorMessage);
        setShowBalanceErrorModal(true);
      } else {
        setError(errorMessage);
      }
    } finally {
      setActionLoading(null);
    }
  }, [organization?.id, fetchCampaigns]);

  const handleResumeClick = useCallback((campaignId: string) => {
    // Don't allow resume if pause is in progress (animation not complete)
    if (pendingPauseId) {
      console.log('[CampaignDashboard] Ignoring resume - pause animation in progress');
      return;
    }
    
    // Set pending resume to trigger animation AND immediately resume the campaign
    // Animation plays in parallel while campaign starts - no more waiting!
    setPendingResumeId(campaignId);
    setActionLoading("resume");
    handleCampaignAction("resume", campaignId);
  }, [pendingPauseId, handleCampaignAction]);

  const handlePowerUpComplete = useCallback(() => {
    // Animation complete - campaign is already resuming, nothing to do
    // pendingResumeId will be cleared when database confirms active status
  }, []);

  const handlePauseClick = useCallback((campaignId: string) => {
    // Don't allow pause if resume is in progress (animation not complete)
    if (pendingResumeId) {
      console.log('[CampaignDashboard] Ignoring pause - resume animation in progress');
      return;
    }
    
    // Set pending pause to trigger power-down animation AND immediately pause the campaign
    // Animation plays in parallel while campaign pauses - no more waiting!
    setPendingPauseId(campaignId);
    setActionLoading("pause");
    handleCampaignAction("pause", campaignId);
  }, [pendingResumeId, handleCampaignAction]);

  const handlePowerDownComplete = useCallback(() => {
    // Animation complete - campaign is already pausing, nothing to do
    // pendingPauseId will be cleared when database confirms paused status
  }, []);

  const handleStopCampaign = useCallback((campaignId: string) => {
    setCampaignToStop(campaignId);
    setShowStopConfirmation(true);
  }, []);

  const confirmStopCampaign = useCallback(async () => {
    if (campaignToStop) {
      await handleCampaignAction("complete", campaignToStop);
      setShowStopConfirmation(false);
      setCampaignToStop(null);
    }
  }, [campaignToStop, handleCampaignAction]);

  const handleDeleteCampaign = useCallback(async (campaignId: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this campaign? This action cannot be undone.",
      )
    ) {
      return;
    }

    try {
      setActionLoading("delete");
      const token = localStorage.getItem("jwt_token");

      const response = await axios.delete(`/api/v1/campaigns/${campaignId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "X-Organization-ID": organization?.id || "",
          "Content-Type": "application/json",
        },
      });

      await fetchCampaigns();
    } catch (error) {
      console.error("Error deleting campaign:", error);
      setError("Failed to delete campaign");
    } finally {
      setActionLoading(null);
    }
  }, [organization?.id, fetchCampaigns]);

  // Handle create campaign button click - check requirements first
  const handleCreateCampaignClick = () => {
    // Block if still loading (null) or explicitly no access (false)
    if (hasOutboundAccess !== true) {
      // If still loading, don't show upsell yet - just block
      if (hasOutboundAccess === null) {
        return;
      }
      setShowUpsellModal(true);
      return;
    }
    if (!requirementsCheck.loading && !requirementsCheck.meetsAllRequirements) {
      setShowRequirementsModal(true);
    } else {
      setShowCreateModal(true);
    }
  };

  const getStatusColor = (status: string) => {
    if (theme === 'light') {
      switch (status) {
        case "active":
          return "bg-emerald-100 text-emerald-700 border-emerald-300";
        case "paused":
          return "bg-amber-100 text-amber-700 border-amber-300";
        case "completed":
          return "bg-blue-100 text-blue-700 border-blue-300";
        case "cancelled":
          return "bg-red-100 text-red-700 border-red-300";
        default:
          return "bg-gray-100 text-gray-700 border-gray-300";
      }
    }
    
    switch (status) {
      case "active":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
      case "paused":
        return "bg-amber-500/20 text-amber-300 border-amber-500/40";
      case "completed":
        return "bg-blue-500/20 text-blue-300 border-blue-500/40";
      case "cancelled":
        return "bg-red-500/20 text-red-300 border-red-500/40";
      default:
        return "bg-slate-500/20 text-slate-300 border-slate-500/40";
    }
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  // Filter, Sort, and Paginate Campaigns
  const filteredAndSortedCampaigns = useMemo(() => {
    let filtered = [...campaigns];

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(campaign =>
        campaign.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (campaign.description && campaign.description.toLowerCase().includes(searchTerm.toLowerCase()))
      );
    }

    // Apply status filter
    if (statusFilter !== "all") {
      filtered = filtered.filter(campaign => campaign.status === statusFilter);
    }

    // Apply date filter
    if (dateFilter !== "all") {
      const now = new Date();
      const filterDate = new Date();
      
      switch (dateFilter) {
        case "7days":
          filterDate.setDate(now.getDate() - 7);
          break;
        case "30days":
          filterDate.setDate(now.getDate() - 30);
          break;
        case "90days":
          filterDate.setDate(now.getDate() - 90);
          break;
      }
      
      filtered = filtered.filter(campaign => new Date(campaign.created_at) >= filterDate);
    }

    // Apply sorting
    filtered.sort((a, b) => {
      let comparison = 0;
      
      switch (sortBy) {
        case "name":
          comparison = a.name.localeCompare(b.name);
          break;
        case "created_at":
          comparison = new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          break;
        case "status":
          comparison = a.status.localeCompare(b.status);
          break;
      }
      
      return sortOrder === "asc" ? comparison : -comparison;
    });

    return filtered;
  }, [campaigns, searchTerm, statusFilter, dateFilter, sortBy, sortOrder]);

  // Calculate pagination
  const totalPages = Math.ceil(filteredAndSortedCampaigns.length / itemsPerPage);
  const paginatedCampaigns = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    return filteredAndSortedCampaigns.slice(startIndex, endIndex);
  }, [filteredAndSortedCampaigns, currentPage, itemsPerPage]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, dateFilter]);

  // Check if there's any ongoing campaign (draft, active, or paused) - only 1 campaign allowed at a time
  const hasOngoingCampaign = useMemo(() => {
    return !!(activeCampaign || draftCampaign || campaigns.some(c => 
      c.status === 'draft' || c.status === 'active' || c.status === 'paused'
    ));
  }, [activeCampaign, draftCampaign, campaigns]);

  // Notify parent component when campaign status changes (only after initial load)
  useEffect(() => {
    if (!loading) {
      onCampaignStatusChange?.(hasOngoingCampaign);
    }
  }, [hasOngoingCampaign, loading, onCampaignStatusChange]);

  const handleSort = (column: "name" | "created_at" | "status") => {
    if (sortBy === column) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortBy(column);
      setSortOrder("desc");
    }
  };

  const handleCampaignClick = (campaign: Campaign) => {
    setSelectedCampaign(campaign);
    setShowDetailsModal(true);
  };

  if (loading) {
    return <CampaignSkeleton />;
  }

  return (
    <div className="space-y-8">
      {/* Background Effects */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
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

      {/* Draft Campaign Manager - Now at the top */}
      {draftCampaign && (
        <DraftCampaignManager
          campaign={draftCampaign}
          onRefresh={fetchCampaigns}
        />
      )}

      {/* Active Campaign Status Section */}
      {activeCampaign && (
        <div
          className={`${theme === 'dark' ? 'bg-slate-800/50 border-slate-700/50' : 'bg-white/80 border-gray-200/70'} backdrop-blur-xl rounded-2xl border p-4 sm:p-6 md:p-8 
                      shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                      hover:shadow-[0_16px_48px_rgba(0,0,0,0.5)]
                      transition-all duration-300`}
        >
          <div className="flex flex-col md:flex-row items-center md:justify-between gap-6 mb-8">
            <CampaignTitle
              name={activeCampaign.name}
              state={
                pendingResumeId ? "active" : 
                pendingPauseId ? "paused" : 
                (activeCampaign.status as "paused" | "active" | "completed" | "draft")
              }
              onPowerUpComplete={handlePowerUpComplete}
              onPowerDownComplete={handlePowerDownComplete}
            />

            <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2 w-full sm:w-auto justify-items-stretch">
              {/* Primary Actions - Unified Cyan Ghost Style */}
              <motion.button
                onClick={() => setShowAnalyticsModal(true)}
                whileHover={{ scale: 1.02, backgroundColor: 'rgba(6, 182, 212, 0.15)' }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-cyan-400 
                         bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 hover:border-cyan-400/50
                         rounded-lg transition-all duration-200 backdrop-blur-sm"
                title="View campaign analytics and insights"
              >
                <BarChart3 className="w-4 h-4" />
                Analytics
              </motion.button>
              <motion.button
                onClick={() => setShowLeadsModal(true)}
                whileHover={{ scale: 1.02, backgroundColor: 'rgba(6, 182, 212, 0.15)' }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-cyan-400 
                         bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 hover:border-cyan-400/50
                         rounded-lg transition-all duration-200 backdrop-blur-sm"
                title="Manage campaign leads"
              >
                <Users className="w-4 h-4" />
                Leads
              </motion.button>
              <motion.button
                onClick={() => setShowSettingsModal(true)}
                whileHover={{ scale: 1.02, backgroundColor: 'rgba(6, 182, 212, 0.15)' }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-cyan-400 
                         bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 hover:border-cyan-400/50
                         rounded-lg transition-all duration-200 backdrop-blur-sm"
                title="Configure campaign settings"
              >
                <Settings className="w-4 h-4" />
                Settings
              </motion.button>

              {/* Semantic Action Buttons */}
              {activeCampaign.status === "active" ? (
                <motion.button
                  onClick={() =>
                    handlePauseClick(activeCampaign.id)
                  }
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-amber-400 
                           bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 hover:border-amber-400/50
                           rounded-lg transition-all duration-200 backdrop-blur-sm"
                  title="Pause campaign"
                >
                  {actionLoading === "pause" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                  Pause
                </motion.button>
              ) : activeCampaign.status === "paused" ? (
                <motion.button
                  onClick={() =>
                    handleResumeClick(activeCampaign.id)
                  }
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-emerald-400 
                           bg-gradient-to-r from-emerald-500/20 to-cyan-500/20 hover:from-emerald-500/30 hover:to-cyan-500/30
                           border border-emerald-500/40 hover:border-emerald-400/60
                           rounded-lg transition-all duration-200 backdrop-blur-sm shadow-lg shadow-emerald-500/10"
                  title="Resume campaign"
                  disabled={!!pendingResumeId}
                >
                  {actionLoading === "resume" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  Resume
                </motion.button>
              ) : null}

              <motion.button
                onClick={() => handleStopCampaign(activeCampaign.id)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-rose-400 
                         bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 hover:border-rose-400/50
                         rounded-lg transition-all duration-200 backdrop-blur-sm"
                title="Stop campaign permanently"
              >
                {actionLoading === "complete" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
                Stop
              </motion.button>
            </div>
          </div>

          {/* Enhanced Real-time Stats - Always visible with skeleton loading */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6 mb-8">
            {(campaignProgress || campaignStats) ? (
              <>
                <KpiCard
                  label="Total Calls"
                  value={
                    campaignProgress
                      ? campaignProgress.totalCalls
                      : campaignStats?.calls_today || 0
                  }
                  gradient="from-cyan-400 to-blue-500"
                  icon={Phone}
                />
                <KpiCard
                  label="Intent Identified"
                  value={
                    campaignProgress
                      ? campaignProgress.intentIdentified
                      : 0
                  }
                  gradient="from-cyan-500 to-teal-400"
                  icon={TrendingUp}
                />
                <KpiCard
                  label="Transfers"
                  value={
                    campaignProgress
                      ? campaignProgress.transfersCompleted
                      : 0
                  }
                  gradient="from-blue-400 to-cyan-400"
                  icon={Target}
                  onClick={() => {
                    console.log('[CampaignDashboard] Transfers clicked. activeCampaign:', activeCampaign);
                    console.log('[CampaignDashboard] Setting showTransferHistoryModal to true');
                    setShowTransferHistoryModal(true);
                  }}
                />
                <KpiCard
                  label="Avg Duration"
                  value={
                    campaignProgress
                      ? campaignProgress.averageCallDuration / 60
                      : campaignStats?.active_calls || 0
                  }
                  suffix="s"
                  decimals={2}
                  gradient="from-indigo-400 to-cyan-400"
                  icon={Clock}
                />
              </>
            ) : (
              <>
                {/* Skeleton loading states */}
                {[
                  { label: "Total Calls", gradient: "from-cyan-400 to-blue-500", icon: Phone },
                  { label: "Intent Identified", gradient: "from-cyan-500 to-teal-400", icon: TrendingUp },
                  { label: "Transfers", gradient: "from-blue-400 to-cyan-400", icon: Target },
                  { label: "Avg Duration", gradient: "from-indigo-400 to-cyan-400", icon: Clock }
                ].map((card, index) => (
                  <motion.div
                    key={card.label}
                    initial={{ opacity: 0, y: 20, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ 
                      duration: 0.5,
                      delay: index * 0.1,
                      ease: [0.22, 1, 0.36, 1]
                    }}
                    className={`p-6 ${theme === 'dark' ? 'bg-slate-800/50 border-slate-700/50' : 'bg-white/80 border-gray-200/70'} backdrop-blur-xl rounded-2xl border 
                              shadow-sm relative overflow-hidden`}
                  >
                    <div className="relative z-10">
                      <motion.div 
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ delay: 0.2 + index * 0.1, type: "spring" }}
                        className="mb-4"
                      >
                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${card.gradient} 
                                      flex items-center justify-center shadow-lg`}>
                          <card.icon className="w-6 h-6 text-white" />
                        </div>
                      </motion.div>
                      
                      <div className="text-center">
                        {/* Skeleton for value */}
                        <div className={`h-9 w-20 mx-auto ${theme === 'dark' ? 'bg-slate-700/50' : 'bg-gray-200/50'} rounded-lg animate-pulse mb-2`} />
                        
                        {/* Label */}
                        <div className={`${theme === 'dark' ? 'text-slate-200' : 'text-gray-800'} font-medium text-sm mt-1`}>
                          {card.label}
                        </div>
                      </div>
                    </div>
                    
                    {/* Shimmer effect */}
                    <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] 
                                  bg-gradient-to-r from-transparent via-white/10 to-transparent" />
                  </motion.div>
                ))}
              </>
            )}
          </div>

          {/* Enhanced Progress Bar */}
          {(campaignProgress || campaignStats) && (
            <div className={`${theme === 'dark' ? 'bg-slate-800/50 border-slate-700/50 text-white' : 'bg-white/80 border-gray-200/70 text-gray-900'} backdrop-blur-xl rounded-2xl p-6 border relative overflow-hidden`}>
              <div className="flex items-center justify-between mb-4 relative">
                <span className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                  Campaign Progress
                </span>
                {progressLoading && (
                  <Loader2 className="w-4 h-4 text-blue-400 animate-spin absolute right-0 top-1/2 -translate-y-1/2" />
                )}
                <span className={`text-sm font-medium ${theme === 'dark' ? 'text-slate-200' : 'text-gray-800'}`}>
                  {campaignProgress
                    ? `${campaignProgress.leadsAttempted} / ${campaignProgress.totalLeads} leads`
                    : `${campaignStats?.leads_called || 0} / ${campaignStats?.total_leads || 0} leads`}
                </span>
              </div>
              <div className={`relative w-full ${theme === 'dark' ? 'bg-slate-700/50' : 'bg-gray-200'} rounded-full h-4 overflow-hidden shadow-inner progress-bar`}>
                <motion.div
                  className={`absolute top-0 left-0 h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 
                           rounded-full transition-all duration-500 ease-out shadow-sm ${
                             activeCampaign.status === "active"
                               ? "moving-highlight"
                               : ""
                           }`}
                  style={{
                    width: `${
                      campaignProgress
                        ? campaignProgress.completionPercentage
                        : campaignStats?.completion_percentage || 0
                    }%`,
                  }}
                  initial={{ width: 0 }}
                  animate={{
                    width: `${
                      campaignProgress
                        ? campaignProgress.completionPercentage
                        : campaignStats?.completion_percentage || 0
                    }%`,
                  }}
                  transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
                />
                <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent rounded-full"></div>
              </div>
              <div className="flex justify-between items-center mt-3">
                <div className={`text-sm font-medium ${theme === 'dark' ? 'text-slate-100' : 'text-gray-800'}`}>
                  {campaignProgress
                    ? `${campaignProgress.completionPercentage.toFixed(1)}% complete`
                    : `${(campaignStats?.completion_percentage || 0).toFixed(1)}% complete`}
                </div>
                {campaignProgress && (
                  <div className={`text-sm ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>
                    {campaignProgress.leadsRemaining} leads remaining
                  </div>
                )}
              </div>
              {/* Detailed lead breakdown */}
              {campaignProgress && (campaignProgress.leadsCompleted !== undefined || campaignProgress.leadsInProgress !== undefined) && (
                <div className={`mt-4 pt-4 border-t ${theme === 'dark' ? 'border-slate-700/50' : 'border-gray-200'}`}>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <div className={`text-lg font-semibold ${theme === 'dark' ? 'text-emerald-400' : 'text-emerald-600'}`}>
                        {campaignProgress.leadsCompleted ?? 0}
                      </div>
                      <div className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'}`}>
                        Completed
                      </div>
                    </div>
                    <div>
                      <div className={`text-lg font-semibold ${theme === 'dark' ? 'text-amber-400' : 'text-amber-600'}`}>
                        {campaignProgress.leadsInProgress ?? 0}
                      </div>
                      <div className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'}`}>
                        Awaiting Retry
                      </div>
                    </div>
                    <div>
                      <div className={`text-lg font-semibold ${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'}`}>
                        {campaignProgress.leadsRemaining}
                      </div>
                      <div className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-gray-500'}`}>
                        Remaining
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Enhanced No Campaigns - Create New */}
      {campaigns.length === 0 && !draftCampaign && (
        <div className="relative overflow-hidden">
          {/* Hero Section */}
          <div
            className="bg-gradient-to-br from-slate-800/60 via-blue-900/30 to-indigo-900/40 
                        backdrop-blur-xl rounded-3xl border border-white/10 p-12 text-center
                        shadow-[0_20px_60px_rgba(0,0,0,0.4)]
                        hover:shadow-[0_24px_80px_rgba(59,130,246,0.3)]
                        transition-all duration-500"
          >
            {/* Animated Icon */}
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{
                duration: 0.6,
                type: "spring",
                stiffness: 200,
                damping: 15,
              }}
              className="relative mb-8"
            >
              <div
                className="w-32 h-32 mx-auto bg-gradient-to-br from-emerald-500 to-blue-600 
                           rounded-3xl flex items-center justify-center
                           shadow-[0_16px_40px_rgba(16,185,129,0.4)]
                           hover:shadow-[0_20px_50px_rgba(16,185,129,0.5)]
                           transition-all duration-300"
              >
                <Rocket className="w-16 h-16 text-white" />
              </div>
            </motion.div>

            <h3 className={`text-4xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-6 tracking-tight`}>
              Launch Your First Campaign
            </h3>
            <p className={`text-xl ${theme === 'dark' ? 'text-white/80' : 'text-gray-700'} mb-10 max-w-2xl mx-auto leading-relaxed`}>
              Transform your outreach with AI-powered campaigns that
              automatically dial leads, engage prospects, and track performance
              in real-time.
            </p>

            {/* Feature Highlights */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
              <div
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10
                            hover:bg-white/10 transition-all duration-300"
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/AI-Powered-Dialing-OutboundPageV2.png"
                  alt="AI-Powered Dialing"
                  className="w-full h-auto rounded-xl mb-4 object-cover border border-white/10"
                />
                <h4 className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                  AI-Powered Dialing
                </h4>
                <p className={`${theme === 'dark' ? 'text-white/70' : 'text-gray-700'} text-sm`}>
                  Intelligent call routing and automated conversations
                </p>
              </div>

              <div
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10
                            hover:bg-white/10 transition-all duration-300"
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/Real-Time-Analytics-OutboundPageV2.png"
                  alt="Real-time Analytics"
                  className="w-full h-auto rounded-xl mb-4 object-cover border border-white/10"
                />
                <h4 className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                  Real-time Analytics
                </h4>
                <p className={`${theme === 'dark' ? 'text-white/70' : 'text-gray-700'} text-sm`}>
                  Track performance and optimize campaigns instantly
                </p>
              </div>

              <div
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10
                            hover:bg-white/10 transition-all duration-300"
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/Smart-Targeting-OutboundPageV2.png"
                  alt="Smart Targeting"
                  className="w-full h-auto rounded-xl mb-4 object-cover border border-white/10"
                />
                <h4 className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                  Smart Targeting
                </h4>
                <p className={`${theme === 'dark' ? 'text-white/70' : 'text-gray-700'} text-sm`}>
                  Reach the right prospects at the optimal time
                </p>
              </div>
            </div>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
              <motion.button
                onClick={handleCreateCampaignClick}
                className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-emerald-600 to-blue-600 
                         text-white rounded-2xl hover:from-emerald-700 hover:to-blue-700
                         transition-all duration-200 shadow-lg hover:shadow-xl
                         text-lg font-semibold border border-white/10 cursor-pointer"
                title="Create your first campaign"
              >
                <Rocket className="w-6 h-6" />
                Create Your First Campaign
                <ArrowRight className="w-5 h-5" />
              </motion.button>

              <motion.button
                onClick={() => window.open("https://lojiq.ai/support", "_blank")}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 backdrop-blur-sm
                         text-white rounded-xl hover:bg-white/20
                         transition-all duration-200 border border-white/20
                         font-medium cursor-pointer"
                title="Get help with creating campaigns"
              >
                <MessageCircle className="w-5 h-5" />
                Need Help Getting Started?
              </motion.button>
            </div>
          </div>
        </div>
      )}

      {/* Enhanced No Active Campaign but has campaigns */}
      {campaigns.length > 0 && !activeCampaign && !draftCampaign && (
        <div className="space-y-6">
          {/* Status Card */}
          <div
            className="bg-gradient-to-br from-slate-800/60 via-amber-900/20 to-orange-900/30 
                        backdrop-blur-xl rounded-3xl border border-white/10 p-12 text-center
                        shadow-[0_20px_60px_rgba(0,0,0,0.4)]
                        hover:shadow-[0_24px_80px_rgba(245,158,11,0.3)]
                        transition-all duration-500"
          >
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ duration: 0.6, type: "spring" }}
              className="w-24 h-24 mx-auto mb-6 bg-gradient-to-br from-amber-500 to-orange-600 
                       rounded-2xl flex items-center justify-center
                       shadow-[0_16px_40px_rgba(245,158,11,0.4)]"
            >
              <Clock className="w-12 h-12 text-white" />
            </motion.div>

            <h3 className={`text-3xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-4`}>
              No Active Campaign
            </h3>
            <p className={`text-xl ${theme === 'dark' ? 'text-white/80' : 'text-gray-700'} mb-10 max-w-lg mx-auto leading-relaxed`}>
              You have ran{" "}
              <span className="font-semibold text-amber-300">
                {campaigns.length}
              </span>{" "}
              campaign{campaigns.length === 1 ? "" : "s"}. Start one now or
              create a new campaign.
            </p>

            {/* Feature Highlights */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
              <div
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10
                            hover:bg-white/10 transition-all duration-300"
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/AI-Powered-Dialing-OutboundPageV2.png"
                  alt="AI-Powered Dialing"
                  className="w-full h-auto rounded-xl mb-4 object-cover border border-white/10"
                />
                <h4 className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                  AI-Powered Dialing
                </h4>
                <p className={`${theme === 'dark' ? 'text-white/70' : 'text-gray-700'} text-sm`}>
                  Intelligent call routing and automated conversations
                </p>
              </div>

              <div
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10
                            hover:bg-white/10 transition-all duration-300"
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/Real-Time-Analytics-OutboundPageV2.png"
                  alt="Real-time Analytics"
                  className="w-full h-auto rounded-xl mb-4 object-cover border border-white/10"
                />
                <h4 className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                  Real-time Analytics
                </h4>
                <p className={`${theme === 'dark' ? 'text-white/70' : 'text-gray-700'} text-sm`}>
                  Track performance and optimize campaigns instantly
                </p>
              </div>

              <div
                className="bg-white/5 backdrop-blur-sm rounded-2xl p-6 border border-white/10
                            hover:bg-white/10 transition-all duration-300"
              >
                <img
                  src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/Smart-Targeting-OutboundPageV2.png"
                  alt="Smart Targeting"
                  className="w-full h-auto rounded-xl mb-4 object-cover border border-white/10"
                />
                <h4 className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                  Smart Targeting
                </h4>
                <p className={`${theme === 'dark' ? 'text-white/70' : 'text-gray-700'} text-sm`}>
                  Reach the right prospects at the optimal time
                </p>
              </div>
            </div>

            {/* CTA Button - Only show if no ongoing campaign */}
            {!hasOngoingCampaign && (
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <motion.button
                  onClick={handleCreateCampaignClick}
                  whileHover={{ scale: 1.05, y: -2 }}
                  whileTap={{ scale: 0.95 }}
                  className="inline-flex items-center gap-3 px-8 py-4 rounded-2xl 
                           transition-all duration-200 shadow-lg
                           text-lg font-semibold border border-white/10
                           bg-gradient-to-r from-emerald-500 to-blue-600 text-white hover:from-emerald-600 hover:to-blue-700 hover:shadow-xl"
                >
                  <Plus className="w-6 h-6" />
                  Create New Campaign
                </motion.button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Enhanced All Campaigns Table - Collapsible */}
      {campaigns.length > 0 && (
        <div
          className={`${theme === 'dark' ? 'bg-slate-800/50 border-slate-700/50' : 'bg-white/80 border-gray-200/70'} backdrop-blur-xl rounded-3xl border overflow-hidden
                      shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                      hover:shadow-[0_16px_48px_rgba(0,0,0,0.5)]
                      transition-all duration-300`}
        >
          <div 
            className={`p-4 sm:p-6 md:p-8 ${allCampaignsExpanded ? `border-b ${theme === 'dark' ? 'border-slate-600/50' : 'border-gray-200'}` : ''} ${theme === 'dark' ? 'bg-slate-800/30' : 'bg-gray-50/50'} backdrop-blur-sm cursor-pointer`}
            onClick={() => setAllCampaignsExpanded(!allCampaignsExpanded)}
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center sm:justify-between gap-4">
              <div className="flex items-center gap-3 sm:gap-4">
                <div
                  className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-purple-500/20 to-indigo-500/20 
                             rounded-2xl flex items-center justify-center
                             shadow-[0_4px_16px_rgba(147,51,234,0.3)]"
                >
                  <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6 text-purple-600" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className={`text-xl sm:text-2xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} tracking-tight`}>
                      All Campaigns
                    </h3>
                    <motion.div
                      animate={{ rotate: allCampaignsExpanded ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                      className={`p-1 rounded-lg ${theme === 'dark' ? 'bg-slate-700/50 text-slate-300' : 'bg-gray-200 text-gray-600'}`}
                    >
                      <ChevronDown className="w-4 h-4 sm:w-5 sm:h-5" />
                    </motion.div>
                  </div>
                  <p className={`text-xs sm:text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} mt-0.5 leading-relaxed`}>
                    {allCampaignsExpanded ? 'Click to collapse' : 'Click to expand'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto">
                {/* Only show New Campaign button if no ongoing campaign */}
                {!hasOngoingCampaign && (
                  <motion.button
                    onClick={(e) => { e.stopPropagation(); handleCreateCampaignClick(); }}
                    whileHover={{ scale: 1.05, y: -2 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 
                             text-white rounded-xl hover:from-blue-700 hover:to-indigo-700
                             transition-all duration-200 shadow-lg hover:shadow-xl
                             font-semibold border border-white/10 hover:border-white/20"
                  >
                    <Plus className="w-5 h-5 text-white" />
                    New Campaign
                  </motion.button>
                )}
              </div>
            </div>
          </div>

          {allCampaignsExpanded && (
          <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className={`${theme === 'dark' ? 'bg-gradient-to-r from-slate-700/40 to-slate-600/40 border-b border-slate-500/50' : 'bg-gradient-to-r from-gray-100 to-gray-50 border-b border-gray-300'}`}>
                  <th 
                    onClick={() => handleSort("name")}
                    className={`px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 text-left text-xs sm:text-sm font-bold ${theme === 'dark' ? 'text-slate-200 hover:text-white' : 'text-gray-700 hover:text-gray-900'} uppercase tracking-wider cursor-pointer transition-colors`}
                  >
                    <div className="flex items-center gap-2">
                      Campaign
                      <ArrowUpDown className="w-3 h-3 sm:w-4 sm:h-4" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort("status")}
                    className={`px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 text-left text-xs sm:text-sm font-bold ${theme === 'dark' ? 'text-slate-200 hover:text-white' : 'text-gray-700 hover:text-gray-900'} uppercase tracking-wider cursor-pointer transition-colors`}
                  >
                    <div className="flex items-center gap-2">
                      Status
                      <ArrowUpDown className="w-3 h-3 sm:w-4 sm:h-4" />
                    </div>
                  </th>
                  <th 
                    onClick={() => handleSort("created_at")}
                    className={`hidden sm:table-cell px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 text-left text-xs sm:text-sm font-bold ${theme === 'dark' ? 'text-slate-200 hover:text-white' : 'text-gray-700 hover:text-gray-900'} uppercase tracking-wider cursor-pointer transition-colors`}
                  >
                    <div className="flex items-center gap-2">
                      Created
                      <ArrowUpDown className="w-3 h-3 sm:w-4 sm:h-4" />
                    </div>
                  </th>
                  <th className={`px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 text-left text-xs sm:text-sm font-bold ${theme === 'dark' ? 'text-slate-200' : 'text-gray-700'} uppercase tracking-wider`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className={`divide-y ${theme === 'dark' ? 'divide-slate-600/30' : 'divide-gray-200'}`}>
                {paginatedCampaigns.length === 0 ? (
                  <tr>
                    <td colSpan={4} className={`px-8 py-12 text-center ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'}`}>
                      <div className="flex flex-col items-center gap-3">
                        <Filter className={`w-12 h-12 ${theme === 'dark' ? 'text-slate-500' : 'text-gray-400'}`} />
                        <p className="text-lg font-medium">No campaigns found</p>
                        <p className="text-sm">Try adjusting your search or filters</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedCampaigns.map((campaign, index) => (
                    <motion.tr
                      key={campaign.id}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: index * 0.05 }}
                      onClick={() => handleCampaignClick(campaign)}
                      whileHover={{
                        scale: 1.01,
                        backgroundColor: "rgba(51, 65, 85, 0.4)",
                        boxShadow: "0 8px 32px rgba(0, 0, 0, 0.3)",
                      }}
                      className={`${theme === 'dark' ? 'hover:bg-slate-700/40' : 'hover:bg-gray-100'} transition-all duration-300 cursor-pointer
                             border-l-2 sm:border-l-4 border-transparent hover:border-blue-400/50`}
                    >
                      <td className="px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6">
                        <motion.div
                          whileHover={{ x: 4 }}
                          transition={{ duration: 0.2 }}
                        >
                          <div className={`text-sm sm:text-base md:text-lg font-semibold ${theme === 'dark' ? 'text-white group-hover:text-blue-100' : 'text-gray-900 group-hover:text-blue-600'} transition-colors`}>
                            {campaign.name}
                          </div>
                          <div className={`text-xs sm:text-sm ${theme === 'dark' ? 'text-slate-400 group-hover:text-slate-300' : 'text-gray-600 group-hover:text-gray-700'} mt-1 transition-colors line-clamp-1`}>
                            {campaign.description || "No description"}
                          </div>
                        </motion.div>
                      </td>
                      <td className="px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 whitespace-nowrap">
                        <motion.span
                          whileHover={{ scale: 1.05 }}
                          className={`inline-flex items-center px-2 sm:px-3 md:px-4 py-1 sm:py-1.5 md:py-2 rounded-full text-xs sm:text-sm font-semibold border ${getStatusColor(campaign.status)}
                                   shadow-sm hover:shadow-md transition-all duration-200`}
                        >
                          {campaign.status.charAt(0).toUpperCase() +
                            campaign.status.slice(1)}
                        </motion.span>
                      </td>
                      <td className={`hidden sm:table-cell px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 whitespace-nowrap text-xs sm:text-sm font-medium ${theme === 'dark' ? 'text-white group-hover:text-cyan-300' : 'text-gray-900 group-hover:text-blue-600'} transition-colors`}>
                        {new Date(campaign.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-3 sm:px-6 md:px-8 py-3 sm:py-4 md:py-6 whitespace-nowrap text-xs sm:text-sm font-medium">
                        <div className="flex items-center gap-1.5 sm:gap-2 md:gap-3" onClick={(e) => e.stopPropagation()}>
                          {canConfigureAgent && (
                            <motion.button
                              onClick={() => {
                                setCampaignToConfig(campaign);
                                setShowConfigureModal(true);
                              }}
                              whileHover={{ scale: 1.1, y: -2 }}
                              whileTap={{ scale: 0.95 }}
                              className="p-1.5 sm:p-2 text-purple-400 hover:text-purple-300 hover:bg-purple-500/20 
                                     rounded-lg transition-all duration-200 shadow-sm hover:shadow-md"
                              title="Configure agent prompt & tools"
                            >
                              <Wrench className="w-4 h-4 sm:w-5 sm:h-5" />
                            </motion.button>
                          )}
                          {campaign.status === "completed" && (
                            <motion.button
                              onClick={() => handleDeleteCampaign(campaign.id)}
                              disabled={actionLoading === "delete"}
                              whileHover={{ scale: 1.1, y: -2 }}
                              whileTap={{ scale: 0.95 }}
                              className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/20 
                                     rounded-lg transition-all duration-200 shadow-sm hover:shadow-md"
                              title="Delete campaign"
                            >
                              {actionLoading === "delete" ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                              ) : (
                                <Square className="w-5 h-5" />
                              )}
                            </motion.button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className={`p-6 border-t ${theme === 'dark' ? 'border-slate-600/50 bg-slate-800/20' : 'border-gray-200 bg-gray-50/50'} backdrop-blur-sm`}>
              <div className="flex items-center justify-between">
                <div className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'}`}>
                  Page {currentPage} of {totalPages}
                </div>
                <div className="flex items-center gap-2">
                  <motion.button
                    onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                    disabled={currentPage === 1}
                    whileHover={currentPage !== 1 ? { scale: 1.05 } : {}}
                    whileTap={currentPage !== 1 ? { scale: 0.95 } : {}}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 ${
                      currentPage === 1
                        ? theme === 'dark' ? "bg-slate-700/30 text-slate-500 cursor-not-allowed" : "bg-gray-200 text-gray-400 cursor-not-allowed"
                        : theme === 'dark' ? "bg-slate-700/50 text-white hover:bg-slate-600/50" : "bg-gray-200 text-gray-900 hover:bg-gray-300"
                    }`}
                  >
                    <ChevronLeft className="w-5 h-5" />
                    Previous
                  </motion.button>
                  
                  {/* Page Numbers */}
                  <div className="flex gap-1">
                    {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                      let pageNum;
                      if (totalPages <= 5) {
                        pageNum = i + 1;
                      } else if (currentPage <= 3) {
                        pageNum = i + 1;
                      } else if (currentPage >= totalPages - 2) {
                        pageNum = totalPages - 4 + i;
                      } else {
                        pageNum = currentPage - 2 + i;
                      }
                      
                      return (
                        <motion.button
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                          className={`w-10 h-10 rounded-lg transition-all duration-200 ${
                            currentPage === pageNum
                              ? "bg-blue-600 text-white"
                              : theme === 'dark' ? "bg-slate-700/50 text-slate-300 hover:bg-slate-600/50" : "bg-gray-200 text-gray-700 hover:bg-gray-300"
                          }`}
                        >
                          {pageNum}
                        </motion.button>
                      );
                    })}
                  </div>

                  <motion.button
                    onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                    disabled={currentPage === totalPages}
                    whileHover={currentPage !== totalPages ? { scale: 1.05 } : {}}
                    whileTap={currentPage !== totalPages ? { scale: 0.95 } : {}}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-200 ${
                      currentPage === totalPages
                        ? theme === 'dark' ? "bg-slate-700/30 text-slate-500 cursor-not-allowed" : "bg-gray-200 text-gray-400 cursor-not-allowed"
                        : theme === 'dark' ? "bg-slate-700/50 text-white hover:bg-slate-600/50" : "bg-gray-200 text-gray-900 hover:bg-gray-300"
                    }`}
                  >
                    Next
                    <ChevronRight className="w-5 h-5" />
                  </motion.button>
                </div>
              </div>
            </div>
          )}
          </>
          )}
        </div>
      )}

      {/* Enhanced Error Message */}
      {error && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center gap-3 p-6 bg-gradient-to-r from-red-500/20 to-red-600/30 
                   text-red-200 rounded-3xl border border-red-400/50 shadow-xl backdrop-blur-xl"
        >
          <div className="w-6 h-6 bg-red-500/30 rounded-full flex items-center justify-center">
            <AlertCircle className="w-4 h-4 text-red-400" />
          </div>
          <p className="font-medium flex-1">{error}</p>
          <button
            onClick={() => setError(null)}
            className="text-red-300 hover:text-white p-2 rounded-lg hover:bg-red-500/30
                     transition-all duration-200"
          >
            <X className="w-5 h-5" />
          </button>
        </motion.div>
      )}

      {/* Modals */}
      <CreateCampaignModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSuccess={fetchCampaigns}
      />

      {/* Outbound Upsell Modal for non-enterprise users */}
      <OutboundUpsellModal
        isOpen={showUpsellModal}
        onClose={() => setShowUpsellModal(false)}
      />

      {/* Requirements Not Met Modal */}
      {showRequirementsModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className={`${theme === 'dark' ? 'bg-gradient-to-br from-slate-900 to-slate-800' : 'bg-white'} rounded-2xl shadow-2xl max-w-md w-full border border-red-500/50`}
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
                  <h3 className={`text-2xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}>
                    Requirements Not Met
                  </h3>
                  <p className={`${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'} text-sm`}>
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
                        <p className={`${theme === 'dark' ? 'text-white' : 'text-gray-900'} font-semibold`}>Payment Method Required</p>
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
                        <p className={`${theme === 'dark' ? 'text-white' : 'text-gray-900'} font-semibold`}>Minimum Balance Required</p>
                        <p className="text-red-200/80 text-sm">
                          You need ${requirementsCheck.minimumBalance.toFixed(2)} minimum balance
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3">
                <button
                  onClick={() => setShowRequirementsModal(false)}
                  className={`flex-1 px-4 py-3 ${theme === 'dark' ? 'text-slate-300 bg-slate-700/50 hover:bg-slate-700 border-slate-600/50' : 'text-gray-700 bg-gray-100 hover:bg-gray-200 border-gray-300'} 
                           rounded-xl transition-all duration-200 font-medium border`}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    setShowRequirementsModal(false);
                    navigate('/admin', { state: { tab: 'Billing', openAddFundsModal: true } });
                  }}
                  className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-600 to-blue-600 text-white 
                           rounded-xl hover:from-emerald-700 hover:to-blue-700 
                           transition-all duration-200 font-semibold border border-white/10"
                >
                  Go to Billing
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {/* Insufficient Balance Error Modal */}
      {showBalanceErrorModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 20 }}
            transition={{ type: "spring", duration: 0.5, bounce: 0.3 }}
            className={`${theme === 'dark' ? 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900' : 'bg-white'} 
                       rounded-3xl shadow-2xl max-w-md w-full border-2 border-red-500/40 overflow-hidden`}
          >
            {/* Header with animated gradient */}
            <div className="relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-red-600/20 via-orange-500/20 to-red-600/20 animate-pulse" />
              <div className="relative p-8 pb-6">
                <div className="flex flex-col items-center text-center">
                  {/* Animated Icon */}
                  <motion.div 
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", delay: 0.1, bounce: 0.5 }}
                    className="relative mb-5"
                  >
                    <div className="absolute inset-0 bg-red-500/30 rounded-full blur-xl animate-pulse" />
                    <div className="relative w-20 h-20 bg-gradient-to-br from-red-500 to-red-700 rounded-full 
                                  flex items-center justify-center shadow-lg shadow-red-500/30 border-2 border-red-400/50">
                      <AlertCircle className="w-10 h-10 text-white" />
                    </div>
                  </motion.div>
                  
                  <motion.h3 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.15 }}
                    className={`text-2xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-2`}
                  >
                    Insufficient Balance
                  </motion.h3>
                  <motion.p 
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.2 }}
                    className={`${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} text-sm`}
                  >
                    Unable to resume campaign
                  </motion.p>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="px-8 pb-8">
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25 }}
                className={`${theme === 'dark' ? 'bg-red-950/50 border-red-500/30' : 'bg-red-50 border-red-200'} 
                           border rounded-2xl p-5 mb-6`}
              >
                <div className="flex items-start gap-4">
                  <div className="flex-shrink-0">
                    <div className={`w-10 h-10 ${theme === 'dark' ? 'bg-red-500/20' : 'bg-red-100'} rounded-xl 
                                   flex items-center justify-center`}>
                      <DollarSign className={`w-5 h-5 ${theme === 'dark' ? 'text-red-400' : 'text-red-600'}`} />
                    </div>
                  </div>
                  <div className="flex-1">
                    <p className={`${theme === 'dark' ? 'text-red-200' : 'text-red-800'} font-medium mb-1`}>
                      Balance Too Low
                    </p>
                    <p className={`${theme === 'dark' ? 'text-red-300/80' : 'text-red-700'} text-sm leading-relaxed`}>
                      {balanceErrorMessage}
                    </p>
                  </div>
                </div>
              </motion.div>

              {/* Action Buttons */}
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 }}
                className="flex gap-3"
              >
                <button
                  onClick={() => setShowBalanceErrorModal(false)}
                  className={`flex-1 px-5 py-3.5 ${theme === 'dark' 
                    ? 'text-slate-300 bg-slate-700/60 hover:bg-slate-700 border-slate-600/50' 
                    : 'text-gray-700 bg-gray-100 hover:bg-gray-200 border-gray-300'} 
                           rounded-xl transition-all duration-200 font-medium border`}
                >
                  Close
                </button>
                <button
                  onClick={() => {
                    setShowBalanceErrorModal(false);
                    navigate('/admin', { state: { tab: 'Billing', openAddFundsModal: true } });
                  }}
                  className="flex-1 px-5 py-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 text-white 
                           rounded-xl hover:from-emerald-700 hover:to-emerald-600 
                           transition-all duration-200 font-semibold shadow-lg shadow-emerald-500/25
                           hover:shadow-emerald-500/40 transform hover:-translate-y-0.5
                           border border-emerald-400/30 flex items-center justify-center gap-2"
                >
                  <DollarSign className="w-4 h-4" />
                  Add Funds
                </button>
              </motion.div>
            </div>
          </motion.div>
        </div>
      )}

      {activeCampaign && (
        <CampaignSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          campaign={activeCampaign}
          onSuccess={fetchCampaigns}
        />
      )}

      {/* Analytics Modal - uses selectedCampaign for viewing any campaign's analytics, or activeCampaign as fallback */}
      {(selectedCampaign || activeCampaign) && (
        <CampaignAnalyticsModal
          isOpen={showAnalyticsModal}
          onClose={() => {
            setShowAnalyticsModal(false);
            // Clear selectedCampaign when closing analytics modal if we're viewing a non-active campaign
            if (selectedCampaign && selectedCampaign.id !== activeCampaign?.id) {
              setSelectedCampaign(null);
            }
          }}
          campaign={selectedCampaign || activeCampaign!}
          stats={campaignStats}
        />
      )}

      {/* Leads Modal */}
      {(activeCampaign || draftCampaign) && (
        <CampaignLeadsModal
          isOpen={showLeadsModal}
          onClose={() => setShowLeadsModal(false)}
          campaign={activeCampaign || draftCampaign}
          onSuccess={fetchCampaigns}
        />
      )}

      {/* Enhanced Stop Campaign Confirmation Modal */}
      {showStopConfirmation && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 overflow-y-auto">
          <div className="fixed inset-0 flex items-start justify-center p-4 pt-24">
            <div className={`${theme === 'dark' ? 'bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 border-slate-700/50' : 'bg-white border-gray-200'} rounded-2xl shadow-2xl w-full max-w-md border relative overflow-hidden`}>
              {/* Subtle gradient overlay */}
              <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-transparent pointer-events-none" />
              
              <div className="relative p-8">
                <div className="flex items-center justify-center mb-6">
                  <div
                    className="w-16 h-16 bg-gradient-to-br from-red-500/20 to-red-600/20 rounded-2xl 
                               flex items-center justify-center shadow-lg border border-red-500/30 backdrop-blur-sm"
                  >
                    <Square className="w-8 h-8 text-red-400" />
                  </div>
                </div>
                <h3 className={`text-2xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} text-center mb-3`}>
                  Stop Campaign
                </h3>
                <p className={`${theme === 'dark' ? 'text-slate-300' : 'text-gray-700'} text-center mb-6 leading-relaxed`}>
                  Are you sure you want to stop this campaign? This will end all
                  active calls and mark the campaign as completed.
                </p>
                <div className="flex justify-end gap-3">
                  <button
                    onClick={() => setShowStopConfirmation(false)}
                    className={`px-6 py-3 ${theme === 'dark' ? 'text-slate-300 bg-slate-700/50 hover:bg-slate-700 border-slate-600/50 hover:border-slate-500/50' : 'text-gray-700 bg-gray-100 hover:bg-gray-200 border-gray-300'} 
                             rounded-xl transition-all duration-200 font-medium border`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmStopCampaign}
                    disabled={actionLoading === "complete"}
                    className="px-8 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white 
                             rounded-xl hover:from-red-700 hover:to-red-800 
                             transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                             flex items-center gap-2 shadow-lg hover:shadow-red-500/25
                             transform hover:-translate-y-0.5 font-semibold border border-red-500/50"
                  >
                    {actionLoading === "complete" ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Stopping...
                      </>
                    ) : (
                      <>
                        <Square className="w-5 h-5" />
                        Stop Campaign
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Campaign Details Modal */}
      {showDetailsModal && selectedCampaign && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 overflow-y-auto">
          <div className="fixed inset-0 flex items-start justify-center p-4 pt-12">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className={`${theme === 'dark' ? 'bg-gradient-to-br from-slate-800 via-slate-900 to-slate-800 border-slate-700/50' : 'bg-white border-gray-200'} rounded-3xl shadow-2xl w-full max-w-4xl border relative overflow-hidden`}
            >
              {/* Gradient overlay */}
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-500/5 pointer-events-none" />
              
              <div className="relative">
                {/* Header */}
                <div className={`p-8 border-b ${theme === 'dark' ? 'border-slate-600/50 bg-slate-800/30' : 'border-gray-200 bg-gray-50/50'} backdrop-blur-sm`}>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-4 mb-3">
                        <div className="w-14 h-14 bg-gradient-to-br from-blue-500/20 to-purple-500/20 rounded-2xl flex items-center justify-center">
                          <BarChart3 className="w-7 h-7 text-blue-400" />
                        </div>
                        <div>
                          <h2 className={`text-3xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>{selectedCampaign.name}</h2>
                          <p className={`${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} mt-1`}>{selectedCampaign.description || "No description"}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className={`inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold border ${getStatusColor(selectedCampaign.status)}`}>
                          {selectedCampaign.status.charAt(0).toUpperCase() + selectedCampaign.status.slice(1)}
                        </span>
                        <span className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'}`}>
                          Created: {new Date(selectedCampaign.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                    <motion.button
                      onClick={() => setShowDetailsModal(false)}
                      whileHover={{ scale: 1.1, rotate: 90 }}
                      whileTap={{ scale: 0.95 }}
                      className={`p-2 ${theme === 'dark' ? 'text-slate-400 hover:text-white hover:bg-slate-700/50' : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'} rounded-xl transition-all duration-200`}
                    >
                      <X className="w-6 h-6" />
                    </motion.button>
                  </div>
                </div>

                {/* Content */}
                <div className="p-8 space-y-6">
                  {/* Campaign Configuration */}
                  <div className={`${theme === 'dark' ? 'bg-slate-700/30 border-slate-600/50' : 'bg-gray-50 border-gray-200'} rounded-2xl p-6 border`}>
                    <h3 className={`text-xl font-bold ${theme === 'dark' ? 'text-white' : 'text-gray-900'} mb-4 flex items-center gap-2`}>
                      <Settings className="w-5 h-5" />
                      Configuration
                    </h3>
                    <div className="grid grid-cols-2 gap-6">
                      <div>
                        <p className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} mb-1`}>Max Attempts</p>
                        <p className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>{selectedCampaign.max_attempts}</p>
                      </div>
                      <div>
                        <p className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} mb-1`}>Attempt Spacing</p>
                        <p className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>{selectedCampaign.attempt_spacing_minutes} minutes</p>
                      </div>
                      <div>
                        <p className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} mb-1`}>Dialing Window</p>
                        <p className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>
                          {selectedCampaign.dialing_window_start} - {selectedCampaign.dialing_window_end}
                        </p>
                      </div>
                      <div>
                        <p className={`text-sm ${theme === 'dark' ? 'text-slate-400' : 'text-gray-600'} mb-1`}>Auto Flag Threshold</p>
                        <p className={`text-lg font-semibold ${theme === 'dark' ? 'text-white' : 'text-gray-900'}`}>{selectedCampaign.auto_flag_threshold || "Not set"}</p>
                      </div>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex gap-3">
                    {selectedCampaign.status !== "draft" && selectedCampaign.status !== "active" && (
                      <motion.button
                        onClick={() => {
                          setShowDetailsModal(false);
                          setSelectedCampaign(selectedCampaign);
                          setShowAnalyticsModal(true);
                        }}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all duration-200 font-semibold"
                      >
                        <BarChart3 className="w-5 h-5" />
                        View Analytics
                      </motion.button>
                    )}
                    {selectedCampaign.status === "completed" && (
                      <motion.button
                        onClick={() => {
                          if (confirm("Are you sure you want to delete this campaign?")) {
                            handleDeleteCampaign(selectedCampaign.id);
                            setShowDetailsModal(false);
                          }
                        }}
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        className="flex items-center justify-center gap-2 px-6 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl transition-all duration-200 font-semibold"
                      >
                        <Square className="w-5 h-5" />
                        Delete Campaign
                      </motion.button>
                    )}
                  </div>

                  {/* Info Note */}
                  <div className="bg-blue-500/10 border border-blue-400/30 rounded-xl p-4">
                    <p className="text-sm text-blue-300">
                      <strong>Note:</strong> Full campaign analytics, call history, and detailed metrics will be available when the campaign is active or completed.
                    </p>
                  </div>
                </div>

                {/* Footer */}
                <div className={`p-6 border-t ${theme === 'dark' ? 'border-slate-600/50 bg-slate-800/20' : 'border-gray-200 bg-gray-50/50'} backdrop-blur-sm`}>
                  <div className="flex justify-end">
                    <motion.button
                      onClick={() => setShowDetailsModal(false)}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className={`px-6 py-3 ${theme === 'dark' ? 'bg-slate-700/50 hover:bg-slate-600/50 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-900'} rounded-xl transition-all duration-200 font-medium`}
                    >
                      Close
                    </motion.button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      )}
      
      {/* Configure Agent Modal */}
      {campaignToConfig && (
        <ConfigureAgentModal
          isOpen={showConfigureModal}
          onClose={() => {
            setShowConfigureModal(false);
            setCampaignToConfig(null);
          }}
          campaign={campaignToConfig}
          entityType="campaign"
        />
      )}
      
      {/* Campaign Transfer History Modal */}
      {activeCampaign && (
        <CampaignTransferHistoryModal
          isOpen={showTransferHistoryModal}
          onClose={() => setShowTransferHistoryModal(false)}
          campaignId={activeCampaign.id}
          campaignName={activeCampaign.name}
        />
      )}
    </div>
  );
}
