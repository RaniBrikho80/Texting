import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X, Save, Loader2 } from 'lucide-react';
import { crmApi } from '../../services/crmApi';
import { ClientStatus, ClientPriority, RevenueStatus } from '../../types/crm';

interface AddClientModalProps {
  onClose: () => void;
  onClientAdded: () => void;
}

export function AddClientModal({ onClose, onClientAdded }: AddClientModalProps) {
  const [formData, setFormData] = useState({
    client_name: '',
    contact_person: '',
    email: '',
    phone: '',
    contract_value: '',
    mrr: '',
    status: 'Lead' as ClientStatus,
    current_phase: '',
    next_action_required: '',
    action_owner: '',
    priority: 'Medium' as ClientPriority,
    due_date: '',
    last_contact_date: '',
    revenue_status: 'Not Yet Paying' as RevenueStatus,
    blockers_issues: '',
    notes: ''
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate required fields
    if (!formData.client_name || !formData.current_phase || !formData.next_action_required) {
      setError('Client Name, Current Phase, and Next Action Required are required fields.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await crmApi.createClient({
        client_name: formData.client_name,
        contact_person: formData.contact_person || null,
        email: formData.email || null,
        phone: formData.phone || null,
        contract_value: formData.contract_value ? parseFloat(formData.contract_value) : null,
        mrr: formData.mrr ? parseFloat(formData.mrr) : null,
        status: formData.status,
        current_phase: formData.current_phase,
        next_action_required: formData.next_action_required,
        action_owner: formData.action_owner || null,
        priority: formData.priority,
        due_date: formData.due_date || null,
        last_contact_date: formData.last_contact_date || null,
        revenue_status: formData.revenue_status,
        blockers_issues: formData.blockers_issues || null,
        notes: formData.notes || null
      });

      onClientAdded();
    } catch (err: any) {
      console.error('Error creating client:', err);
      setError(err.response?.data?.message || 'Failed to create client. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-slate-800 rounded-xl border border-slate-700 shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-slate-700">
          <h2 className="text-2xl font-bold text-white">Add New Client</h2>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6">
          {error && (
            <div className="mb-6 bg-red-500/10 border border-red-500/50 rounded-lg p-4 text-red-300">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Client Name */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Client Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                name="client_name"
                value={formData.client_name}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Contact Person */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Contact Person</label>
              <input
                type="text"
                name="contact_person"
                value={formData.contact_person}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Email */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Email</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Phone */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Phone</label>
              <input
                type="tel"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Contract Value */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Contract Value ($)</label>
              <input
                type="number"
                name="contract_value"
                value={formData.contract_value}
                onChange={handleChange}
                step="0.01"
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* MRR */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">MRR ($)</label>
              <input
                type="number"
                name="mrr"
                value={formData.mrr}
                onChange={handleChange}
                step="0.01"
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Status */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              >
                <option value="Lead">Lead</option>
                <option value="Contract Signed">Contract Signed</option>
                <option value="Onboarding">Onboarding</option>
                <option value="Setup in Progress">Setup in Progress</option>
                <option value="Testing">Testing</option>
                <option value="Live/Running">Live/Running</option>
                <option value="On Hold">On Hold</option>
                <option value="Churned">Churned</option>
              </select>
            </div>

            {/* Priority */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Priority</label>
              <select
                name="priority"
                value={formData.priority}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>

            {/* Current Phase */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Current Phase <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                name="current_phase"
                value={formData.current_phase}
                onChange={handleChange}
                required
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Action Owner */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Action Owner</label>
              <input
                type="text"
                name="action_owner"
                value={formData.action_owner}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Due Date */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Due Date</label>
              <input
                type="date"
                name="due_date"
                value={formData.due_date}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Last Contact Date */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Last Contact Date</label>
              <input
                type="date"
                name="last_contact_date"
                value={formData.last_contact_date}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Revenue Status */}
            <div>
              <label className="block text-slate-300 text-sm font-medium mb-2">Revenue Status</label>
              <select
                name="revenue_status"
                value={formData.revenue_status}
                onChange={handleChange}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              >
                <option value="Not Yet Paying">Not Yet Paying</option>
                <option value="Pending First Payment">Pending First Payment</option>
                <option value="Paying - Active">Paying - Active</option>
                <option value="Payment Issue">Payment Issue</option>
                <option value="Churned">Churned</option>
              </select>
            </div>

            {/* Next Action Required */}
            <div className="md:col-span-2">
              <label className="block text-slate-300 text-sm font-medium mb-2">
                Next Action Required <span className="text-red-400">*</span>
              </label>
              <textarea
                name="next_action_required"
                value={formData.next_action_required}
                onChange={handleChange}
                required
                rows={2}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Blockers/Issues */}
            <div className="md:col-span-2">
              <label className="block text-slate-300 text-sm font-medium mb-2">Blockers/Issues</label>
              <textarea
                name="blockers_issues"
                value={formData.blockers_issues}
                onChange={handleChange}
                rows={2}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>

            {/* Notes */}
            <div className="md:col-span-2">
              <label className="block text-slate-300 text-sm font-medium mb-2">Notes</label>
              <textarea
                name="notes"
                value={formData.notes}
                onChange={handleChange}
                rows={3}
                className="w-full px-4 py-2 bg-slate-700/50 text-white rounded-lg border border-slate-600 
                         focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 outline-none transition-all"
              />
            </div>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-4 mt-6 pt-6 border-t border-slate-700">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-6 py-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg 
                       transition-colors disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 
                       text-white rounded-lg hover:from-blue-500 hover:to-indigo-500 transition-all 
                       disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Creating...
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  Create Client
                </>
              )}
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
