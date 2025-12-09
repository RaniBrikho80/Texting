import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Building2, Users, Phone, DollarSign, Search, Filter, 
  MoreVertical, Edit, Trash2, Power, Eye, Settings,
  AlertCircle, CheckCircle, X, Star, Crown, Download, Loader2
} from 'lucide-react';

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
  billing_model?: string;
  per_minute_rate_cents?: number;
  is_lojiq_internal?: boolean;
}

interface OrganizationsListProps {
  onNavigateToCreateOrg?: () => void;
}

const OrganizationsList: React.FC<OrganizationsListProps> = ({ onNavigateToCreateOrg }) => {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showDropdown, setShowDropdown] = useState<string | null>(null);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showEnterpriseModal, setShowEnterpriseModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isExportingPhones, setIsExportingPhones] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    industry: '',
    organization_type: '',
    status: 'active' as 'active' | 'suspended' | 'inactive' | 'trial',
    bypass_payment: false
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Initialize form data when opening edit modal
  useEffect(() => {
    if (showEditModal && selectedOrg) {
      setFormData({
        name: selectedOrg.name || '',
        industry: selectedOrg.industry || '',
        organization_type: (selectedOrg as any).organization_type || '',
        status: selectedOrg.status || 'active',
        bypass_payment: selectedOrg.bypass_payment || false
      });
      setErrors({});
    }
  }, [showEditModal, selectedOrg]);

  const handleFormChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear field error when user starts typing
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.name.trim()) {
      newErrors.name = 'Organization name is required';
    } else if (formData.name.length < 2 || formData.name.length > 100) {
      newErrors.name = 'Organization name must be between 2 and 100 characters';
    }
    
    if (formData.industry && formData.industry.length > 50) {
      newErrors.industry = 'Industry must be 50 characters or less';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleEditSubmit = async () => {
    if (!validateForm() || !selectedOrg) return;
    
    setIsSubmitting(true);
    
    try {
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(`/api/v1/admin/master-organizations/${selectedOrg.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });
      
      if (response.ok) {
        // Success - refresh the list and close modal
        await fetchOrganizations();
        setShowEditModal(false);
        // Show success message (you could add a toast here)
        console.log('Organization updated successfully');
      } else {
        const errorData = await response.json();
        // Handle field-specific errors or show general error
        if (errorData.errors) {
          setErrors(errorData.errors);
        } else {
          console.error('Failed to update organization:', errorData.message);
        }
      }
    } catch (error) {
      console.error('Error updating organization:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    console.log('[MasterAdmin] OrganizationsList mounted, starting fetch...');
    setLoading(true);
    fetchOrganizations();
  }, []);

  const fetchOrganizations = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      console.log('[MasterAdmin] Fetching organizations with token:', token ? 'present' : 'missing');
      
      const response = await fetch('/api/v1/admin/master-organizations?limit=1000', {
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

  const handleExportPhoneNumbers = async (org: Organization) => {
    setIsExportingPhones(true);
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(`/api/v1/admin/dids/export/${org.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch phone numbers');
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Failed to export phone numbers');
      }

      // Create text content with one phone number per line
      const textContent = data.phoneNumbers.join('\n');
      
      // Create and download the file
      const blob = new Blob([textContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      
      // Sanitize org name for filename
      const sanitizedName = org.name.replace(/[^a-zA-Z0-9]/g, '_');
      link.download = `${sanitizedName}_phone_numbers.txt`;
      
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      console.log(`Exported ${data.count} phone numbers for ${org.name}`);
    } catch (error) {
      console.error('Failed to export phone numbers:', error);
      alert('Failed to export phone numbers. Please try again.');
    } finally {
      setIsExportingPhones(false);
    }
  };

  const handleDelete = async (orgId: string) => {
    if (confirm('Are you sure you want to delete this organization? This action cannot be undone and will remove all Twilio resources, phone numbers, and data.')) {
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

  const handleSetAsLojiqInternal = async (org: Organization) => {
    const confirmMessage = org.is_lojiq_internal
      ? `Remove "${org.name}" as Lojiq Internal organization? This will re-enable billing for this organization.`
      : `Set "${org.name}" as Lojiq Internal organization?\n\nThis will:\n- Bypass all billing charges\n- Mark usage as "waived" for analytics\n- Remove internal status from any other organization`;
    
    if (!confirm(confirmMessage)) return;
    
    try {
      const response = await fetch(`/api/v1/organizations/${org.id}/set-lojiq-internal`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
        },
        body: JSON.stringify({ setInternal: !org.is_lojiq_internal }),
      });
      
      if (response.ok) {
        console.log('[MasterAdmin] Successfully updated Lojiq Internal status');
        fetchOrganizations();
      } else {
        const errorData = await response.json();
        console.error('[MasterAdmin] Failed to update Lojiq Internal status:', errorData);
        alert(`Failed to update: ${errorData.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('[MasterAdmin] Error updating Lojiq Internal status:', error);
      alert('An error occurred while updating organization');
    }
    setShowDropdown(null);
  };

  const handleConvertToEnterprise = async () => {
    if (!selectedOrg) return;
    
    setIsConverting(true);
    
    try {
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(`/api/v1/admin/master-organizations/${selectedOrg.id}/convert-to-enterprise`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (response.ok) {
        const result = await response.json();
        console.log('Successfully converted to enterprise:', result.message);
        // Refresh the list and close modal
        await fetchOrganizations();
        setShowEnterpriseModal(false);
        setSelectedOrg(null);
      } else {
        const errorData = await response.json();
        console.error('Failed to convert to enterprise:', errorData.error);
        alert(`Failed to convert: ${errorData.error}`);
      }
    } catch (error) {
      console.error('Error converting to enterprise:', error);
      alert('An error occurred while converting to enterprise');
    } finally {
      setIsConverting(false);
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

  const getBillingBadge = (org: Organization) => {
    const isEnterprise = org.billing_model === 'enterprise';
    
    if (isEnterprise) {
      return (
        <div className="flex items-center gap-1">
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-yellow-500 to-orange-500 text-white shadow-lg">
            <Star className="w-3 h-3" />
            Enterprise
          </span>
          <span className="text-xs text-slate-400">
            ${(org.per_minute_rate_cents || 22) / 100}/min
          </span>
        </div>
      );
    }
    
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-700/50 text-slate-300 border border-slate-600/50">
        Subscription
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
            onClick={() => onNavigateToCreateOrg?.()}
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
                <th className="px-6 py-4 text-left text-sm font-medium text-slate-400">Billing Model</th>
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
                      {getBillingBadge(org)}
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
                                setSelectedOrg(org);
                                setShowEditModal(true);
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
                              onClick={() => handleSetAsLojiqInternal(org)}
                              className={`w-full px-4 py-2 text-left text-sm flex items-center gap-2 ${
                                org.is_lojiq_internal 
                                  ? 'text-purple-300 hover:bg-purple-500/10' 
                                  : 'text-purple-400 hover:bg-purple-500/10'
                              }`}
                            >
                              <Crown className="w-4 h-4" />
                              {org.is_lojiq_internal ? 'Remove Internal Status' : 'Set as Lojiq Internal'}
                            </button>
                            {org.billing_model !== 'enterprise' && (
                              <>
                                <hr className="my-1 border-slate-700" />
                                <button
                                  onClick={() => {
                                    setSelectedOrg(org);
                                    setShowEnterpriseModal(true);
                                    setShowDropdown(null);
                                  }}
                                  className="w-full px-4 py-2 text-left text-sm text-yellow-400 hover:bg-yellow-500/10 flex items-center gap-2"
                                >
                                  <Star className="w-4 h-4" />
                                  Convert to Enterprise
                                </button>
                              </>
                            )}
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
      
      {/* Edit Organization Modal */}
      <AnimatePresence>
        {showEditModal && selectedOrg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => setShowEditModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-slate-900 rounded-2xl max-w-md w-full border border-slate-700"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between p-6 border-b border-slate-700">
                <h2 className="text-xl font-semibold text-white">Edit Organization</h2>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5 text-slate-400" />
                </button>
              </div>
              
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Organization Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleFormChange('name', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter organization name"
                  />
                  {errors.name && <p className="mt-1 text-sm text-red-400">{errors.name}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Industry
                  </label>
                  <input
                    type="text"
                    value={formData.industry}
                    onChange={(e) => handleFormChange('industry', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="Enter industry (optional)"
                  />
                  {errors.industry && <p className="mt-1 text-sm text-red-400">{errors.industry}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Organization Type
                  </label>
                  <select
                    value={formData.organization_type}
                    onChange={(e) => handleFormChange('organization_type', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="">Select type...</option>
                    <option value="marijuana_dispensary">Marijuana Dispensary</option>
                    <option value="retail">Retail</option>
                    <option value="mortgage_company">Mortgage Company</option>
                    <option value="law_firm">Law Firm</option>
                    <option value="enterprise">Enterprise</option>
                    <option value="hiring">Hiring</option>
                    <option value="standard">Standard</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-2">
                    Status
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleFormChange('status', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                    <option value="inactive">Inactive</option>
                    <option value="trial">Trial</option>
                  </select>
                </div>

                <div className="flex items-center">
                  <input
                    type="checkbox"
                    id="bypass_payment"
                    checked={formData.bypass_payment}
                    onChange={(e) => handleFormChange('bypass_payment', e.target.checked)}
                    className="w-4 h-4 text-blue-600 bg-slate-700 border-slate-600 rounded focus:ring-blue-500 focus:ring-2"
                  />
                  <label htmlFor="bypass_payment" className="ml-2 text-sm text-slate-300">
                    Bypass Payment Requirements
                  </label>
                </div>

                <div className="text-sm text-slate-400 bg-slate-800/50 rounded-md p-3 border border-slate-700">
                  <div><strong>ID:</strong> {selectedOrg.id}</div>
                  <div><strong>Owner:</strong> {selectedOrg.owner_email}</div>
                  <div><strong>Created:</strong> {new Date(selectedOrg.created_at).toLocaleDateString()}</div>
                  <div><strong>Plan:</strong> {selectedOrg.plan || 'Not set'}</div>
                </div>
              </div>

              <div className="flex gap-3 p-6 border-t border-slate-700">
                <button
                  onClick={() => setShowEditModal(false)}
                  className="flex-1 px-4 py-2 bg-slate-600 hover:bg-slate-500 text-white rounded-md transition-colors"
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  onClick={handleEditSubmit}
                  disabled={isSubmitting}
                  className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 text-white rounded-md transition-colors flex items-center justify-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    'Save Changes'
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      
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
                
                {/* Export Actions */}
                <div className="bg-slate-800/50 rounded-xl p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">Export Data</h3>
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() => handleExportPhoneNumbers(selectedOrg)}
                      disabled={isExportingPhones}
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-800 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-medium"
                    >
                      {isExportingPhones ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Exporting...
                        </>
                      ) : (
                        <>
                          <Download className="w-4 h-4" />
                          Export Phone Numbers
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs text-slate-500 mt-2">
                    Downloads a text file with all phone numbers assigned to this organization
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Enterprise Conversion Confirmation Modal */}
      <AnimatePresence>
        {showEnterpriseModal && selectedOrg && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
            onClick={() => !isConverting && setShowEnterpriseModal(false)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-2xl max-w-lg w-full border border-yellow-500/30 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-6 border-b border-slate-700">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-yellow-500 to-orange-500 flex items-center justify-center">
                    <Star className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-white">Convert to Enterprise Billing</h2>
                    <p className="text-sm text-slate-400">Premium billing for {selectedOrg.name}</p>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-4">
                <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700">
                  <h3 className="text-sm font-semibold text-white mb-3">What will change:</h3>
                  <div className="space-y-2">
                    <div className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-slate-300">
                        <strong>Billing Model:</strong> Switch to per-minute billing at <span className="text-yellow-400 font-semibold">$0.22/minute</span>
                      </p>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-slate-300">
                        <strong>Payment:</strong> Enable payment bypass (no subscription charges)
                      </p>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-slate-300">
                        <strong>Credit Limit:</strong> Set $500 credit limit for enterprise billing
                      </p>
                    </div>
                    <div className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 text-green-400 mt-0.5 flex-shrink-0" />
                      <p className="text-sm text-slate-300">
                        <strong>Services:</strong> All services included (AI Receptionist, Outbound Campaigns, Custom Agents)
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-yellow-200">
                      This will clear any existing subscription settings and switch the organization to enterprise-level billing like Zoom Mortgage and Mike Morse Law Firm.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-6 bg-slate-900/50 border-t border-slate-700 flex gap-3">
                <button
                  onClick={() => setShowEnterpriseModal(false)}
                  disabled={isConverting}
                  className="flex-1 px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 text-white rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConvertToEnterprise}
                  disabled={isConverting}
                  className="flex-1 px-4 py-2 bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 disabled:opacity-50 text-white rounded-lg transition-all font-semibold flex items-center justify-center gap-2"
                >
                  {isConverting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Converting...
                    </>
                  ) : (
                    <>
                      <Star className="w-4 h-4" />
                      Convert to Enterprise
                    </>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OrganizationsList;