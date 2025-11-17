import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  DollarSign,
  TrendingUp,
  AlertCircle,
  PauseCircle,
  Plus,
  Search,
  X,
  Loader2,
  ChevronDown,
  ArrowUpDown
} from 'lucide-react';
import { crmApi } from '../services/crmApi';
import { CRMClient, CRMMetrics, CRMFilters } from '../types/crm';
import { AddClientModal } from '../components/crm/AddClientModal';
import { CRMCompactTable } from '../components/crm/CRMCompactTable';
import { ClientDetailPanel } from '../components/crm/ClientDetailPanel';

export function CRM() {
  const [clients, setClients] = useState<CRMClient[]>([]);
  const [metrics, setMetrics] = useState<CRMMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [filters, setFilters] = useState<CRMFilters>({});
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedClient, setSelectedClient] = useState<CRMClient | null>(null);

  // Load clients and metrics
  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [clientsData, metricsData] = await Promise.all([
        crmApi.getClients(filters),
        crmApi.getMetrics()
      ]);
      setClients(clientsData);
      setMetrics(metricsData);
    } catch (err) {
      console.error('Error loading CRM data:', err);
      setError('Failed to load CRM data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [filters]);

  const handleSearch = (value: string) => {
    setSearchTerm(value);
    setFilters(prev => ({ ...prev, search: value || undefined }));
  };

  const handleClearFilters = () => {
    setFilters({});
    setSearchTerm('');
  };

  const handleFilterChange = (key: keyof CRMFilters, value: string | undefined) => {
    setFilters(prev => ({
      ...prev,
      [key]: value || undefined
    }));
  };

  const handleSortChange = (sortBy: string) => {
    setFilters(prev => ({
      ...prev,
      sort_by: sortBy,
      sort_order: prev.sort_by === sortBy && prev.sort_order === 'asc' ? 'desc' : 'asc'
    }));
  };

  const handleClientAdded = () => {
    loadData();
    setShowAddModal(false);
  };

  const handleClientClick = (client: CRMClient) => {
    setSelectedClient(client);
  };

  const handleCloseDetailPanel = () => {
    setSelectedClient(null);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const summaryCards = [
    {
      title: 'Total Clients',
      value: metrics?.total_clients || 0,
      icon: Users,
      color: 'from-blue-500 to-indigo-500',
      bgColor: 'bg-blue-500/20',
      iconColor: 'text-blue-300'
    },
    {
      title: 'Total MRR',
      value: metrics ? formatCurrency(metrics.total_mrr) : '$0',
      icon: DollarSign,
      color: 'from-emerald-500 to-teal-500',
      bgColor: 'bg-emerald-500/20',
      iconColor: 'text-emerald-300'
    },
    {
      title: 'Onboarding',
      value: metrics?.clients_onboarding || 0,
      icon: TrendingUp,
      color: 'from-purple-500 to-pink-500',
      bgColor: 'bg-purple-500/20',
      iconColor: 'text-purple-300'
    },
    {
      title: 'Testing',
      value: metrics?.clients_testing || 0,
      icon: AlertCircle,
      color: 'from-amber-500 to-orange-500',
      bgColor: 'bg-amber-500/20',
      iconColor: 'text-amber-300'
    },
    {
      title: 'High Priority',
      value: metrics?.high_priority_clients || 0,
      icon: AlertCircle,
      color: 'from-red-500 to-rose-500',
      bgColor: 'bg-red-500/20',
      iconColor: 'text-red-300'
    },
    {
      title: 'On Hold',
      value: metrics?.clients_on_hold || 0,
      icon: PauseCircle,
      color: 'from-slate-500 to-slate-600',
      bgColor: 'bg-slate-500/20',
      iconColor: 'text-slate-300'
    }
  ];

  const hasActiveFilters = Object.keys(filters).length > 0;

  return (
    <div className="min-h-screen bg-slate-900 p-6">
      <div className="max-w-[1920px] mx-auto space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex items-center justify-between"
        >
          <div>
            <h1 className="text-4xl font-bold text-white mb-2">Client Relationship Management</h1>
            <p className="text-slate-400">Track and manage your client pipeline</p>
          </div>
          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 
                     text-white rounded-xl hover:from-blue-500 hover:to-indigo-500 
                     transition-all duration-300 shadow-lg shadow-blue-500/25"
          >
            <Plus className="w-5 h-5" />
            Add Client
          </motion.button>
        </motion.div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {summaryCards.map((card, index) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 
                         p-6 hover:border-slate-600/50 transition-all duration-300 
                         shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className={`p-3 rounded-xl ${card.bgColor} border border-slate-700/50`}>
                    <Icon className={`w-6 h-6 ${card.iconColor}`} />
                  </div>
                </div>
                <div>
                  <p className="text-slate-400 text-sm mb-1">{card.title}</p>
                  <p className="text-3xl font-bold text-white">{card.value}</p>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Search and Filters */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 
                   p-6 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
        >
          <div className="space-y-4">
            {/* Search Bar */}
            <div className="flex items-center gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => handleSearch(e.target.value)}
                  placeholder="Search clients by name, contact, email, phase, or action..."
                  className="w-full pl-12 pr-4 py-3 bg-slate-700/50 text-white rounded-xl 
                           border border-slate-600/50 focus:border-blue-500/50 focus:ring-2 
                           focus:ring-blue-500/20 outline-none transition-all duration-300"
                />
              </div>
              {hasActiveFilters && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={handleClearFilters}
                  className="flex items-center gap-2 px-4 py-3 bg-slate-700/50 text-slate-300 
                           rounded-xl hover:bg-slate-700 transition-all duration-300 border 
                           border-slate-600/50"
                >
                  <X className="w-4 h-4" />
                  Clear Filters
                </motion.button>
              )}
            </div>

            {/* Filter and Sort Controls */}
            <div className="flex items-center gap-3 flex-wrap">
              {/* Status Filter */}
              <div className="relative">
                <select
                  value={filters.status || ''}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  className="px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600/50
                           focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 outline-none
                           transition-all duration-300 appearance-none pr-10 cursor-pointer"
                >
                  <option value="">All Statuses</option>
                  <option value="Lead">Lead</option>
                  <option value="Prospect">Prospect</option>
                  <option value="Onboarding">Onboarding</option>
                  <option value="Active">Active</option>
                  <option value="Testing">Testing</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Churned">Churned</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>

              {/* Priority Filter */}
              <div className="relative">
                <select
                  value={filters.priority || ''}
                  onChange={(e) => handleFilterChange('priority', e.target.value)}
                  className="px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600/50
                           focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 outline-none
                           transition-all duration-300 appearance-none pr-10 cursor-pointer"
                >
                  <option value="">All Priorities</option>
                  <option value="High">High Priority</option>
                  <option value="Medium">Medium Priority</option>
                  <option value="Low">Low Priority</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>

              {/* Sort By */}
              <div className="relative">
                <select
                  value={filters.sort_by || 'client_name'}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600/50
                           focus:border-blue-500/50 focus:ring-2 focus:ring-blue-500/20 outline-none
                           transition-all duration-300 appearance-none pr-10 cursor-pointer"
                >
                  <option value="client_name">Sort by Name</option>
                  <option value="status">Sort by Status</option>
                  <option value="mrr">Sort by MRR</option>
                  <option value="last_contact">Sort by Last Contact</option>
                  <option value="created_at">Sort by Date Added</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
              </div>

              {/* Sort Order Toggle */}
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => handleSortChange(filters.sort_by || 'client_name')}
                className="flex items-center gap-2 px-4 py-2 bg-slate-700/50 text-slate-300 
                         rounded-lg hover:bg-slate-700 transition-all duration-300 border 
                         border-slate-600/50"
                title={filters.sort_order === 'asc' ? 'Ascending' : 'Descending'}
              >
                <ArrowUpDown className="w-4 h-4" />
                <span className="text-sm">{filters.sort_order === 'asc' ? 'A-Z' : 'Z-A'}</span>
              </motion.button>

              {/* Active Filter Count */}
              {(filters.status || filters.priority) && (
                <div className="px-3 py-2 bg-blue-500/20 text-blue-300 rounded-lg border border-blue-400/30 text-sm font-medium">
                  {[filters.status, filters.priority].filter(Boolean).length} filter{[filters.status, filters.priority].filter(Boolean).length !== 1 ? 's' : ''} active
                </div>
              )}
            </div>
          </div>
        </motion.div>

        {/* Error State */}
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-red-500/10 border border-red-500/50 rounded-xl p-4 text-red-300"
          >
            {error}
          </motion.div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-12 h-12 text-blue-500 animate-spin" />
          </div>
        )}

        {/* Compact Table */}
        {!loading && !error && (
          <CRMCompactTable
            clients={clients}
            onClientClick={handleClientClick}
          />
        )}
      </div>

      {/* Add Client Modal */}
      <AnimatePresence>
        {showAddModal && (
          <AddClientModal
            onClose={() => setShowAddModal(false)}
            onClientAdded={handleClientAdded}
          />
        )}
      </AnimatePresence>

      {/* Client Detail Panel */}
      {selectedClient && (
        <ClientDetailPanel
          client={selectedClient}
          isOpen={!!selectedClient}
          onClose={handleCloseDetailPanel}
        />
      )}
    </div>
  );
}
