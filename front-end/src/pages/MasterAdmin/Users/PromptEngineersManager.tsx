import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Plus,
  Mail,
  Key,
  Loader2,
  CheckCircle2,
  Search,
  Clock,
  Power
} from 'lucide-react';
import { fetchWithAuth } from '../../../lib/fetchWithAuth';
import { useNotifications } from '../../../components/NotificationSystem';

interface PromptEngineer {
  id: string;
  email: string;
  full_name: string;
  created_at: string;
  system_role: string;
  is_on_shift?: boolean;
  shift_started_at?: string;
  shift_updated_at?: string;
}

const PromptEngineersManager: React.FC = () => {
  const { addNotification } = useNotifications();
  const [engineers, setEngineers] = useState<PromptEngineer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [updatingShift, setUpdatingShift] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    email: '',
    full_name: '',
    password: ''
  });
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    loadPromptEngineers();
  }, []);

  const loadPromptEngineers = async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-shifts/prompt-engineers`
      );

      if (response.ok) {
        const data = await response.json();
        setEngineers(data.data || []);
      } else {
        const fallbackResponse = await fetchWithAuth(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/engineers`
        );
        if (fallbackResponse.ok) {
          const data = await fallbackResponse.json();
          setEngineers(data.engineers || []);
        } else {
          throw new Error('Failed to load prompt engineers');
        }
      }
    } catch (error) {
      console.error('Error loading prompt engineers:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: 'Failed to load prompt engineers',
        duration: 5000
      });
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const handleToggleShift = async (engineerId: string, currentStatus: boolean) => {
    try {
      setUpdatingShift(engineerId);
      
      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/prompt-engineer-shifts/shift-status/${engineerId}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isOnShift: !currentStatus })
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Shift Updated',
          message: `Engineer is now ${!currentStatus ? 'on shift' : 'off shift'}`,
          duration: 3000
        });
        
        await loadPromptEngineers(false);
      } else {
        throw new Error('Failed to update shift status');
      }
    } catch (error) {
      console.error('Error updating shift:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: 'Failed to update shift status',
        duration: 5000
      });
    } finally {
      setUpdatingShift(null);
    }
  };

  const handleCreateEngineer = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.email || !formData.full_name || !formData.password) {
      addNotification({
        type: 'error',
        title: 'Validation Error',
        message: 'All fields are required',
        duration: 5000
      });
      return;
    }

    try {
      setCreating(true);

      const response = await fetchWithAuth(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/admin/users/engineers`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData)
        }
      );

      if (response.ok) {
        addNotification({
          type: 'success',
          title: 'Success',
          message: 'Prompt engineer account created successfully',
          duration: 5000
        });

        setFormData({ email: '', full_name: '', password: '' });
        setShowCreateModal(false);
        await loadPromptEngineers();
      } else {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create prompt engineer');
      }
    } catch (error) {
      console.error('Error creating prompt engineer:', error);
      addNotification({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Failed to create prompt engineer',
        duration: 5000
      });
    } finally {
      setCreating(false);
    }
  };

  const onShiftCount = engineers.filter(e => e.is_on_shift).length;

  const filteredEngineers = engineers.filter(engineer =>
    engineer.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    engineer.full_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const formatShiftDuration = (startedAt: string | undefined) => {
    if (!startedAt) return '';
    const start = new Date(startedAt);
    const now = new Date();
    const diffMs = now.getTime() - start.getTime();
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold text-white flex items-center gap-3">
            <Users className="w-8 h-8 text-indigo-400" />
            Prompt Engineers
          </h2>
          <p className="text-slate-400 mt-2">Manage prompt engineer accounts and shift assignments</p>
        </div>

        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-medium transition-all"
        >
          <Plus className="w-5 h-5" />
          Create Engineer Account
        </motion.button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-500/20 rounded-lg flex items-center justify-center">
              <Users className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-white">{engineers.length}</p>
              <p className="text-sm text-slate-400">Total Engineers</p>
            </div>
          </div>
        </div>
        
        <div className="p-4 bg-slate-800/50 rounded-xl border border-green-500/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-green-500/20 rounded-lg flex items-center justify-center">
              <Power className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-green-400">{onShiftCount}</p>
              <p className="text-sm text-slate-400">On Shift</p>
            </div>
          </div>
        </div>
        
        <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-slate-500/20 rounded-lg flex items-center justify-center">
              <Clock className="w-5 h-5 text-slate-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-300">{engineers.length - onShiftCount}</p>
              <p className="text-sm text-slate-400">Off Shift</p>
            </div>
          </div>
        </div>
      </div>

      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder="Search by name or email..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-12 pr-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        </div>
      ) : filteredEngineers.length === 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="text-center py-12 bg-slate-800/50 rounded-xl border border-slate-700"
        >
          <Users className="w-16 h-16 text-slate-600 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">No Prompt Engineers Found</h3>
          <p className="text-slate-400 mb-6">
            {searchQuery ? 'No engineers match your search' : 'Create your first prompt engineer account to get started'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => setShowCreateModal(true)}
              className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors"
            >
              Create Engineer Account
            </button>
          )}
        </motion.div>
      ) : (
        <div className="grid gap-4">
          <AnimatePresence>
            {filteredEngineers.map((engineer) => (
              <motion.div
                key={engineer.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className={`p-6 bg-slate-800/50 backdrop-blur-sm rounded-xl border transition-all ${
                  engineer.is_on_shift 
                    ? 'border-green-500/50 bg-green-500/5' 
                    : 'border-slate-700 hover:border-indigo-500/50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center ${
                      engineer.is_on_shift 
                        ? 'bg-gradient-to-br from-green-500 to-emerald-500' 
                        : 'bg-gradient-to-br from-indigo-500 to-purple-500'
                    }`}>
                      <Users className="w-6 h-6 text-white" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-white">{engineer.full_name}</h3>
                      <p className="text-sm text-slate-400 flex items-center gap-2 mt-1">
                        <Mail className="w-4 h-4" />
                        {engineer.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-4">
                    {engineer.is_on_shift && engineer.shift_started_at && (
                      <div className="flex items-center gap-2 text-green-400 text-sm">
                        <Clock className="w-4 h-4" />
                        <span>On shift for {formatShiftDuration(engineer.shift_started_at)}</span>
                      </div>
                    )}
                    
                    <div className="flex items-center gap-3">
                      <span className={`text-sm font-medium ${engineer.is_on_shift ? 'text-green-400' : 'text-slate-500'}`}>
                        {engineer.is_on_shift ? 'On Shift' : 'Off Shift'}
                      </span>
                      
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => handleToggleShift(engineer.id, engineer.is_on_shift || false)}
                        disabled={updatingShift === engineer.id}
                        className={`relative w-14 h-7 rounded-full transition-colors ${
                          engineer.is_on_shift 
                            ? 'bg-green-500' 
                            : 'bg-slate-600'
                        } ${updatingShift === engineer.id ? 'opacity-50' : ''}`}
                      >
                        {updatingShift === engineer.id ? (
                          <Loader2 className="w-4 h-4 animate-spin absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white" />
                        ) : (
                          <motion.div
                            className="absolute w-5 h-5 bg-white rounded-full top-1 shadow-md"
                            animate={{ left: engineer.is_on_shift ? 'calc(100% - 24px)' : '4px' }}
                            transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                          />
                        )}
                      </motion.button>
                    </div>

                    <div className="px-3 py-1 bg-indigo-500/20 border border-indigo-500/30 rounded-lg ml-2">
                      <span className="text-sm text-indigo-300 font-medium capitalize">
                        {engineer.system_role?.replace('_', ' ') || 'Prompt Engineer'}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      )}

      <AnimatePresence>
        {showCreateModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => !creating && setShowCreateModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden"
            >
              <div className="p-6 border-b border-slate-700">
                <h3 className="text-2xl font-bold text-white flex items-center gap-3">
                  <div className="w-10 h-10 bg-indigo-500/20 rounded-lg flex items-center justify-center">
                    <Plus className="w-6 h-6 text-indigo-400" />
                  </div>
                  Create Prompt Engineer
                </h3>
                <p className="text-slate-400 mt-2">Add a new prompt engineer account</p>
              </div>

              <form onSubmit={handleCreateEngineer} className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    placeholder="Enter full name"
                    disabled={creating}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                    <Mail className="w-4 h-4" />
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="engineer@clearvoice.ai"
                    disabled={creating}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2 flex items-center gap-2">
                    <Key className="w-4 h-4" />
                    Password
                  </label>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                    placeholder="Create a secure password"
                    disabled={creating}
                    className="w-full px-4 py-3 bg-slate-800 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  />
                  <p className="text-xs text-slate-500 mt-2">Minimum 6 characters</p>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    disabled={creating}
                    className="flex-1 px-4 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="flex-1 px-4 py-3 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-xl font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {creating ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Creating...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Create Account
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PromptEngineersManager;
