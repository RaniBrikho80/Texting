import { useEffect, useState, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowLeft, 
  Settings, 
  CheckCircle2, 
  Building2, 
  Phone, 
  FileText, 
  Calendar,
  RefreshCw,
  Megaphone,
  Bot,
  Search,
  MessageSquare,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  ChevronRight,
  Inbox,
  History,
  AlertTriangle,
  Timer,
  AlertOctagon,
  BookOpen,
  Sparkles,
  BellOff,
  Bell,
  X
} from 'lucide-react';
import { useNotifications } from '../components/NotificationSystem';
import { ConfigureAgentModal } from '../components/ConfigureAgentModal';
import { ThemeToggle } from '../components/ThemeToggle';

interface Organization {
  id: string;
  name: string;
  industry: string;
  status: string;
  logo_url?: string;
  created_at: string;
  work_queue: {
    pending_configs: number;
    change_requests: number;
    unread_chats: number;
    total: number;
    // SLA summary for organization cards
    most_urgent_status?: 'normal' | 'high' | 'urgent' | 'breach' | 'critical_breach';
    overdue_count?: number;
    oldest_age_hours?: number;
    has_urgent?: boolean;
    has_overdue?: boolean;
  };
}

interface WorkQueueItem {
  id: string;
  type: 'campaign' | 'receptionist' | 'custom_agent';
  name: string;
  status: string;
  priority: 'urgent' | 'high' | 'normal';
  created_at: string;
  updated_at: string;
  has_change_request?: boolean;
  has_unread_chat?: boolean;
  intake_session_id?: string;
  // SLA metadata
  age_hours?: number;
  age_minutes?: number;
  age_days?: number;
  sla_deadline_at?: string;
  sla_status?: 'normal' | 'high' | 'urgent' | 'breach' | 'critical_breach';
  time_remaining_seconds?: number;
  is_overdue?: boolean;
  // Snooze metadata
  is_snoozed?: boolean;
  snooze_until?: string;
}

// Snooze duration options (in minutes)
const SNOOZE_OPTIONS = [
  { label: '30 min', value: 30 },
  { label: '1 hour', value: 60 },
  { label: '2 hours', value: 120 },
  { label: '4 hours (max)', value: 240 },
];

interface AgentHistoryItem {
  id: string;
  type: 'campaign' | 'receptionist' | 'custom_agent';
  name: string;
  status: string;
  configuration_status: 'draft' | 'published' | null;
  created_at: string;
  updated_at: string;
  prompt_preview?: string;
  organization_id: string;
  is_saved_agent?: boolean;
}

interface SavedAgent {
  id: string;
  name: string;
  description?: string;
  industry?: string;
  use_case_tags?: string[];
  usage_count?: number;
  created_at: string;
  approved_at?: string;
  prompt_preview?: string;
}

type MainView = 'organizations' | 'organization-detail';
type DetailTab = 'work-queue' | 'agent-library' | 'agent-history';
type HistoryFilter = 'all' | 'campaign' | 'receptionist' | 'custom_agent';

// Helper function to format waiting time
const formatWaitingTime = (ageHours: number | undefined, ageDays: number | undefined): string => {
  if (ageHours === undefined) return 'Unknown';
  
  if (ageDays !== undefined && ageDays >= 1) {
    const hours = Math.round(ageHours % 24);
    return `${ageDays}d ${hours}h`;
  }
  
  if (ageHours < 1) {
    const minutes = Math.round(ageHours * 60);
    return `${minutes}m`;
  }
  
  return `${Math.round(ageHours)}h`;
};

// Helper function to format countdown time
const formatCountdown = (timeRemainingSeconds: number | undefined): string => {
  if (timeRemainingSeconds === undefined) return '--';
  
  const isOverdue = timeRemainingSeconds < 0;
  const absSeconds = Math.abs(timeRemainingSeconds);
  
  const days = Math.floor(absSeconds / (24 * 60 * 60));
  const hours = Math.floor((absSeconds % (24 * 60 * 60)) / (60 * 60));
  const minutes = Math.floor((absSeconds % (60 * 60)) / 60);
  
  let timeStr = '';
  if (days > 0) {
    timeStr = `${days}d ${hours}h`;
  } else if (hours > 0) {
    timeStr = `${hours}h ${minutes}m`;
  } else {
    timeStr = `${minutes}m`;
  }
  
  return isOverdue ? `Overdue by ${timeStr}` : timeStr;
};

// SLA status colors and labels
const getSLAStatusConfig = (slaStatus: string | undefined, isOverdue: boolean | undefined) => {
  if (isOverdue || slaStatus === 'critical_breach') {
    return {
      bgColor: 'bg-red-500/20',
      textColor: 'text-red-400',
      borderColor: 'border-red-500/50',
      label: 'OVERDUE',
      pulse: true
    };
  }
  
  switch (slaStatus) {
    case 'breach':
      return {
        bgColor: 'bg-red-500/15',
        textColor: 'text-red-400',
        borderColor: 'border-red-400/40',
        label: 'Breached',
        pulse: true
      };
    case 'urgent':
      return {
        bgColor: 'bg-orange-500/15',
        textColor: 'text-orange-400',
        borderColor: 'border-orange-400/40',
        label: 'Urgent',
        pulse: false
      };
    case 'high':
      return {
        bgColor: 'bg-yellow-500/15',
        textColor: 'text-yellow-400',
        borderColor: 'border-yellow-400/40',
        label: 'High Priority',
        pulse: false
      };
    default:
      return {
        bgColor: 'bg-blue-500/10',
        textColor: 'text-blue-400',
        borderColor: 'border-blue-400/30',
        label: 'Normal',
        pulse: false
      };
  }
};

export function PromptEngineerWorkspace() {
  const { user, systemRole } = useAuth();
  const navigate = useNavigate();
  const { addNotification } = useNotifications();
  
  const [mainView, setMainView] = useState<MainView>('organizations');
  const [detailTab, setDetailTab] = useState<DetailTab>('work-queue');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [workQueue, setWorkQueue] = useState<WorkQueueItem[]>([]);
  const [agentLibrary, setAgentLibrary] = useState<SavedAgent[]>([]);
  const [agentHistory, setAgentHistory] = useState<AgentHistoryItem[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [selectedAgent, setSelectedAgent] = useState<WorkQueueItem | AgentHistoryItem | null>(null);
  const [snoozeMenuOpen, setSnoozeMenuOpen] = useState<string | null>(null);
  const [snoozingItem, setSnoozingItem] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [workingHours, setWorkingHours] = useState({ start_hour: 15, end_hour: 22, timezone: 'UTC' });
  const [savingSettings, setSavingSettings] = useState(false);
  
  // Live countdown timer state - tracks elapsed seconds since data was fetched
  const [countdownTick, setCountdownTick] = useState(0);

  const hasAccess = systemRole === 'prompt_engineer' || systemRole === 'master_admin';
  
  // Snooze handler
  const handleSnooze = async (item: WorkQueueItem, durationMinutes: number) => {
    setSnoozingItem(item.id);
    setSnoozeMenuOpen(null);
    
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-shifts/snooze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          item_type: item.type,
          item_id: item.id,
          duration_minutes: durationMinutes
        })
      });
      
      if (!response.ok) throw new Error('Failed to snooze item');
      
      const result = await response.json();
      addNotification({
        type: 'success',
        title: 'Item Snoozed',
        message: `${item.name} snoozed for ${result.data?.duration_minutes || durationMinutes} minutes`
      });
      
      // Refresh work queue
      if (selectedOrg) {
        fetchOrganizationDetail(selectedOrg.id);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        title: 'Snooze Failed',
        message: error instanceof Error ? error.message : 'Could not snooze item'
      });
    } finally {
      setSnoozingItem(null);
    }
  };
  
  const handleUnsnooze = async (item: WorkQueueItem) => {
    setSnoozingItem(item.id);
    
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-shifts/snooze/${item.type}/${item.id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      if (!response.ok) throw new Error('Failed to unsnooze item');
      
      addNotification({
        type: 'success',
        title: 'Snooze Cancelled',
        message: `${item.name} alerts resumed`
      });
      
      if (selectedOrg) {
        fetchOrganizationDetail(selectedOrg.id);
      }
    } catch (error) {
      addNotification({
        type: 'error',
        title: 'Unsnooze Failed',
        message: error instanceof Error ? error.message : 'Could not resume alerts'
      });
    } finally {
      setSnoozingItem(null);
    }
  };
  
  // Fetch working hours settings (master admin only)
  const fetchWorkingHours = async () => {
    if (systemRole !== 'master_admin') return;
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-shifts/working-hours`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (response.ok) {
        const result = await response.json();
        if (result.data) {
          setWorkingHours({
            start_hour: result.data.start_hour ?? 15,
            end_hour: result.data.end_hour ?? 22,
            timezone: result.data.timezone ?? 'UTC'
          });
        }
      }
    } catch (error) {
      console.error('Failed to fetch working hours:', error);
    }
  };
  
  // Save working hours settings
  const handleSaveWorkingHours = async () => {
    setSavingSettings(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-shifts/working-hours`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          start_hour: workingHours.start_hour,
          start_minute: 0,
          end_hour: workingHours.end_hour,
          end_minute: 0,
          timezone: workingHours.timezone
        })
      });
      
      if (!response.ok) throw new Error('Failed to save settings');
      
      addNotification({
        type: 'success',
        title: 'Settings Saved',
        message: 'Working hours updated successfully'
      });
      setShowSettingsModal(false);
    } catch (error) {
      addNotification({
        type: 'error',
        title: 'Save Failed',
        message: error instanceof Error ? error.message : 'Could not save settings'
      });
    } finally {
      setSavingSettings(false);
    }
  };
  
  // Live countdown timer - updates every minute
  useEffect(() => {
    if (workQueue.length === 0) return;
    
    const interval = setInterval(() => {
      setCountdownTick(prev => prev + 60); // Add 60 seconds each tick
    }, 60000); // Update every minute
    
    return () => clearInterval(interval);
  }, [workQueue.length]);
  
  // Reset countdown tick when work queue is refreshed
  useEffect(() => {
    setCountdownTick(0);
  }, [workQueue]);
  
  // Calculate live time remaining for an item
  const getLiveTimeRemaining = useCallback((item: WorkQueueItem): number | undefined => {
    if (item.time_remaining_seconds === undefined) return undefined;
    return item.time_remaining_seconds - countdownTick;
  }, [countdownTick]);
  
  // Check if item is overdue based on live countdown
  const isItemOverdue = useCallback((item: WorkQueueItem): boolean => {
    const liveRemaining = getLiveTimeRemaining(item);
    if (liveRemaining === undefined) return item.is_overdue || false;
    return liveRemaining < 0;
  }, [getLiveTimeRemaining]);

  useEffect(() => {
    if (!hasAccess) {
      navigate('/select-org');
      return;
    }
    fetchOrganizations();
    fetchWorkingHours();
  }, [user, hasAccess]);

  const fetchOrganizations = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      if (!token) {
        navigate('/login');
        return;
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-workspace/organizations`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch organizations');
      }

      const data = await response.json();
      setOrganizations(data.organizations || []);
    } catch (error) {
      console.error('Failed to fetch organizations:', error);
      addNotification({
        type: 'error',
        title: 'Load Failed',
        message: 'Failed to load organizations',
        duration: 3000
      });
    } finally {
      setLoading(false);
    }
  };

  const fetchOrganizationDetail = async (orgId: string) => {
    try {
      setLoadingDetail(true);
      const token = localStorage.getItem('jwt_token');
      
      const [workQueueRes, historyRes, libraryRes] = await Promise.all([
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-workspace/organizations/${orgId}/work-queue`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-workspace/organizations/${orgId}/agent-history`, {
          headers: { 'Authorization': `Bearer ${token}` }
        }),
        fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-workspace/organizations/${orgId}/agent-library`, {
          headers: { 'Authorization': `Bearer ${token}` }
        })
      ]);

      if (workQueueRes.ok) {
        const wqData = await workQueueRes.json();
        setWorkQueue(wqData.items || []);
      }
      
      if (historyRes.ok) {
        const histData = await historyRes.json();
        setAgentHistory(histData.agents || []);
      }
      
      if (libraryRes.ok) {
        const libData = await libraryRes.json();
        setAgentLibrary(libData.agents || []);
      }
    } catch (error) {
      console.error('Failed to fetch organization details:', error);
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSelectOrganization = (org: Organization) => {
    setSelectedOrg(org);
    setMainView('organization-detail');
    setDetailTab('work-queue');
    fetchOrganizationDetail(org.id);
  };

  const handleBackToOrganizations = () => {
    setMainView('organizations');
    setSelectedOrg(null);
    setWorkQueue([]);
    setAgentLibrary([]);
    setAgentHistory([]);
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    if (mainView === 'organizations') {
      await fetchOrganizations();
    } else if (selectedOrg) {
      await fetchOrganizationDetail(selectedOrg.id);
    }
    setRefreshing(false);
  };

  const handleCopyPrompt = async (agent: AgentHistoryItem) => {
    if (!selectedOrg) {
      addNotification({
        type: 'error',
        title: 'Error',
        message: 'No organization selected',
        duration: 2000
      });
      return;
    }
    
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-workspace/organizations/${selectedOrg.id}/agents/${agent.id}/full-prompt?type=${agent.type}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      if (!response.ok) {
        throw new Error('Failed to fetch prompt');
      }
      
      const data = await response.json();
      
      if (!data.prompt) {
        addNotification({
          type: 'warning',
          title: 'No Prompt Available',
          message: `Agent "${agent.name}" does not have a saved prompt to copy`,
          duration: 3000
        });
        return;
      }
      
      await navigator.clipboard.writeText(data.prompt);
      addNotification({
        type: 'success',
        title: 'Full Prompt Copied',
        message: `Complete prompt from "${agent.name}" copied to clipboard`,
        duration: 2000
      });
    } catch (error) {
      addNotification({
        type: 'error',
        title: 'Copy Failed',
        message: 'Failed to copy prompt to clipboard',
        duration: 2000
      });
    }
  };

  const handleOpenAgent = (agent: WorkQueueItem | AgentHistoryItem) => {
    setSelectedAgent(agent);
    setShowConfigureModal(true);
  };

  const filteredOrganizations = useMemo(() => {
    if (!searchQuery.trim()) return organizations;
    const query = searchQuery.toLowerCase();
    return organizations.filter(org => 
      (org.name || '').toLowerCase().includes(query) ||
      (org.industry || '').toLowerCase().includes(query)
    );
  }, [organizations, searchQuery]);

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'all') return agentHistory;
    return agentHistory.filter(agent => agent.type === historyFilter);
  }, [agentHistory, historyFilter]);

  const sortedOrganizations = useMemo(() => {
    return [...filteredOrganizations].sort((a, b) => {
      if (a.work_queue.total !== b.work_queue.total) {
        return b.work_queue.total - a.work_queue.total;
      }
      return a.name.localeCompare(b.name);
    });
  }, [filteredOrganizations]);

  const getWorkQueueBadgeColor = (count: number) => {
    if (count >= 5) return 'bg-red-500 text-white';
    if (count >= 3) return 'bg-orange-500 text-white';
    if (count >= 1) return 'bg-yellow-500 text-black';
    return 'bg-slate-600 text-slate-300';
  };
  
  // Get badge color based on SLA urgency status
  const getSLABadgeColor = (urgentStatus: string | undefined) => {
    switch (urgentStatus) {
      case 'critical_breach':
      case 'breach':
        return 'bg-red-500 text-white animate-pulse';
      case 'urgent':
        return 'bg-orange-500 text-white';
      case 'high':
        return 'bg-yellow-500 text-black';
      default:
        return 'bg-blue-500 text-white';
    }
  };
  
  // Format oldest age for display
  const formatOldestAge = (hours: number | undefined) => {
    if (!hours) return '';
    if (hours >= 24) {
      const days = Math.floor(hours / 24);
      return `${days}d`;
    }
    return `${Math.round(hours)}h`;
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'text-red-400 bg-red-400/10 border-red-400/30';
      case 'high': return 'text-orange-400 bg-orange-400/10 border-orange-400/30';
      default: return 'text-blue-400 bg-blue-400/10 border-blue-400/30';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'campaign': return Megaphone;
      case 'receptionist': return Phone;
      case 'custom_agent': return Bot;
      default: return FileText;
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'campaign': return 'Campaign';
      case 'receptionist': return 'Receptionist';
      case 'custom_agent': return 'Custom Agent';
      default: return 'Agent';
    }
  };

  if (!hasAccess) return null;

  if (loading) {
    return (
      <div className="min-h-screen admin-surface flex items-center justify-center">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 text-theme-primary"
        >
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="text-lg">Loading organizations...</span>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen admin-surface">
      <motion.header 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="surface-glass backdrop-blur-xl border-b admin-border"
      >
        <div className="px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <motion.button
                onClick={mainView === 'organization-detail' ? handleBackToOrganizations : () => navigate('/select-org')}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 px-4 py-2 admin-card 
                         text-theme-secondary hover:text-theme-primary rounded-lg transition-all duration-200"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{mainView === 'organization-detail' ? 'All Organizations' : 'Back'}</span>
              </motion.button>
              
              <div>
                <h1 className="text-2xl font-bold text-theme-primary">
                  {mainView === 'organization-detail' && selectedOrg ? selectedOrg.name : 'Agent Factory'}
                </h1>
                <p className="text-theme-secondary">
                  {mainView === 'organization-detail' 
                    ? 'Manage work queue and agent history'
                    : 'Organization-centered agent configuration workspace'}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              {systemRole === 'master_admin' && (
                <motion.button
                  onClick={() => setShowSettingsModal(true)}
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  className="p-2 rounded-lg admin-card text-theme-secondary hover:text-theme-primary transition-all duration-200"
                  title="Working Hours Settings"
                >
                  <Settings className="w-5 h-5" />
                </motion.button>
              )}
              
              <motion.button
                onClick={handleRefresh}
                disabled={refreshing}
                whileHover={{ scale: refreshing ? 1 : 1.05 }}
                whileTap={{ scale: refreshing ? 1 : 0.95 }}
                className={`p-2 rounded-lg transition-all duration-200 ${
                  refreshing 
                    ? 'surface-muted text-theme-tertiary cursor-not-allowed'
                    : 'admin-card text-theme-secondary hover:text-theme-primary'
                }`}
              >
                <RefreshCw className={`w-5 h-5 ${refreshing ? 'animate-spin' : ''}`} />
              </motion.button>
              
              <ThemeToggle />
              
              <div className="text-right">
                <div className="text-sm font-medium text-theme-primary">{user?.user_metadata?.full_name || user?.email}</div>
                <div className="text-xs text-theme-secondary capitalize">{systemRole?.replace('_', ' ')}</div>
              </div>
            </div>
          </div>
        </div>
      </motion.header>

      <AnimatePresence mode="wait">
        {mainView === 'organizations' ? (
          <motion.div
            key="organizations"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="p-6"
          >
            <div className="mb-6">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                <input
                  type="text"
                  placeholder="Search organizations..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 admin-card border admin-border rounded-xl
                           text-theme-primary placeholder:text-theme-tertiary focus:outline-none focus:ring-2 focus:ring-green-500/50
                           focus:border-green-500/50 transition-all duration-200"
                />
              </div>
              <div className="mt-3 text-sm text-theme-secondary">
                {sortedOrganizations.length} organizations with active work
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {sortedOrganizations.map((org, index) => (
                <motion.div
                  key={org.id}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                  onClick={() => handleSelectOrganization(org)}
                  className={`admin-card backdrop-blur-sm border rounded-xl p-4
                           hover:opacity-90 cursor-pointer transition-all duration-200
                           group ${
                             org.work_queue.has_overdue 
                               ? 'border-red-500/70 hover:border-red-400/70' 
                               : org.work_queue.has_urgent 
                                 ? 'border-orange-500/50 hover:border-orange-400/50'
                                 : 'admin-border'
                           }`}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      {org.logo_url ? (
                        <img src={org.logo_url} alt={org.name} className="w-10 h-10 rounded-lg object-cover" />
                      ) : (
                        <div className="w-10 h-10 rounded-lg surface-muted flex items-center justify-center">
                          <Building2 className="w-5 h-5 text-theme-tertiary" />
                        </div>
                      )}
                      <div>
                        <h3 className="font-medium text-theme-primary group-hover:text-green-400 transition-colors line-clamp-1">
                          {org.name}
                        </h3>
                        <p className="text-xs text-theme-secondary capitalize">{org.industry}</p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-theme-tertiary group-hover:text-green-400 transition-colors" />
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    {org.work_queue.pending_configs > 0 && (
                      <div className={`flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium ${getSLABadgeColor(org.work_queue.most_urgent_status)}`}>
                        <Settings className="w-3 h-3" />
                        <span>{org.work_queue.pending_configs}</span>
                        {org.work_queue.oldest_age_hours && org.work_queue.oldest_age_hours >= 24 && (
                          <span className="text-[10px] opacity-80">({formatOldestAge(org.work_queue.oldest_age_hours)})</span>
                        )}
                      </div>
                    )}
                    {org.work_queue.has_overdue && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-red-600 text-white animate-pulse">
                        <AlertOctagon className="w-3 h-3" />
                        <span>{org.work_queue.overdue_count} overdue</span>
                      </div>
                    )}
                    {org.work_queue.change_requests > 0 && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-purple-500 text-white">
                        <AlertTriangle className="w-3 h-3" />
                        <span>{org.work_queue.change_requests}</span>
                      </div>
                    )}
                    {org.work_queue.unread_chats > 0 && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-blue-500 text-white">
                        <MessageSquare className="w-3 h-3" />
                        <span>{org.work_queue.unread_chats}</span>
                      </div>
                    )}
                    {org.work_queue.total === 0 && (
                      <div className="flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium bg-green-500/20 text-green-400">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>All Clear</span>
                      </div>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>

            {sortedOrganizations.length === 0 && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-16"
              >
                <Building2 className="w-16 h-16 text-theme-tertiary mx-auto mb-4" />
                <h3 className="text-xl font-medium text-theme-primary mb-2">No Organizations Found</h3>
                <p className="text-theme-secondary">
                  {searchQuery ? 'No organizations match your search.' : 'No organizations with pending work.'}
                </p>
              </motion.div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="organization-detail"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="flex flex-col h-[calc(100vh-100px)]"
          >
            <div className="border-b admin-border surface-muted">
              <div className="flex">
                <button
                  onClick={() => setDetailTab('work-queue')}
                  className={`flex items-center gap-2 px-6 py-4 border-b-2 transition-all duration-200 ${
                    detailTab === 'work-queue'
                      ? 'border-green-400 text-green-400 bg-green-400/5'
                      : 'border-transparent text-theme-secondary hover:text-theme-primary hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Inbox className="w-5 h-5" />
                  <span className="font-medium">Work Queue</span>
                  {workQueue.length > 0 && (
                    <span className={`ml-2 px-2 py-0.5 rounded-full text-xs font-bold ${getWorkQueueBadgeColor(workQueue.length)}`}>
                      {workQueue.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setDetailTab('agent-library')}
                  className={`flex items-center gap-2 px-6 py-4 border-b-2 transition-all duration-200 ${
                    detailTab === 'agent-library'
                      ? 'border-purple-400 text-purple-400 bg-purple-400/5'
                      : 'border-transparent text-theme-secondary hover:text-theme-primary hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <BookOpen className="w-5 h-5" />
                  <span className="font-medium">Agent Library</span>
                  {agentLibrary.length > 0 && (
                    <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-purple-500/20 text-purple-300">
                      {agentLibrary.length}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => setDetailTab('agent-history')}
                  className={`flex items-center gap-2 px-6 py-4 border-b-2 transition-all duration-200 ${
                    detailTab === 'agent-history'
                      ? 'border-blue-400 text-blue-400 bg-blue-400/5'
                      : 'border-transparent text-theme-secondary hover:text-theme-primary hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <History className="w-5 h-5" />
                  <span className="font-medium">Agent History</span>
                  <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium surface-muted text-theme-secondary">
                    {agentHistory.length}
                  </span>
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {loadingDetail ? (
                <div className="flex items-center justify-center py-16">
                  <RefreshCw className="w-6 h-6 animate-spin text-theme-tertiary" />
                </div>
              ) : detailTab === 'work-queue' ? (
                <div className="space-y-4">
                  {workQueue.length === 0 ? (
                    <div className="text-center py-16">
                      <CheckCircle2 className="w-16 h-16 text-green-500/50 mx-auto mb-4" />
                      <h3 className="text-xl font-medium text-theme-primary mb-2">All Caught Up</h3>
                      <p className="text-theme-secondary">No pending work items for this organization.</p>
                    </div>
                  ) : (
                    workQueue.map((item, index) => {
                      const TypeIcon = getTypeIcon(item.type);
                      const liveTimeRemaining = getLiveTimeRemaining(item);
                      const liveIsOverdue = isItemOverdue(item);
                      const slaConfig = getSLAStatusConfig(item.sla_status, liveIsOverdue);
                      return (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.05 }}
                          className={`admin-card border rounded-xl p-4 hover:opacity-90 transition-all ${
                            liveIsOverdue ? 'border-red-500/50' : 'admin-border'
                          } ${slaConfig.pulse ? 'animate-pulse' : ''}`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                              <div className={`w-12 h-12 rounded-lg flex items-center justify-center border ${slaConfig.bgColor} ${slaConfig.borderColor}`}>
                                <TypeIcon className={`w-6 h-6 ${slaConfig.textColor}`} />
                              </div>
                              <div>
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-medium text-theme-primary">{item.name}</h4>
                                  <span className={`px-2 py-0.5 rounded text-xs font-medium border ${slaConfig.bgColor} ${slaConfig.textColor} ${slaConfig.borderColor}`}>
                                    {slaConfig.label}
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 mt-1 text-sm text-theme-secondary flex-wrap">
                                  <span className="capitalize">{getTypeLabel(item.type)}</span>
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3" />
                                    Waiting {formatWaitingTime(item.age_hours, item.age_days)}
                                  </span>
                                  <span className="text-theme-tertiary">|</span>
                                  <span className={`flex items-center gap-1 ${liveIsOverdue ? 'text-red-400 font-medium' : 'text-theme-secondary'}`}>
                                    <Timer className="w-3 h-3" />
                                    {liveIsOverdue ? (
                                      <span className="flex items-center gap-1">
                                        <AlertOctagon className="w-3 h-3" />
                                        {formatCountdown(liveTimeRemaining)}
                                      </span>
                                    ) : (
                                      <span>Due in {formatCountdown(liveTimeRemaining)}</span>
                                    )}
                                  </span>
                                </div>
                                <div className="text-xs text-theme-tertiary mt-1">
                                  Created {new Date(item.created_at).toLocaleDateString()} at {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </div>
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-2 flex-wrap justify-end">
                              {item.has_change_request && (
                                <span className="flex items-center gap-1 px-2 py-1 rounded bg-purple-500/20 text-purple-400 text-xs">
                                  <AlertTriangle className="w-3 h-3" />
                                  Change Request
                                </span>
                              )}
                              {item.has_unread_chat && (
                                <span className="flex items-center gap-1 px-2 py-1 rounded bg-blue-500/20 text-blue-400 text-xs">
                                  <MessageSquare className="w-3 h-3" />
                                  Unread
                                </span>
                              )}
                              {item.is_snoozed && (
                                <span className="flex items-center gap-1 px-2 py-1 rounded surface-muted text-theme-secondary text-xs">
                                  <BellOff className="w-3 h-3" />
                                  Snoozed
                                </span>
                              )}
                              
                              <div className="relative">
                                {item.is_snoozed ? (
                                  <motion.button
                                    onClick={() => handleUnsnooze(item)}
                                    disabled={snoozingItem === item.id}
                                    whileHover={{ scale: 1.05 }}
                                    whileTap={{ scale: 0.95 }}
                                    className="flex items-center gap-1 px-3 py-2 surface-muted text-theme-secondary rounded-lg text-sm transition-colors hover:opacity-80"
                                  >
                                    <Bell className="w-4 h-4" />
                                    Resume
                                  </motion.button>
                                ) : (
                                  <>
                                    <motion.button
                                      onClick={() => setSnoozeMenuOpen(snoozeMenuOpen === item.id ? null : item.id)}
                                      disabled={snoozingItem === item.id}
                                      whileHover={{ scale: 1.05 }}
                                      whileTap={{ scale: 0.95 }}
                                      className="flex items-center gap-1 px-3 py-2 surface-muted text-theme-secondary rounded-lg text-sm transition-colors hover:opacity-80"
                                    >
                                      <BellOff className="w-4 h-4" />
                                      Snooze
                                    </motion.button>
                                    {snoozeMenuOpen === item.id && (
                                      <div className="absolute right-0 mt-1 surface-card border admin-border rounded-lg shadow-xl z-20 py-1 min-w-[120px]">
                                        {SNOOZE_OPTIONS.map((option) => (
                                          <button
                                            key={option.value}
                                            onClick={() => handleSnooze(item, option.value)}
                                            className="w-full px-3 py-2 text-left text-sm text-theme-secondary hover:surface-muted hover:text-theme-primary transition-colors"
                                          >
                                            {option.label}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                              
                              <motion.button
                                onClick={() => handleOpenAgent(item)}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                className="flex items-center gap-2 px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg font-medium transition-colors"
                              >
                                <Settings className="w-4 h-4" />
                                Configure
                              </motion.button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })
                  )}
                </div>
              ) : detailTab === 'agent-library' ? (
                <div className="space-y-4">
                  {agentLibrary.length === 0 ? (
                    <div className="text-center py-16">
                      <BookOpen className="w-16 h-16 text-purple-500/50 mx-auto mb-4" />
                      <h3 className="text-xl font-medium text-theme-primary mb-2">No Saved Agents</h3>
                      <p className="text-theme-secondary">No reusable agents have been saved for this organization yet.</p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {agentLibrary.map((agent, index) => (
                        <motion.div
                          key={agent.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.03 }}
                          className="admin-card border border-purple-500/20 rounded-xl p-4 hover:opacity-90 transition-all"
                        >
                          <div className="flex items-start justify-between">
                            <div className="flex items-start gap-4">
                              <div className="w-12 h-12 rounded-lg bg-purple-500/10 border border-purple-500/30 flex items-center justify-center">
                                <Sparkles className="w-6 h-6 text-purple-400" />
                              </div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <h4 className="font-medium text-theme-primary">{agent.name}</h4>
                                  {agent.industry && (
                                    <span className="px-2 py-0.5 rounded text-xs font-medium surface-muted text-theme-secondary">
                                      {agent.industry}
                                    </span>
                                  )}
                                  <span className="px-2 py-0.5 rounded text-xs font-medium bg-green-500/20 text-green-400">
                                    Approved
                                  </span>
                                </div>
                                <div className="flex items-center gap-3 text-sm text-theme-secondary mb-2 flex-wrap">
                                  {agent.usage_count !== undefined && agent.usage_count > 0 && (
                                    <span>Used {agent.usage_count}x</span>
                                  )}
                                  {agent.approved_at && (
                                    <span className="flex items-center gap-1">
                                      <Calendar className="w-3 h-3" />
                                      Approved {new Date(agent.approved_at).toLocaleDateString()}
                                    </span>
                                  )}
                                </div>
                                {agent.description && (
                                  <p className="text-sm text-theme-secondary mb-2">{agent.description}</p>
                                )}
                                {agent.use_case_tags && agent.use_case_tags.length > 0 && (
                                  <div className="flex gap-1 flex-wrap">
                                    {agent.use_case_tags.slice(0, 4).map((tag, i) => (
                                      <span key={i} className="px-2 py-0.5 rounded text-xs bg-purple-500/10 text-purple-400 border border-purple-500/20">
                                        {tag}
                                      </span>
                                    ))}
                                    {agent.use_case_tags.length > 4 && (
                                      <span className="px-2 py-0.5 rounded text-xs surface-muted text-theme-secondary">
                                        +{agent.use_case_tags.length - 4} more
                                      </span>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                            
                            <div className="flex items-center gap-2">
                              <motion.button
                                onClick={() => handleCopyPrompt({ ...agent, type: 'campaign', status: 'saved', configuration_status: 'published', organization_id: selectedOrg?.id || '' } as AgentHistoryItem)}
                                whileHover={{ scale: 1.05 }}
                                whileTap={{ scale: 0.95 }}
                                className="flex items-center gap-2 px-3 py-2 bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 hover:text-purple-200 rounded-lg transition-colors"
                                title="Copy Prompt"
                              >
                                <Copy className="w-4 h-4" />
                              </motion.button>
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-6">
                    <Filter className="w-5 h-5 text-slate-400" />
                    <div className="flex gap-2">
                      {(['all', 'campaign', 'receptionist', 'custom_agent'] as HistoryFilter[]).map((filter) => (
                        <button
                          key={filter}
                          onClick={() => setHistoryFilter(filter)}
                          className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                            historyFilter === filter
                              ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                              : 'bg-slate-700/50 text-slate-400 hover:text-slate-300 border border-transparent'
                          }`}
                        >
                          {filter === 'all' ? 'All' : getTypeLabel(filter)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredHistory.length === 0 ? (
                    <div className="text-center py-16">
                      <History className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                      <h3 className="text-xl font-medium text-white mb-2">No Agent History</h3>
                      <p className="text-slate-400">No agents have been created for this organization yet.</p>
                    </div>
                  ) : (
                    <div className="grid gap-4">
                      {filteredHistory.map((agent, index) => {
                        const TypeIcon = getTypeIcon(agent.type);
                        return (
                          <motion.div
                            key={agent.id}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.03 }}
                            className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4"
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex items-start gap-4">
                                <div className="w-12 h-12 rounded-lg bg-slate-700/50 flex items-center justify-center">
                                  <TypeIcon className="w-6 h-6 text-slate-400" />
                                </div>
                                <div className="flex-1">
                                  <div className="flex items-center gap-2 mb-1">
                                    <h4 className="font-medium text-white">{agent.name}</h4>
                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                                      agent.configuration_status === 'published'
                                        ? 'bg-green-500/20 text-green-400'
                                        : 'bg-yellow-500/20 text-yellow-400'
                                    }`}>
                                      {agent.configuration_status || 'Draft'}
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-3 text-sm text-slate-400 mb-2">
                                    <span className="capitalize">{getTypeLabel(agent.type)}</span>
                                    <span className="flex items-center gap-1">
                                      <Calendar className="w-3 h-3" />
                                      {new Date(agent.created_at).toLocaleDateString()}
                                    </span>
                                  </div>
                                  {agent.prompt_preview && (
                                    <p className="text-sm text-slate-500 line-clamp-2 bg-slate-900/50 rounded-lg p-2 font-mono">
                                      {agent.prompt_preview}
                                    </p>
                                  )}
                                </div>
                              </div>
                              
                              <div className="flex items-center gap-2">
                                <motion.button
                                  onClick={() => handleCopyPrompt(agent)}
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="flex items-center gap-2 px-3 py-2 bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white rounded-lg transition-colors"
                                  title="Copy Prompt"
                                >
                                  <Copy className="w-4 h-4" />
                                </motion.button>
                                <motion.button
                                  onClick={() => handleOpenAgent(agent)}
                                  whileHover={{ scale: 1.05 }}
                                  whileTap={{ scale: 0.95 }}
                                  className="flex items-center gap-2 px-3 py-2 bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white rounded-lg transition-colors"
                                  title="View Details"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </motion.button>
                              </div>
                            </div>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {showConfigureModal && selectedAgent && selectedOrg && selectedAgent.type !== 'custom_agent' && (
        <ConfigureAgentModal
          isOpen={showConfigureModal}
          onClose={() => {
            setShowConfigureModal(false);
            setSelectedAgent(null);
          }}
          campaign={{
            id: selectedAgent.id,
            name: selectedAgent.name,
            configuration_status: 'configuration_status' in selectedAgent ? (selectedAgent.configuration_status || undefined) : undefined,
            organization: {
              id: selectedOrg.id,
              name: selectedOrg.name,
              industry: selectedOrg.industry || ''
            }
          }}
          entityType={selectedAgent.type === 'receptionist' ? 'receptionist' : 'campaign'}
          onSuccess={() => {
            setShowConfigureModal(false);
            setSelectedAgent(null);
            fetchOrganizationDetail(selectedOrg.id);
          }}
        />
      )}
      
      {showConfigureModal && selectedAgent && selectedAgent.type === 'custom_agent' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 max-w-md">
            <h3 className="text-lg font-semibold text-white mb-3">Custom Agent Configuration</h3>
            <p className="text-slate-400 mb-4">
              Custom agent configuration is available through the Inbound Agents page.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowConfigureModal(false);
                  setSelectedAgent(null);
                }}
                className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => navigate('/inbound-agents')}
                className="flex-1 px-4 py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors"
              >
                Go to Inbound Agents
              </button>
            </div>
          </div>
        </div>
      )}
      
      {showSettingsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-800 border border-slate-700 rounded-xl p-6 max-w-md w-full mx-4"
          >
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center">
                  <Clock className="w-5 h-5 text-green-400" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-white">Working Hours</h3>
                  <p className="text-sm text-slate-400">Configure when alerts are sent</p>
                </div>
              </div>
              <button
                onClick={() => setShowSettingsModal(false)}
                className="p-2 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">Start Hour (UTC)</label>
                <select
                  value={workingHours.start_hour}
                  onChange={(e) => setWorkingHours({ ...workingHours, start_hour: parseInt(e.target.value) })}
                  className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>{i.toString().padStart(2, '0')}:00</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-2">End Hour (UTC)</label>
                <select
                  value={workingHours.end_hour}
                  onChange={(e) => setWorkingHours({ ...workingHours, end_hour: parseInt(e.target.value) })}
                  className="w-full px-4 py-2 bg-slate-700 border border-slate-600 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-green-500"
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <option key={i} value={i}>{i.toString().padStart(2, '0')}:00</option>
                  ))}
                </select>
              </div>
              
              <div className="p-3 bg-slate-700/50 rounded-lg">
                <p className="text-sm text-slate-400">
                  Alerts will only be sent between <span className="text-white font-medium">{workingHours.start_hour.toString().padStart(2, '0')}:00</span> and <span className="text-white font-medium">{workingHours.end_hour.toString().padStart(2, '0')}:00 UTC</span>.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Default: 15:00-22:00 UTC (10am-5pm EST)
                </p>
              </div>
            </div>
            
            <div className="flex gap-3 mt-6">
              <button
                onClick={() => setShowSettingsModal(false)}
                className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveWorkingHours}
                disabled={savingSettings}
                className="flex-1 px-4 py-2 bg-green-500 hover:bg-green-600 disabled:bg-green-500/50 text-white rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {savingSettings ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save Settings'
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
