import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Bot,
  Phone,
  Plus,
  Loader2,
  RefreshCcw,
  Crown,
  Clock,
  TrendingUp,
  Settings,
  BarChart3,
  Trash2,
  AlertCircle,
  Voicemail,
  History,
  Wrench
} from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import axios from '../lib/axiosConfig';
import { ReceptionistCreationWizard } from './ReceptionistCreationWizard';
import { ReceptionistConfigurationModal } from './ReceptionistConfigurationModal';
import { ReceptionistAnalytics } from './ReceptionistAnalytics';
import { ConfigureAgentModal } from './ConfigureAgentModal';
import { VoicemailModal } from './VoicemailModal';
import { ReceptionistCallHistoryModal } from './ReceptionistCallHistoryModal';

interface CustomAgentAPI {
  agent_id: string;
  agent_name: string;
  agent_type: string;
  status: 'active' | 'inactive';
  configuration_status: string;
  created_at: string;
  total_calls: number;
  calls_today: number;
  avg_duration: number;
  phone_number?: string;
  voice_id?: string;
  agent_configured?: boolean;
  library_agent_id?: string;
  receptionist_config_summary?: {
    id?: string;
    allow_delete?: boolean;
    business_hours?: { [key: string]: { open?: string; close?: string; closed: boolean } };
    business_hours_grid?: boolean[][];
    receptionist_operation_hours?: boolean[][];
    behavior_schedule?: string[][];
    after_hours_action?: string;
    after_hours_message?: string;
    after_hours_transfer_number?: string;
    timezone?: string;
  };
}

interface CustomAgent {
  id: string;
  name: string;
  agent_type: string;
  status: 'active' | 'inactive';
  configuration_status: string;
  created_at: string;
  total_calls: number;
  calls_today: number;
  avg_duration: number;
  phone_number?: string;
  voice_id?: string;
  agent_configured?: boolean;
  library_agent_id?: string;
  business_hours?: { [key: string]: { open?: string; close?: string; closed: boolean } };
  business_hours_grid?: boolean[][];
  receptionist_operation_hours?: boolean[][];
  behavior_schedule?: string[][];
  after_hours_action?: string;
  after_hours_message?: string;
  after_hours_transfer_number?: string;
  timezone?: string;
  receptionist_config_summary?: {
    id?: string;
    allow_delete?: boolean;
    business_hours?: { [key: string]: { open?: string; close?: string; closed: boolean } };
    business_hours_grid?: boolean[][];
    receptionist_operation_hours?: boolean[][];
    behavior_schedule?: string[][];
    after_hours_action?: string;
    after_hours_message?: string;
    after_hours_transfer_number?: string;
    timezone?: string;
  };
}

export function CustomAgentsTab() {
  const { organization } = useOrganization();
  const { systemRole, isOrganizationAdmin } = useAuth();
  const [customAgents, setCustomAgents] = useState<CustomAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWizard, setShowWizard] = useState(false);
  const [editingAgent, setEditingAgent] = useState<CustomAgent | null>(null);
  const [configuringAgent, setConfiguringAgent] = useState<CustomAgent | null>(null);
  const [analyticsAgent, setAnalyticsAgent] = useState<CustomAgent | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(false);
  const [showConfigureModal, setShowConfigureModal] = useState(false);
  const [agentToConfig, setAgentToConfig] = useState<CustomAgent | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [voicemailAgent, setVoicemailAgent] = useState<CustomAgent | null>(null);
  const [callHistoryAgent, setCallHistoryAgent] = useState<CustomAgent | null>(null);

  const canConfigureAgent = systemRole === 'master_admin' || systemRole === 'prompt_engineer' || isOrganizationAdmin;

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

  useEffect(() => {
    if (organization?.id) {
      fetchCustomAgents();
    }
  }, [organization?.id]);

  const fetchCustomAgents = async () => {
    if (!organization?.id) return;
    
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('jwt_token');
      const response = await axios.get('/api/v1/ai-agents', {
        params: { agent_type: 'custom' },
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Organization-ID': organization.id
        }
      });
      
      if (response.data.status === 'success') {
        const mappedAgents: CustomAgent[] = (response.data.agents || []).map((agent: CustomAgentAPI) => ({
          id: agent.agent_id,
          name: agent.agent_name,
          agent_type: agent.agent_type,
          status: agent.status,
          configuration_status: agent.configuration_status,
          created_at: agent.created_at,
          total_calls: agent.total_calls,
          calls_today: agent.calls_today,
          avg_duration: agent.avg_duration,
          phone_number: agent.phone_number,
          voice_id: agent.voice_id,
          agent_configured: agent.agent_configured,
          library_agent_id: agent.library_agent_id,
          business_hours: agent.receptionist_config_summary?.business_hours,
          business_hours_grid: agent.receptionist_config_summary?.business_hours_grid,
          receptionist_operation_hours: agent.receptionist_config_summary?.receptionist_operation_hours,
          behavior_schedule: agent.receptionist_config_summary?.behavior_schedule,
          after_hours_action: agent.receptionist_config_summary?.after_hours_action,
          after_hours_message: agent.receptionist_config_summary?.after_hours_message,
          after_hours_transfer_number: agent.receptionist_config_summary?.after_hours_transfer_number,
          timezone: agent.receptionist_config_summary?.timezone,
          receptionist_config_summary: agent.receptionist_config_summary
        }));
        setCustomAgents(mappedAgents);
      }
    } catch (err) {
      console.error('Error fetching custom agents:', err);
      setError('Failed to load custom agents');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAgent = async (agentId: string) => {
    const agent = customAgents.find(a => a.id === agentId);
    if (!agent || !organization?.id) return;

    // Check if deletion is allowed
    if (agent.receptionist_config_summary?.allow_delete === false) {
      setError('This agent is protected from deletion by an administrator.');
      return;
    }

    if (!confirm(`Are you sure you want to delete "${agent.name}"? This action cannot be undone.`)) {
      return;
    }

    try {
      const token = localStorage.getItem('jwt_token');
      await axios.delete(`/api/v1/ai-agents/${agentId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Organization-ID': organization.id
        }
      });
      setCustomAgents(prev => prev.filter(a => a.id !== agentId));
    } catch (err) {
      console.error('Error deleting agent:', err);
      setError('Failed to delete agent');
    }
  };

  const formatPhoneNumber = (phone: string) => {
    if (!phone) return "N/A";
    if (phone.startsWith("+1")) {
      const number = phone.substring(2);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }
    const cleaned = phone.replace(/\D/g, "");
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    }
    return phone;
  };

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  const getConfigStatusBadge = (configStatus: string) => {
    switch (configStatus) {
      case 'approved':
      case 'published':
        return { text: 'Live', class: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' };
      case 'pending_review':
        return { text: 'In Review', class: 'bg-amber-500/20 text-amber-400 border-amber-500/30' };
      default:
        return { text: 'Draft', class: 'bg-slate-600/50 text-slate-400 border-slate-500/30' };
    }
  };

  if (loading) {
    return (
      <div
        className="min-h-screen relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at 30% 20%, rgba(16, 185, 129, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 70% 80%, rgba(5, 150, 105, 0.1) 0%, transparent 50%)
          `
        }}
      >
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 30 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 bg-emerald-400/20 rounded-full"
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
        <div className="relative z-10 p-8 flex items-center justify-center min-h-[400px]">
          <Loader2 className="w-8 h-8 text-emerald-500 animate-spin" />
        </div>
      </div>
    );
  }

  return (
    <>
      <div
        className="min-h-screen relative overflow-hidden"
        style={{
          background: `
            radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(16, 185, 129, 0.15) 0%, transparent 50%),
            linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
            radial-gradient(ellipse at 70% 80%, rgba(5, 150, 105, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 20% 60%, rgba(16, 185, 129, 0.08) 0%, transparent 50%)
          `
        }}
      >
        {/* Floating particles background */}
        <div className="absolute inset-0 overflow-hidden">
          {Array.from({ length: 30 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 bg-emerald-400/20 rounded-full"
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
          style={{ background: `radial-gradient(circle, #10b981 0%, transparent 70%)` }}
          animate={{ scale: [1, 1.2, 1], opacity: [0.1, 0.3, 0.1] }}
          transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
          style={{ background: `radial-gradient(circle, #059669 0%, transparent 70%)` }}
          animate={{ scale: [1.2, 1, 1.2], opacity: [0.15, 0.25, 0.15] }}
          transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
        />

        <div className="relative z-10 space-y-4 sm:space-y-8 p-3 sm:p-8">
          {/* Premium Header */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
            className="bg-slate-800/50 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-emerald-500/20 p-4 sm:p-8 
                     shadow-[0_12px_40px_rgba(0,0,0,0.4)]
                     hover:shadow-[0_16px_48px_rgba(16,185,129,0.2)]
                     transition-all duration-300"
          >
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 sm:mb-8 gap-4 sm:gap-0">
              <div className="flex items-center gap-3 sm:gap-6">
                <motion.div
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative"
                >
                  <div className="w-14 h-14 sm:w-20 sm:h-20 bg-gradient-to-br from-emerald-500 to-green-600 
                               rounded-2xl sm:rounded-3xl flex items-center justify-center 
                               shadow-[0_12px_32px_rgba(16,185,129,0.25)]
                               hover:shadow-[0_16px_40px_rgba(16,185,129,0.35)]
                               transition-all duration-300"
                  >
                    <Sparkles className="w-7 h-7 sm:w-10 sm:h-10 text-white" />
                  </div>
                  {/* PRO badge on icon */}
                  <div className="absolute -top-2 -right-2 flex items-center gap-0.5 px-2 py-0.5 
                               bg-gradient-to-r from-amber-500 to-orange-500 rounded-full text-white text-[10px] font-bold">
                    <Crown className="w-3 h-3" />
                    PRO
                  </div>
                </motion.div>
                <div>
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="flex items-center gap-3"
                  >
                    <h1
                      className="text-2xl sm:text-4xl font-bold mb-1 sm:mb-2 leading-tight"
                      style={{
                        background: `linear-gradient(135deg, 
                          #ffffff 0%, 
                          #d1fae5 25%, 
                          #a7f3d0 50%, 
                          #6ee7b7 75%, 
                          #10b981 100%
                        )`,
                        WebkitBackgroundClip: "text",
                        WebkitTextFillColor: "transparent",
                        backgroundClip: "text",
                      }}
                    >
                      Custom AI Agents
                    </h1>
                  </motion.div>
                  <motion.p
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.4, duration: 0.4 }}
                    className="text-sm sm:text-lg text-emerald-100/80 font-light leading-relaxed"
                  >
                    Tailored AI agents built for your unique business needs
                  </motion.p>
                </div>
              </div>

              <div className="flex flex-row items-center gap-2 sm:gap-6 w-full sm:w-auto">
                <motion.button
                  onClick={() => { setEditingAgent(null); setShowWizard(true); }}
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5, duration: 0.3 }}
                  whileHover={{ scale: 1.02, y: -2 }}
                  whileTap={{ scale: 0.98 }}
                  className="group relative flex items-center justify-center gap-2 sm:gap-3 px-4 sm:px-8 py-3 sm:py-4 
                           bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500
                           text-white rounded-xl sm:rounded-2xl
                           shadow-lg hover:shadow-[0_12px_32px_rgba(16,185,129,0.4)] font-semibold sm:font-bold text-sm sm:text-lg 
                           border border-emerald-500/20 overflow-hidden flex-1 sm:flex-initial transition-all duration-200"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-white/0 via-white/10 to-white/0 
                               -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
                  <div className="relative z-10 flex items-center gap-3">
                    <Plus className="w-5 h-5 sm:w-6 sm:h-6" />
                    <span className="hidden sm:inline">Create Custom Agent</span>
                    <span className="sm:hidden">Create</span>
                  </div>
                </motion.button>

                <motion.button
                  onClick={fetchCustomAgents}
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
                  <RefreshCcw className={`w-4 h-4 sm:w-5 sm:h-5 ${loading ? "animate-spin" : ""}`} />
                  <span className="hidden sm:inline">Refresh</span>
                </motion.button>
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-6">
              {[
                {
                  icon: Bot,
                  label: "Active Agents",
                  value: customAgents.filter(a => a.status === 'active').length.toString(),
                  gradient: "from-emerald-500 to-green-600",
                  glow: "shadow-[0_0_20px_rgba(16,185,129,0.5)]"
                },
                {
                  icon: Phone,
                  label: "Calls Today",
                  value: customAgents.reduce((sum, a) => sum + (a.calls_today || 0), 0).toString(),
                  gradient: "from-teal-500 to-cyan-600",
                  glow: "shadow-[0_0_20px_rgba(20,184,166,0.5)]"
                },
                {
                  icon: Clock,
                  label: "Avg Duration",
                  value: customAgents.length > 0 
                    ? formatDuration(Math.round(customAgents.reduce((sum, a) => sum + (a.avg_duration || 0), 0) / customAgents.length))
                    : "0:00",
                  gradient: "from-green-500 to-emerald-600",
                  glow: "shadow-[0_0_20px_rgba(34,197,94,0.5)]"
                },
                {
                  icon: TrendingUp,
                  label: "Total Calls",
                  value: customAgents.reduce((sum, a) => sum + (a.total_calls || 0), 0).toLocaleString(),
                  gradient: "from-lime-500 to-green-600",
                  glow: "shadow-[0_0_20px_rgba(132,204,22,0.5)]"
                }
              ].map((stat, index) => (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.7 + index * 0.1, duration: 0.4 }}
                  whileHover={{ scale: 1.02, y: -2 }}
                  className="group bg-slate-700/30 backdrop-blur-sm rounded-xl sm:rounded-2xl p-3 sm:p-6 
                           border border-slate-600/50 hover:border-emerald-500/50 
                           transition-all duration-300 cursor-default"
                >
                  <div className="flex items-center gap-2 sm:gap-4">
                    <div className={`w-10 h-10 sm:w-14 sm:h-14 bg-gradient-to-br ${stat.gradient} 
                                  rounded-xl sm:rounded-2xl flex items-center justify-center 
                                  group-hover:${stat.glow} transition-all duration-300`}>
                      <stat.icon className="w-5 h-5 sm:w-7 sm:h-7 text-white" />
                    </div>
                    <div>
                      <p className="text-xl sm:text-3xl font-bold text-white">{stat.value}</p>
                      <p className="text-xs sm:text-sm text-slate-400 group-hover:text-emerald-300/80 transition-colors">
                        {stat.label}
                      </p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>

          {/* Error Display */}
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center gap-3"
            >
              <AlertCircle className="w-5 h-5 text-red-400" />
              <span className="text-red-300">{error}</span>
            </motion.div>
          )}

          {/* Agent Cards Grid */}
          {customAgents.length > 0 ? (
            <div className="grid gap-4 sm:gap-6">
              {customAgents.map((agent, index) => {
                const configBadge = getConfigStatusBadge(agent.configuration_status);
                return (
                  <motion.div
                    key={agent.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: index * 0.1 }}
                    whileHover={{ y: -2 }}
                    className="group bg-slate-800/50 backdrop-blur-xl rounded-2xl sm:rounded-3xl 
                             border border-slate-700/50 hover:border-emerald-500/30 
                             p-4 sm:p-6 transition-all duration-300
                             shadow-[0_8px_32px_rgba(0,0,0,0.3)]
                             hover:shadow-[0_12px_40px_rgba(16,185,129,0.15)]"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      {/* Agent Info */}
                      <div className="flex items-center gap-4">
                        <div className="relative">
                          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-gradient-to-br from-emerald-500 to-green-600 
                                        rounded-xl sm:rounded-2xl flex items-center justify-center
                                        shadow-lg shadow-emerald-500/20">
                            <Sparkles className="w-7 h-7 sm:w-8 sm:h-8 text-white" />
                          </div>
                          {agent.status === 'active' && (
                            <div className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full 
                                          border-2 border-slate-800 animate-pulse" />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg sm:text-xl font-bold text-white">{agent.name}</h3>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium border ${configBadge.class}`}>
                              {configBadge.text}
                            </span>
                          </div>
                          <div className="flex items-center gap-4 text-sm text-slate-400">
                            <span className="flex items-center gap-1">
                              <Phone className="w-4 h-4" />
                              {agent.phone_number ? formatPhoneNumber(agent.phone_number) : 'No phone assigned'}
                            </span>
                            <span className="hidden sm:flex items-center gap-1">
                              <TrendingUp className="w-4 h-4" />
                              {agent.total_calls || 0} total calls
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        {canConfigureAgent && (
                          <motion.button
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => { setAgentToConfig(agent); setShowConfigureModal(true); }}
                            className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-purple-500/10 hover:bg-purple-500/20 
                                     text-purple-400 border border-purple-500/30 rounded-lg sm:rounded-xl 
                                     transition-all duration-200 text-sm font-medium"
                            title="Configure AI Agent Prompt"
                          >
                            <Wrench className="w-4 h-4" />
                            <span className="hidden sm:inline">Agent Config</span>
                          </motion.button>
                        )}

                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setConfiguringAgent(agent)}
                          className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-slate-600/50 hover:bg-slate-500/50 
                                   text-slate-300 hover:text-white border border-slate-500/30 rounded-lg sm:rounded-xl 
                                   transition-all duration-200 text-sm font-medium"
                        >
                          <Settings className="w-4 h-4" />
                          <span className="hidden sm:inline">Configure</span>
                        </motion.button>

                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setCallHistoryAgent(agent)}
                          className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-cyan-500/10 hover:bg-cyan-500/20 
                                   text-cyan-400 border border-cyan-500/30 rounded-lg sm:rounded-xl 
                                   transition-all duration-200 text-sm font-medium"
                        >
                          <History className="w-4 h-4" />
                          <span className="hidden sm:inline">Call History</span>
                        </motion.button>

                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => setVoicemailAgent(agent)}
                          className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-pink-500/10 hover:bg-pink-500/20 
                                   text-pink-400 border border-pink-500/30 rounded-lg sm:rounded-xl 
                                   transition-all duration-200 text-sm font-medium"
                        >
                          <Voicemail className="w-4 h-4" />
                          <span className="hidden sm:inline">Voicemail</span>
                        </motion.button>

                        <motion.button
                          whileHover={{ scale: 1.05 }}
                          whileTap={{ scale: 0.95 }}
                          onClick={() => { setAnalyticsAgent(agent); setShowAnalytics(true); }}
                          className="flex items-center gap-2 px-3 sm:px-4 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 
                                   text-emerald-400 border border-emerald-500/30 rounded-lg sm:rounded-xl 
                                   transition-all duration-200 text-sm font-medium"
                        >
                          <BarChart3 className="w-4 h-4" />
                          <span className="hidden sm:inline">Analytics</span>
                        </motion.button>

                        <motion.button
                          whileHover={agent.receptionist_config_summary?.allow_delete !== false ? { scale: 1.05 } : undefined}
                          whileTap={agent.receptionist_config_summary?.allow_delete !== false ? { scale: 0.95 } : undefined}
                          onClick={() => handleDeleteAgent(agent.id)}
                          disabled={agent.receptionist_config_summary?.allow_delete === false}
                          className={`flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 
                                   border rounded-lg sm:rounded-xl transition-all duration-200 ${
                                     agent.receptionist_config_summary?.allow_delete === false
                                       ? 'bg-red-500/5 text-red-400/50 border-red-500/20 opacity-50 cursor-not-allowed'
                                       : 'bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30'
                                   }`}
                          title={agent.receptionist_config_summary?.allow_delete === false 
                            ? 'Deletion disabled by administrator' 
                            : 'Delete this agent'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </motion.button>
                      </div>
                    </div>

                    {/* Stats Row */}
                    <div className="mt-4 pt-4 border-t border-slate-700/50 grid grid-cols-3 gap-4">
                      <div className="text-center">
                        <p className="text-xl sm:text-2xl font-bold text-white">{agent.calls_today || 0}</p>
                        <p className="text-xs text-slate-400">Calls Today</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xl sm:text-2xl font-bold text-white">
                          {formatDuration(agent.avg_duration || 0)}
                        </p>
                        <p className="text-xs text-slate-400">Avg Duration</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xl sm:text-2xl font-bold text-pink-400">{agent.total_calls || 0}</p>
                        <p className="text-xs text-slate-400">Total Calls</p>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            /* Empty State */
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-slate-800/30 backdrop-blur-xl rounded-3xl border border-slate-700/50 
                       p-12 text-center"
            >
              <div className="w-20 h-20 bg-gradient-to-br from-emerald-500/20 to-green-500/20 
                           rounded-3xl flex items-center justify-center mx-auto mb-6">
                <Sparkles className="w-10 h-10 text-emerald-400" />
              </div>
              <h3 className="text-2xl font-bold text-white mb-3">No Custom Agents Yet</h3>
              <p className="text-slate-400 mb-6 max-w-md mx-auto">
                Create your first custom AI agent to handle specialized conversations 
                tailored to your unique business needs.
              </p>
              <motion.button
                onClick={() => setShowWizard(true)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center gap-3 px-8 py-4 
                         bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-500 hover:to-green-500
                         text-white rounded-xl font-bold text-lg
                         shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 
                         transition-all duration-300"
              >
                <Plus className="w-5 h-5" />
                Create Your First Custom Agent
              </motion.button>
            </motion.div>
          )}
        </div>
      </div>

      {/* Modals */}
      <AnimatePresence>
        {showWizard && organization && (
          <ReceptionistCreationWizard
            organization={organization}
            editingReceptionist={editingAgent}
            agentType="custom"
            onClose={() => { setShowWizard(false); setEditingAgent(null); }}
            onSuccess={() => { setShowWizard(false); setEditingAgent(null); fetchCustomAgents(); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {configuringAgent && organization && (
          <ReceptionistConfigurationModal
            isOpen={true}
            receptionist={configuringAgent as any}
            onClose={() => setConfiguringAgent(null)}
            onSuccess={() => { setConfiguringAgent(null); fetchCustomAgents(); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showAnalytics && analyticsAgent && (
          <ReceptionistAnalytics
            isOpen={true}
            receptionistId={analyticsAgent.id}
            receptionistName={analyticsAgent.name}
            onClose={() => { setShowAnalytics(false); setAnalyticsAgent(null); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showConfigureModal && agentToConfig && organization && (
          <ConfigureAgentModal
            isOpen={true}
            campaign={{
              id: agentToConfig.id,
              name: agentToConfig.name,
              configuration_status: agentToConfig.configuration_status as 'draft' | 'published' | 'ready_for_review',
              organization: {
                id: organization.id,
                name: organization.name,
                industry: organization.industry || ''
              }
            }}
            entityType="receptionist"
            onClose={() => { setShowConfigureModal(false); setAgentToConfig(null); }}
            onSuccess={() => { setShowConfigureModal(false); setAgentToConfig(null); fetchCustomAgents(); }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {voicemailAgent && (
          <VoicemailModal
            isOpen={true}
            onClose={() => setVoicemailAgent(null)}
            receptionist={{
              id: voicemailAgent.id,
              name: voicemailAgent.name,
              phone_number: voicemailAgent.phone_number
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {callHistoryAgent && (
          <ReceptionistCallHistoryModal
            isOpen={true}
            onClose={() => setCallHistoryAgent(null)}
            receptionistId={callHistoryAgent.id}
            receptionistName={callHistoryAgent.name}
          />
        )}
      </AnimatePresence>
    </>
  );
}
