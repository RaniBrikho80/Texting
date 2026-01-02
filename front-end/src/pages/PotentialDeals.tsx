import React, { useState, useEffect, useRef } from 'react';
import { useOrganization } from '../lib/context';
import { Clock, Timer, CheckCircle2, XCircle, Play, Pause, Volume2, MessageSquare, ChevronDown, ChevronUp, Loader2, Bot, Sparkles, Zap, User, Star, AlertCircle, Archive, X, Mail, Save, Phone, PhoneCall } from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { formatPhoneNumber, formatDuration } from '../utils/format';
import { DashboardLayout } from '../components/DashboardLayout';
import { useAuth } from '../lib/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { PotentialDealsSkeleton } from '../components/PotentialDealsSkeleton';

const parseUTCTimestamp = (timestamp: string): Date => {
  if (!timestamp) return new Date();
  const hasTimezone = timestamp.includes('Z') || /[+-]\d{2}:\d{2}$/.test(timestamp) || timestamp.endsWith('+00:00');
  return new Date(hasTimezone ? timestamp : timestamp + 'Z');
};

const formatEasternTime = (timestamp: string): string => {
  const date = parseUTCTimestamp(timestamp);
  const dateStr = date.toLocaleDateString('en-US', { 
    month: 'short', 
    day: 'numeric',
    timeZone: 'America/New_York'
  });
  const timeStr = date.toLocaleTimeString('en-US', { 
    hour: 'numeric', 
    minute: '2-digit',
    timeZone: 'America/New_York',
    timeZoneName: 'short'
  });
  return `${dateStr}, ${timeStr}`;
};

interface PotentialDeal {
  id: string;
  timestamp: string;
  leadName: string;
  phoneNumber: string;
  duration: number;
  aiConfidence: number;
  transcript: string[];
  ultravox_call_id?: string;
  status: 'pending' | 'contacted' | 'not_interested' | 'assigned';
  snaggedBy?: string;
  // Enhanced Meta-AI fields
  deal_value?: string;
  urgency?: string;
  pain_points?: string;
  next_steps?: string;
  custom_fields?: any;
  // Claim tracking
  claimed_by?: string;
  claimed_at?: string;
  claim_expires_at?: string;
  claim_timeout_minutes?: number;
  // Deal management
  notes?: string;
  deal_stage?: string;
  pipeline_stage?: string;
  contacted?: boolean;
  assigned_to?: string;
  discarded?: boolean;
  campaign_id?: string;
  campaign_name?: string;
  meta_ai_used?: boolean;
  // Transfer tracking
  has_transfer?: boolean;
  transfer_info?: {
    has_transfer: boolean;
    transfer_status: string;
    transfer_timestamp: string;
  } | null;
  // Action request flags - indicates special follow-up needed
  requested_text?: boolean;
  requested_email?: boolean;
  requested_callback?: boolean;
}

export function PotentialDeals() {
  const { organization } = useOrganization();
  const { user, systemRole, isAdmin: userIsAdmin } = useAuth();
  const [deals, setDeals] = useState<PotentialDeal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedDeal, setExpandedDeal] = useState<string | null>(null);
  const [playingAudio, setPlayingAudio] = useState<string | null>(null);
  const [audioProgress, setAudioProgress] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'available' | 'myDeals' | 'allDeals'>('available');
  const [grabLoading, setGrabLoading] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  
  // Save/Discard Deal Modals
  const [saveDealModal, setSaveDealModal] = useState<{isOpen: boolean; deal: PotentialDeal | null}>({ isOpen: false, deal: null });
  const [discardDealModal, setDiscardDealModal] = useState<{isOpen: boolean; deal: PotentialDeal | null}>({ isOpen: false, deal: null });
  const [saveLoading, setSaveLoading] = useState(false);
  const [discardLoading, setDiscardLoading] = useState(false);
  
  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage] = useState(50);
  const [totalDeals, setTotalDeals] = useState(0);
  
  // Archive viewer state
  const [showArchives, setShowArchives] = useState(false);
  const showArchivesRef = useRef<boolean>(showArchives);
  
  // Notification settings state
  const [showNotificationSettings, setShowNotificationSettings] = useState(false);
  const [notificationEmail, setNotificationEmail] = useState<string>('');
  const [savedNotificationEmail, setSavedNotificationEmail] = useState<string>('');
  const [notificationSettingsLoading, setNotificationSettingsLoading] = useState(false);
  const [notificationSaveSuccess, setNotificationSaveSuccess] = useState(false);
  
  // Socket.io for real-time updates
  const socketRef = useRef<Socket | null>(null);
  
  // Track current active tab and page to avoid closure issues in socket/timer handlers
  const activeTabRef = useRef<'available' | 'myDeals' | 'allDeals'>(activeTab);
  const currentPageRef = useRef<number>(currentPage);
  
  // Data caching for seamless tab transitions - now page-aware
  const dealsCache = useRef<{
    available: { [page: number]: PotentialDeal[] };
    myDeals: { [page: number]: PotentialDeal[] };
    allDeals: { [page: number]: PotentialDeal[] };
  }>({
    available: {},
    myDeals: {},
    allDeals: {}
  });
  
  // Helper to update both state and cache together (uses refs to avoid closure issues)
  const updateDeals = (updater: (prevDeals: PotentialDeal[]) => PotentialDeal[]) => {
    setDeals(prevDeals => {
      const newDeals = updater(prevDeals);
      // Ensure page bucket exists before writing (prevents undefined writes after cache clear)
      const currentTab = activeTabRef.current;
      const currentPg = currentPageRef.current;
      if (!dealsCache.current[currentTab]) {
        dealsCache.current[currentTab] = {};
      }
      dealsCache.current[currentTab][currentPg] = newDeals;
      return newDeals;
    });
  };
  
  // Helper to invalidate non-active tab caches (uses ref to avoid closure issues)
  const invalidateCaches = (except: Array<'available' | 'myDeals' | 'allDeals'> = []) => {
    const tabs: Array<'available' | 'myDeals' | 'allDeals'> = ['available', 'myDeals', 'allDeals'];
    tabs.forEach(tab => {
      if (!except.includes(tab)) {
        dealsCache.current[tab] = {};
      }
    });
  };
  
  // Check if user is admin (master_admin, organization_admin, or manager)
  const isAdmin = userIsAdmin || systemRole === 'master_admin' || systemRole === 'organization_admin' || systemRole === 'manager';

  // Keep showArchivesRef in sync with state
  useEffect(() => {
    showArchivesRef.current = showArchives;
  }, [showArchives]);
  
  // Fetch deals when tab, page, or archive view changes (consolidated to avoid race conditions)
  useEffect(() => {
    // Don't use cache when showArchives changes - always fetch fresh
    if (!showArchives) {
      const cachedDeals = dealsCache.current[activeTab]?.[currentPage];
      if (cachedDeals) {
        setDeals(cachedDeals);
        setLoading(false);
        return; // Use cached data, skip fetch
      }
    }
    fetchDeals();
  }, [activeTab, currentPage, showArchives]);
  
  // Helper to handle tab changes with page reset (updates refs immediately to avoid race window)
  const handleTabChange = (tab: 'available' | 'myDeals' | 'allDeals') => {
    activeTabRef.current = tab; // Update ref IMMEDIATELY to close race window
    currentPageRef.current = 1; // Reset page ref IMMEDIATELY
    setActiveTab(tab);
    setCurrentPage(1);
  };
  
  // Helper to handle page changes (updates ref immediately to avoid race window)
  const handlePageChange = (page: number) => {
    currentPageRef.current = page; // Update ref IMMEDIATELY to close race window
    setCurrentPage(page);
  };
  
  // Reset cache when organization changes
  useEffect(() => {
    dealsCache.current = {
      available: {},
      myDeals: {},
      allDeals: {}
    };
    handlePageChange(1);
  }, [organization?.id]);

  // Socket.io real-time updates
  useEffect(() => {
    const token = localStorage.getItem('jwt_token');
    if (!token || !organization?.id) return;

    // Connect to Socket.io
    socketRef.current = io(import.meta.env.VITE_API_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling']
    });

    const socket = socketRef.current;

    // Join organization room
    socket.emit('join', { organizationId: organization.id });

    // Listen for deal events
    socket.on('deal:claimed', (data) => {
      console.log('[Socket] Deal claimed:', data);
      updateDeals(prevDeals =>
        prevDeals.map(deal =>
          deal.id === data.deal.id
            ? {
                ...deal,
                claimed_by: data.deal.claimed_by,
                claimed_at: data.deal.claimed_at,
                claim_expires_at: data.deal.claim_expires_at,
                claim_timeout_minutes: data.deal.claim_timeout_minutes,
                snaggedBy: data.deal.claimed_by
              }
            : deal
        )
      );
      // Clear ALL pages for active tab to prevent stale cache
      dealsCache.current[activeTabRef.current] = {};
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
    });

    socket.on('deal:released', (data) => {
      console.log('[Socket] Deal released:', data);
      updateDeals(prevDeals =>
        prevDeals.map(deal =>
          deal.id === data.deal.id
            ? {
                ...deal,
                claimed_by: undefined,
                claimed_at: undefined,
                claim_expires_at: undefined,
                snaggedBy: undefined
              }
            : deal
        )
      );
      // Clear ALL pages for active tab to prevent stale cache
      dealsCache.current[activeTabRef.current] = {};
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
    });

    socket.on('deal:removed', (data) => {
      console.log('[Socket] Deal removed (saved to CRM):', data);
      // Remove deal from list (it's been moved to CRM)
      updateDeals(prevDeals => prevDeals.filter(deal => deal.id !== data.deal_id));
      // Clear ALL pages for active tab to prevent stale cache
      dealsCache.current[activeTabRef.current] = {};
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
    });

    socket.on('deal:discarded', (data) => {
      console.log('[Socket] Deal discarded:', data);
      // Remove deal from list
      updateDeals(prevDeals => prevDeals.filter(deal => deal.id !== data.deal.id));
      // Clear ALL pages for active tab to prevent stale cache
      dealsCache.current[activeTabRef.current] = {};
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
    });

    socket.on('deal:archived', (data) => {
      console.log('[Socket] Deal archived:', data);
      // Remove deal from list (it's been archived)
      updateDeals(prevDeals => prevDeals.filter(deal => deal.id !== data.deal.id));
      // Clear ALL pages for active tab to prevent stale cache
      dealsCache.current[activeTabRef.current] = {};
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
    });

    socket.on('deals:auto-archived', (data) => {
      console.log('[Socket] Deals auto-archived:', data);
      // Remove multiple deals from list (they've been auto-archived)
      const archivedIds = new Set(data.deal_ids);
      updateDeals(prevDeals => prevDeals.filter(deal => !archivedIds.has(deal.id)));
      // Clear ALL caches since multiple deals were archived
      invalidateCaches([]);
    });

    // Cleanup on unmount
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, [organization?.id]);

  const fetchDeals = async () => {
    // Capture current tab and page at start of fetch to verify response is still relevant
    const fetchTab = activeTab;
    const fetchPage = currentPage;
    
    const cachedDeals = dealsCache.current[fetchTab]?.[fetchPage];
    if (!cachedDeals) {
      setLoading(true);
    }
    try {
      console.log('[Deals] Fetching potential deals...');
      
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      if (!organization?.id) {
        throw new Error('No organization ID found');
      }
      
      // Determine view parameter based on active tab
      // IMPORTANT: When showing archives, always use 'all' view to show ALL organization archived deals
      // regardless of which tab the user is on (archives are organization-wide, not user-specific)
      const viewParam = showArchivesRef.current 
        ? 'all'  // Archives always show all organization archived deals
        : (fetchTab === 'allDeals' ? 'all' : fetchTab === 'myDeals' ? 'my_deals' : 'available');
      
      // Calculate offset for pagination
      const offset = (fetchPage - 1) * itemsPerPage;
      
      // Build URL with include_archived when viewing archives
      const includeArchived = showArchivesRef.current ? '&include_archived=true' : '';
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals?view=${viewParam}&limit=${itemsPerPage}&offset=${offset}${includeArchived}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Accept': 'application/json',
          'Cache-Control': 'no-cache'
        }
      });
      
      console.log('[Deals] Response status:', response.status);
      
      if (!response.ok) throw new Error('Failed to fetch deals');
      
      // Get raw response text first
      const responseText = await response.text();
      console.log('[Deals] Raw response:', responseText);
      
      // Try to parse the response
      let data;
      try {
        data = JSON.parse(responseText);
        // Extract deals from nested data structure
        const deals = data?.data || [];
        
        console.log('[Deals] Parsed response:', {
          totalDeals: deals.length,
          pagination: data?.pagination,
          firstDeal: deals.length > 0 ? {
            id: deals[0].id,
            timestamp: deals[0].call_datetime,
            aiConfidence: deals[0].ai_confidence,
            hasTranscript: !!deals[0].transcript,
            hasRecording: !!deals[0].recording_url
          } : 'no deals'
        });
        
        // Transform the data to match our interface
        const transformedDeals = deals.map((deal: any) => ({
          id: deal.id,
          timestamp: deal.call_datetime,
          leadName: deal.lead_name || 'Unknown Lead',
          phoneNumber: deal.phone_number,
          duration: deal.call_length_seconds,
          aiConfidence: deal.ai_confidence,
          transcript: [deal.transcript], // Wrap in array since our interface expects string[]
          ultravox_call_id: deal.ultravox_call_id,
          status: deal.contacted ? 'contacted' : 'pending' as const,
          snaggedBy: deal.claimed_by || deal.assigned_to,
          // Enhanced Meta-AI fields
          deal_value: deal.deal_value,
          urgency: deal.urgency,
          pain_points: deal.pain_points,
          next_steps: deal.next_steps,
          custom_fields: deal.custom_fields,
          // Claim tracking
          claimed_by: deal.claimed_by,
          claimed_at: deal.claimed_at,
          claim_expires_at: deal.claim_expires_at,
          claim_timeout_minutes: deal.claim_timeout_minutes,
          // Deal management
          notes: deal.notes,
          deal_stage: deal.deal_stage,
          contacted: deal.contacted,
          assigned_to: deal.assigned_to,
          discarded: deal.discarded,
          campaign_id: deal.campaign_id,
          campaign_name: deal.campaign_name,
          meta_ai_used: deal.meta_ai_used,
          // Transfer tracking
          has_transfer: deal.has_transfer || false,
          transfer_info: deal.transfer_info || null,
          // Action request flags
          requested_text: deal.requested_text || false,
          requested_email: deal.requested_email || false,
          requested_callback: deal.requested_callback || false
        }));
        
        // Verify response is still relevant before updating state (prevent stale fetch overwrites)
        if (activeTab === fetchTab && currentPage === fetchPage) {
          // Update total count from pagination metadata
          if (data?.pagination?.total !== undefined) {
            setTotalDeals(data.pagination.total);
          }
          // Only cache non-archived results to prevent archive data bleeding into live view
          if (!showArchivesRef.current) {
            dealsCache.current[fetchTab][fetchPage] = transformedDeals;
          }
          setDeals(transformedDeals);
          setError(null); // Clear error on successful fetch
        } else {
          console.log('[Deals] Discarding stale response:', { 
            fetchTab, 
            fetchPage, 
            currentTab: activeTab, 
            currentPage 
          });
        }
      } catch (e) {
        console.error('[Deals] Failed to parse response:', e);
        throw new Error('Invalid response format from server');
      }
    } catch (error) {
      console.error('[Deals] Error fetching deals:', {
        error,
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined
      });
      // Only set error if this fetch is still relevant
      if (activeTab === fetchTab && currentPage === fetchPage) {
        setError('Failed to load potential deals');
      }
      // Set mock deals on error to prevent mapping issues
      const mockDeals: PotentialDeal[] = [
        {
          id: 'mock-1',
          timestamp: new Date().toISOString(),
          leadName: 'John Smith',
          phoneNumber: '5551234567',
          duration: 180,
          aiConfidence: 85,
          transcript: ['Hello, I\'m interested in learning more about your mortgage rates.'],
          status: 'pending',
          snaggedBy: undefined
        },
        {
          id: 'mock-2',
          timestamp: new Date(Date.now() - 3600000).toISOString(),
          leadName: 'Sarah Johnson',
          phoneNumber: '5559876543',
          duration: 240,
          aiConfidence: 92,
          transcript: ['I\'d like to refinance my current mortgage. Can you help?'],
          status: 'assigned',
          snaggedBy: user?.id || 'mock-user-id'
        }
      ];
      // Verify response is still relevant before updating state (prevent stale fetch overwrites)
      if (activeTab === fetchTab && currentPage === fetchPage) {
        dealsCache.current[fetchTab][fetchPage] = mockDeals;
        setDeals(mockDeals);
      }
    } finally {
      console.log('[Deals] Fetch complete');
      // Only clear loading if this fetch is still relevant (recheck inside timeout to prevent race)
      if (activeTab === fetchTab && currentPage === fetchPage) {
        // Add 200ms delay to show skeleton animation longer
        setTimeout(() => {
          // Recheck relevance inside timeout callback
          if (activeTab === fetchTab && currentPage === fetchPage) {
            setLoading(false);
          }
        }, 200);
      }
    }
  };

  // Fetch notification settings when modal opens
  const fetchNotificationSettings = async () => {
    if (!organization?.id) return;
    
    try {
      setNotificationSettingsLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${organization.id}/deal-notification-settings`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id
          }
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setNotificationEmail(data.deal_notification_email || '');
        setSavedNotificationEmail(data.deal_notification_email || '');
      }
    } catch (err) {
      console.error('Failed to fetch notification settings:', err);
    } finally {
      setNotificationSettingsLoading(false);
    }
  };

  // Save notification settings
  const saveNotificationSettings = async () => {
    if (!organization?.id) return;
    
    try {
      setNotificationSettingsLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${organization.id}/deal-notification-settings`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            deal_notification_email: notificationEmail.trim() || null
          })
        }
      );
      
      if (response.ok) {
        const data = await response.json();
        setSavedNotificationEmail(data.deal_notification_email || '');
        setNotificationSaveSuccess(true);
        setTimeout(() => setNotificationSaveSuccess(false), 3000);
      } else {
        const errorData = await response.json();
        setError(errorData.error || 'Failed to save notification settings');
      }
    } catch (err) {
      console.error('Failed to save notification settings:', err);
      setError('Failed to save notification settings');
    } finally {
      setNotificationSettingsLoading(false);
    }
  };

  // Load notification settings when modal opens
  useEffect(() => {
    if (showNotificationSettings) {
      fetchNotificationSettings();
    }
  }, [showNotificationSettings]);

  const handleGrabDeal = async (dealId: string) => {
    if (!user?.id) {
      setError('User authentication required to claim deals');
      return;
    }

    try {
      setGrabLoading(dealId);
      setError(null);

      console.log('[Claim] Claiming deal:', dealId);
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals/${dealId}/claim`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          timeout_minutes: 15 // 15-minute claim timeout
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        if (response.status === 409) {
          throw new Error('This deal was just claimed by another user');
        } else if (response.status === 400) {
          throw new Error('This deal has been discarded');
        }
        throw new Error(errorData.message || 'Failed to claim deal');
      }

      const result = await response.json();
      const claimedDeal = result.data;

      console.log('[Claim] Successfully claimed deal:', claimedDeal);

      // Update local state with claimed deal
      updateDeals(prevDeals =>
        prevDeals.map(deal =>
          deal.id === dealId
            ? {
                ...deal,
                claimed_by: claimedDeal.claimed_by,
                claimed_at: claimedDeal.claimed_at,
                claim_expires_at: claimedDeal.claim_expires_at,
                claim_timeout_minutes: claimedDeal.claim_timeout_minutes,
                snaggedBy: claimedDeal.claimed_by
              }
            : deal
        )
      );
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch

      // Show success message
      setSuccessMessage(`Deal claimed! You have ${claimedDeal.claim_timeout_minutes || 15} minutes to save or discard it.`);
      setTimeout(() => setSuccessMessage(null), 5000);

    } catch (error) {
      console.error('[Claim] Error claiming deal:', error);
      setError(error instanceof Error ? error.message : 'Failed to claim deal. Please try again.');
      setTimeout(() => setError(null), 5000);
    } finally {
      setGrabLoading(null);
    }
  };

  const handleAudioPlay = async (dealId: string, ultravoxCallId: string) => {
    if (playingAudio === dealId) {
      audioRef.current?.pause();
      setPlayingAudio(null);
      return;
    }
    
    try {
      // Fetch fresh recording URL
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      if (!organization?.id) {
        throw new Error('No organization ID found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals/${ultravoxCallId}/recording`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch recording URL');
      }
      
      const { recordingUrl } = await response.json();
      if (!recordingUrl) {
        throw new Error('No recording URL returned');
      }

      // Initialize audio if needed
      if (!audioRef.current) {
        audioRef.current = new Audio();
      }

      // Set up event listeners if not already set
      if (!audioRef.current.onended) {
        audioRef.current.addEventListener('ended', () => {
          setPlayingAudio(null);
          setAudioProgress(0);
        });
        audioRef.current.addEventListener('timeupdate', () => {
          if (audioRef.current) {
            setAudioProgress((audioRef.current.currentTime / audioRef.current.duration) * 100);
          }
        });
      }

      // Update source and play
      audioRef.current.src = recordingUrl;
      audioRef.current.currentTime = 0;
      audioRef.current.play();
      setPlayingAudio(dealId);
    } catch (error) {
      console.error('Error playing recording:', error);
      setError('Failed to play recording. Please try again.');
    }
  };

  const handleStatusUpdate = async (dealId: string, status: 'contacted' | 'not_interested') => {
    try {
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        throw new Error('No authentication token found');
      }

      // For "not_interested", use the archive endpoint to properly archive the deal
      if (status === 'not_interested') {
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals/${dealId}/archive`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization?.id || '',
            'Content-Type': 'application/json',
            'Accept': 'application/json'
          },
          body: JSON.stringify({ reason: 'not_interested' })
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || 'Failed to archive deal');
        }
        
        // Remove the archived deal from the list
        updateDeals(prev => prev.filter(deal => deal.id !== dealId));
        invalidateCaches([]); // Clear all tab caches since deal is now archived
        
        setSuccessMessage('Deal archived successfully');
        setTimeout(() => setSuccessMessage(null), 3000);
        return;
      }

      // For other status updates (like 'contacted'), use the regular PUT endpoint
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals/${dealId}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ status })
      });

      if (!response.ok) throw new Error('Failed to update status');
      
      updateDeals(prev => prev.map(deal => 
        deal.id === dealId ? { ...deal, status } : deal
      ));
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
    } catch (error) {
      console.error('Error updating deal status:', error);
      setError(error instanceof Error ? error.message : 'Failed to update deal');
      setTimeout(() => setError(null), 5000);
    }
  };

  const handleSaveDeal = async (dealData: Partial<PotentialDeal>) => {
    setSaveLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals/${saveDealModal.deal?.id}/save`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(dealData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save deal');
      }

      const result = await response.json();
      console.log('[Save] Deal saved:', result);

      // Remove from deals list (it's now saved as a lead/opportunity)
      updateDeals(prev => prev.filter(deal => deal.id !== saveDealModal.deal?.id));
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch

      setSaveDealModal({ isOpen: false, deal: null });
      setSuccessMessage('Deal successfully saved! It has been added to your CRM.');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (error) {
      console.error('[Save] Error saving deal:', error);
      setError(error instanceof Error ? error.message : 'Failed to save deal');
      setTimeout(() => setError(null), 5000);
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDiscardDeal = async (reason?: string) => {
    setDiscardLoading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/potential_deals/${discardDealModal.deal?.id}/discard`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({ reason })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to discard deal');
      }

      const result = await response.json();
      console.log('[Discard] Deal discarded:', result);

      // Remove from deals list
      updateDeals(prev => prev.filter(deal => deal.id !== discardDealModal.deal?.id));
      invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch

      setDiscardDealModal({ isOpen: false, deal: null });
      setSuccessMessage('Deal discarded successfully.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (error) {
      console.error('[Discard] Error discarding deal:', error);
      setError(error instanceof Error ? error.message : 'Failed to discard deal');
      setTimeout(() => setError(null), 5000);
    } finally {
      setDiscardLoading(false);
    }
  };

  // Filter deals based on active tab (backend already filtered, just display)
  const filteredDeals = deals;

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 80) return 'text-emerald-200 bg-emerald-500/20 border border-emerald-500/30';
    if (confidence >= 60) return 'text-amber-200 bg-amber-500/20 border border-amber-500/30';
    return 'text-red-200 bg-red-500/20 border border-red-500/30';
  };

  // Calculate remaining claim time
  const getClaimTimeRemaining = (claim_expires_at?: string) => {
    if (!claim_expires_at) return null;
    
    const now = new Date().getTime();
    const expires = new Date(claim_expires_at).getTime();
    const remaining = expires - now;
    
    if (remaining <= 0) return 'Expired';
    
    const minutes = Math.floor(remaining / 60000);
    const seconds = Math.floor((remaining % 60000) / 1000);
    
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  // Auto-refresh expired claims
  useEffect(() => {
    const interval = setInterval(() => {
      let hasExpired = false;
      updateDeals(prevDeals =>
        prevDeals.map(deal => {
          if (deal.claim_expires_at && new Date(deal.claim_expires_at).getTime() <= Date.now()) {
            hasExpired = true;
            return {
              ...deal,
              claimed_by: undefined,
              claimed_at: undefined,
              claim_expires_at: undefined,
              snaggedBy: undefined
            };
          }
          return deal;
        })
      );
      // Only invalidate caches if we actually cleared an expired claim
      if (hasExpired) {
        // Clear ALL pages for active tab to prevent stale cache
        dealsCache.current[activeTabRef.current] = {};
        invalidateCaches([activeTabRef.current]); // Clear other tabs to force refetch
      }
    }, 1000); // Check every second
    
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <DashboardLayout>
        <PotentialDealsSkeleton dealCount={3} />
      </DashboardLayout>
    );
  }

  if (error) {
    return (
      <DashboardLayout>
        <div className="min-h-screen overflow-x-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="text-center py-12 max-w-full">
              <p className="text-red-600 mb-4">{error}</p>
              <button
                onClick={fetchDeals}
                className="px-4 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="min-h-screen overflow-x-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {/* Success Toast - Top of viewport with close button and progress bar */}
          <AnimatePresence>
            {successMessage && (
              <motion.div
                initial={{ opacity: 0, y: -50, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -50, scale: 0.9 }}
                className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] min-w-[400px] max-w-lg overflow-hidden
                         bg-slate-800/95 backdrop-blur-xl border border-emerald-400/30 
                         rounded-xl shadow-[0_8px_32px_rgba(16,185,129,0.25)]"
              >
                <div className="p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="flex-shrink-0 w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center">
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      </div>
                      <div>
                        <p className="font-semibold text-emerald-300">{successMessage}</p>
                      </div>
                    </div>
                    <button
                      onClick={() => setSuccessMessage(null)}
                      className="flex-shrink-0 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700/50 transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {/* Progress bar */}
                <div className="h-1 bg-emerald-500/20">
                  <motion.div
                    initial={{ width: '100%' }}
                    animate={{ width: '0%' }}
                    transition={{ duration: 5, ease: 'linear' }}
                    className="h-full bg-emerald-500"
                  />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Deals List */}
          <div className="space-y-6">
            {/* Header with Archive Toggle */}
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-8"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-12 h-12 bg-gradient-to-br ${showArchives ? 'from-amber-500/20 to-orange-500/20' : 'from-purple-500/20 to-indigo-500/20'} 
                               rounded-2xl flex items-center justify-center
                               shadow-[0_4px_16px_${showArchives ? 'rgba(245,158,11,0.3)' : 'rgba(79,70,229,0.3)'}]`}>
                    {showArchives ? <Archive className="w-6 h-6 text-amber-400" /> : <Bot className="w-6 h-6 text-indigo-600" />}
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-white tracking-tight">
                      {showArchives ? 'Archived Deals' : 'AI-Identified Opportunities'}
                    </h2>
                    <p className="text-sm text-slate-400 mt-0.5 leading-relaxed">
                      {showArchives 
                        ? 'View deals that were archived (expired or marked as not interested)' 
                        : 'Review potential leads automatically identified by our AI system'}
                    </p>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  {/* Notification Settings Button (Admin only) */}
                  {isAdmin && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShowNotificationSettings(true)}
                      className={`p-3 rounded-xl transition-all duration-300 ${
                        savedNotificationEmail 
                          ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300' 
                          : 'bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-700/50'
                      }`}
                      title={savedNotificationEmail ? `Notifications enabled: ${savedNotificationEmail}` : 'Configure email notifications'}
                    >
                      <Mail className="w-5 h-5" />
                    </motion.button>
                  )}

                  {/* Archive Toggle Button */}
                  <motion.button
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => {
                      setShowArchives(!showArchives);
                      invalidateCaches([]); // Clear all caches when toggling
                      setCurrentPage(1);
                      currentPageRef.current = 1;
                    }}
                    className={`p-3 rounded-xl transition-all duration-300 ${
                      showArchives 
                        ? 'bg-amber-500/20 border border-amber-400/50 text-amber-300 shadow-lg shadow-amber-500/20' 
                        : 'bg-slate-800/50 border border-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-700/50'
                    }`}
                    title={showArchives ? 'View Active Deals' : 'View Archived Deals'}
                  >
                    {showArchives ? <X className="w-5 h-5" /> : <Archive className="w-5 h-5" />}
                  </motion.button>
                </div>
              </div>
            </motion.div>

            {/* Enhanced Tabs Navigation - Hidden when viewing archives */}
            {!showArchives && (
              <motion.div 
                initial={{ opacity: 0, y: 40, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.7, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="max-w-3xl mx-auto mb-12"
              >
                <div className="bg-slate-800/30 backdrop-blur-xl rounded-2xl border border-slate-700/50 shadow-xl">
                  <div className="flex p-2 gap-2">
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleTabChange('available')}
                      className={`flex-1 px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-300 relative z-10 ${
                        activeTab === 'available'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/30'
                          : 'text-blue-300 hover:text-white hover:bg-slate-700/50'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <Bot className={`w-4 h-4 ${activeTab === 'available' ? '' : 'opacity-80'}`} />
                        <span>Available</span>
                        <div className={`w-5 h-5 backdrop-blur-sm rounded-full flex items-center justify-center ${
                          activeTab === 'available' ? 'bg-white/20' : 'bg-blue-500/20 text-blue-300'
                        }`}>
                          <span className="text-xs font-bold">
                            {deals.filter(d => !d.claimed_by).length}
                          </span>
                        </div>
                      </div>
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => handleTabChange('myDeals')}
                      className={`flex-1 px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-300 relative z-10 ${
                        activeTab === 'myDeals'
                          ? 'bg-gradient-to-r from-purple-600 to-violet-600 text-white shadow-lg shadow-purple-500/30'
                          : 'text-purple-300 hover:text-white hover:bg-slate-700/50'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-2">
                        <User className={`w-4 h-4 ${activeTab === 'myDeals' ? '' : 'opacity-80'}`} />
                        <span>My Deals</span>
                        <div className={`w-5 h-5 backdrop-blur-sm rounded-full flex items-center justify-center ${
                          activeTab === 'myDeals' ? 'bg-white/20' : 'bg-purple-500/20 text-purple-300'
                        }`}>
                          <span className="text-xs font-bold">
                            {deals.filter(d => d.claimed_by === user?.id).length}
                          </span>
                        </div>
                      </div>
                    </motion.button>
                    {isAdmin && (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => handleTabChange('allDeals')}
                        className={`flex-1 px-4 py-3 rounded-xl font-semibold text-sm transition-all duration-300 relative z-10 ${
                          activeTab === 'allDeals'
                            ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-lg shadow-emerald-500/30'
                            : 'text-emerald-300 hover:text-white hover:bg-slate-700/50'
                        }`}
                      >
                        <div className="flex items-center justify-center gap-2">
                          <AlertCircle className={`w-4 h-4 ${activeTab === 'allDeals' ? '' : 'opacity-80'}`} />
                          <span>Admin</span>
                          <div className={`w-5 h-5 backdrop-blur-sm rounded-full flex items-center justify-center ${
                            activeTab === 'allDeals' ? 'bg-white/20' : 'bg-emerald-500/20 text-emerald-300'
                          }`}>
                            <span className="text-xs font-bold">
                              {deals.length}
                            </span>
                          </div>
                        </div>
                      </motion.button>
                    )}
                  </div>
                </div>
              </motion.div>
            )}

            {filteredDeals.length === 0 ? (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="text-center py-16 bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 
                         rounded-3xl shadow-[0_12px_40px_rgba(0,0,0,0.4)] overflow-hidden"
              >
                <div className="relative inline-block mb-6">
                  <div className="w-20 h-20 bg-slate-700/50 border border-slate-600/50 rounded-2xl flex items-center justify-center">
                    {showArchives ? (
                      <Archive className="w-10 h-10 text-amber-400" />
                    ) : activeTab === 'allDeals' ? (
                      <Bot className="w-10 h-10 text-slate-400" />
                    ) : (
                      <User className="w-10 h-10 text-slate-400" />
                    )}
                  </div>
                  <motion.div
                    animate={{
                      scale: [1, 1.2, 1],
                      rotate: [0, 10, -10, 0]
                    }}
                    transition={{
                      duration: 2,
                      repeat: Infinity,
                      repeatDelay: 3
                    }}
                    className={`absolute -top-2 -right-2 w-8 h-8 rounded-full 
                             flex items-center justify-center shadow-lg ${showArchives ? 'bg-amber-500' : 'bg-blue-500'}`}
                  >
                    <Sparkles className="w-5 h-5 text-white" />
                  </motion.div>
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">
                  {showArchives ? 'No Archived Deals' : activeTab === 'allDeals' ? 'No Available Deals' : 'No Deals in Your Book'}
                </h3>
                <p className="text-slate-400">
                  {showArchives
                    ? 'Deals that expire or are marked as not interested will appear here'
                    : activeTab === 'allDeals' 
                      ? 'Check back later for AI-identified opportunities' 
                      : 'Grab some deals from the All Potential Deals tab to build your portfolio'
                  }
                </p>
              </motion.div>
            ) : (
              <AnimatePresence mode="popLayout">
                {filteredDeals.map((deal, index) => (
                  <motion.div
                    key={deal.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 20 }}
                    transition={{ delay: index * 0.1 }}
                    className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 overflow-hidden 
                             rounded-3xl shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(59,130,246,0.2)] transition-all duration-300"
                  >
                    <div
                      className="p-6 cursor-pointer hover:bg-slate-700/30"
                      onClick={() => setExpandedDeal(expandedDeal === deal.id ? null : deal.id)}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-gradient-to-br from-blue-500/30 via-purple-500/30 to-emerald-400/30 
                                        backdrop-blur-md rounded-2xl flex items-center justify-center
                                        shadow-[0_4px_16px_rgba(59,130,246,0.3)] border border-white/10">
                            {activeTab === 'myDeals' ? (
                              <Star className="w-6 h-6 text-purple-300" />
                            ) : (
                              <Timer className="w-6 h-6 text-blue-300" />
                            )}
                          </div>
                          <div className="flex flex-col">
                            <span className="text-sm text-slate-400">
                              {formatEasternTime(deal.timestamp)}
                            </span>
                            <h3 className="font-medium text-white">{deal.leadName}</h3>
                            <p className="text-sm text-slate-400 font-mono">
                              {formatPhoneNumber(deal.phoneNumber)}
                            </p>
                            {/* Show "In Your Deal Book" based on actual claim state:
                                - In archives: ONLY if deal.claimed_by matches current user (not based on activeTab)
                                - In normal view: on My Deals tab */}
                            {((!showArchives && activeTab === 'myDeals') || (showArchives && deal.claimed_by === user?.id)) && (
                              <div className="flex items-center gap-2 mt-1">
                                <div className="w-2 h-2 bg-purple-400 rounded-full" />
                                <span className="text-xs text-purple-300 font-medium">In Your Deal Book</span>
                              </div>
                            )}
                            {!showArchives && activeTab === 'allDeals' && deal.claimed_by && deal.claim_expires_at && (
                              <div className="flex items-center gap-2 mt-1">
                                <Clock className="w-3 h-3 text-amber-400" />
                                <span className="text-xs text-amber-300 font-medium">
                                  Claimed · {getClaimTimeRemaining(deal.claim_expires_at)} left
                                </span>
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-6">
                          {/* Grab Deal Button - show ONLY for active deals (not archives)
                              Archives just need Save/Discard - no claiming needed */}
                          {(!showArchives && activeTab === 'allDeals' && !deal.snaggedBy && !deal.claimed_by) && (
                            <motion.button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleGrabDeal(deal.id);
                              }}
                              disabled={grabLoading === deal.id}
                              whileHover={{ scale: 1.05, y: -2 }}
                              whileTap={{ scale: 0.95 }}
                              className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 
                                       text-white rounded-lg hover:from-emerald-600 hover:to-teal-600 
                                       transition-all duration-200 shadow-lg hover:shadow-xl
                                       transform hover:-translate-y-0.5 font-medium text-sm
                                       disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {grabLoading === deal.id ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Grabbing...
                                </>
                              ) : (
                                <>
                                  <Zap className="w-4 h-4" />
                                  Grab Deal
                                </>
                              )}
                            </motion.button>
                          )}
                          
                          <div className="text-right flex flex-col gap-2">
                            <div className="flex items-center gap-2 justify-end">
                              <div className={`inline-flex items-center px-3 py-1 rounded-full text-sm
                                          ${getConfidenceColor(deal.aiConfidence)}`}>
                                <motion.div
                                  initial={{ scale: 0 }}
                                  animate={{ scale: 1 }}
                                  transition={{ delay: 0.2 }}
                                  className="flex items-center gap-2"
                                >
                                  <Sparkles className="w-4 h-4" />
                                  <span className="font-medium">{deal.aiConfidence}%</span>
                                </motion.div>
                              </div>
                              {deal.has_transfer && (
                                <motion.div
                                  initial={{ scale: 0, opacity: 0 }}
                                  animate={{ scale: 1, opacity: 1 }}
                                  transition={{ delay: 0.3 }}
                                  className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium
                                           bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                                  title="This lead was transferred to your team"
                                >
                                  <CheckCircle2 className="w-3 h-3 mr-1.5" />
                                  TRANSFERRED
                                </motion.div>
                              )}
                            </div>
                            
                            {/* Action Request Badges - High-Value KPI Indicators */}
                            {(deal.requested_text || deal.requested_email || deal.requested_callback) && (
                              <div className="flex items-center gap-2 justify-end flex-wrap">
                                {deal.requested_text && (
                                  <motion.div
                                    initial={{ scale: 0, opacity: 0, y: 10 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    transition={{ delay: 0.35, type: "spring", stiffness: 300 }}
                                    className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold
                                             bg-gradient-to-r from-cyan-500/20 to-blue-500/20 text-cyan-300 
                                             border border-cyan-400/40 shadow-[0_0_12px_rgba(34,211,238,0.3)]
                                             hover:shadow-[0_0_20px_rgba(34,211,238,0.5)] transition-shadow duration-300"
                                    title="Lead requested to receive a text message"
                                  >
                                    <Phone className="w-3.5 h-3.5 mr-1.5" />
                                    TEXT ME
                                  </motion.div>
                                )}
                                {deal.requested_email && (
                                  <motion.div
                                    initial={{ scale: 0, opacity: 0, y: 10 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    transition={{ delay: 0.4, type: "spring", stiffness: 300 }}
                                    className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold
                                             bg-gradient-to-r from-violet-500/20 to-purple-500/20 text-violet-300 
                                             border border-violet-400/40 shadow-[0_0_12px_rgba(139,92,246,0.3)]
                                             hover:shadow-[0_0_20px_rgba(139,92,246,0.5)] transition-shadow duration-300"
                                    title="Lead requested to receive an email"
                                  >
                                    <Mail className="w-3.5 h-3.5 mr-1.5" />
                                    EMAIL ME
                                  </motion.div>
                                )}
                                {deal.requested_callback && (
                                  <motion.div
                                    initial={{ scale: 0, opacity: 0, y: 10 }}
                                    animate={{ scale: 1, opacity: 1, y: 0 }}
                                    transition={{ delay: 0.45, type: "spring", stiffness: 300 }}
                                    className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold
                                             bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 
                                             border border-amber-400/40 shadow-[0_0_12px_rgba(251,191,36,0.3)]
                                             hover:shadow-[0_0_20px_rgba(251,191,36,0.5)] transition-shadow duration-300"
                                    title="Lead requested a callback"
                                  >
                                    <PhoneCall className="w-3.5 h-3.5 mr-1.5" />
                                    CALL BACK
                                  </motion.div>
                                )}
                              </div>
                            )}
                            <p className="text-sm text-gray-500">
                              {formatDuration(deal.duration)}
                            </p>
                          </div>
                          {expandedDeal === deal.id ? (
                            <motion.div
                              initial={{ rotate: 0 }}
                              animate={{ rotate: 180 }}
                            >
                              <ChevronUp className="w-5 h-5 text-gray-400" />
                            </motion.div>
                          ) : (
                            <motion.div
                              initial={{ rotate: 180 }}
                              animate={{ rotate: 0 }}
                            >
                              <ChevronDown className="w-5 h-5 text-gray-400" />
                            </motion.div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Content */}
                    <AnimatePresence>
                      {expandedDeal === deal.id && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          className="border-t border-slate-600/50"
                        >
                          {/* Audio Player */}
                          {deal.ultravox_call_id && (
                            <div className="p-6 bg-slate-700/30 border-b border-slate-600/50">
                              <div className="flex items-center gap-4">
                                <button
                                  onClick={() => handleAudioPlay(deal.id, deal.ultravox_call_id!)}
                                  className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center
                                         hover:bg-blue-700 transition-all duration-300 hover:scale-105"
                                >
                                  {playingAudio === deal.id ? (
                                    <Pause className="w-5 h-5" />
                                  ) : (
                                    <Play className="w-5 h-5" />
                                  )}
                                </button>
                                
                                <div className="flex-1">
                                  <div className="h-2 bg-slate-600/50 rounded-full overflow-hidden">
                                    <motion.div 
                                      className="h-full bg-blue-600 transition-all duration-300"
                                      style={{ width: `${playingAudio === deal.id ? audioProgress : 0}%` }}
                                      initial={{ width: '0%' }}
                                      animate={{ width: `${playingAudio === deal.id ? audioProgress : 0}%` }}
                                      transition={{ duration: 0.3 }}
                                    />
                                  </div>
                                </div>

                                <Volume2 className="w-5 h-5 text-slate-400" />
                              </div>
                            </div>
                          )}

                          {/* Transcript */}
                          <div className="p-6 space-y-3">
                            <div className="flex items-center gap-2 mb-4">
                              <MessageSquare className="w-5 h-5 text-slate-400" />
                              <h4 className="font-medium text-white">Conversation Transcript</h4>
                            </div>
                            
                            <div className="space-y-3">
                              {(() => {
                                // Parse and validate transcript
                                const transcriptText = deal.transcript[0]?.trim();
                                if (!transcriptText) {
                                  return (
                                    <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                                      <div className="text-center py-8">
                                        <MessageSquare className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                                        <h3 className="text-lg font-semibold text-white mb-2">
                                          No Transcript Available
                                        </h3>
                                        <p className="text-slate-400 text-sm">
                                          The conversation transcript for this call is not available.
                                        </p>
                                      </div>
                                    </div>
                                  );
                                }

                                // Split transcript into messages, handling various line break formats
                                const messages = transcriptText
                                  .split(/\r?\n\s*\n/)
                                  .map(msg => msg.trim())
                                  .filter(Boolean)
                                  .filter(msg => !msg.includes('(New Call) Respond as if you are answering the phone'));

                                if (messages.length === 0) {
                                  return (
                                    <div className="bg-slate-800/50 rounded-xl p-6 border border-slate-700">
                                      <div className="text-center py-8">
                                        <MessageSquare className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                                        <h3 className="text-lg font-semibold text-white mb-2">
                                          No Transcript Available
                                        </h3>
                                        <p className="text-slate-400 text-sm">
                                          The conversation transcript for this call is not available.
                                        </p>
                                      </div>
                                    </div>
                                  );
                                }

                                return messages.map((message, index) => {
                                  const isUser = /^User:/i.test(message);
                                  const isAgent = /^Agent:/i.test(message);
                                  
                                  // Skip messages without proper prefix
                                  if (!isUser && !isAgent) return null;
                                  
                                  const text = message.replace(/^(User|Agent):\s*/i, '');
                                  
                                  return (
                                    <div key={index} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                                      <span className={`text-xs font-medium mb-1 px-1 ${
                                        isUser ? 'text-blue-400' : 'text-slate-500'
                                      }`}>
                                        {isUser ? 'Customer' : 'AI Agent'}
                                      </span>
                                      <div className={`max-w-[70%] rounded-2xl px-4 py-2.5 shadow-sm ${
                                        isUser 
                                          ? 'bg-blue-600 text-white rounded-br-sm' 
                                          : 'bg-slate-700 text-slate-100 rounded-bl-sm'
                                      }`}>
                                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                          {text}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                });
                              })()}
                            </div>
                          </div>

                          {/* Actions - Logic:
                              - Archived deals: Always show Save to CRM + Discard (no claiming needed)
                              - Active unclaimed deals (Available/All): Show "Not Interested" + "Grab Deal"
                              - Active claimed deals (My Deals): Show "Save Deal" + "Discard Deal"
                          */}
                          <div className="p-6 bg-slate-700/30 border-t border-slate-600/50">
                            <div className="flex items-center justify-end gap-3">
                              {/* For ARCHIVED deals: Always show Save/Discard (no claiming) */}
                              {showArchives ? (
                                <>
                                  <motion.button
                                    onClick={() => setSaveDealModal({ isOpen: true, deal })}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    className="flex items-center gap-2 px-4 py-2 text-emerald-400 bg-emerald-500/20
                                             hover:bg-emerald-500/30 border border-emerald-500/30 rounded-lg transition-all duration-300"
                                  >
                                    <CheckCircle2 className="w-5 h-5" />
                                    Save to CRM
                                  </motion.button>
                                  <motion.button
                                    onClick={() => setDiscardDealModal({ isOpen: true, deal })}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    className="flex items-center gap-2 px-4 py-2 text-red-400 bg-red-500/20
                                             hover:bg-red-500/30 border border-red-500/30 rounded-lg transition-all duration-300"
                                  >
                                    <XCircle className="w-5 h-5" />
                                    Discard
                                  </motion.button>
                                </>
                              ) : (activeTab === 'allDeals' || activeTab === 'available') && !deal.snaggedBy && !deal.claimed_by ? (
                                <>
                                  <motion.button
                                    onClick={() => handleStatusUpdate(deal.id, 'not_interested')}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    className="flex items-center gap-2 px-4 py-2 text-red-400 bg-red-500/20
                                             hover:bg-red-500/30 border border-red-500/30 rounded-lg transition-all duration-300"
                                  >
                                    <XCircle className="w-5 h-5" />
                                    Not Interested
                                  </motion.button>
                                  <motion.button
                                    onClick={() => handleGrabDeal(deal.id)}
                                    disabled={grabLoading === deal.id}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 
                                             text-white rounded-lg hover:from-emerald-600 hover:to-teal-600 
                                             transition-all duration-200 shadow-lg hover:shadow-xl
                                             transform hover:-translate-y-0.5 font-medium
                                             disabled:opacity-50 disabled:cursor-not-allowed"
                                  >
                                    {grabLoading === deal.id ? (
                                      <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Grabbing Deal...
                                      </>
                                    ) : (
                                      <>
                                        <Zap className="w-5 h-5" />
                                        Grab Deal
                                      </>
                                    )}
                                  </motion.button>
                                </>
                              ) : activeTab === 'myDeals' ? (
                                <>
                                  {deal.claim_expires_at && (
                                    <div className="flex items-center gap-2 px-3 py-2 bg-amber-500/20 border border-amber-500/30 rounded-lg mb-3">
                                      <Clock className="w-4 h-4 text-amber-400" />
                                      <span className="text-sm text-amber-300 font-medium">
                                        Time remaining: {getClaimTimeRemaining(deal.claim_expires_at)}
                                      </span>
                                    </div>
                                  )}
                                  <motion.button
                                    onClick={() => setSaveDealModal({ isOpen: true, deal })}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    className="flex items-center gap-2 px-4 py-2 text-emerald-400 bg-emerald-500/20
                                             hover:bg-emerald-500/30 border border-emerald-500/30 rounded-lg transition-all duration-300"
                                  >
                                    <CheckCircle2 className="w-5 h-5" />
                                    Save Deal
                                  </motion.button>
                                  <motion.button
                                    onClick={() => setDiscardDealModal({ isOpen: true, deal })}
                                    whileHover={{ scale: 1.02 }}
                                    whileTap={{ scale: 0.98 }}
                                    className="flex items-center gap-2 px-4 py-2 text-red-400 bg-red-500/20
                                             hover:bg-red-500/30 border border-red-500/30 rounded-lg transition-all duration-300"
                                  >
                                    <XCircle className="w-5 h-5" />
                                    Discard Deal
                                  </motion.button>
                                </>
                              ) : null}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
          
          {/* Pagination Controls */}
          {filteredDeals.length > 0 && totalDeals > itemsPerPage && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4
                       bg-slate-800/30 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6"
            >
              {/* Results summary */}
              <div className="text-sm text-slate-400">
                Showing{' '}
                <span className="font-semibold text-white">
                  {(currentPage - 1) * itemsPerPage + 1}
                </span>
                {' '}-{' '}
                <span className="font-semibold text-white">
                  {Math.min(currentPage * itemsPerPage, totalDeals)}
                </span>
                {' '}of{' '}
                <span className="font-semibold text-white">{totalDeals}</span>
                {' '}deals
              </div>
              
              {/* Page controls */}
              <div className="flex items-center gap-2">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handlePageChange(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-slate-700/50 text-white rounded-lg
                           hover:bg-slate-700 transition-colors disabled:opacity-30 disabled:cursor-not-allowed
                           flex items-center gap-2 border border-slate-600/50"
                >
                  <ChevronDown className="w-4 h-4 rotate-90" />
                  Previous
                </motion.button>
                
                {/* Page numbers */}
                <div className="flex items-center gap-1">
                  {(() => {
                    const totalPages = Math.ceil(totalDeals / itemsPerPage);
                    const pages = [];
                    const maxVisible = 5;
                    
                    let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
                    let endPage = Math.min(totalPages, startPage + maxVisible - 1);
                    
                    if (endPage - startPage + 1 < maxVisible) {
                      startPage = Math.max(1, endPage - maxVisible + 1);
                    }
                    
                    if (startPage > 1) {
                      pages.push(
                        <button
                          key={1}
                          onClick={() => handlePageChange(1)}
                          className="w-10 h-10 rounded-lg bg-slate-700/30 text-slate-300 hover:bg-slate-700 transition-colors"
                        >
                          1
                        </button>
                      );
                      if (startPage > 2) {
                        pages.push(
                          <span key="ellipsis-1" className="text-slate-500 px-2">...</span>
                        );
                      }
                    }
                    
                    for (let i = startPage; i <= endPage; i++) {
                      pages.push(
                        <motion.button
                          key={i}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handlePageChange(i)}
                          className={`w-10 h-10 rounded-lg transition-all ${
                            i === currentPage
                              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/30'
                              : 'bg-slate-700/30 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {i}
                        </motion.button>
                      );
                    }
                    
                    if (endPage < totalPages) {
                      if (endPage < totalPages - 1) {
                        pages.push(
                          <span key="ellipsis-2" className="text-slate-500 px-2">...</span>
                        );
                      }
                      pages.push(
                        <button
                          key={totalPages}
                          onClick={() => handlePageChange(totalPages)}
                          className="w-10 h-10 rounded-lg bg-slate-700/30 text-slate-300 hover:bg-slate-700 transition-colors"
                        >
                          {totalPages}
                        </button>
                      );
                    }
                    
                    return pages;
                  })()}
                </div>
                
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => handlePageChange(Math.min(Math.ceil(totalDeals / itemsPerPage), currentPage + 1))}
                  disabled={currentPage >= Math.ceil(totalDeals / itemsPerPage)}
                  className="px-4 py-2 bg-slate-700/50 text-white rounded-lg
                           hover:bg-slate-700 transition-colors disabled:opacity-30 disabled:cursor-not-allowed
                           flex items-center gap-2 border border-slate-600/50"
                >
                  Next
                  <ChevronDown className="w-4 h-4 -rotate-90" />
                </motion.button>
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Save Deal Modal */}
      <AnimatePresence>
        {saveDealModal.isOpen && saveDealModal.deal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !saveLoading && setSaveDealModal({ isOpen: false, deal: null })}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6 max-w-2xl w-full max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                  <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                  Save Deal
                </h3>
                <button
                  onClick={() => setSaveDealModal({ isOpen: false, deal: null })}
                  disabled={saveLoading}
                  className="text-slate-400 hover:text-white transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                handleSaveDeal({
                  notes: formData.get('notes') as string,
                  deal_value: formData.get('deal_value') as string,
                  pipeline_stage: formData.get('pipeline_stage') as string,
                });
              }}>
                <div className="space-y-4">
                  {/* Lead Information (Read-only) */}
                  <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-700/30">
                    <p className="text-slate-400 text-sm mb-1">Lead Name</p>
                    <p className="text-white font-medium">{saveDealModal.deal.leadName}</p>
                    <p className="text-slate-400 text-sm mt-2 mb-1">Phone</p>
                    <p className="text-white">{formatPhoneNumber(saveDealModal.deal.phoneNumber)}</p>
                  </div>

                  {/* Deal Value */}
                  <div>
                    <label className="block text-slate-300 text-sm font-medium mb-2">
                      Estimated Deal Value
                    </label>
                    <input
                      type="text"
                      name="deal_value"
                      defaultValue={saveDealModal.deal.deal_value || ''}
                      placeholder="e.g., $5,000"
                      className="w-full px-4 py-2 bg-slate-900/50 border border-slate-700/50 rounded-lg
                               text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50"
                    />
                  </div>

                  {/* Pipeline Stage */}
                  <div>
                    <label className="block text-slate-300 text-sm font-medium mb-2">
                      Pipeline Stage
                    </label>
                    <select
                      name="pipeline_stage"
                      defaultValue="new_lead"
                      className="w-full px-4 py-2 bg-slate-900/50 border border-slate-700/50 rounded-lg
                               text-white focus:outline-none focus:border-emerald-500/50"
                    >
                      <option value="new_lead">New Lead</option>
                      <option value="contacted">Contacted</option>
                      <option value="qualified">Qualified</option>
                      <option value="needs_analysis">Needs Analysis</option>
                      <option value="proposal_sent">Proposal Sent</option>
                      <option value="in_processing">In Processing</option>
                      <option value="underwriting">Underwriting</option>
                    </select>
                  </div>

                  {/* Notes */}
                  <div>
                    <label className="block text-slate-300 text-sm font-medium mb-2">
                      Additional Notes
                    </label>
                    <textarea
                      name="notes"
                      defaultValue={saveDealModal.deal.notes || ''}
                      rows={4}
                      placeholder="Add any additional notes about this deal..."
                      className="w-full px-4 py-2 bg-slate-900/50 border border-slate-700/50 rounded-lg
                               text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500/50 resize-none"
                    />
                  </div>
                </div>

                <div className="flex gap-3 mt-6">
                  <button
                    type="button"
                    onClick={() => setSaveDealModal({ isOpen: false, deal: null })}
                    disabled={saveLoading}
                    className="flex-1 px-4 py-3 bg-slate-700/50 text-white rounded-lg
                             hover:bg-slate-700 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saveLoading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-lg
                             hover:from-emerald-600 hover:to-teal-600 transition-all duration-200
                             disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {saveLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Save to CRM
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Discard Deal Modal */}
      <AnimatePresence>
        {discardDealModal.isOpen && discardDealModal.deal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !discardLoading && setDiscardDealModal({ isOpen: false, deal: null })}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6 max-w-md w-full"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-2xl font-bold text-white flex items-center gap-2">
                  <XCircle className="w-6 h-6 text-red-400" />
                  Discard Deal
                </h3>
                <button
                  onClick={() => setDiscardDealModal({ isOpen: false, deal: null })}
                  disabled={discardLoading}
                  className="text-slate-400 hover:text-white transition-colors disabled:opacity-50"
                >
                  <XCircle className="w-6 h-6" />
                </button>
              </div>

              <p className="text-slate-300 mb-4">
                Are you sure you want to discard this deal? This action cannot be undone.
              </p>

              <div className="bg-slate-900/50 rounded-lg p-4 border border-slate-700/30 mb-6">
                <p className="text-slate-400 text-sm mb-1">Lead</p>
                <p className="text-white font-medium">{discardDealModal.deal.leadName}</p>
                <p className="text-slate-400 text-sm mt-2 mb-1">Phone</p>
                <p className="text-white">{formatPhoneNumber(discardDealModal.deal.phoneNumber)}</p>
              </div>

              <form onSubmit={(e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                handleDiscardDeal(formData.get('reason') as string);
              }}>
                <div className="mb-6">
                  <label className="block text-slate-300 text-sm font-medium mb-2">
                    Reason for discarding (optional)
                  </label>
                  <textarea
                    name="reason"
                    rows={3}
                    placeholder="Why are you discarding this deal?"
                    className="w-full px-4 py-2 bg-slate-900/50 border border-slate-700/50 rounded-lg
                             text-white placeholder-slate-500 focus:outline-none focus:border-red-500/50 resize-none"
                  />
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setDiscardDealModal({ isOpen: false, deal: null })}
                    disabled={discardLoading}
                    className="flex-1 px-4 py-3 bg-slate-700/50 text-white rounded-lg
                             hover:bg-slate-700 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={discardLoading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-red-500 to-rose-500 text-white rounded-lg
                             hover:from-red-600 hover:to-rose-600 transition-all duration-200
                             disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {discardLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Discarding...
                      </>
                    ) : (
                      <>
                        <XCircle className="w-5 h-5" />
                        Discard Deal
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notification Settings Modal */}
      <AnimatePresence>
        {showNotificationSettings && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !notificationSettingsLoading && setShowNotificationSettings(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-800/95 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-6 max-w-md w-full"
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-xl font-bold text-white flex items-center gap-2">
                  <Mail className="w-6 h-6 text-indigo-400" />
                  Deal Notifications
                </h3>
                <button
                  onClick={() => setShowNotificationSettings(false)}
                  disabled={notificationSettingsLoading}
                  className="text-slate-400 hover:text-white transition-colors disabled:opacity-50"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <p className="text-slate-400 text-sm mb-6">
                Get notified by email whenever AI detects a new potential deal. Leave empty to disable notifications.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="block text-slate-300 text-sm font-medium mb-2">
                    Notification Email
                  </label>
                  <input
                    type="email"
                    value={notificationEmail}
                    onChange={(e) => setNotificationEmail(e.target.value)}
                    placeholder="sales@yourcompany.com"
                    disabled={notificationSettingsLoading}
                    className="w-full px-4 py-3 bg-slate-900/50 border border-slate-700/50 rounded-xl
                             text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500/50
                             disabled:opacity-50 transition-colors"
                  />
                </div>

                {notificationSaveSuccess && (
                  <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex items-center gap-2 text-emerald-400 text-sm bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Settings saved successfully!
                  </motion.div>
                )}

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowNotificationSettings(false)}
                    disabled={notificationSettingsLoading}
                    className="flex-1 px-4 py-3 bg-slate-700/50 text-white rounded-xl
                             hover:bg-slate-700 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={saveNotificationSettings}
                    disabled={notificationSettingsLoading}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-xl
                             hover:from-indigo-600 hover:to-purple-600 transition-all duration-200
                             disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {notificationSettingsLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="w-5 h-5" />
                        Save Settings
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </DashboardLayout>
  );
}