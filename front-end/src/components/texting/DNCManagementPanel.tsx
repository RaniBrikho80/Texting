import { useState, useEffect } from 'react';
import { Shield, Plus, Search, Trash2, Download, AlertCircle, X, Phone, ChevronLeft, ChevronRight } from 'lucide-react';
import { textingApi } from '../../services/texting/textingApi';
import type { DNCEntry } from '../../types/texting/dnc';
import type { TextingConversation } from '../../types/texting/conversations';
import { format } from 'date-fns';
import { useOrganization } from '../../lib/context';

export function DNCManagementPanel() {
  const { organization } = useOrganization();
  const [entries, setEntries] = useState<DNCEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [removeConfirm, setRemoveConfirm] = useState<DNCEntry | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const entriesPerPage = 50;

  useEffect(() => {
    if (organization?.id) {
      loadDNCList();
    }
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
    } catch (err: any) {
      alert(err.response?.data?.error || 'Failed to remove from DNC list');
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
      manual: { color: 'bg-blue-500/20 text-blue-300', label: 'Manual' },
      opt_out: { color: 'bg-orange-500/20 text-orange-300', label: 'Opt-Out' },
      bounce: { color: 'bg-red-500/20 text-red-300', label: 'Bounce' },
      complaint: { color: 'bg-red-500/20 text-red-300', label: 'Complaint' },
      system: { color: 'bg-slate-700/40 text-slate-300', label: 'System' },
    };
    const badge = badges[source as keyof typeof badges] || badges.system;
    return (
      <span className={`inline-flex px-2 py-1 rounded-full text-xs font-medium ${badge.color}`}>
        {badge.label}
      </span>
    );
  };

  const totalPages = Math.ceil(total / entriesPerPage);

  if (!organization?.id || (loading && entries.length === 0)) {
    return (
      <div className="space-y-4">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-16 bg-slate-900/40 backdrop-blur-xl rounded-lg border border-slate-700/40 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Shield className="w-7 h-7 text-blue-400" />
            Do-Not-Contact List
          </h2>
          <p className="text-slate-400 mt-1">
            Manage phone numbers that should not receive messages ({total} total)
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleExportCSV}
            disabled={entries.length === 0}
            className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed backdrop-blur-sm border border-slate-600/40"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-lg"
          >
            <Plus className="w-5 h-5" />
            Add to DNC
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 flex items-center gap-2 backdrop-blur-sm">
          <AlertCircle className="w-5 h-5" />
          {error}
        </div>
      )}

      <div className="bg-slate-900/40 backdrop-blur-xl rounded-lg border border-slate-700/40 p-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by phone number..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            className="w-full pl-10 pr-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40"
          />
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="text-center py-16 bg-slate-900/40 backdrop-blur-xl rounded-lg border-2 border-dashed border-slate-700/40">
          <Shield className="w-16 h-16 text-slate-400 mx-auto mb-4" />
          <h3 className="text-xl font-semibold text-white mb-2">
            {searchQuery ? 'No matching entries found' : 'No DNC entries yet'}
          </h3>
          <p className="text-slate-400 mb-6">
            {searchQuery
              ? 'Try adjusting your search query'
              : 'Phone numbers added to the DNC list will not receive messages'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => setShowAddModal(true)}
              className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors inline-flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
              Add First Entry
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="bg-slate-900/60 backdrop-blur-xl rounded-lg border border-slate-700/40 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-slate-800/60 border-b border-slate-700/40">
                  <tr>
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
                  {entries.map((entry) => (
                    <tr key={entry.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <Phone className="w-4 h-4 text-slate-400" />
                          <span className="font-medium text-white">{formatPhoneNumber(entry.phone_number)}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-slate-300 text-sm line-clamp-2">
                          {entry.reason || 'N/A'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getSourceBadge(entry.source)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-400 text-sm">
                        {format(new Date(entry.created_at), 'MMM d, yyyy')}
                        <br />
                        <span className="text-xs text-slate-500">
                          {format(new Date(entry.created_at), 'h:mm a')}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-300 text-sm">
                        {entry.added_by_user_email || 'System'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right">
                        <button
                          onClick={() => setRemoveConfirm(entry)}
                          className="px-3 py-2 text-red-300 hover:bg-red-500/20 rounded-lg transition-colors inline-flex items-center gap-2 text-sm font-medium"
                        >
                          <Trash2 className="w-4 h-4" />
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between bg-slate-900/40 backdrop-blur-xl rounded-lg border border-slate-700/40 px-6 py-4">
              <div className="text-sm text-slate-400">
                Showing {(currentPage - 1) * entriesPerPage + 1} to{' '}
                {Math.min(currentPage * entriesPerPage, total)} of {total} entries
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>
                <div className="flex items-center gap-2 px-4">
                  <span className="text-white font-medium">Page {currentPage} of {totalPages}</span>
                </div>
                <button
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  Next
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {showAddModal && (
        <AddToDNCModal
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false);
            loadDNCList();
          }}
        />
      )}

      {removeConfirm && (
        <ConfirmRemoveModal
          entry={removeConfirm}
          onConfirm={() => handleRemove(removeConfirm)}
          onCancel={() => setRemoveConfirm(null)}
        />
      )}
    </div>
  );
}

function AddToDNCModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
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
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.error || 'Failed to add to DNC list');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-lg border border-slate-700/40 max-w-md w-full shadow-2xl">
        <div className="flex items-center justify-between p-6 border-b border-slate-700/40">
          <h3 className="text-xl font-semibold text-white">Add to DNC List</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-red-300 text-sm flex items-start gap-2">
              <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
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
              className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 disabled:opacity-50"
            />
            <p className="text-xs text-slate-500 mt-1">Must be in E.164 format (e.g., +15551234567)</p>
          </div>

          {conversation && (
            <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-green-300 text-sm">
              ✓ Conversation found for {conversation.external_phone}
            </div>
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
              className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500/40 disabled:opacity-50 resize-none"
            />
          </div>
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-700/40">
          <button
            onClick={onClose}
            disabled={adding || searching}
            className="flex-1 px-4 py-3 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleAdd}
            disabled={adding || searching || !phoneNumber.trim()}
            className="flex-1 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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
      </div>
    </div>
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
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-slate-900 rounded-lg border border-slate-700/40 max-w-md w-full shadow-2xl">
        <div className="p-6 border-b border-slate-700/40">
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
          <p className="text-sm text-orange-300 mt-4">
            ⚠️ This number will be able to receive messages again.
          </p>
        </div>

        <div className="flex gap-3 p-6 border-t border-slate-700/40">
          <button
            onClick={onCancel}
            disabled={removing}
            className="flex-1 px-4 py-3 bg-slate-700/60 text-slate-200 rounded-lg hover:bg-slate-600/60 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={removing}
            className="flex-1 px-4 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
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
      </div>
    </div>
  );
}
