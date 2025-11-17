import { useState, useEffect } from 'react';
import { Shield, Plus, Search, Trash2, Download, Upload, AlertCircle, X, Phone, ChevronLeft, ChevronRight, CheckSquare, Square, FileText } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { textingApi } from '../../services/texting/textingApi';
import type { DNCEntry } from '../../types/texting/dnc';
import type { TextingConversation } from '../../types/texting/conversations';
import { format } from 'date-fns';
import { useOrganization } from '../../lib/context';
import { useNotifications } from '../NotificationSystem';

export function DNCManagementPanel() {
  const { organization } = useOrganization();
  const { addNotification } = useNotifications();
  const [entries, setEntries] = useState<DNCEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [removeConfirm, setRemoveConfirm] = useState<DNCEntry | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedEntries, setSelectedEntries] = useState<Set<string>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const entriesPerPage = 50;

  useEffect(() => {
    loadDNCList();
  }, [organization?.id, currentPage, searchQuery]);

  const loadDNCList = async () => {
    try {
      setLoading(true);
      setError(null);
      const offset = (currentPage - 1) * entriesPerPage;
      const data = await textingApi.dnc.list({
        limit: entriesPerPage,
        offset,
        search: searchQuery || undefined,
      });
      setEntries(data.entries || []);
      setTotal(data.total || 0);
      setSelectedEntries(new Set()); // Clear selections on data reload
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to load DNC list');
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (entry: DNCEntry) => {
    try {
      await textingApi.dnc.remove(entry.phone_number);
      setRemoveConfirm(null);
      await loadDNCList();
      addNotification({
        type: 'success',
        title: 'Removed from DNC',
        message: `${entry.phone_number} has been removed from the Do Not Contact list`,
        duration: 4000
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Remove Failed',
        message: err.response?.data?.error || 'Failed to remove from DNC list',
        duration: 5000
      });
    }
  };

  const handleBulkDelete = async () => {
    try {
      const phoneNumbers = Array.from(selectedEntries);
      await Promise.all(
        phoneNumbers.map(phone => textingApi.dnc.remove(phone))
      );
      setShowBulkDeleteConfirm(false);
      setSelectedEntries(new Set());
      await loadDNCList();
      addNotification({
        type: 'success',
        title: 'Bulk Delete Complete',
        message: `Successfully removed ${phoneNumbers.length} ${phoneNumbers.length === 1 ? 'entry' : 'entries'} from DNC list`,
        duration: 4000
      });
    } catch (err: any) {
      addNotification({
        type: 'error',
        title: 'Bulk Delete Failed',
        message: err.response?.data?.error || 'Failed to remove entries from DNC list',
        duration: 5000
      });
    }
  };

  const handleExportCSV = () => {
    const csvHeaders = 'Phone Number,Reason,Added Date,Added By,Source\n';
    const csvRows = entries.map(entry => {
      const phone = entry.phone_number;
      const reason = (entry.reason || 'N/A').replace(/"/g, '""');
      const date = format(new Date(entry.created_at), 'yyyy-MM-dd HH:mm:ss');
      const addedBy = entry.added_by_user_email || 'System';
      const source = entry.source;
      return `"${phone}","${reason}","${date}","${addedBy}","${source}"`;
    }).join('\n');

    const csvContent = csvHeaders + csvRows;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `dnc-list-${format(new Date(), 'yyyy-MM-dd')}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    return phone;
  };

  const getSourceBadge = (source: string) => {
    const badges = {
      manual: { color: 'bg-blue-500/20 text-blue-300 border-blue-500/30', label: 'Manual' },
      opt_out: { color: 'bg-orange-500/20 text-orange-300 border-orange-500/30', label: 'Opt-Out' },
      bounce: { color: 'bg-red-500/20 text-red-300 border-red-500/30', label: 'Bounce' },
      complaint: { color: 'bg-red-500/20 text-red-300 border-red-500/30', label: 'Complaint' },
      system: { color: 'bg-slate-700/40 text-slate-300 border-slate-600/30', label: 'System' },
    };
    const badge = badges[source as keyof typeof badges] || badges.system;
    return (
      <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium border ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const toggleSelectAll = () => {
    if (selectedEntries.size === entries.length) {
      setSelectedEntries(new Set());
    } else {
      setSelectedEntries(new Set(entries.map(e => e.phone_number)));
    }
  };

  const toggleSelectEntry = (phoneNumber: string) => {
    const newSelected = new Set(selectedEntries);
    if (newSelected.has(phoneNumber)) {
      newSelected.delete(phoneNumber);
    } else {
      newSelected.add(phoneNumber);
    }
    setSelectedEntries(newSelected);
  };

  const totalPages = Math.ceil(total / entriesPerPage);
  const allSelected = entries.length > 0 && selectedEntries.size === entries.length;
  const someSelected = selectedEntries.size > 0 && selectedEntries.size < entries.length;

  if (loading && entries.length === 0) {
    return (
      <div className="space-y-4">
        {[...Array(5)].map((_, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
            className="h-16 bg-slate-900/40 backdrop-blur-xl rounded-xl border border-slate-700/40 animate-pulse"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Section */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-gradient-to-r from-slate-900/60 to-slate-800/60 backdrop-blur-xl rounded-xl border border-slate-700/40 p-6"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white flex items-center gap-3 mb-2">
              <div className="w-12 h-12 bg-gradient-to-br from-blue-500/30 to-purple-500/30 rounded-xl flex items-center justify-center border border-blue-500/40">
                <Shield className="w-6 h-6 text-blue-300" />
              </div>
              Do-Not-Contact List
            </h2>
            <p className="text-slate-400">
              Manage phone numbers that should not receive messages · <span className="text-blue-400 font-medium">{total} total entries</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setShowImportModal(true)}
              className="px-4 py-2.5 bg-gradient-to-r from-slate-700/60 to-slate-600/60 text-slate-200 rounded-xl hover:from-slate-600/60 hover:to-slate-500/60 transition-all flex items-center gap-2 backdrop-blur-sm border border-slate-600/40 shadow-lg"
            >
              <Upload className="w-4 h-4" />
              <span className="font-medium">Import CSV</span>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleExportCSV}
              disabled={entries.length === 0}
              className="px-4 py-2.5 bg-gradient-to-r from-slate-700/60 to-slate-600/60 text-slate-200 rounded-xl hover:from-slate-600/60 hover:to-slate-500/60 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed backdrop-blur-sm border border-slate-600/40 shadow-lg"
            >
              <Download className="w-4 h-4" />
              <span className="font-medium">Export CSV</span>
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => setShowAddModal(true)}
              className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all flex items-center gap-2 shadow-lg shadow-blue-900/30 font-medium"
            >
              <Plus className="w-5 h-5" />
              Add to DNC
            </motion.button>
          </div>
        </div>
      </motion.div>

      {/* Error Alert */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl text-red-300 flex items-center gap-3 backdrop-blur-sm"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Actions Bar */}
      <AnimatePresence>
        {selectedEntries.size > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-gradient-to-r from-blue-900/40 to-purple-900/40 backdrop-blur-xl rounded-xl border border-blue-500/40 p-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-500/20 rounded-lg flex items-center justify-center border border-blue-500/30">
                  <CheckSquare className="w-5 h-5 text-blue-300" />
                </div>
                <div>
                  <p className="text-white font-semibold">{selectedEntries.size} {selectedEntries.size === 1 ? 'entry' : 'entries'} selected</p>
                  <p className="text-xs text-blue-300">Bulk actions available</p>
                </div>
              </div>
              <div className="flex gap-3">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setSelectedEntries(new Set())}
                  className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors"
                >
                  Clear Selection
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowBulkDeleteConfirm(true)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center gap-2 shadow-lg"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Selected
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search Bar */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 p-4"
      >
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by phone number..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-12 pr-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 transition-all"
          />
        </div>
      </motion.div>

      {/* Table or Empty State */}
      {entries.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="text-center py-20 bg-slate-900/60 backdrop-blur-xl rounded-xl border-2 border-dashed border-slate-700/40"
        >
          <div className="w-24 h-24 bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border-2 border-blue-500/20">
            <Shield className="w-12 h-12 text-blue-400/50" />
          </div>
          <h3 className="text-2xl font-bold text-slate-300 mb-2">
            {searchQuery ? 'No matching entries found' : 'No DNC entries yet'}
          </h3>
          <p className="text-slate-400 mb-8 max-w-md mx-auto">
            {searchQuery
              ? 'Try adjusting your search query to find what you\'re looking for'
              : 'Phone numbers added to the DNC list will not receive messages from your campaigns'}
          </p>
          {!searchQuery && (
            <div className="flex gap-3 justify-center">
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowAddModal(true)}
                className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-all inline-flex items-center gap-2 shadow-lg shadow-blue-900/30 font-medium"
              >
                <Plus className="w-5 h-5" />
                Add First Entry
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => setShowImportModal(true)}
                className="px-6 py-3 bg-gradient-to-r from-slate-700 to-slate-600 text-white rounded-xl hover:from-slate-600 hover:to-slate-500 transition-all inline-flex items-center gap-2 shadow-lg font-medium"
              >
                <Upload className="w-5 h-5" />
                Import from CSV
              </motion.button>
            </div>
          )}
        </motion.div>
      ) : (
        <>
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 overflow-hidden shadow-xl"
          >
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gradient-to-r from-slate-800/80 to-slate-700/60 border-b border-slate-700/40">
                  <tr>
                    <th className="px-6 py-4 text-left w-12">
                      <button
                        onClick={toggleSelectAll}
                        className="text-slate-300 hover:text-white transition-colors"
                      >
                        {allSelected ? (
                          <CheckSquare className="w-5 h-5 text-blue-400" />
                        ) : someSelected ? (
                          <div className="w-5 h-5 bg-blue-500/30 border-2 border-blue-400 rounded flex items-center justify-center">
                            <div className="w-2 h-2 bg-blue-400 rounded-sm" />
                          </div>
                        ) : (
                          <Square className="w-5 h-5" />
                        )}
                      </button>
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Phone Number
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Reason
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Source
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Added Date
                    </th>
                    <th className="px-6 py-4 text-left text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Added By
                    </th>
                    <th className="px-6 py-4 text-right text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/40">
                  <AnimatePresence>
                    {entries.map((entry, index) => (
                      <motion.tr
                        key={entry.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                        transition={{ delay: index * 0.05 }}
                        className={`hover:bg-slate-800/40 transition-colors ${
                          selectedEntries.has(entry.phone_number) ? 'bg-blue-500/10' : ''
                        }`}
                      >
                        <td className="px-6 py-4">
                          <button
                            onClick={() => toggleSelectEntry(entry.phone_number)}
                            className="text-slate-300 hover:text-white transition-colors"
                          >
                            {selectedEntries.has(entry.phone_number) ? (
                              <CheckSquare className="w-5 h-5 text-blue-400" />
                            ) : (
                              <Square className="w-5 h-5" />
                            )}
                          </button>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 bg-blue-500/20 rounded-lg flex items-center justify-center border border-blue-500/30">
                              <Phone className="w-4 h-4 text-blue-300" />
                            </div>
                            <span className="font-medium text-white">{formatPhoneNumber(entry.phone_number)}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 max-w-xs">
                          <span className="text-slate-300 text-sm line-clamp-2">
                            {entry.reason || 'N/A'}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {getSourceBadge(entry.source)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-400 text-sm">
                          <div className="flex flex-col">
                            <span>{format(new Date(entry.created_at), 'MMM d, yyyy')}</span>
                            <span className="text-xs text-slate-500">
                              {format(new Date(entry.created_at), 'h:mm a')}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-slate-300 text-sm">
                          {entry.added_by_user_email || 'System'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right">
                          <motion.button
                            whileHover={{ scale: 1.05 }}
                            whileTap={{ scale: 0.95 }}
                            onClick={() => setRemoveConfirm(entry)}
                            className="px-3 py-2 text-red-300 hover:bg-red-500/20 rounded-lg transition-colors inline-flex items-center gap-2 text-sm font-medium border border-transparent hover:border-red-500/30"
                          >
                            <Trash2 className="w-4 h-4" />
                            Remove
                          </motion.button>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                </tbody>
              </table>
            </div>
          </motion.div>

          {/* Pagination */}
          {totalPages > 1 && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="flex items-center justify-between bg-slate-900/60 backdrop-blur-xl rounded-xl border border-slate-700/40 px-6 py-4"
            >
              <div className="text-sm text-slate-400">
                Showing <span className="text-white font-medium">{(currentPage - 1) * entriesPerPage + 1}</span> to{' '}
                <span className="text-white font-medium">{Math.min(currentPage * entriesPerPage, total)}</span> of{' '}
                <span className="text-white font-medium">{total}</span> entries
              </div>
              <div className="flex gap-2">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 border border-slate-600/40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </motion.button>
                <div className="flex items-center gap-2 px-4">
                  <span className="text-white font-medium">Page {currentPage} of {totalPages}</span>
                </div>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 border border-slate-600/40"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </motion.button>
              </div>
            </motion.div>
          )}
        </>
      )}

      {/* Modals */}
      {showAddModal && (
        <AddToDNCModal
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false);
            loadDNCList();
          }}
          addNotification={addNotification}
        />
      )}

      {showImportModal && (
        <ImportCSVModal
          onClose={() => setShowImportModal(false)}
          onSuccess={() => {
            setShowImportModal(false);
            loadDNCList();
          }}
          addNotification={addNotification}
        />
      )}

      {removeConfirm && (
        <ConfirmRemoveModal
          entry={removeConfirm}
          onConfirm={() => handleRemove(removeConfirm)}
          onCancel={() => setRemoveConfirm(null)}
        />
      )}

      {showBulkDeleteConfirm && (
        <BulkDeleteConfirmModal
          count={selectedEntries.size}
          onConfirm={handleBulkDelete}
          onCancel={() => setShowBulkDeleteConfirm(false)}
        />
      )}
    </div>
  );
}

function AddToDNCModal({ 
  onClose, 
  onSuccess, 
  addNotification 
}: { 
  onClose: () => void; 
  onSuccess: () => void;
  addNotification: (notification: any) => void;
}) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [reason, setReason] = useState('');
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversation, setConversation] = useState<TextingConversation | null>(null);

  const validateE164 = (phone: string): boolean => {
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    return e164Regex.test(phone);
  };

  const handleSearch = async () => {
    if (!phoneNumber.trim()) {
      setError('Please enter a phone number');
      return;
    }

    if (!validateE164(phoneNumber.trim())) {
      setError('Phone number must be in E.164 format (e.g., +15551234567)');
      return;
    }

    try {
      setSearching(true);
      setError(null);
      const conversations = await textingApi.conversations.list();
      const found = conversations.find(c => c.external_phone === phoneNumber.trim());
      
      if (found) {
        setConversation(found);
      } else {
        setError('No conversation found for this number. Create a conversation first by texting this number.');
      }
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to search for conversation');
    } finally {
      setSearching(false);
    }
  };

  const handleAdd = async () => {
    if (!conversation) {
      await handleSearch();
      return;
    }

    try {
      setAdding(true);
      setError(null);
      await textingApi.dnc.add(conversation.id, {
        reason: reason.trim() || 'Manually added',
      });
      addNotification({
        type: 'success',
        title: 'Added to DNC',
        message: `${phoneNumber} has been added to the Do Not Contact list`,
        duration: 4000
      });
      onSuccess();
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to add to DNC list';
      setError(errorMsg);
      addNotification({
        type: 'error',
        title: 'Add Failed',
        message: errorMsg,
        duration: 5000
      });
    } finally {
      setAdding(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="bg-slate-900 rounded-xl border border-slate-700/40 max-w-md w-full shadow-2xl"
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-700/40 bg-gradient-to-r from-slate-900/80 to-slate-800/60">
          <h3 className="text-xl font-semibold text-white">Add to DNC List</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-slate-700/40 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-start gap-2"
            >
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Phone Number <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              placeholder="+15551234567"
              value={phoneNumber}
              onChange={(e) => {
                setPhoneNumber(e.target.value);
                setError(null);
                setConversation(null);
              }}
              disabled={adding}
              className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 disabled:opacity-50 transition-all"
            />
            <p className="text-xs text-slate-500 mt-1.5">Must be in E.164 format (e.g., +15551234567)</p>
          </div>

          {conversation && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-300 text-sm flex items-center gap-2"
            >
              <CheckSquare className="w-5 h-5" />
              <span>Conversation found for {conversation.external_phone}</span>
            </motion.div>
          )}

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Reason (Optional)
            </label>
            <textarea
              placeholder="Enter reason for adding to DNC list..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={adding}
              rows={3}
              className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 disabled:opacity-50 resize-none transition-all"
            />
          </div>
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-700/40 bg-slate-900/40">
          <button
            onClick={onClose}
            disabled={adding || searching}
            className="flex-1 px-4 py-3 bg-slate-700/60 text-slate-200 rounded-xl hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={adding || searching || !phoneNumber.trim()}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-medium shadow-lg"
          >
            {adding ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Adding...
              </>
            ) : searching ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Searching...
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" />
                {conversation ? 'Add to DNC' : 'Search & Add'}
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ImportCSVModal({ 
  onClose, 
  onSuccess, 
  addNotification 
}: { 
  onClose: () => void; 
  onSuccess: () => void;
  addNotification: (notification: any) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      if (selectedFile.type !== 'text/csv' && !selectedFile.name.endsWith('.csv')) {
        setError('Please select a valid CSV file');
        setFile(null);
        return;
      }
      setFile(selectedFile);
      setError(null);
      setSuccess(null);
    }
  };

  const handleImport = async () => {
    if (!file) {
      setError('Please select a CSV file');
      return;
    }

    try {
      setImporting(true);
      setError(null);
      setSuccess(null);

      // Step 1: Fetch ALL conversations with pagination and build a phone -> conversation_id map
      const conversations = await textingApi.conversations.listAll();
      const phoneToConversationMap = new Map<string, string>();
      
      conversations.forEach(conv => {
        // Normalize phone numbers for matching (remove spaces, dashes, etc.)
        const normalizedPhone = conv.external_phone.replace(/[\s\-\(\)]/g, '');
        phoneToConversationMap.set(normalizedPhone, conv.id);
        // Also store the original format
        phoneToConversationMap.set(conv.external_phone, conv.id);
      });

      // Step 2: Parse CSV file
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      // Skip header if present
      const dataLines = lines[0].toLowerCase().includes('phone') ? lines.slice(1) : lines;
      
      let imported = 0;
      let failed = 0;
      const failedNumbers: string[] = [];

      // Step 3: Process each CSV row
      for (const line of dataLines) {
        const [phoneNumber, reason] = line.split(',').map(s => s.trim().replace(/^"|"$/g, ''));
        
        if (!phoneNumber) continue;

        // Normalize the phone number from CSV for matching
        const normalizedPhone = phoneNumber.replace(/[\s\-\(\)]/g, '');
        
        // Try to find conversation with both original and normalized phone
        const conversationId = phoneToConversationMap.get(phoneNumber) || phoneToConversationMap.get(normalizedPhone);
        
        if (conversationId) {
          try {
            await textingApi.dnc.add(conversationId, {
              reason: reason || 'Imported from CSV',
            });
            imported++;
          } catch (err) {
            failed++;
            failedNumbers.push(phoneNumber);
          }
        } else {
          failed++;
          failedNumbers.push(phoneNumber);
        }
      }

      if (imported > 0 && failed === 0) {
        const successMsg = `Successfully imported all ${imported} ${imported === 1 ? 'entry' : 'entries'}.`;
        setSuccess(successMsg);
        addNotification({
          type: 'success',
          title: 'CSV Import Complete',
          message: successMsg,
          duration: 5000
        });
      } else if (imported > 0 && failed > 0) {
        const successMsg = `Imported ${imported} entries. ${failed} failed (no conversation found or error adding).`;
        setSuccess(successMsg);
        addNotification({
          type: 'warning',
          title: 'CSV Import Partial Success',
          message: successMsg,
          duration: 6000
        });
      } else {
        const errorMsg = `Failed to import all entries. ${failed} entries had no matching conversation or encountered errors. Ensure these phone numbers have active conversations.`;
        setError(errorMsg);
        addNotification({
          type: 'error',
          title: 'CSV Import Failed',
          message: errorMsg,
          duration: 6000
        });
      }
      
      if (imported > 0) {
        setTimeout(() => {
          onSuccess();
        }, 2000);
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Failed to import CSV file';
      setError(errorMsg);
      addNotification({
        type: 'error',
        title: 'CSV Import Error',
        message: errorMsg,
        duration: 5000
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="bg-slate-900 rounded-xl border border-slate-700/40 max-w-lg w-full shadow-2xl"
      >
        <div className="flex items-center justify-between p-6 border-b border-slate-700/40 bg-gradient-to-r from-slate-900/80 to-slate-800/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500/30 to-purple-500/30 rounded-lg flex items-center justify-center border border-blue-500/40">
              <Upload className="w-5 h-5 text-blue-300" />
            </div>
            <h3 className="text-xl font-semibold text-white">Import from CSV</h3>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors p-1 hover:bg-slate-700/40 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-start gap-2"
            >
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          {success && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-300 text-sm flex items-start gap-2"
            >
              <CheckSquare className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{success}</span>
            </motion.div>
          )}

          <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-blue-300 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-blue-200">
                <p className="font-medium mb-2">CSV Format Requirements:</p>
                <ul className="space-y-1 text-blue-300/80">
                  <li>• Column 1: Phone number in E.164 format (+15551234567)</li>
                  <li>• Column 2: Reason (optional)</li>
                  <li>• Headers are optional</li>
                  <li>• Only phone numbers with existing conversations will be imported</li>
                  <li>• Import automatically fetches all conversations with pagination</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-orange-300 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-orange-200">
                Note: The import will fetch all conversations from your account and match phone numbers. This may take a moment for large contact lists. Numbers without active conversations will be skipped.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-300 mb-2">
              Select CSV File
            </label>
            <div className="relative">
              <input
                type="file"
                accept=".csv"
                onChange={handleFileChange}
                disabled={importing}
                className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl text-white file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-600 file:text-white hover:file:bg-blue-700 disabled:opacity-50 transition-all"
              />
            </div>
            {file && (
              <p className="text-xs text-green-400 mt-2 flex items-center gap-1">
                <CheckSquare className="w-3 h-3" />
                Selected: {file.name}
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-700/40 bg-slate-900/40">
          <button
            onClick={onClose}
            disabled={importing}
            className="flex-1 px-4 py-3 bg-slate-700/60 text-slate-200 rounded-xl hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleImport}
            disabled={importing || !file}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl hover:from-blue-700 hover:to-blue-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-medium shadow-lg"
          >
            {importing ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Importing...
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" />
                Import CSV
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function ConfirmRemoveModal({
  entry,
  onConfirm,
  onCancel,
}: {
  entry: DNCEntry;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [removing, setRemoving] = useState(false);

  const handleConfirm = async () => {
    setRemoving(true);
    await onConfirm();
    setRemoving(false);
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    return phone;
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="bg-slate-900 rounded-xl border border-slate-700/40 max-w-md w-full shadow-2xl"
      >
        <div className="p-6 border-b border-slate-700/40 bg-gradient-to-r from-slate-900/80 to-slate-800/60">
          <h3 className="text-xl font-semibold text-white flex items-center gap-2">
            <AlertCircle className="w-6 h-6 text-orange-400" />
            Confirm Removal
          </h3>
        </div>

        <div className="p-6">
          <p className="text-slate-300 mb-4">
            Are you sure you want to remove this phone number from the DNC list?
          </p>
          <div className="p-4 bg-slate-800/60 rounded-lg border border-slate-700/40">
            <div className="text-white font-medium mb-1">{formatPhoneNumber(entry.phone_number)}</div>
            {entry.reason && (
              <div className="text-sm text-slate-400">Reason: {entry.reason}</div>
            )}
          </div>
          <div className="mt-4 p-3 bg-orange-500/10 border border-orange-500/30 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-orange-300 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-orange-300">
              This number will be able to receive messages again.
            </p>
          </div>
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-700/40 bg-slate-900/40">
          <button
            onClick={onCancel}
            disabled={removing}
            className="flex-1 px-4 py-3 bg-slate-700/60 text-slate-200 rounded-xl hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={removing}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl hover:from-red-700 hover:to-red-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-medium shadow-lg"
          >
            {removing ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Removing...
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                Remove from DNC
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function BulkDeleteConfirmModal({
  count,
  onConfirm,
  onCancel,
}: {
  count: number;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    setDeleting(true);
    await onConfirm();
    setDeleting(false);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="bg-slate-900 rounded-xl border border-slate-700/40 max-w-md w-full shadow-2xl"
      >
        <div className="p-6 border-b border-slate-700/40 bg-gradient-to-r from-red-900/40 to-red-800/40">
          <h3 className="text-xl font-semibold text-white flex items-center gap-2">
            <AlertCircle className="w-6 h-6 text-red-400" />
            Confirm Bulk Deletion
          </h3>
        </div>

        <div className="p-6">
          <p className="text-slate-300 mb-4">
            Are you sure you want to remove <span className="text-white font-bold">{count}</span> {count === 1 ? 'entry' : 'entries'} from the DNC list?
          </p>
          <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-red-300 flex-shrink-0 mt-0.5" />
            <p className="text-sm text-red-300">
              These numbers will be able to receive messages again. This action cannot be undone.
            </p>
          </div>
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-700/40 bg-slate-900/40">
          <button
            onClick={onCancel}
            disabled={deleting}
            className="flex-1 px-4 py-3 bg-slate-700/60 text-slate-200 rounded-xl hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={deleting}
            className="flex-1 px-4 py-3 bg-gradient-to-r from-red-600 to-red-700 text-white rounded-xl hover:from-red-700 hover:to-red-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 font-medium shadow-lg"
          >
            {deleting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Deleting...
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                Delete {count} {count === 1 ? 'Entry' : 'Entries'}
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
