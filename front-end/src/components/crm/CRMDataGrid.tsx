import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit2,
  Trash2,
  MoreVertical,
  ChevronDown
} from 'lucide-react';
import { CRMClient, CRMFilters, STATUS_COLORS, ClientStatus, ClientPriority, RevenueStatus } from '../../types/crm';
import { crmApi } from '../../services/crmApi';
import { EditClientCell } from './EditClientCell';

interface CRMDataGridProps {
  clients: CRMClient[];
  filters: CRMFilters;
  onFilterChange: (filters: CRMFilters) => void;
  onClientUpdated: () => void;
  onClientDeleted: () => void;
}

export function CRMDataGrid({
  clients,
  filters,
  onFilterChange,
  onClientUpdated,
  onClientDeleted
}: CRMDataGridProps) {
  const [editingCell, setEditingCell] = useState<{ clientId: string; field: string } | null>(null);
  const [dropdownMenuOpen, setDropdownMenuOpen] = useState<string | null>(null);
  const [filterDropdown, setFilterDropdown] = useState<string | null>(null);

  const handleSort = (field: string) => {
    const newOrder =
      filters.sort_by === field && filters.sort_order === 'asc' ? 'desc' : 'asc';
    onFilterChange({ ...filters, sort_by: field, sort_order: newOrder });
  };

  const getSortIcon = (field: string) => {
    if (filters.sort_by !== field) return <ArrowUpDown className="w-4 h-4" />;
    return filters.sort_order === 'asc' ? (
      <ArrowUp className="w-4 h-4" />
    ) : (
      <ArrowDown className="w-4 h-4" />
    );
  };

  const handleCellUpdate = async (clientId: string, field: string, value: any) => {
    try {
      await crmApi.updateClient(clientId, { [field]: value });
      setEditingCell(null);
      onClientUpdated();
    } catch (error) {
      console.error('Error updating client:', error);
      alert('Failed to update client. Please try again.');
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    if (!confirm('Are you sure you want to delete this client?')) return;

    try {
      await crmApi.deleteClient(clientId);
      onClientDeleted();
    } catch (error) {
      console.error('Error deleting client:', error);
      alert('Failed to delete client. Please try again.');
    }
  };

  const formatCurrency = (value: number | null | undefined) => {
    if (!value) return '-';
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatDate = (dateString: string | null | undefined) => {
    if (!dateString) return '-';
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  };

  // Extract unique filter values
  const uniqueStatuses = [...new Set(clients.map(c => c.status))].filter(Boolean);
  const uniquePriorities = [...new Set(clients.map(c => c.priority))].filter(Boolean);
  const uniqueActionOwners = [...new Set(clients.map(c => c.action_owner))].filter(Boolean);
  const uniqueRevenueStatuses = [...new Set(clients.map(c => c.revenue_status))].filter(Boolean);

  const FilterDropdown = ({ field, options, currentValue }: { field: keyof CRMFilters; options: string[]; currentValue?: string }) => (
    <div className="absolute top-full left-0 mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-50 min-w-[200px]">
      <button
        onClick={() => {
          onFilterChange({ ...filters, [field]: undefined });
          setFilterDropdown(null);
        }}
        className="w-full px-4 py-2 text-left text-slate-300 hover:bg-slate-700 rounded-t-lg"
      >
        All
      </button>
      {options.map(option => (
        <button
          key={option}
          onClick={() => {
            onFilterChange({ ...filters, [field]: option });
            setFilterDropdown(null);
          }}
          className={`w-full px-4 py-2 text-left hover:bg-slate-700 ${
            currentValue === option ? 'bg-slate-700 text-white' : 'text-slate-300'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="bg-slate-800/50 backdrop-blur-xl rounded-xl border border-slate-700/50 
               overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
    >
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-slate-700/50 border-b border-slate-600/50">
            <tr>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('client_id')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Client ID {getSortIcon('client_id')}
                </button>
              </th>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('client_name')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Client Name {getSortIcon('client_name')}
                </button>
              </th>
              <th className="px-4 py-3 text-left">
                <div className="text-slate-300 font-semibold">Contact Person</div>
              </th>
              <th className="px-4 py-3 text-left">
                <div className="text-slate-300 font-semibold">Email</div>
              </th>
              <th className="px-4 py-3 text-left">
                <div className="text-slate-300 font-semibold">Phone</div>
              </th>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('contract_value')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Contract Value {getSortIcon('contract_value')}
                </button>
              </th>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('mrr')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  MRR {getSortIcon('mrr')}
                </button>
              </th>
              <th className="px-4 py-3 text-left relative">
                <button
                  onClick={() => setFilterDropdown(filterDropdown === 'status' ? null : 'status')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Status <ChevronDown className="w-4 h-4" />
                </button>
                {filterDropdown === 'status' && (
                  <FilterDropdown field="status" options={uniqueStatuses} currentValue={filters.status} />
                )}
              </th>
              <th className="px-4 py-3 text-left">
                <div className="text-slate-300 font-semibold">Current Phase</div>
              </th>
              <th className="px-4 py-3 text-left">
                <div className="text-slate-300 font-semibold">Next Action</div>
              </th>
              <th className="px-4 py-3 text-left relative">
                <button
                  onClick={() => setFilterDropdown(filterDropdown === 'action_owner' ? null : 'action_owner')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Owner <ChevronDown className="w-4 h-4" />
                </button>
                {filterDropdown === 'action_owner' && (
                  <FilterDropdown field="action_owner" options={uniqueActionOwners} currentValue={filters.action_owner} />
                )}
              </th>
              <th className="px-4 py-3 text-left relative">
                <button
                  onClick={() => setFilterDropdown(filterDropdown === 'priority' ? null : 'priority')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Priority <ChevronDown className="w-4 h-4" />
                </button>
                {filterDropdown === 'priority' && (
                  <FilterDropdown field="priority" options={uniquePriorities} currentValue={filters.priority} />
                )}
              </th>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('due_date')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Due Date {getSortIcon('due_date')}
                </button>
              </th>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('last_contact_date')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Last Contact {getSortIcon('last_contact_date')}
                </button>
              </th>
              <th className="px-4 py-3 text-left">
                <button
                  onClick={() => handleSort('days_since_contact')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Days Since {getSortIcon('days_since_contact')}
                </button>
              </th>
              <th className="px-4 py-3 text-left relative">
                <button
                  onClick={() => setFilterDropdown(filterDropdown === 'revenue_status' ? null : 'revenue_status')}
                  className="flex items-center gap-2 text-slate-300 hover:text-white font-semibold"
                >
                  Revenue Status <ChevronDown className="w-4 h-4" />
                </button>
                {filterDropdown === 'revenue_status' && (
                  <FilterDropdown field="revenue_status" options={uniqueRevenueStatuses} currentValue={filters.revenue_status} />
                )}
              </th>
              <th className="px-4 py-3 text-left">
                <div className="text-slate-300 font-semibold">Actions</div>
              </th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client, index) => {
              const statusColors = STATUS_COLORS[client.status as ClientStatus] || STATUS_COLORS.Lead;
              
              return (
                <motion.tr
                  key={client.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: index * 0.02 }}
                  className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors"
                >
                  <td className="px-4 py-3 text-slate-300 font-mono text-sm">{client.client_id}</td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.client_name}
                      onSave={(value) => handleCellUpdate(client.id, 'client_name', value)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'client_name'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'client_name' })}
                      onCancel={() => setEditingCell(null)}
                      type="text"
                      className="font-semibold text-white"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.contact_person || '-'}
                      onSave={(value) => handleCellUpdate(client.id, 'contact_person', value || null)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'contact_person'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'contact_person' })}
                      onCancel={() => setEditingCell(null)}
                      type="text"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.email || '-'}
                      onSave={(value) => handleCellUpdate(client.id, 'email', value || null)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'email'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'email' })}
                      onCancel={() => setEditingCell(null)}
                      type="email"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.phone || '-'}
                      onSave={(value) => handleCellUpdate(client.id, 'phone', value || null)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'phone'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'phone' })}
                      onCancel={() => setEditingCell(null)}
                      type="tel"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={formatCurrency(client.contract_value)}
                      onSave={(value) => handleCellUpdate(client.id, 'contract_value', parseFloat(value) || null)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'contract_value'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'contract_value' })}
                      onCancel={() => setEditingCell(null)}
                      type="number"
                      className="text-emerald-400"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={formatCurrency(client.mrr)}
                      onSave={(value) => handleCellUpdate(client.id, 'mrr', parseFloat(value) || null)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'mrr'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'mrr' })}
                      onCancel={() => setEditingCell(null)}
                      type="number"
                      className="text-emerald-400"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-3 py-1 rounded-lg text-sm font-medium ${statusColors.bg} ${statusColors.text} border ${statusColors.border}`}>
                      {client.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.current_phase}
                      onSave={(value) => handleCellUpdate(client.id, 'current_phase', value)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'current_phase'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'current_phase' })}
                      onCancel={() => setEditingCell(null)}
                      type="text"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.next_action_required}
                      onSave={(value) => handleCellUpdate(client.id, 'next_action_required', value)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'next_action_required'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'next_action_required' })}
                      onCancel={() => setEditingCell(null)}
                      type="text"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <EditClientCell
                      value={client.action_owner || '-'}
                      onSave={(value) => handleCellUpdate(client.id, 'action_owner', value || null)}
                      isEditing={editingCell?.clientId === client.id && editingCell?.field === 'action_owner'}
                      onEdit={() => setEditingCell({ clientId: client.id, field: 'action_owner' })}
                      onCancel={() => setEditingCell(null)}
                      type="text"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-3 py-1 rounded-lg text-sm font-medium ${
                      client.priority === 'High' ? 'bg-red-500/20 text-red-300 border border-red-400/50' :
                      client.priority === 'Medium' ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50' :
                      'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50'
                    }`}>
                      {client.priority || '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{formatDate(client.due_date)}</td>
                  <td className="px-4 py-3 text-slate-300">{formatDate(client.last_contact_date)}</td>
                  <td className="px-4 py-3">
                    <span className={`px-3 py-1 rounded-lg text-sm font-medium ${
                      (client.days_since_contact || 0) > 30 ? 'bg-red-500/20 text-red-300' :
                      (client.days_since_contact || 0) > 14 ? 'bg-amber-500/20 text-amber-300' :
                      'bg-slate-500/20 text-slate-300'
                    }`}>
                      {client.days_since_contact !== null && client.days_since_contact !== undefined ? client.days_since_contact : '-'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-300">{client.revenue_status || '-'}</td>
                  <td className="px-4 py-3">
                    <div className="relative">
                      <button
                        onClick={() => setDropdownMenuOpen(dropdownMenuOpen === client.id ? null : client.id)}
                        className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-colors"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {dropdownMenuOpen === client.id && (
                        <div className="absolute right-0 top-full mt-1 bg-slate-800 border border-slate-700 rounded-lg shadow-xl z-50 min-w-[150px]">
                          <button
                            onClick={() => {
                              handleDeleteClient(client.id);
                              setDropdownMenuOpen(null);
                            }}
                            className="w-full flex items-center gap-2 px-4 py-2 text-left text-red-300 hover:bg-slate-700 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </motion.tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {clients.length === 0 && (
        <div className="text-center py-20 text-slate-400">
          <p className="text-lg">No clients found</p>
          <p className="text-sm mt-2">Try adjusting your filters or add a new client</p>
        </div>
      )}
    </motion.div>
  );
}
