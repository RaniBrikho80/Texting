import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Phone, Search, Plus, Edit2, Trash2, User, Mail, Building2, FileText, Users, AlertCircle, Loader2, CheckCircle2, Check } from 'lucide-react';

interface PhoneBookEntry {
  id: string;
  name: string;
  phone_number: string;
  email?: string;
  department?: string;
  extension?: string;
  category_id: string;
  notes?: string;
  is_active: boolean;
  created_at: string;
  entry_type?: 'employee' | 'ai_agent';
  transfer_circumstances?: string;
  ai_agent_id?: string;
  is_human_escalation_contact?: boolean;
}

interface PhoneBookCategory {
  id: string;
  name: string;
  description?: string;
  color: string;
  priority: number;
}

interface PhoneBookModalProps {
  isOpen: boolean;
  onClose: () => void;
  organizationId: string;
  receptionistAgentId?: string; // Optional: if provided, save to database; if not, use local-only mode
  onSave?: (data: { totalEntries: number; categories: number; entries: any[] }) => void;
  initialData?: { totalEntries: number; categories: number; entries: any[] } | null;
}

export function PhoneBookModal({ isOpen, onClose, organizationId, receptionistAgentId, onSave, initialData }: PhoneBookModalProps) {
  const [entries, setEntries] = useState<PhoneBookEntry[]>([]);
  const [categories, setCategories] = useState<PhoneBookCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingEntry, setEditingEntry] = useState<PhoneBookEntry | null>(null);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [localEntries, setLocalEntries] = useState<PhoneBookEntry[]>([]);
  const [localCategories] = useState<PhoneBookCategory[]>([
    {
      id: 'management',
      name: 'Management',
      description: 'Executive and management team',
      color: '#3B82F6',
      priority: 1
    },
    {
      id: 'sales',
      name: 'Sales',
      description: 'Sales team and account managers',
      color: '#10B981',
      priority: 2
    },
    {
      id: 'support',
      name: 'Support',
      description: 'Customer support and technical assistance',
      color: '#F59E0B',
      priority: 3
    },
    {
      id: 'operations',
      name: 'Operations',
      description: 'Operations and administrative staff',
      color: '#8B5CF6',
      priority: 4
    },
    {
      id: 'emergency',
      name: 'Emergency',
      description: 'Emergency contacts and escalations',
      color: '#EF4444',
      priority: 5
    }
  ]);

  // Fetch categories from backend in database mode
  useEffect(() => {
    const fetchCategories = async () => {
      if (isOpen && receptionistAgentId) {
        try {
          const token = localStorage.getItem('jwt_token');
          const response = await fetch(
            `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistAgentId}/phone-book/categories`,
            {
              headers: {
                'Authorization': `Bearer ${token}`,
                'X-Organization-ID': organizationId
              }
            }
          );

          if (response.ok) {
            const result = await response.json();
            if (result.success && result.data) {
              setCategories(result.data);
            }
          }
        } catch (error) {
          console.error('[PhoneBook] Error fetching categories:', error);
        }
      }
    };

    fetchCategories();
  }, [isOpen, receptionistAgentId, organizationId]);

  // Initialize with saved data if available
  useEffect(() => {
    if (isOpen) {
      // Load existing data if available
      if (initialData && initialData.entries) {
        console.log('Loading existing phone book data:', initialData);
        setLocalEntries(initialData.entries);
      } else {
        setLocalEntries([]);
      }
      setLoading(false);
      setError(null);
    }
  }, [isOpen, initialData]);

  const handleSaveEntry = async (entryData: Partial<PhoneBookEntry>) => {
    try {
      // If receptionistAgentId is provided, save to database
      if (receptionistAgentId) {
        const token = localStorage.getItem('jwt_token');
        
        // Use fetched categories if available, otherwise fall back to local categories
        const categoryList = categories.length > 0 ? categories : localCategories;
        const categoryName = categoryList.find(c => c.id === entryData.category_id)?.name || 'Staff';
        
        // Build payload with only non-empty values for optional fields
        const payload: any = {
          name: entryData.name || '',
          phone_number: entryData.phone_number || '',
          category: categoryName,
          category_id: entryData.category_id,
          entry_type: entryData.entry_type || 'employee',
          is_human_escalation_contact: entryData.is_human_escalation_contact || false
        };

        // Only include optional fields if they have non-empty values
        if (entryData.email && entryData.email.trim()) {
          payload.email = entryData.email.trim();
        }
        if (entryData.department && entryData.department.trim()) {
          payload.department = entryData.department.trim();
        }
        if (entryData.extension && entryData.extension.trim()) {
          payload.extension = entryData.extension.trim();
        }
        if (entryData.notes && entryData.notes.trim()) {
          payload.notes = entryData.notes.trim();
        }
        if (entryData.transfer_circumstances && entryData.transfer_circumstances.trim()) {
          payload.transfer_circumstances = entryData.transfer_circumstances.trim();
        }
        if (entryData.ai_agent_id && entryData.ai_agent_id.trim()) {
          payload.ai_agent_id = entryData.ai_agent_id.trim();
        }

        const url = editingEntry
          ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistAgentId}/phone-book/entries/${editingEntry.id}`
          : `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistAgentId}/phone-book/entries`;

        console.log('[PhoneBook] Saving entry:', {
          method: editingEntry ? 'PUT' : 'POST',
          url,
          payload,
          hasToken: !!token,
          organizationId
        });

        const response = await fetch(url, {
          method: editingEntry ? 'PUT' : 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organizationId,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(payload)
        });

        console.log('[PhoneBook] Response status:', response.status, response.statusText);

        if (!response.ok) {
          const errorText = await response.text();
          console.error('[PhoneBook] Error response:', errorText);
          throw new Error(`Failed to save contact: ${response.status} ${errorText}`);
        }

        // Refetch entries after successful save
        const refetchResponse = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistAgentId}/phone-book/entries`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organizationId
            }
          }
        );

        if (refetchResponse.ok) {
          const result = await refetchResponse.json();
          if (result.success && result.data) {
            const fetchedEntries = Array.isArray(result.data) ? result.data : (result.data.entries || []);
            setLocalEntries(fetchedEntries);
          }
        }
      } else {
        // Local-only mode (for creation wizard)
        const newEntry: PhoneBookEntry = {
          id: editingEntry?.id || Date.now().toString(),
          name: entryData.name || '',
          phone_number: entryData.phone_number || '',
          email: entryData.email,
          department: entryData.department,
          extension: entryData.extension,
          category_id: entryData.category_id || 'support',
          notes: entryData.notes,
          is_active: true,
          created_at: editingEntry?.created_at || new Date().toISOString()
        };

        if (editingEntry) {
          setLocalEntries(localEntries.map(e => e.id === editingEntry.id ? newEntry : e));
        } else {
          setLocalEntries([...localEntries, newEntry]);
        }
      }

      setShowAddForm(false);
      setEditingEntry(null);
    } catch (error) {
      console.error('Error saving entry:', error);
      setError('Failed to save contact');
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    try {
      // If receptionistAgentId is provided, delete from database
      if (receptionistAgentId) {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistAgentId}/phone-book/entries/${entryId}`,
          {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organizationId
            }
          }
        );

        if (!response.ok) {
          throw new Error('Failed to delete contact from database');
        }

        // Refetch entries after successful delete
        const refetchResponse = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionistAgentId}/phone-book/entries`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organizationId
            }
          }
        );

        if (refetchResponse.ok) {
          const result = await refetchResponse.json();
          if (result.success && result.data) {
            const fetchedEntries = Array.isArray(result.data) ? result.data : (result.data.entries || []);
            setLocalEntries(fetchedEntries);
          }
        }
      } else {
        // Local-only mode (for creation wizard)
        setLocalEntries(localEntries.filter(e => e.id !== entryId));
      }
    } catch (error) {
      console.error('Error deleting entry:', error);
      setError('Failed to delete contact');
    }
  };

  const handleSaveHumanFallback = async (data: { name: string; phone_number: string; notes?: string }) => {
    try {
      // Auto-populate required backend fields for human fallback
      const entryData: Partial<PhoneBookEntry> = {
        name: data.name,
        phone_number: data.phone_number,
        notes: data.notes,
        entry_type: 'employee', // Auto-set to employee
        is_human_escalation_contact: true, // This is the key flag
        category_id: 'support' // Default category
      };

      // Use the existing handleSaveEntry logic
      await handleSaveEntry(entryData);
    } catch (error) {
      console.error('[HumanFallback] Error saving:', error);
      throw error; // Re-throw so the inline form can handle it
    }
  };

  const handleSave = () => {
    // Format data for receptionist creation
    const phoneBookData = {
      entries: localEntries.map(entry => ({
        name: entry.name,
        phone_number: entry.phone_number,
        department: entry.department,
        category: localCategories.find(c => c.id === entry.category_id)?.name || 'Staff',
        email: entry.email,
        notes: entry.notes,
        extension: entry.extension
      })),
      totalEntries: localEntries.length,
      categories: localCategories.length
    };
    
    onSave?.({
      ...phoneBookData
    });
    onClose();
  };

  const filteredEntries = localEntries.filter(entry => {
    const matchesSearch = 
      entry.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.phone_number.includes(searchQuery) ||
      (entry.email && entry.email.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (entry.department && entry.department.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesCategory = selectedCategory === 'all' || entry.category_id === selectedCategory;
    
    return matchesSearch && matchesCategory;
  });

  const getCategoryById = (categoryId: string) => {
    return localCategories.find(c => c.id === categoryId) || localCategories[0];
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      const number = cleaned.substring(1);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }
    return phone;
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[120] flex items-end sm:items-center justify-center p-0 sm:p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 100 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 100 }}
          className="bg-slate-900/95 backdrop-blur-xl rounded-t-3xl sm:rounded-3xl border-0 sm:border border-slate-700/50
                   w-full h-[85vh] sm:h-auto max-w-6xl sm:max-h-[90vh] overflow-hidden z-[130] flex flex-col
                   shadow-[0_32px_80px_rgba(0,0,0,0.4)]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex-shrink-0 p-3 sm:p-6 lg:p-8 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <div className="flex items-center gap-2 sm:gap-4 lg:gap-6 flex-1 min-w-0">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="relative flex-shrink-0"
                >
                  <div className="w-10 h-10 sm:w-16 sm:h-16 lg:w-20 lg:h-20 bg-gradient-to-br from-purple-500 via-indigo-600 to-blue-600 
                               rounded-xl sm:rounded-3xl flex items-center justify-center
                               shadow-[0_16px_40px_rgba(79,70,229,0.3)]
                               hover:shadow-[0_20px_48px_rgba(79,70,229,0.4)]
                               transition-all duration-300 border-2 border-white/20">
                    <Phone className="w-5 h-5 sm:w-8 sm:h-8 lg:w-10 lg:h-10 text-white" />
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
                    className="absolute -top-1 -right-1 sm:-top-2 sm:-right-2 w-5 h-5 sm:w-8 sm:h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                             rounded-full flex items-center justify-center shadow-lg"
                  >
                    <Users className="w-2.5 h-2.5 sm:w-4 sm:h-4 text-white" />
                  </motion.div>
                </motion.div>
                <div className="flex-1 min-w-0">
                  <motion.h2 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2, duration: 0.4 }}
                    className="text-lg sm:text-2xl lg:text-4xl font-bold leading-tight truncate"
                    style={{
                      background: `linear-gradient(135deg, 
                        #ffffff 0%, 
                        #e0e7ff 25%, 
                        #c7d2fe 50%, 
                        #a5b4fc 75%, 
                        #8b5cf6 100%
                      )`,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text'
                    }}
                  >
                    Phone Book
                  </motion.h2>
                  <motion.p 
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.3, duration: 0.4 }}
                    className="hidden sm:block text-sm sm:text-base lg:text-lg text-blue-100/80 font-light leading-relaxed"
                  >
                    Manage contacts for intelligent call routing and transfers
                  </motion.p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 sm:gap-3 lg:gap-4 flex-shrink-0">
                <motion.button
                  onClick={(e) => {
                    e.stopPropagation();
                    setShowAddForm(true);
                  }}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex items-center gap-1 sm:gap-2 px-2.5 py-1.5 sm:px-4 sm:py-2.5 lg:px-6 lg:py-3 text-sm sm:text-base bg-gradient-to-r from-emerald-600 to-teal-600 
                           text-white rounded-lg sm:rounded-xl hover:from-emerald-700 hover:to-teal-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl font-medium"
                >
                  <Plus className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="hidden sm:inline">Add Contact</span>
                </motion.button>
                <motion.button
                  onClick={onClose}
                  whileHover={{ scale: 1.05, rotate: 90 }}
                  whileTap={{ scale: 0.95 }}
                  className="p-1.5 sm:p-3 lg:p-4 text-slate-300 hover:text-white rounded-lg sm:rounded-xl hover:bg-slate-700/50
                           transition-all duration-200 shadow-lg hover:shadow-xl"
                >
                  <X className="w-5 h-5 sm:w-6 sm:h-6 lg:w-7 lg:h-7" />
                </motion.button>
              </div>
            </div>
          </div>

          {/* Search and Filter Bar */}
          <div className="flex-shrink-0 p-3 sm:p-6 lg:p-8 border-b border-slate-700/50 bg-slate-800/20">
            <div className="flex flex-col gap-2 sm:gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-3 sm:left-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search contacts..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 sm:pl-12 pr-3 sm:pr-4 py-2 sm:py-3 text-sm sm:text-base bg-slate-700/50 border border-slate-600/50 rounded-lg sm:rounded-xl
                           text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none
                           transition-all duration-300 shadow-sm hover:bg-slate-700/70"
                />
              </div>
              
              <div className="flex items-center gap-2 sm:gap-4">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="flex-1 sm:flex-initial px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base bg-slate-700/50 border border-slate-600/50 rounded-lg sm:rounded-xl
                           text-white focus:border-purple-400 focus:outline-none
                           transition-all duration-300"
                >
                  <option value="all">All Categories</option>
                  {(categories.length > 0 ? categories : localCategories).map(category => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                
                <div className="text-xs sm:text-sm text-slate-400 whitespace-nowrap">
                  {filteredEntries.length} of {entries.length}
                </div>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
            {loading ? (
              <div className="flex items-center justify-center h-64">
                <div className="text-center">
                  <Loader2 className="w-12 h-12 text-purple-400 animate-spin mx-auto mb-4" />
                  <p className="text-slate-300 font-medium">Loading contacts...</p>
                </div>
              </div>
            ) : error ? (
              <div className="flex items-center gap-3 p-6 bg-red-500/20 border border-red-400/50
                           text-red-300 rounded-xl">
                <AlertCircle className="w-6 h-6" />
                <p>{error}</p>
              </div>
            ) : showAddForm || editingEntry ? (
              <PhoneBookEntryForm
                entry={editingEntry}
                categories={categories.length > 0 ? categories : localCategories}
                onSave={handleSaveEntry}
                onCancel={() => {
                  setShowAddForm(false);
                  setEditingEntry(null);
                }}
              />
            ) : (
              <>
                <PhoneBookEntryList
                  entries={filteredEntries.filter(e => !e.is_human_escalation_contact)}
                  categories={categories.length > 0 ? categories : localCategories}
                  onEdit={setEditingEntry}
                  onDelete={handleDeleteEntry}
                />
                
                <HumanFallbackSection
                  humanFallbackEntry={filteredEntries.find(e => e.is_human_escalation_contact)}
                  categories={categories.length > 0 ? categories : localCategories}
                  onEdit={setEditingEntry}
                  onDelete={handleDeleteEntry}
                  onSetup={() => setShowAddForm(true)}
                  onSave={handleSaveHumanFallback}
                />
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex-shrink-0 p-3 sm:p-6 lg:p-8 border-t border-slate-700/50 bg-slate-800/30">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4">
              <div className="flex flex-row items-center gap-4 sm:gap-6 text-slate-400">
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="text-xs sm:text-sm font-medium">{localEntries.length} contacts</span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <Building2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                  <span className="text-xs sm:text-sm font-medium">{localCategories.length} categories</span>
                </div>
              </div>
              
              <div className="flex gap-2 sm:gap-4">
                <motion.button
                  onClick={onClose}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex-1 sm:flex-initial px-4 sm:px-5 lg:px-6 py-2 sm:py-3 text-sm sm:text-base text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                           border border-slate-600/50 hover:border-slate-500/50 
                           rounded-lg sm:rounded-xl transition-all duration-200 font-medium text-center"
                >
                  Cancel
                </motion.button>
                
                <motion.button
                  onClick={handleSave}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex-1 sm:flex-initial px-6 sm:px-7 lg:px-8 py-2 sm:py-3 text-sm sm:text-base bg-gradient-to-r from-purple-600 to-indigo-600 
                           text-white rounded-lg sm:rounded-xl hover:from-purple-700 hover:to-indigo-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl font-semibold text-center"
                >
                  Save Changes
                </motion.button>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

// Phone Book Entry List Component
function PhoneBookEntryList({ 
  entries, 
  categories, 
  onEdit, 
  onDelete 
}: {
  entries: PhoneBookEntry[];
  categories: PhoneBookCategory[];
  onEdit: (entry: PhoneBookEntry) => void;
  onDelete: (entryId: string) => void;
}) {
  const getCategoryById = (categoryId: string) => {
    return categories.find(c => c.id === categoryId) || categories[0];
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      const number = cleaned.substring(1);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }
    return phone;
  };

  if (entries.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="text-center py-16"
      >
        <div className="w-20 h-20 bg-slate-700/50 rounded-3xl flex items-center justify-center mx-auto mb-6">
          <Phone className="w-10 h-10 text-slate-400" />
        </div>
        <h3 className="text-xl font-bold text-white mb-3">No contacts found</h3>
        <p className="text-slate-400 mb-6">Add your first contact to get started with intelligent routing</p>
      </motion.div>
    );
  }

  return (
    <div className="space-y-3 sm:space-y-4">
      {entries.map((entry, index) => {
        const category = getCategoryById(entry.category_id);
        
        return (
          <motion.div
            key={entry.id}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05, duration: 0.3 }}
            className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-4 sm:p-5 lg:p-6 border border-slate-700/50
                     hover:border-slate-600/50 transition-all duration-300 group"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 sm:gap-4 flex-1 min-w-0">
                <div 
                  className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg flex-shrink-0"
                  style={{ backgroundColor: `${category?.color}30`, border: `2px solid ${category?.color}40` }}
                >
                  <User className="w-5 h-5 sm:w-6 sm:h-6" style={{ color: category?.color }} />
                </div>
                
                <div className="flex-1 space-y-2 sm:space-y-3 min-w-0">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white truncate">{entry.name}</h3>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 mt-1">
                      <span 
                        className="inline-flex items-center px-2 sm:px-3 py-0.5 sm:py-1 rounded-full text-xs font-medium text-white"
                        style={{ backgroundColor: category?.color }}
                      >
                        {category?.name}
                      </span>
                      {entry.department && (
                        <span className="text-slate-400 text-xs sm:text-sm truncate">{entry.department}</span>
                      )}
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />
                      <span className="font-mono text-sm sm:text-base text-white truncate">{formatPhoneNumber(entry.phone_number)}</span>
                      {entry.extension && (
                        <span className="text-slate-400 text-xs sm:text-sm flex-shrink-0">ext. {entry.extension}</span>
                      )}
                    </div>
                    
                    {entry.email && (
                      <div className="flex items-center gap-2 min-w-0">
                        <Mail className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <span className="text-slate-300 text-xs sm:text-sm truncate">{entry.email}</span>
                      </div>
                    )}
                    
                    {entry.notes && (
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        <span className="text-slate-300 text-xs sm:text-sm truncate">{entry.notes}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              
              <div className="flex sm:opacity-0 sm:group-hover:opacity-100 items-center gap-1 sm:gap-2 transition-opacity flex-shrink-0">
                <motion.button
                  onClick={() => onEdit(entry)}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  className="p-1.5 sm:p-2 text-blue-400 hover:text-blue-300 rounded-lg hover:bg-blue-500/20"
                >
                  <Edit2 className="w-4 h-4" />
                </motion.button>
                <motion.button
                  onClick={() => onDelete(entry.id)}
                  whileHover={{ scale: 1.1 }}
                  whileTap={{ scale: 0.9 }}
                  className="p-1.5 sm:p-2 text-red-400 hover:text-red-300 rounded-lg hover:bg-red-500/20"
                >
                  <Trash2 className="w-4 h-4" />
                </motion.button>
              </div>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

// Human Fallback Section Component (Premium Feature)
function HumanFallbackSection({
  humanFallbackEntry,
  categories,
  onEdit,
  onDelete,
  onSetup,
  onSave
}: {
  humanFallbackEntry?: PhoneBookEntry;
  categories: PhoneBookCategory[];
  onEdit: (entry: PhoneBookEntry) => void;
  onDelete: (entryId: string) => void;
  onSetup: () => void;
  onSave: (data: { name: string; phone_number: string; notes?: string }) => void;
}) {
  const [showInlineForm, setShowInlineForm] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    phone_number: '',
    notes: ''
  });
  const [saving, setSaving] = useState(false);
  
  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      const number = cleaned.substring(1);
      return `(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}`;
    }
    return phone;
  };
  
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    
    try {
      await onSave({
        name: formData.name,
        phone_number: formData.phone_number,
        notes: formData.notes || undefined
      });
      
      // Reset form
      setFormData({ name: '', phone_number: '', notes: '' });
      setShowInlineForm(false);
    } catch (error) {
      console.error('[HumanFallback] Error saving:', error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-8 border-t border-slate-700/50 pt-8">
      {/* Section Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl flex items-center justify-center shadow-lg">
            <Users className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Human Fallback Contact</h3>
            <p className="text-xs text-slate-400">Premium safety feature</p>
          </div>
        </div>
      </div>

      {/* Empty State or Inline Form */}
      {!humanFallbackEntry ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-red-500/10 
                   border-2 border-amber-500/30 rounded-2xl p-8 backdrop-blur-sm"
        >
          {!showInlineForm ? (
            /* Premium Warning Empty State */
            <div className="text-center max-w-2xl mx-auto">
              {/* Warning Icon */}
              <motion.div
                animate={{
                  scale: [1, 1.1, 1],
                  rotate: [0, 5, -5, 0]
                }}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  repeatDelay: 3
                }}
                className="w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl 
                         flex items-center justify-center mx-auto mb-6 shadow-lg"
              >
                <AlertCircle className="w-8 h-8 text-white" />
              </motion.div>

              <h4 className="text-xl font-bold text-white mb-3">No Human Fallback Configured</h4>
              <p className="text-slate-300 mb-6 leading-relaxed">
                When callers request to speak with a real person, your AI receptionist needs someone to transfer them to. 
                Set up a human fallback contact to ensure professional service.
              </p>

              {/* Benefits List */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                <div className="flex items-start gap-3 text-left bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
                  <div className="w-8 h-8 bg-green-500/20 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Check className="w-4 h-4 text-green-400" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white mb-1">Complex Requests</div>
                    <div className="text-xs text-slate-400">Handle issues requiring human judgment</div>
                  </div>
                </div>

                <div className="flex items-start gap-3 text-left bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
                  <div className="w-8 h-8 bg-green-500/20 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Check className="w-4 h-4 text-green-400" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white mb-1">Escalation Path</div>
                    <div className="text-xs text-slate-400">Provide outlet for frustrated callers</div>
                  </div>
                </div>

                <div className="flex items-start gap-3 text-left bg-slate-800/50 p-4 rounded-xl border border-slate-700/50">
                  <div className="w-8 h-8 bg-green-500/20 rounded-lg flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Check className="w-4 h-4 text-green-400" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white mb-1">Build Trust</div>
                    <div className="text-xs text-slate-400">Seamless human handoff when needed</div>
                  </div>
                </div>
              </div>

              {/* CTA Button */}
              <motion.button
                onClick={() => setShowInlineForm(true)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-amber-600 to-orange-600 
                         text-white rounded-xl hover:from-amber-700 hover:to-orange-700 
                         transition-all duration-200 shadow-lg hover:shadow-xl font-semibold text-lg"
              >
                <Plus className="w-5 h-5" />
                Set Up Human Fallback
              </motion.button>
            </div>
          ) : (
            /* Inline Form */
            <motion.form
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              onSubmit={handleSubmit}
              className="max-w-2xl mx-auto"
            >
              <div className="space-y-6">
                <div className="text-center mb-6">
                  <h4 className="text-xl font-bold text-white mb-2">Set Up Human Fallback</h4>
                  <p className="text-sm text-slate-400">
                    Enter the contact who will receive calls when someone requests to speak with a real person
                  </p>
                </div>

                {/* Contact Name */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Contact Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., John Smith, Support Team"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700 rounded-xl 
                             text-white placeholder-slate-500 focus:outline-none focus:ring-2 
                             focus:ring-amber-500 focus:border-transparent transition-all"
                  />
                </div>

                {/* Phone Number */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Phone Number <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={formData.phone_number}
                    onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })}
                    placeholder="(555) 123-4567"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700 rounded-xl 
                             text-white placeholder-slate-500 focus:outline-none focus:ring-2 
                             focus:ring-amber-500 focus:border-transparent transition-all"
                  />
                </div>

                {/* Optional Notes */}
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Notes / Instructions <span className="text-slate-500">(Optional)</span>
                  </label>
                  <textarea
                    value={formData.notes}
                    onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                    placeholder="Any special instructions or notes..."
                    rows={3}
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700 rounded-xl 
                             text-white placeholder-slate-500 focus:outline-none focus:ring-2 
                             focus:ring-amber-500 focus:border-transparent transition-all resize-none"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineForm(false);
                      setFormData({ name: '', phone_number: '', notes: '' });
                    }}
                    disabled={saving}
                    className="px-6 py-3 bg-slate-700/50 text-slate-300 rounded-xl 
                             hover:bg-slate-700 transition-all font-medium disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving || !formData.name || !formData.phone_number}
                    className="px-6 py-3 bg-gradient-to-r from-amber-600 to-orange-600 text-white 
                             rounded-xl hover:from-amber-700 hover:to-orange-700 transition-all 
                             font-semibold disabled:opacity-50 disabled:cursor-not-allowed
                             flex items-center gap-2"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        Save Human Fallback
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.form>
          )}
        </motion.div>
      ) : (
        /* Configured State - Show Human Fallback Card */
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-red-500/10 
                   border-2 border-amber-500/30 rounded-2xl p-6 backdrop-blur-sm"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4 flex-1">
              <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl 
                           flex items-center justify-center shadow-lg flex-shrink-0">
                <User className="w-6 h-6 text-white" />
              </div>
              
              <div className="flex-1 space-y-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="text-lg font-bold text-white">{humanFallbackEntry.name}</h3>
                    <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-xs font-semibold rounded-md">
                      HUMAN FALLBACK
                    </span>
                  </div>
                  {humanFallbackEntry.transfer_circumstances && (
                    <p className="text-sm text-slate-300 leading-relaxed">
                      {humanFallbackEntry.transfer_circumstances}
                    </p>
                  )}
                </div>
                
                <div className="grid grid-cols-1 gap-2">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-amber-400 flex-shrink-0" />
                    <span className="font-mono text-sm text-white">{formatPhoneNumber(humanFallbackEntry.phone_number)}</span>
                    {humanFallbackEntry.extension && (
                      <span className="text-slate-400 text-xs">ext. {humanFallbackEntry.extension}</span>
                    )}
                  </div>
                  
                  {humanFallbackEntry.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-amber-400 flex-shrink-0" />
                      <span className="text-slate-300 text-sm">{humanFallbackEntry.email}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-2 flex-shrink-0">
              <motion.button
                onClick={() => onEdit(humanFallbackEntry)}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                className="p-2 text-amber-400 hover:text-amber-300 rounded-lg hover:bg-amber-500/20"
              >
                <Edit2 className="w-4 h-4" />
              </motion.button>
              <motion.button
                onClick={() => onDelete(humanFallbackEntry.id)}
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                className="p-2 text-red-400 hover:text-red-300 rounded-lg hover:bg-red-500/20"
              >
                <Trash2 className="w-4 h-4" />
              </motion.button>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

// Phone Book Entry Form Component
function PhoneBookEntryForm({
  entry,
  categories,
  onSave,
  onCancel
}: {
  entry?: PhoneBookEntry | null;
  categories: PhoneBookCategory[];
  onSave: (data: Partial<PhoneBookEntry>) => void;
  onCancel: () => void;
}) {
  const [formData, setFormData] = useState({
    name: entry?.name || '',
    phone_number: entry?.phone_number || '',
    email: entry?.email || '',
    department: entry?.department || '',
    extension: entry?.extension || '',
    category_id: entry?.category_id || categories[0]?.id || '',
    notes: entry?.notes || '',
    entry_type: entry?.entry_type || 'employee' as 'employee' | 'ai_agent',
    transfer_circumstances: entry?.transfer_circumstances || '',
    ai_agent_id: entry?.ai_agent_id || '',
    is_human_escalation_contact: entry?.is_human_escalation_contact || false
  });
  
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [aiAgents, setAiAgents] = useState<Array<{ agent_id: string; agent_name: string }>>([]);
  const [loadingAgents, setLoadingAgents] = useState(false);

  // Fetch AI agents when entry_type is 'ai_agent'
  useEffect(() => {
    const fetchAiAgents = async () => {
      if (formData.entry_type === 'ai_agent') {
        setLoadingAgents(true);
        try {
          const token = localStorage.getItem('jwt_token');
          const orgId = localStorage.getItem('selectedOrganizationId');
          
          const response = await fetch(
            `${import.meta.env.VITE_API_BASE_URL}/api/v1/agents?organization_id=${orgId}`,
            {
              headers: {
                'Authorization': `Bearer ${token}`,
                'X-Organization-ID': orgId || ''
              }
            }
          );
          
          if (response.ok) {
            const result = await response.json();
            if (result.success && Array.isArray(result.agents)) {
              setAiAgents(result.agents.map((agent: any) => ({
                agent_id: agent.agent_id,
                agent_name: agent.agent_name || agent.name || `Agent ${agent.agent_id.slice(0, 8)}`
              })));
            }
          }
        } catch (error) {
          console.error('[PhoneBook] Error fetching AI agents:', error);
        } finally {
          setLoadingAgents(false);
        }
      }
    };

    fetchAiAgents();
  }, [formData.entry_type]);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.name.trim()) {
      newErrors.name = 'Name is required';
    }
    
    if (!formData.phone_number.trim()) {
      newErrors.phone_number = 'Phone number is required';
    } else {
      const cleaned = formData.phone_number.replace(/\D/g, '');
      if (cleaned.length < 10) {
        newErrors.phone_number = 'Phone number must be at least 10 digits';
      }
    }
    
    if (!formData.category_id) {
      newErrors.category_id = 'Category is required';
    }
    
    if (formData.email && !/\S+@\S+\.\S+/.test(formData.email)) {
      newErrors.email = 'Invalid email format';
    }
    
    // NEW: Validate AI agent when entry_type is 'ai_agent'
    if (formData.entry_type === 'ai_agent' && !formData.ai_agent_id) {
      newErrors.ai_agent_id = 'AI agent selection is required for AI agent transfers';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    console.log('[PhoneBookForm] Submit triggered:', formData);
    
    if (!validateForm()) {
      console.log('[PhoneBookForm] Validation failed:', errors);
      return;
    }
    
    setSaving(true);
    console.log('[PhoneBookForm] Starting save...');
    
    try {
      await onSave(formData);
      console.log('[PhoneBookForm] Save successful!');
    } catch (error) {
      console.error('[PhoneBookForm] Save error:', error);
      setErrors({ submit: 'Failed to save contact' });
    } finally {
      setSaving(false);
    }
  };

  const formatPhoneNumber = (value: string) => {
    const phoneNumber = value.replace(/\D/g, '');
    if (phoneNumber.length <= 3) {
      return phoneNumber;
    } else if (phoneNumber.length <= 6) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3)}`;
    } else if (phoneNumber.length <= 10) {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6)}`;
    } else {
      return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6, 10)}`;
    }
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setFormData({ ...formData, phone_number: formatted });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4 sm:space-y-8"
    >
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-emerald-500 to-teal-600 
                     rounded-lg sm:rounded-xl flex items-center justify-center shadow-lg">
          {entry ? <Edit2 className="w-5 h-5 sm:w-6 sm:h-6 text-white" /> : <Plus className="w-5 h-5 sm:w-6 sm:h-6 text-white" />}
        </div>
        <div>
          <h3 className="text-lg sm:text-2xl font-bold text-white">
            {entry ? 'Edit Contact' : 'Add New Contact'}
          </h3>
          <p className="text-sm sm:text-base text-slate-400">
            {entry ? 'Update contact information' : 'Create a new phone book entry'}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
        <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-4 sm:p-8 border border-slate-700/50">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Contact Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border transition-all duration-200
                         bg-slate-700/50 text-white placeholder-slate-400 ${
                  errors.name 
                    ? 'border-red-400/50 focus:border-red-400 focus:ring-red-400/20' 
                    : 'border-slate-600/50 focus:border-purple-400 focus:ring-purple-400/20'
                }`}
                placeholder="Enter full name"
              />
              {errors.name && <p className="mt-1 text-xs sm:text-sm text-red-300">{errors.name}</p>}
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Phone Number <span className="text-red-400">*</span>
              </label>
              <input
                type="tel"
                value={formData.phone_number}
                onChange={handlePhoneChange}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border transition-all duration-200
                         bg-slate-700/50 text-white placeholder-slate-400 font-mono ${
                  errors.phone_number 
                    ? 'border-red-400/50 focus:border-red-400 focus:ring-red-400/20' 
                    : 'border-slate-600/50 focus:border-purple-400 focus:ring-purple-400/20'
                }`}
                placeholder="(555) 123-4567"
              />
              {errors.phone_number && <p className="mt-1 text-xs sm:text-sm text-red-300">{errors.phone_number}</p>}
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Entry Type <span className="text-red-400">*</span>
              </label>
              <select
                value={formData.entry_type}
                onChange={(e) => setFormData({ 
                  ...formData, 
                  entry_type: e.target.value as 'employee' | 'ai_agent',
                  // Clear ai_agent_id when switching away from ai_agent type
                  ai_agent_id: e.target.value === 'ai_agent' ? formData.ai_agent_id : ''
                })}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border border-slate-600/50
                         bg-slate-700/50 text-white
                         focus:border-purple-400 focus:ring-purple-400/20 transition-all duration-200"
              >
                <option value="employee">👤 Company Employee</option>
                <option value="ai_agent">🤖 AI Agent Transfer</option>
              </select>
              <p className="mt-1 text-xs text-slate-400">
                {formData.entry_type === 'employee' && 'Standard directory listing for employees'}
                {formData.entry_type === 'ai_agent' && 'Transfer calls to another AI agent'}
              </p>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Category <span className="text-red-400">*</span>
              </label>
              <select
                value={formData.category_id}
                onChange={(e) => setFormData({ ...formData, category_id: e.target.value })}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border transition-all duration-200
                         bg-slate-700/50 text-white ${
                  errors.category_id 
                    ? 'border-red-400/50 focus:border-red-400 focus:ring-red-400/20' 
                    : 'border-slate-600/50 focus:border-purple-400 focus:ring-purple-400/20'
                }`}
              >
                <option value="">Select category...</option>
                {categories.map(category => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {errors.category_id && <p className="mt-1 text-xs sm:text-sm text-red-300">{errors.category_id}</p>}
            </div>

            {formData.entry_type === 'ai_agent' && (
              <div className="col-span-full">
                <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                  AI Agent <span className="text-red-400">*</span>
                </label>
                <select
                  value={formData.ai_agent_id}
                  onChange={(e) => setFormData({ ...formData, ai_agent_id: e.target.value })}
                  className={`w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border transition-all duration-200
                           bg-slate-700/50 text-white ${
                    errors.ai_agent_id 
                      ? 'border-red-400/50 focus:border-red-400 focus:ring-red-400/20' 
                      : 'border-slate-600/50 focus:border-purple-400 focus:ring-purple-400/20'
                  }`}
                  disabled={loadingAgents}
                >
                  <option value="">Select AI agent to transfer to...</option>
                  {aiAgents.map(agent => (
                    <option key={agent.agent_id} value={agent.agent_id}>
                      {agent.agent_name}
                    </option>
                  ))}
                </select>
                {loadingAgents && <p className="mt-1 text-xs text-slate-400">Loading AI agents...</p>}
                {errors.ai_agent_id && <p className="mt-1 text-xs sm:text-sm text-red-300">{errors.ai_agent_id}</p>}
              </div>
            )}

            <div className="col-span-full">
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Transfer Circumstances
              </label>
              <textarea
                value={formData.transfer_circumstances}
                onChange={(e) => setFormData({ ...formData, transfer_circumstances: e.target.value })}
                rows={2}
                maxLength={500}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border border-slate-600/50
                         bg-slate-700/50 text-white placeholder-slate-400 resize-none
                         focus:border-purple-400 focus:ring-purple-400/20 transition-all duration-200"
                placeholder={
                  formData.entry_type === 'employee' 
                    ? 'e.g., for billing questions, new auto accident cases, mortgage inquiries' 
                    : 'e.g., Spanish-speaking callers, technical support requests'
                }
              />
              <div className="flex items-center justify-between mt-1">
                <p className="text-xs text-slate-400">
                  {formData.entry_type === 'employee' && 'When should Kyle transfer to this employee?'}
                  {formData.entry_type === 'ai_agent' && 'When should calls be transferred to this AI agent?'}
                </p>
                <div className="text-xs text-slate-500">
                  {formData.transfer_circumstances.length}/500
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Department
              </label>
              <input
                type="text"
                value={formData.department}
                onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border border-slate-600/50
                         bg-slate-700/50 text-white placeholder-slate-400
                         focus:border-purple-400 focus:ring-purple-400/20 transition-all duration-200"
                placeholder="Sales, Support, etc."
              />
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Email Address
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className={`w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border transition-all duration-200
                         bg-slate-700/50 text-white placeholder-slate-400 ${
                  errors.email 
                    ? 'border-red-400/50 focus:border-red-400 focus:ring-red-400/20' 
                    : 'border-slate-600/50 focus:border-purple-400 focus:ring-purple-400/20'
                }`}
                placeholder="contact@company.com"
              />
              {errors.email && <p className="mt-1 text-xs sm:text-sm text-red-300">{errors.email}</p>}
            </div>

            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Extension
              </label>
              <input
                type="text"
                value={formData.extension}
                onChange={(e) => setFormData({ ...formData, extension: e.target.value })}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border border-slate-600/50
                         bg-slate-700/50 text-white placeholder-slate-400 font-mono
                         focus:border-purple-400 focus:ring-purple-400/20 transition-all duration-200"
                placeholder="101"
              />
            </div>

            <div className="col-span-full">
              <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-1.5 sm:mb-3">
                Notes
              </label>
              <textarea
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={2}
                maxLength={500}
                className="w-full px-3 sm:px-4 py-2 sm:py-3 text-sm sm:text-base rounded-lg sm:rounded-xl border border-slate-600/50
                         bg-slate-700/50 text-white placeholder-slate-400 resize-none
                         focus:border-purple-400 focus:ring-purple-400/20 transition-all duration-200"
                placeholder="Additional notes..."
              />
              <div className="text-xs text-slate-500 mt-1">
                {formData.notes.length}/500 characters
              </div>
            </div>

            {/* Human Fallback Checkbox - Premium Feature */}
            <div className="col-span-full">
              <div className="bg-gradient-to-br from-amber-500/10 via-orange-500/10 to-red-500/10 
                           border-2 border-amber-500/30 rounded-xl p-4 backdrop-blur-sm">
                <label className="flex items-start gap-3 cursor-pointer group">
                  <div className="flex items-center h-5 mt-0.5">
                    <input
                      type="checkbox"
                      checked={formData.is_human_escalation_contact}
                      onChange={(e) => setFormData({ ...formData, is_human_escalation_contact: e.target.checked })}
                      className="w-5 h-5 text-amber-600 bg-slate-700 border-amber-500/50 rounded 
                               focus:ring-amber-500 focus:ring-offset-0 focus:ring-2 cursor-pointer"
                    />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-white">Mark as Human Fallback Contact</span>
                      <span className="px-2 py-0.5 bg-amber-500/20 text-amber-300 text-xs font-semibold rounded-md">
                        PREMIUM
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      This contact will be used when callers request to speak with a real person. 
                      Only one human fallback contact is allowed per receptionist.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {errors.submit && (
            <div className="mt-4 sm:mt-6 flex items-center gap-2 sm:gap-3 p-3 sm:p-4 bg-red-500/20 border border-red-400/50
                         text-red-300 rounded-lg sm:rounded-xl">
              <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              <p className="text-xs sm:text-sm">{errors.submit}</p>
            </div>
          )}
        </div>

        <div className="flex gap-2 sm:gap-4">
          <motion.button
            type="button"
            onClick={onCancel}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex-1 sm:flex-initial px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-base text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                     border border-slate-600/50 hover:border-slate-500/50 
                     rounded-lg sm:rounded-xl transition-all duration-200 font-medium"
          >
            Cancel
          </motion.button>
          
          <motion.button
            type="submit"
            disabled={saving}
            whileHover={{ scale: saving ? 1 : 1.02 }}
            whileTap={{ scale: saving ? 1 : 0.98 }}
            className="flex-1 sm:flex-initial px-6 sm:px-8 py-2.5 sm:py-3 text-sm sm:text-base bg-gradient-to-r from-emerald-600 to-teal-600 
                     text-white rounded-lg sm:rounded-xl hover:from-emerald-700 hover:to-teal-700 
                     transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                     flex items-center justify-center gap-2 sm:gap-3 shadow-lg hover:shadow-xl font-semibold"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                <span className="hidden sm:inline">Saving...</span>
                <span className="sm:hidden">Saving...</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                {entry ? 'Update Contact' : 'Add Contact'}
              </>
            )}
          </motion.button>
        </div>
      </form>
    </motion.div>
  );
}