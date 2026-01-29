import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Filter, Plus, Loader2, AlertCircle, Bot, Sparkles, X } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { fetchWithAuth } from '../lib/fetchWithAuth';
import { AgentCard } from '../components/AgentCard';
import { EditAgentModal } from '../components/EditAgentModal';
import { useNotifications } from '../components/NotificationSystem';

interface Agent {
  id: string;
  name: string;
  description?: string;
  ai_generated_summary?: string;
  custom_icon?: string;
  use_case_tags?: string[];
  success_kpi_type: string;
  usage_count?: number;
  last_used_at?: string;
  performance_metrics?: {
    success_rate?: number;
    total_connected_calls?: number;
    total_kpi_achieved?: number;
  };
  industry?: string;
  approved_at?: string;
}

const KPI_FILTER_OPTIONS = [
  { value: 'all', label: 'All KPIs', icon: '🎯' },
  { value: 'transfers_completed', label: 'Transfers', icon: '📞' },
  { value: 'interest_expressed', label: 'Interest', icon: '⭐' },
  { value: 'appointments_set', label: 'Appointments', icon: '📅' },
  { value: 'information_captured', label: 'Info Captured', icon: '📋' },
  { value: 'positive_sentiment', label: 'Sentiment', icon: '💚' }
];

export function AgentLibrary() {
  const { organization } = useOrganization();
  const { addNotification } = useNotifications();
  
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKpiFilter, setSelectedKpiFilter] = useState('all');
  const [showFilters, setShowFilters] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);

  useEffect(() => {
    if (organization?.id) {
      fetchAgents();
    }
  }, [organization?.id]);

  const fetchAgents = async () => {
    if (!organization?.id) return;

    try {
      setLoading(true);
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/campaign-agents`,
        {
          headers: {
            'X-Organization-ID': organization.id
          }
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch agents');
      }

      const data = await response.json();
      setAgents(data.agents || []);
    } catch (error) {
      console.error('Error fetching agents:', error);
      addNotification({
        type: 'error',
        title: 'Failed to Load Agents',
        message: 'Could not fetch campaign agents from the library',
        duration: 4000
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredAgents = agents.filter(agent => {
    // Search filter
    const matchesSearch = searchQuery === '' || 
      agent.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.ai_generated_summary?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      agent.use_case_tags?.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));

    // KPI filter
    const matchesKpi = selectedKpiFilter === 'all' || agent.success_kpi_type === selectedKpiFilter;

    return matchesSearch && matchesKpi;
  });

  return (
    <div className="min-h-screen admin-surface">
      {/* Header */}
      <div className="surface-card border-b admin-border shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="w-12 h-12 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg">
                  <Bot className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-theme-primary">Agent Library</h1>
                  <p className="text-sm text-theme-secondary mt-0.5">
                    {agents.length} proven campaign {agents.length === 1 ? 'agent' : 'agents'} ready to use
                  </p>
                </div>
              </div>
            </div>
            
            <button
              onClick={() => {
                addNotification({
                  type: 'info',
                  title: 'Coming Soon',
                  message: 'Manual agent creation will be available soon. For now, agents are created from approved campaigns.',
                  duration: 4000
                });
              }}
              className="px-6 py-3 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors flex items-center gap-2 shadow-lg shadow-indigo-200"
            >
              <Plus className="w-5 h-5" />
              Create Agent
            </button>
          </div>

          {/* Search and Filters */}
          <div className="mt-6 flex items-center gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
              <input
                type="text"
                placeholder="Search agents by name, description, or tags..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 border admin-border rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent surface-card text-theme-primary placeholder:text-theme-tertiary"
              />
            </div>
            
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`px-6 py-3 border rounded-lg font-medium transition-colors flex items-center gap-2 ${
                showFilters 
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-700' 
                  : 'surface-card admin-border text-theme-secondary hover:opacity-80'
              }`}
            >
              <Filter className="w-5 h-5" />
              Filters
              {selectedKpiFilter !== 'all' && (
                <span className="ml-1 w-2 h-2 bg-indigo-600 rounded-full"></span>
              )}
            </button>
          </div>

          {/* Filter Panel */}
          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-4 p-4 surface-muted rounded-lg border admin-border">
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="font-medium text-theme-primary">Filter by Success Metric</h3>
                    {selectedKpiFilter !== 'all' && (
                      <button
                        onClick={() => setSelectedKpiFilter('all')}
                        className="text-sm text-indigo-600 hover:text-indigo-700 font-medium flex items-center gap-1"
                      >
                        <X className="w-4 h-4" />
                        Clear
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {KPI_FILTER_OPTIONS.map(option => (
                      <button
                        key={option.value}
                        onClick={() => setSelectedKpiFilter(option.value)}
                        className={`px-4 py-2 rounded-lg font-medium text-sm transition-colors flex items-center gap-2 ${
                          selectedKpiFilter === option.value
                            ? 'bg-indigo-600 text-white shadow-md'
                            : 'surface-card text-theme-secondary hover:opacity-80 border admin-border'
                        }`}
                      >
                        <span>{option.icon}</span>
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Agent Grid */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          </div>
        ) : filteredAgents.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 surface-muted rounded-full flex items-center justify-center mx-auto mb-4">
              {searchQuery || selectedKpiFilter !== 'all' ? (
                <AlertCircle className="w-10 h-10 text-theme-tertiary" />
              ) : (
                <Bot className="w-10 h-10 text-theme-tertiary" />
              )}
            </div>
            <h3 className="text-xl font-semibold text-theme-primary mb-2">
              {searchQuery || selectedKpiFilter !== 'all' ? 'No agents found' : 'No agents yet'}
            </h3>
            <p className="text-theme-secondary mb-6 max-w-md mx-auto">
              {searchQuery || selectedKpiFilter !== 'all' 
                ? 'Try adjusting your search or filters to find agents'
                : 'Agents are created when campaigns are approved by prompt engineers. Create and approve your first campaign to populate the library.'
              }
            </p>
            {(searchQuery || selectedKpiFilter !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedKpiFilter('all');
                }}
                className="px-6 py-2 bg-indigo-600 text-white rounded-lg font-medium hover:bg-indigo-700 transition-colors"
              >
                Clear Filters
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-6">
              <p className="text-sm text-theme-secondary">
                Showing {filteredAgents.length} of {agents.length} {agents.length === 1 ? 'agent' : 'agents'}
              </p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredAgents.map(agent => (
                <div key={agent.id} className="relative group">
                  <AgentCard
                    agent={agent}
                    onSelect={(id) => {
                      addNotification({
                        type: 'info',
                        title: 'Agent Selected',
                        message: `Selected ${agent.name}. This will be integrated into campaign creation soon.`,
                        duration: 3000
                      });
                    }}
                    showActions={true}
                  />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingAgent(agent);
                    }}
                    className="absolute top-4 right-4 p-2 surface-card border admin-border rounded-lg shadow-sm opacity-0 group-hover:opacity-100 transition-opacity hover:opacity-80"
                  >
                    <svg className="w-4 h-4 text-theme-secondary" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                    </svg>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Edit Agent Modal */}
      {organization?.id && (
        <EditAgentModal
          isOpen={editingAgent !== null}
          onClose={() => setEditingAgent(null)}
          agent={editingAgent}
          organizationId={organization.id}
          onSuccess={fetchAgents}
        />
      )}
    </div>
  );
}
