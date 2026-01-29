import React, { useState, useEffect } from 'react';
import { Plus, Trash2, Phone, User, Edit2, Save, X, Shield, Star, Zap, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import axios from '../lib/axiosConfig';

interface VIPNumber {
  id?: string;
  phone_number: string;
  name?: string;
  transfer_to: string; // Now required
  transfer_to_name?: string;
  notes?: string;
  is_active: boolean;
}

interface VIPNumbersManagerProps {
  organizationId: string;
  receptionistConfigId: string;
}

const VIPNumbersManager: React.FC<VIPNumbersManagerProps> = ({ 
  organizationId, 
  receptionistConfigId 
}) => {
  const [vipNumbers, setVipNumbers] = useState<VIPNumber[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newVipNumber, setNewVipNumber] = useState<VIPNumber>({
    phone_number: '',
    name: '',
    transfer_to: '',
    transfer_to_name: '',
    notes: '',
    is_active: true
  });
  const [showAddForm, setShowAddForm] = useState(false);
  const [formError, setFormError] = useState('');
  const [configError, setConfigError] = useState<string | null>(null);

  // Validate that we have a valid receptionist config ID (not an agent_id fallback)
  const isValidConfigId = receptionistConfigId && 
    !receptionistConfigId.startsWith('temp-') && 
    receptionistConfigId.length > 0;

  useEffect(() => {
    if (isValidConfigId) {
      setConfigError(null);
      fetchVipNumbers();
    } else {
      setConfigError('VIP numbers configuration is not available. Please save the receptionist first.');
      setVipNumbers([]);
    }
  }, [receptionistConfigId, isValidConfigId]);

  const fetchVipNumbers = async () => {
    try {
      setLoading(true);
      // Use path parameters instead of query parameters to match backend route
      const response = await axios.get(`/api/v1/telephony/vip-numbers/${organizationId}/${receptionistConfigId}`);
      setVipNumbers(response.data || []);
    } catch (error) {
      console.error('Error fetching VIP numbers:', error);
      setVipNumbers([]);
    } finally {
      setLoading(false);
    }
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    
    return phone;
  };

  const handleAdd = async () => {
    setFormError('');
    
    // Validate required fields
    if (!newVipNumber.phone_number) {
      setFormError('VIP phone number is required');
      return;
    }
    
    if (!newVipNumber.transfer_to) {
      setFormError('Transfer to number is required');
      return;
    }
    
    try {
      const formattedNumber = {
        ...newVipNumber,
        phone_number: formatPhoneNumber(newVipNumber.phone_number),
        transfer_to: formatPhoneNumber(newVipNumber.transfer_to),
        organization_id: organizationId,
        receptionist_config_id: receptionistConfigId,
        // Always bypass AI for VIP numbers
        bypass_ai: true,
        priority: 100 // Set default priority since we're not exposing it
      };

      const response = await axios.post('/api/v1/telephony/vip-numbers', formattedNumber);
      
      if (response.data) {
        setVipNumbers([...vipNumbers, response.data]);
        setNewVipNumber({
          phone_number: '',
          name: '',
          transfer_to: '',
          transfer_to_name: '',
          notes: '',
          is_active: true
        });
        setShowAddForm(false);
        setFormError('');
      }
    } catch (error) {
      console.error('Error adding VIP number:', error);
      setFormError('Failed to add VIP number. Please check if this number already exists.');
    }
  };

  const handleUpdate = async (vipNumber: VIPNumber) => {
    if (!vipNumber.transfer_to) {
      alert('Transfer to number is required');
      return;
    }
    
    try {
      const response = await axios.put(`/api/v1/telephony/vip-numbers/${vipNumber.id}`, {
        ...vipNumber,
        phone_number: formatPhoneNumber(vipNumber.phone_number),
        transfer_to: formatPhoneNumber(vipNumber.transfer_to),
        // Always bypass AI for VIP numbers
        bypass_ai: true,
        priority: 100
      });
      
      if (response.data) {
        setVipNumbers(vipNumbers.map(vn => vn.id === vipNumber.id ? response.data : vn));
        setEditingId(null);
      }
    } catch (error) {
      console.error('Error updating VIP number:', error);
      alert('Failed to update VIP number');
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to remove this VIP number?')) {
      try {
        await axios.delete(`/api/v1/telephony/vip-numbers/${id}`);
        setVipNumbers(vipNumbers.filter(vn => vn.id !== id));
      } catch (error) {
        console.error('Error deleting VIP number:', error);
        alert('Failed to delete VIP number');
      }
    }
  };

  const handleToggleActive = async (vipNumber: VIPNumber) => {
    await handleUpdate({ ...vipNumber, is_active: !vipNumber.is_active });
  };

  const LoadingSkeleton = () => (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: i * 0.1 }}
          className="bg-slate-800/50 rounded-xl p-6 border border-slate-700/50"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-slate-700/50 rounded-full animate-pulse"></div>
              <div className="space-y-2">
                <div className="h-4 w-32 bg-slate-700/50 rounded animate-pulse"></div>
                <div className="h-3 w-24 bg-slate-700/50 rounded animate-pulse"></div>
              </div>
            </div>
            <div className="flex gap-2">
              <div className="w-20 h-8 bg-slate-700/50 rounded animate-pulse"></div>
              <div className="w-8 h-8 bg-slate-700/50 rounded animate-pulse"></div>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );

  // Show error state if config ID is not valid
  if (configError) {
    return (
      <div className="space-y-6">
        <motion.div 
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-r from-slate-500/10 via-slate-500/10 to-slate-500/10 
                     backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50 text-center"
        >
          <div className="w-16 h-16 bg-slate-700/30 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-xl font-bold text-white mb-2">VIP Numbers Not Available</h3>
          <p className="text-slate-400 max-w-md mx-auto">
            {configError}
          </p>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-yellow-500/10 via-amber-500/10 to-orange-500/10 
                   backdrop-blur-xl rounded-2xl p-6 border border-yellow-500/20"
      >
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-gradient-to-br from-yellow-500/20 to-amber-500/20 
                         rounded-xl flex items-center justify-center border border-yellow-400/30">
              <Star className="w-6 h-6 text-yellow-400" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-white">VIP Phone Numbers</h3>
              <p className="text-sm text-slate-300 mt-1">
                VIP callers bypass AI and transfer immediately to designated numbers
              </p>
            </div>
          </div>
          {!showAddForm && (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setShowAddForm(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-yellow-500 to-amber-600 
                       text-white rounded-xl hover:from-yellow-600 hover:to-amber-700 
                       transition-all duration-200 shadow-lg hover:shadow-xl font-medium"
            >
              <Plus className="w-5 h-5" />
              Add VIP Number
            </motion.button>
          )}
        </div>
      </motion.div>

      <AnimatePresence mode="wait">
        {showAddForm && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                         shadow-[0_8px_24px_rgba(0,0,0,0.3)]">
              {formError && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-400" />
                  <p className="text-sm text-red-400">{formError}</p>
                </motion.div>
              )}
              
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.1 }}
                  >
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      VIP Phone Number *
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="tel"
                        value={newVipNumber.phone_number}
                        onChange={(e) => setNewVipNumber({ ...newVipNumber, phone_number: e.target.value })}
                        placeholder="(555) 123-4567"
                        className="w-full pl-10 pr-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white placeholder-slate-400 focus:border-yellow-500/50 focus:ring-2 
                                 focus:ring-yellow-500/20 transition-all duration-200"
                        required
                      />
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.15 }}
                  >
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      VIP Name
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={newVipNumber.name}
                        onChange={(e) => setNewVipNumber({ ...newVipNumber, name: e.target.value })}
                        placeholder="John Smith"
                        className="w-full pl-10 pr-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white placeholder-slate-400 focus:border-yellow-500/50 focus:ring-2 
                                 focus:ring-yellow-500/20 transition-all duration-200"
                      />
                    </div>
                  </motion.div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <motion.div
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 }}
                  >
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Transfer To Number *
                    </label>
                    <div className="relative">
                      <Zap className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="tel"
                        value={newVipNumber.transfer_to}
                        onChange={(e) => setNewVipNumber({ ...newVipNumber, transfer_to: e.target.value })}
                        placeholder="(555) 987-6543"
                        className="w-full pl-10 pr-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white placeholder-slate-400 focus:border-yellow-500/50 focus:ring-2 
                                 focus:ring-yellow-500/20 transition-all duration-200"
                        required
                      />
                    </div>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.25 }}
                  >
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Transfer To Name
                    </label>
                    <input
                      type="text"
                      value={newVipNumber.transfer_to_name}
                      onChange={(e) => setNewVipNumber({ ...newVipNumber, transfer_to_name: e.target.value })}
                      placeholder="Sales Manager"
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-yellow-500/50 focus:ring-2 
                               focus:ring-yellow-500/20 transition-all duration-200"
                    />
                  </motion.div>
                </div>

                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3 }}
                  className="space-y-4"
                >
                  <div className="flex items-center gap-4">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newVipNumber.is_active}
                        onChange={(e) => setNewVipNumber({ ...newVipNumber, is_active: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none peer-focus:ring-4 
                                   peer-focus:ring-green-500/20 rounded-full peer 
                                   peer-checked:after:translate-x-full peer-checked:after:border-white 
                                   after:content-[''] after:absolute after:top-[2px] after:left-[2px] 
                                   after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all
                                   peer-checked:bg-gradient-to-r peer-checked:from-green-500 peer-checked:to-emerald-600"></div>
                      <span className="ml-3 text-sm font-medium text-slate-300">
                        Active (VIP will bypass AI when enabled)
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Notes
                    </label>
                    <textarea
                      value={newVipNumber.notes}
                      onChange={(e) => setNewVipNumber({ ...newVipNumber, notes: e.target.value })}
                      rows={2}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-yellow-500/50 focus:ring-2 
                               focus:ring-yellow-500/20 transition-all duration-200"
                      placeholder="Additional notes about this VIP..."
                    />
                  </div>
                </motion.div>

                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.35 }}
                  className="flex justify-end gap-3 pt-4 border-t border-slate-700/50"
                >
                  <button
                    onClick={() => {
                      setShowAddForm(false);
                      setFormError('');
                      setNewVipNumber({
                        phone_number: '',
                        name: '',
                        transfer_to: '',
                        transfer_to_name: '',
                        notes: '',
                        is_active: true
                      });
                    }}
                    className="px-4 py-2.5 text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                             border border-slate-600/50 hover:border-slate-500/50 rounded-xl 
                             transition-all duration-200 font-medium"
                  >
                    Cancel
                  </button>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={handleAdd}
                    disabled={!newVipNumber.phone_number || !newVipNumber.transfer_to}
                    className="px-4 py-2.5 bg-gradient-to-r from-yellow-500 to-amber-600 text-white 
                             rounded-xl hover:from-yellow-600 hover:to-amber-700 disabled:opacity-50 
                             disabled:cursor-not-allowed transition-all duration-200 
                             shadow-lg hover:shadow-xl font-medium"
                  >
                    Add VIP Number
                  </motion.button>
                </motion.div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="space-y-4">
        {loading ? (
          <LoadingSkeleton />
        ) : vipNumbers.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-800/30 backdrop-blur-xl rounded-2xl p-12 text-center border border-slate-700/50"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 15 }}
              className="w-20 h-20 bg-gradient-to-br from-yellow-500/20 to-amber-500/20 
                       rounded-full flex items-center justify-center mx-auto mb-4 border border-yellow-400/30"
            >
              <Shield className="w-10 h-10 text-yellow-400" />
            </motion.div>
            <h3 className="text-xl font-semibold text-white mb-2">No VIP Numbers Configured</h3>
            <p className="text-slate-400 text-sm">
              Add VIP numbers to provide priority service for important callers
            </p>
          </motion.div>
        ) : (
          <AnimatePresence>
            {vipNumbers.map((vipNumber, index) => (
              <motion.div
                key={vipNumber.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: -100 }}
                transition={{ delay: index * 0.05 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-xl p-5 border border-slate-700/50 
                         hover:border-slate-600/50 transition-all duration-200 shadow-[0_4px_16px_rgba(0,0,0,0.2)]"
              >
                {editingId === vipNumber.id ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Phone Number</label>
                        <input
                          type="tel"
                          value={vipNumber.phone_number}
                          onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                            vn.id === vipNumber.id 
                              ? { ...vn, phone_number: e.target.value }
                              : vn
                          ))}
                          className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg
                                   text-white text-sm focus:border-yellow-500/50 focus:ring-2 
                                   focus:ring-yellow-500/20 transition-all duration-200"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Transfer To *</label>
                        <input
                          type="tel"
                          value={vipNumber.transfer_to || ''}
                          onChange={(e) => setVipNumbers(vipNumbers.map(vn => 
                            vn.id === vipNumber.id 
                              ? { ...vn, transfer_to: e.target.value }
                              : vn
                          ))}
                          placeholder="Required"
                          className="w-full px-3 py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg
                                   text-white text-sm focus:border-yellow-500/50 focus:ring-2 
                                   focus:ring-yellow-500/20 transition-all duration-200"
                          required
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => setEditingId(null)}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all"
                      >
                        <X className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleUpdate(vipNumber)}
                        className="p-2 text-green-400 hover:text-green-300 hover:bg-green-500/10 rounded-lg transition-all"
                      >
                        <Save className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-full flex items-center justify-center
                                    ${vipNumber.is_active 
                                      ? 'bg-gradient-to-br from-yellow-500/20 to-amber-500/20 border border-yellow-400/30' 
                                      : 'bg-slate-700/50 border border-slate-600/50'}`}>
                        <Phone className={`w-5 h-5 ${vipNumber.is_active ? 'text-yellow-400' : 'text-slate-400'}`} />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-white font-medium">{vipNumber.phone_number}</p>
                          {vipNumber.is_active && (
                            <span className="inline-flex items-center px-2 py-0.5 bg-green-500/20 
                                         text-green-400 rounded-full text-xs font-medium">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-slate-400 text-sm">{vipNumber.name || 'No name'}</p>
                        {vipNumber.transfer_to && (
                          <p className="text-slate-500 text-xs mt-1 flex items-center gap-1">
                            <Zap className="w-3 h-3" />
                            Transfers to: {vipNumber.transfer_to} 
                            {vipNumber.transfer_to_name && ` (${vipNumber.transfer_to_name})`}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={vipNumber.is_active}
                          onChange={() => handleToggleActive(vipNumber)}
                          className="sr-only peer"
                        />
                        <div className="w-9 h-5 bg-slate-700 peer-focus:outline-none rounded-full peer 
                                     peer-checked:after:translate-x-full peer-checked:after:border-white 
                                     after:content-[''] after:absolute after:top-[2px] after:left-[2px] 
                                     after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all
                                     peer-checked:bg-gradient-to-r peer-checked:from-green-500 peer-checked:to-emerald-600"></div>
                      </label>
                      <button
                        onClick={() => setEditingId(vipNumber.id || null)}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => vipNumber.id && handleDelete(vipNumber.id)}
                        className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-lg transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
};

export default VIPNumbersManager;