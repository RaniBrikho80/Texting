import React, { useState, useEffect } from 'react';
import { X, Building2, Loader2, AlertCircle, Bot, CreditCard, CheckCircle2, Calendar, DollarSign, Clock, TrendingUp, RefreshCcw, Crown, Trash2, AlertTriangle } from 'lucide-react';
import { PromptManagement } from './PromptManagement';
import { Organization, CurrentSubscription, UsageData, SubscriptionPlan } from '../types';

interface EditOrganizationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  organization: Organization;
}

const organizationTypes = [
  { value: 'marijuana_dispensary', label: 'Marijuana Dispensary' },
  { value: 'retail', label: 'Retail' },
  { value: 'mortgage_company', label: 'Mortgage Company' },
  { value: 'law_firm', label: 'Law Firm' },
  { value: 'enterprise', label: 'Enterprise' },
  { value: 'hiring', label: 'Hiring' },
  { value: 'standard', label: 'Standard' }
];

const organizationStatuses = [
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'pending_setup', label: 'Pending Setup' }
];

export function EditOrganizationModal({ isOpen, onClose, onSuccess, organization }: EditOrganizationModalProps) {
  const [name, setName] = useState(organization.name);
  const [organizationType, setOrganizationType] = useState(organization.organization_type);
  const [industry, setIndustry] = useState(organization.industry || '');
  const [description, setDescription] = useState(organization.description || '');
  const [status, setStatus] = useState(organization.status);
  const [loading, setLoading] = useState(false);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subscriptionError, setSubscriptionError] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(null);
  const [usageData, setUsageData] = useState<UsageData | null>(null);
  const [availablePlans, setAvailablePlans] = useState<SubscriptionPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<string>('');
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [changeType, setChangeType] = useState<'immediate' | 'next_cycle'>('next_cycle');
  const [adminNotes, setAdminNotes] = useState<string>('');
  const [showSubscriptionSection, setShowSubscriptionSection] = useState<boolean>(true);
  const [isChangingPlan, setIsChangingPlan] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'organization' | 'subscription' | 'prompts'>('organization');
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState<boolean>(false);
  const [deleteMode, setDeleteMode] = useState<'soft' | 'hard' | 'archive'>('soft');
  const [confirmationText, setConfirmationText] = useState<string>('');
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Reset form when organization changes
  useEffect(() => {
    setName(organization.name);
    setOrganizationType(organization.organization_type);
    setIndustry(organization.industry || '');
    setDescription(organization.description || '');
    setStatus(organization.status);
    setError(null);
  }, [organization]);

  // Fetch subscription data when modal opens
  useEffect(() => {
    if (isOpen && organization?.id) {
      fetchSubscriptionData();
      fetchAvailablePlans();
    }
  }, [isOpen, organization?.id]);

  if (!isOpen) return null;

  const fetchSubscriptionData = async () => {
    try {
      setSubscriptionLoading(true);
      setSubscriptionError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      // Fetch subscription data
      const subscriptionResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/admin/organizations/${organization.id}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      // Handle 403 Forbidden (not a master admin)
      if (subscriptionResponse.status === 403) {
        setShowSubscriptionSection(false);
        return;
      }

      if (!subscriptionResponse.ok) {
        throw new Error('Failed to fetch subscription data');
      }

      const subscriptionData = await subscriptionResponse.json();
      
      // Handle different response formats
      const subscription = subscriptionData.subscription || subscriptionData;
      setSubscription(subscription);
      
      // Set initial selected plan if subscription exists
      if (subscription?.subscription_plan?.id) {
        setSelectedPlan(subscription.subscription_plan.id);
        setBillingCycle(subscription.billing_cycle || 'monthly');
      }

      // Fetch usage data
      const usageResponse = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/${organization.id}/usage`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'X-Organization-ID': organization.id
        }
      });

      if (usageResponse.ok) {
        const usageResponseData = await usageResponse.json();
        // Handle different response formats
        const usage = usageResponseData.usage || usageResponseData;
        setUsageData(usage);
      }
    } catch (error) {
      console.error('Error fetching subscription data:', error);
      setSubscriptionError(error instanceof Error ? error.message : 'Failed to load subscription data');
    } finally {
      setSubscriptionLoading(false);
    }
  };

  const fetchAvailablePlans = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch('${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/plans', {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to fetch available plans');
      }

      const data = await response.json();
      
      // Handle different response formats
      const plansData = data.data || data || [];
      setAvailablePlans(plansData);
    } catch (error) {
      console.error('Error fetching available plans:', error);
      // Don't set error state to avoid disrupting the UI
    }
  };

  const handlePlanChange = async () => {
    if (!selectedPlan) {
      setSubscriptionError('Please select a plan');
      return;
    }

    try {
      setIsChangingPlan(true);
      setSubscriptionError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/admin/organizations/${organization.id}/assign-plan`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          plan_id: selectedPlan,
          billing_cycle: billingCycle,
          change_type: changeType,
          reason: adminNotes || 'Admin plan change'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to change subscription plan');
      }

      // Refresh subscription data
      await fetchSubscriptionData();
      setAdminNotes('');
    } catch (error) {
      console.error('Error changing plan:', error);
      setSubscriptionError(error instanceof Error ? error.message : 'Failed to change subscription plan');
    } finally {
      setIsChangingPlan(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!adminNotes) {
      setSubscriptionError('Please provide a reason for cancellation');
      return;
    }

    if (!confirm('Are you sure you want to cancel this subscription? This will take effect at the end of the current billing period.')) {
      return;
    }

    try {
      setIsChangingPlan(true);
      setSubscriptionError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/admin/organizations/${organization.id}/cancel`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          reason: adminNotes,
          cancel_at_period_end: true
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to cancel subscription');
      }

      // Refresh subscription data
      await fetchSubscriptionData();
      setAdminNotes('');
    } catch (error) {
      console.error('Error cancelling subscription:', error);
      setSubscriptionError(error instanceof Error ? error.message : 'Failed to cancel subscription');
    } finally {
      setIsChangingPlan(false);
    }
  };

  const handleReactivateSubscription = async () => {
    if (!adminNotes) {
      setSubscriptionError('Please provide a reason for reactivation');
      return;
    }

    try {
      setIsChangingPlan(true);
      setSubscriptionError(null);
      const token = localStorage.getItem('jwt_token');

      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/admin/organizations/${organization.id}/reactivate`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify({
          reason: adminNotes
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to reactivate subscription');
      }

      // Refresh subscription data
      await fetchSubscriptionData();
      setAdminNotes('');
    } catch (error) {
      console.error('Error reactivating subscription:', error);
      setSubscriptionError(error instanceof Error ? error.message : 'Failed to reactivate subscription');
    } finally {
      setIsChangingPlan(false);
    }
  };

  const handleDeleteOrganization = async () => {
    if (confirmationText !== organization.name) {
      setDeleteError('Please type the organization name correctly to confirm deletion');
      return;
    }

    try {
      setIsDeleting(true);
      setDeleteError(null);
      
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${organization.id}?mode=${deleteMode}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete organization');
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error deleting organization:', error);
      setDeleteError(error instanceof Error ? error.message : 'Failed to delete organization');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount);
  };

  const calculateAnnualSavings = (monthlyPrice: number, annualPrice: number) => {
    const annualMonthly = monthlyPrice * 12;
    const savings = annualMonthly - annualPrice;
    const percentage = Math.round((savings / annualMonthly) * 100);
    return { savings, percentage };
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'active': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'cancelled': return 'bg-red-100 text-red-800 border-red-200';
      case 'past_due': return 'bg-amber-100 text-amber-800 border-amber-200';
      case 'trialing': return 'bg-blue-100 text-blue-800 border-blue-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // Only include fields that have changed
      const updates: Partial<Organization> = {};
      if (name !== organization.name) updates.name = name;
      if (organizationType !== organization.organization_type) updates.organization_type = organizationType;
      if (industry !== organization.industry) updates.industry = industry || null;
      if (description !== organization.description) updates.description = description || null;
      if (status !== organization.status) updates.status = status;

      // If no changes were made, close the modal
      if (Object.keys(updates).length === 0) {
        onClose();
        return;
      }

      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('Authentication required');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/organizations/${organization.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(updates)
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        if (response.status === 409 || errorData.error?.includes('already exists')) {
          throw new Error('An organization with this name already exists');
        }
        throw new Error(errorData.error || 'Failed to update organization');
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error updating organization:', error);
      setError(
        error instanceof Error 
          ? error.message 
          : 'Failed to update organization'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50">
      <div className="fixed inset-4 flex items-center justify-center">
        <div className="bg-white rounded-xl shadow-xl w-full h-[calc(100vh-32px)] max-h-[900px] flex flex-col
                     animate-in fade-in-0 zoom-in-95 duration-300">
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Edit Organization</h2>
                  <p className="text-sm text-gray-500">Update organization details</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-gray-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="border-b border-gray-200">
            <div className="flex">
              <button
                onClick={() => setActiveTab('organization')}
                className={`px-6 py-3 text-sm font-medium ${
                  activeTab === 'organization'
                    ? 'border-b-2 border-blue-500 text-blue-600'
                    : 'text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4" />
                  Organization Details
                </div>
              </button>
              {showSubscriptionSection && (
                <button
                  onClick={() => setActiveTab('subscription')}
                  className={`px-6 py-3 text-sm font-medium ${
                    activeTab === 'subscription'
                      ? 'border-b-2 border-blue-500 text-blue-600'
                      : 'text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4" />
                    Subscription
                  </div>
                </button>
              )}
              <button
                onClick={() => setActiveTab('prompts')}
                className={`px-6 py-3 text-sm font-medium ${
                  activeTab === 'prompts'
                    ? 'border-b-2 border-blue-500 text-blue-600'
                    : 'text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4" />
                  AI Prompts
                </div>
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* Organization Details Tab */}
            {activeTab === 'organization' && (
              <form onSubmit={handleSubmit} className="p-6 space-y-6">
                <div className="space-y-4">
                  <div>
                    <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-1">
                      Organization Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      id="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    />
                  </div>

                  <div>
                    <label htmlFor="type" className="block text-sm font-medium text-gray-700 mb-1">
                      Organization Type <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="type"
                      value={organizationType}
                      onChange={(e) => setOrganizationType(e.target.value as Organization['organization_type'])}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    >
                      {organizationTypes.map(type => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-1">
                      Status <span className="text-red-500">*</span>
                    </label>
                    <select
                      id="status"
                      value={status}
                      onChange={(e) => setStatus(e.target.value as Organization['status'])}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                      required
                    >
                      {organizationStatuses.map(status => (
                        <option key={status.value} value={status.value}>
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="industry" className="block text-sm font-medium text-gray-700 mb-1">
                      Industry
                    </label>
                    <input
                      type="text"
                      id="industry"
                      value={industry}
                      onChange={(e) => setIndustry(e.target.value)}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="description" className="block text-sm font-medium text-gray-700 mb-1">
                      Description
                    </label>
                    <textarea
                      id="description"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={3}
                      className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                               focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                </div>
                
                {/* Form Footer */}
                <div className="pt-6 mt-6 border-t border-gray-200">
                  <div className="flex items-center justify-between">
                    {error && (
                      <div className="flex items-center gap-2 text-sm text-red-600">
                        <AlertCircle className="w-4 h-4 flex-shrink-0" />
                        <p>{error}</p>
                      </div>
                    )}
                    <div className="flex gap-3 ml-auto">
                      <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={loading}
                        className="px-6 py-2 text-white bg-blue-600 hover:bg-blue-700 
                                 rounded-lg transition-colors flex items-center gap-2
                                 disabled:opacity-50"
                      >
                        {loading ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          'Save Changes'
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {/* Delete Confirmation Modal */}
            {showDeleteConfirmation && (
              <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-60 flex items-center justify-center">
                <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 m-4">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                      <AlertTriangle className="w-6 h-6 text-red-600" />
                    </div>
                    <div>
                      <h3 className="text-xl font-semibold text-gray-900">Delete Organization</h3>
                      <p className="text-sm text-gray-500">This action cannot be undone</p>
                    </div>
                  </div>
                  
                  <div className="mb-6">
                    <p className="text-gray-700 mb-4">
                      This will permanently delete <strong>{organization.name}</strong> and all associated data including phone numbers, campaigns, and call history.
                    </p>
                    
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Deletion Mode
                      </label>
                      <select
                        value={deleteMode}
                        onChange={(e) => setDeleteMode(e.target.value as 'soft' | 'hard' | 'archive')}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-red-500 focus:border-red-500"
                      >
                        <option value="soft">Soft Delete (Recoverable)</option>
                        <option value="hard">Hard Delete (Permanent)</option>
                        <option value="archive">Archive & Delete (Export data first)</option>
                      </select>
                      <p className="mt-1 text-xs text-gray-500">
                        {deleteMode === 'soft' 
                          ? 'Organization will be marked as deleted but can be recovered later by an administrator.' 
                          : deleteMode === 'hard'
                          ? 'All data will be permanently deleted and cannot be recovered.' 
                          : 'Data will be exported before deletion. You will receive a download link.'}
                      </p>
                    </div>
                    
                    <div className="mb-4">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Type organization name to confirm
                      </label>
                      <input
                        type="text"
                        value={confirmationText}
                        onChange={(e) => setConfirmationText(e.target.value)}
                        placeholder={organization.name}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-red-500 focus:border-red-500"
                      />
                    </div>
                    
                    {deleteError && (
                      <div className="p-3 bg-red-50 text-red-700 rounded-md text-sm mb-4">
                        {deleteError}
                      </div>
                    )}
                  </div>
                  
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirmation(false)}
                      className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteOrganization}
                      disabled={isDeleting || confirmationText !== organization.name}
                      className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 
                               transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                               flex items-center gap-2"
                    >
                      {isDeleting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Deleting...
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-4 h-4" />
                          Delete Organization
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Subscription Management Tab */}
            {activeTab === 'subscription' && showSubscriptionSection && (
              <div className="p-6 space-y-6">
                {subscriptionLoading ? (
                  <div className="flex items-center justify-center h-40">
                    <div className="text-center">
                      <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-2" />
                      <p className="text-gray-500">Loading subscription data...</p>
                    </div>
                  </div>
                ) : subscriptionError ? (
                  <div className="flex items-center gap-2 p-4 bg-red-50 text-red-700 rounded-lg">
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p className="text-sm">{subscriptionError}</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Current Subscription Status */}
                    <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="text-base font-medium text-gray-900">Current Subscription</h4>
                        {subscription && (
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(subscription.status)}`}>
                            {subscription.status}
                          </span>
                        )}
                      </div>

                      {subscription && (subscription.subscription_plan || subscription.plan) ? (
                        <div className="space-y-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center">
                              <Crown className="w-5 h-5 text-indigo-600" />
                            </div>
                            <div>
                              <p className="text-lg font-semibold text-gray-900">
                                {subscription.subscription_plan?.name || subscription.plan?.name || 'Standard Plan'}
                              </p>
                              <p className="text-sm text-gray-500">
                                {subscription.billing_cycle === 'monthly' ? 'Monthly' : 'Annual'} Plan
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4 mt-4">
                            <div className="space-y-1">
                              <p className="text-xs text-gray-500">Billing Period</p>
                              <p className="text-sm font-medium text-gray-900">
                                {subscription.current_period_start ? new Date(subscription.current_period_start).toLocaleDateString() : 'N/A'} - {subscription.current_period_end ? new Date(subscription.current_period_end).toLocaleDateString() : 'N/A'}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-xs text-gray-500">Next Billing</p>
                              <p className="text-sm font-medium text-gray-900">
                                {subscription.next_billing_date ? new Date(subscription.next_billing_date).toLocaleDateString() : 'N/A'} ({formatCurrency(subscription.next_billing_amount || 0)})
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-xs text-gray-500">Auto Renew</p>
                              <p className="text-sm font-medium text-gray-900">
                                {subscription.cancel_at_period_end ? 'No' : 'Yes'}
                              </p>
                            </div>
                            <div className="space-y-1">
                              <p className="text-xs text-gray-500">Price</p>
                              <p className="text-sm font-medium text-gray-900">
                                {formatCurrency(
                                  subscription.billing_cycle === 'monthly' 
                                    ? (subscription.subscription_plan?.monthly_price || subscription.plan?.monthly_price || 0) 
                                    : (subscription.subscription_plan?.annual_price || subscription.plan?.annual_price || 0)
                                )}
                                /{subscription.billing_cycle}
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center gap-3 py-4">
                          <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                            <CreditCard className="w-5 h-5 text-gray-400" />
                          </div>
                          <p className="text-gray-500">No active subscription</p>
                        </div>
                      )}
                    </div>

                    {/* Usage Summary */}
                    {usageData && usageData.current_period && (
                      <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                        <h4 className="text-base font-medium text-gray-900 mb-4">Current Period Usage</h4>
                        
                        <div className="space-y-4">
                          {/* Leads Usage */}
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-sm text-gray-700">Campaign Leads</p>
                              <p className="text-sm font-medium text-gray-900">
                                {(usageData.current_period?.leads_used || 0).toLocaleString()} / {(usageData.current_period?.leads_allocated || 0).toLocaleString()}
                              </p>
                            </div>
                            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-indigo-600"
                                style={{ 
                                  width: `${Math.min(
                                    usageData.current_period?.leads_allocated ? 
                                    (usageData.current_period?.leads_used || 0) / usageData.current_period.leads_allocated * 100 : 0, 
                                    100
                                  )}%` 
                                }}
                              ></div>
                            </div>
                          </div>

                          {/* Inbound Minutes Usage */}
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <p className="text-sm text-gray-700">Inbound Minutes</p>
                              <p className="text-sm font-medium text-gray-900">
                                {(usageData.current_period?.inbound_minutes_used || 0).toLocaleString()} / {(usageData.current_period?.inbound_minutes_allocated || 0).toLocaleString()}
                              </p>
                            </div>
                            <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                              <div 
                                className="h-full bg-indigo-600"
                                style={{ 
                                  width: `${Math.min(
                                    usageData.current_period?.inbound_minutes_allocated ? 
                                    (usageData.current_period?.inbound_minutes_used || 0) / usageData.current_period.inbound_minutes_allocated * 100 : 0, 
                                    100
                                  )}%` 
                                }}
                              ></div>
                            </div>
                          </div>

                          {/* Additional Costs */}
                          <div className="pt-4 mt-2 border-t border-gray-100">
                            <p className="text-sm font-medium text-gray-700 mb-2">Additional Costs</p>
                            <div className="space-y-2">
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-500">Additional Campaigns</span>
                                <span className="font-medium text-gray-900">{formatCurrency(usageData.current_period?.additional_campaigns_cost || 0)}</span>
                              </div>
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-500">Reblast Campaigns</span>
                                <span className="font-medium text-gray-900">{formatCurrency(usageData.current_period?.reblast_campaigns_cost || 0)}</span>
                              </div>
                              <div className="flex justify-between text-sm">
                                <span className="text-gray-500">Overage Charges</span>
                                <span className="font-medium text-gray-900">{formatCurrency(usageData.overage_cost || 0)}</span>
                              </div>
                              <div className="pt-3 mt-3 border-t border-gray-100">
                                <div className="flex justify-between text-sm font-semibold">
                                  <span className="text-gray-800">Total Additional Costs</span>
                                  <span className="text-gray-900">
                                    {formatCurrency(
                                      (usageData.current_period?.additional_campaigns_cost || 0) +
                                      (usageData.current_period?.reblast_campaigns_cost || 0) +
                                      (usageData.overage_cost || 0)
                                    )}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Plan Management */}
                    <div className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                      <h4 className="text-base font-medium text-gray-900 mb-4">
                        {subscription && (subscription.subscription_plan || subscription.plan) ? 'Change Plan' : 'Assign Plan'}
                      </h4>

                      <div className="space-y-4">
                        {/* Plan Selection */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Subscription Plan
                          </label>
                          <select
                            value={selectedPlan}
                            onChange={(e) => setSelectedPlan(e.target.value)}
                            className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                                     focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          >
                            <option value="">Select a plan...</option>
                            {availablePlans.map((plan) => (
                              <option key={plan.id} value={plan.id}>
                                {plan.name || plan.display_name} - {formatCurrency(billingCycle === 'monthly' ? plan.monthly_price : plan.annual_price)}/{billingCycle}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Billing Cycle */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Billing Cycle
                          </label>
                          <div className="flex gap-4">
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name="billingCycle"
                                value="monthly"
                                checked={billingCycle === 'monthly'}
                                onChange={() => setBillingCycle('monthly')}
                                className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="text-sm text-gray-700">Monthly</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name="billingCycle"
                                value="annual"
                                checked={billingCycle === 'annual'}
                                onChange={() => setBillingCycle('annual')}
                                className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                              />
                              <span className="text-sm text-gray-700">Annual (Save 15%)</span>
                            </label>
                          </div>
                        </div>

                        {/* Change Timing */}
                        {subscription && (subscription.subscription_plan || subscription.plan) && (
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">
                              When to Apply Changes
                            </label>
                            <div className="flex gap-4">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="radio"
                                  name="changeType"
                                  value="immediate"
                                  checked={changeType === 'immediate'}
                                  onChange={() => setChangeType('immediate')}
                                  className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="text-sm text-gray-700">Immediately (Prorated)</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                  type="radio"
                                  name="changeType"
                                  value="next_cycle"
                                  checked={changeType === 'next_cycle'}
                                  onChange={() => setChangeType('next_cycle')}
                                  className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                />
                                <span className="text-sm text-gray-700">Next Billing Cycle</span>
                              </label>
                            </div>
                          </div>
                        )}

                        {/* Admin Notes */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">
                            Admin Notes
                          </label>
                          <textarea
                            value={adminNotes}
                            onChange={(e) => setAdminNotes(e.target.value)}
                            rows={3}
                            placeholder="Reason for plan change or cancellation..."
                            className="block w-full px-4 py-2 rounded-lg border border-gray-200 
                                     focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                          />
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap gap-3 pt-4">
                          {subscription && (subscription.subscription_plan || subscription.plan) ? (
                            <>
                              <button
                                type="button"
                                onClick={handlePlanChange}
                                disabled={isChangingPlan || !selectedPlan}
                                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 
                                         transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                                         flex items-center gap-2"
                              >
                                {isChangingPlan ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Processing...
                                  </>
                                ) : (
                                  <>
                                    <Crown className="w-4 h-4" />
                                    Change Plan
                                  </>
                                )}
                              </button>
                              
                              {subscription.status === 'active' && !subscription.cancel_at_period_end && (
                                <button
                                  type="button"
                                  onClick={handleCancelSubscription}
                                  disabled={isChangingPlan || !adminNotes}
                                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 
                                           transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                                           flex items-center gap-2"
                                >
                                  {isChangingPlan ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <X className="w-4 h-4" />
                                  )}
                                  Cancel Subscription
                                </button>
                              )}
                              
                              {subscription.cancel_at_period_end && (
                                <button
                                  type="button"
                                  onClick={handleReactivateSubscription}
                                  disabled={isChangingPlan || !adminNotes}
                                  className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 
                                           transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                                           flex items-center gap-2"
                                >
                                  {isChangingPlan ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                  ) : (
                                    <CheckCircle2 className="w-4 h-4" />
                                  )}
                                  Reactivate Subscription
                                </button>
                              )}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={handlePlanChange}
                              disabled={isChangingPlan || !selectedPlan}
                              className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 
                                       transition-colors disabled:opacity-50 disabled:cursor-not-allowed
                                       flex items-center gap-2"
                            >
                              {isChangingPlan ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Processing...
                                </>
                              ) : (
                                <>
                                  <Crown className="w-4 h-4" />
                                  Assign Plan
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* AI Prompts Tab */}
            {activeTab === 'prompts' && (
              <div className="p-6">
                <PromptManagement organizationId={organization.id} />
              </div>
            )}
          </div>

          <div className="p-6 border-t border-gray-200 bg-gray-50">
            <div className="flex justify-between">
              <button
                onClick={() => setShowDeleteConfirmation(true)}
                className="px-4 py-2 text-red-600 border border-red-200 bg-white hover:bg-red-50 hover:border-red-300 hover:text-red-700
                         rounded-lg transition-colors flex items-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                Delete Organization
              </button>
              
              <div className="flex gap-3">
              <button
                onClick={onClose}
                className="px-4 py-2 text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
              >
                Close
              </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}