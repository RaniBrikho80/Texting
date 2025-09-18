import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, Users, Phone, DollarSign, Search, Filter, 
  MoreVertical, Edit, Trash2, Power, Eye, Settings,
  TrendingUp, AlertCircle, CheckCircle, Clock, ChevronDown, X
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface Organization {
  id: string;
  name: string;
  industry: string;
  status: 'active' | 'suspended' | 'inactive' | 'trial';
  plan: string;
  users: number;
  calls: number;
  revenue: number;
  created_at: string;
  owner_email: string;
  bypass_payment: boolean;
}

const OrganizationsList: React.FC = () => {
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showDropdown, setShowDropdown] = useState<string | null>(null);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  useEffect(() => {
    console.log('[MasterAdmin] OrganizationsList mounted, starting fetch...');
    setLoading(true);
    fetchOrganizations();
  }, []);

  const fetchOrganizations = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      console.log('[MasterAdmin] Fetching organizations with token:', token ? 'present' : 'missing');
      
      const response = await fetch('/api/v1/admin/master-organizations', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      console.log('[MasterAdmin] Organizations fetch response:', response.status);
      
      if (response.ok) {
        const data = await response.json();
        console.log('[MasterAdmin] Organizations data:', data);
        // Extract organizations array from the response
        setOrganizations(data.organizations || []);
      } else {
        const errorText = await response.text();
        console.error('[MasterAdmin] Failed to fetch organizations:', response.status, errorText);
      }
    } catch (error) {
      console.error('[MasterAdmin] Error fetching organizations:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusToggle = async (orgId: string, newStatus: string) => {
    try {
      await fetch(`/api/v1/admin/master-organizations/${orgId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        },
        body: JSON.stringify({ status: newStatus }),
      });
      
      fetchOrganizations();
    } catch (error) {
      console.error('Failed to update organization status:', error);
    }
  };

  const handleDelete = async (orgId: string) => {
    if (confirm('Are you sure you want to delete this organization? This action cannot be undone.')) {
      try {
        const response = await fetch(`/api/v1/admin/master-organizations/${orgId}`, {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
          },
        });
        
        if (response.ok) {
          fetchOrganizations();
        } else {
          console.error('Delete failed:', await response.text());
        }
      } catch (error) {
        console.error('Failed to delete organization:', error);
      }
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-400 bg-green-400/10 border-green-400/50';
      case 'suspended': return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/50';
      case 'inactive': return 'text-red-400 bg-red-400/10 border-red-400/50';
      case 'trial': return 'text-blue-400 bg-blue-400/10 border-blue-400/50';
      default: return 'text-gray-400 bg-gray-400/10 border-gray-400/50';
    }
  };

  const getPlanBadge = (plan: string) => {
    if (!plan) {
      return (
        <span className="px-2 py-1 text-xs font-semibold bg-gradient-to-r from-gray-500 to-gray-600 text-white rounded-full">
          No Plan
        </span>
      );
    }
    
    const colors: { [key: string]: string } = {
      starter: 'from-blue-500 to-cyan-500',
      professional: 'from-purple-500 to-pink-500',
      enterprise: 'from-yellow-500 to-orange-500',
      custom: 'from-green-500 to-emerald-500'
    };

    return (
      <span className={`px-2 py-1 text-xs font-semibold bg-gradient-to-r ${colors[plan] || 'from-gray-500 to-gray-600'} text-white rounded-full`}>
        {plan.charAt(0).toUpperCase() + plan.slice(1)}
      </span>
    );
  };

  const filteredOrganizations = organizations.filter(org => {
    const matchesSearch = org.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          org.owner_email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesFilter = filterStatus === 'all' || org.status === filterStatus;
    return matchesSearch && matchesFilter;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900/10 to-slate-900 p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-4xl font-bold text-white mb-2">Organizations</h1>
        <p className="text-slate-400">Manage all organizations and their settings</p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="p-6 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Organizations</p>
              <p className="text-3xl font-bold text-white mt-1">{organizations.length}</p>
            </div>
            <Building2 className="w-8 h-8 text-purple-400" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="p-6 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Active</p>
              <p className="text-3xl font-bold text-green-400 mt-1">
                {organizations.filter(o => o.status === 'active').length}
              </p>
            </div>
            <CheckCircle className="w-8 h-8 text-green-400" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="p-6 rounded-xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-400 text-sm">Total Revenue</p>
              <p className="text-3xl font-bold text-white mt-1">
                ${organizations.reduce((sum, org) => sum + (org.revenue || 0), 0).toLocaleString()}
              </p>
            </div>
            <DollarSign className="w-8 h-8 text-yellow-400" />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="p-6 rounded-xl bg-gradient-to-br from-purple-800/20 to-purple-900/20 backdrop-blur-xl border border-purple-700/50"
        >
          <button
            onClick={() => navigate('/admin/master-organizations/new')}
            className="w-full h-full flex items-center justify-center gap-3 text-white hover:scale-105 transition-transform"
          >
            <Building2 className="w-6 h-6" />
            <span className="font-semibold">Add Organization</span>
          </button>
        </motion.div>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search organizations..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition-all"
          />
        </div>

        <div className="flex gap-2">
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white focus:outline-none focus:border-purple-500 transition-all"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="inactive">Inactive</option>
            <option value="trial">Trial</option>
          </select>

          <button className="px-4 py-3 rounded-xl bg-slate-800/50 border border-slate-700/50 text-white hover:border-purple-500 transition-all">
            <Filter className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Organizations Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-700/50">
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Organization</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Status</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Plan</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Users</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Calls</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Revenue</th>
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Actions</th>
              </tr>
            </thead>
            <tbody>
              <AnimatePresence>
                {filteredOrganizations.map((org, index) => (
                  <motion.tr
                    key={org.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ delay: index * 0.05 }}
                    className="border-b border-slate-700/30 hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-white font-medium">{org.name}</p>
                        <p className="text-sm text-slate-400">{org.owner_email}</p>
                        {org.bypass_payment && (
                          <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 text-xs bg-amber-500/20 text-amber-400 rounded-full">
                            <AlertCircle className="w-3 h-3" />
                            Payment Bypassed
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(org.status)}`}>
                        {org.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {getPlanBadge(org.plan)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <Users className="w-4 h-4 text-slate-400" />
                        <span className="text-white">{org.users}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1">
                        <Phone className="w-4 h-4 text-slate-400" />
                        <span className="text-white">{(org.calls || 0).toLocaleString()}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-white font-medium">
                        ${(org.revenue || 0).toLocaleString()}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="relative">
                        <button
                          onClick={() => setShowDropdown(showDropdown === org.id ? null : org.id)}
                          className="p-2 rounded-lg hover:bg-slate-700/50 transition-colors"
                        >
                          <MoreVertical className="w-5 h-5 text-slate-400" />
                        </button>

                        {showDropdown === org.id && (
                          <div className="absolute right-0 top-full mt-2 w-48 rounded-xl bg-slate-800 border border-slate-700 shadow-xl z-10">
                            <button
                              onClick={() => {
                                setSelectedOrg(org);
                                setShowDetailsModal(true);
                                setShowDropdown(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-white hover:bg-slate-700 flex items-center gap-2"
                            >
                              <Eye className="w-4 h-4" />
                              View Details
                            </button>
                            <button
                              onClick={() => {
                                alert('Organization editing coming soon in Master Admin Panel');
                                setShowDropdown(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-white hover:bg-slate-700 flex items-center gap-2"
                            >
                              <Edit className="w-4 h-4" />
                              Edit
                            </button>
                            <button
                              onClick={() => handleStatusToggle(org.id, org.status === 'active' ? 'suspended' : 'active')}
                              className="w-full px-4 py-2 text-left text-sm text-white hover:bg-slate-700 flex items-center gap-2"
                            >
                              <Power className="w-4 h-4" />
                              {org.status === 'active' ? 'Suspend' : 'Activate'}
                            </button>
                            <button
                              onClick={() => {
                                alert('Organization settings coming soon in Master Admin Panel');
                                setShowDropdown(null);
                              }}
                              className="w-full px-4 py-2 text-left text-sm text-white hover:bg-slate-700 flex items-center gap-2"
                            >
                              <Settings className="w-4 h-4" />
                              Settings
                            </button>
                            <hr className="my-1 border-slate-700" />
                            <button
                              onClick={() => handleDelete(org.id)}
                              className="w-full px-4 py-2 text-left text-sm text-red-400 hover:bg-red-500/10 flex items-center gap-2"
                            >
                              <Trash2 className="w-4 h-4" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
      </motion.div>
      
      {/* Organization Details Modal */}
      <AnimatePresence>
        {showDetailsModal && selectedOrg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowDetailsModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="sticky top-0 bg-slate-900 border-b border-slate-700 p-6 flex items-center justify-between">
                <h2 className="text-2xl font-bold text-white">Organization Details</h2>
                <button
                  onClick={() => setShowDetailsModal(false)}
                  className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
              
              {/* Modal Body */}
              <div className="p-6 space-y-6">
                {/* Basic Info */}
                <div className="bg-slate-800/50 rounded-xl p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Basic Information</h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="text-sm text-slate-400">Organization Name</p>
                      <p className="text-white font-medium">{selectedOrg.name}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-400">Industry</p>
                      <p className="text-white font-medium">{selectedOrg.industry || 'Not specified'}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-400">Status</p>
                      <span className={`inline-flex px-3 py-1 text-sm font-medium rounded-full border ${getStatusColor(selectedOrg.status)}`}>
                        {selectedOrg.status.charAt(0).toUpperCase() + selectedOrg.status.slice(1)}
                      </span>
                    </div>
                    <div>
                      <p className="text-sm text-slate-400">Plan</p>
                      {getPlanBadge(selectedOrg.plan)}
                    </div>
                  </div>
                </div>
                
                {/* Metrics */}
                <div className="bg-slate-800/50 rounded-xl p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Metrics</h3>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-sm text-slate-400">Total Users</p>
                      <p className="text-2xl font-bold text-white">{selectedOrg.users || 0}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-400">Total Calls</p>
                      <p className="text-2xl font-bold text-white">{(selectedOrg.calls || 0).toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-400">Total Revenue</p>
                      <p className="text-2xl font-bold text-white">${(selectedOrg.revenue || 0).toLocaleString()}</p>
                    </div>
                  </div>
                </div>
                
                {/* Contact Info */}
                <div className="bg-slate-800/50 rounded-xl p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Contact Information</h3>
                  <div className="space-y-3">
                    <div>
                      <p className="text-sm text-slate-400">Owner Email</p>
                      <p className="text-white font-medium">{selectedOrg.owner_email}</p>
                    </div>
                    <div>
                      <p className="text-sm text-slate-400">Created At</p>
                      <p className="text-white font-medium">
                        {new Date(selectedOrg.created_at).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'long',
                          day: 'numeric'
                        })}
                      </p>
                    </div>
                    {selectedOrg.bypass_payment && (
                      <div>
                        <p className="text-sm text-slate-400">Payment Status</p>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-amber-500/20 text-amber-400 rounded-full">
                          <AlertCircle className="w-3 h-3" />
                          Payment Bypassed
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OrganizationsList;