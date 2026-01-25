import React, { useState, useEffect, Fragment } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { X, Building2, User, Mail, Phone, DollarSign, FileText, Users, Flag } from 'lucide-react';
import { Lead, LeadStage } from '../../types/portal';

interface CreateLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateLead: (leadData: any) => Promise<void>;
  initialStage?: LeadStage;
}

const priorityOptions = [
  { value: 'low', label: 'Low', color: 'text-green-600' },
  { value: 'medium', label: 'Medium', color: 'text-yellow-600' },
  { value: 'high', label: 'High', color: 'text-orange-600' },
  { value: 'urgent', label: 'Urgent', color: 'text-red-600' }
];

const sourceOptions = [
  'Website',
  'Cold Call',
  'Referral',
  'LinkedIn',
  'Trade Show',
  'Partner',
  'Google Ads',
  'Email Campaign',
  'Other'
];

const mockUsers = [
  { id: '1', name: 'Sarah Johnson' },
  { id: '2', name: 'Mike Davis' },
  { id: '3', name: 'Alex Smith' }
];

export function CreateLeadModal({ isOpen, onClose, onCreateLead, initialStage = 'lead' }: CreateLeadModalProps) {
  const [organizationName, setOrganizationName] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [value, setValue] = useState('');
  const [source, setSource] = useState('Website');
  const [assignedTo, setAssignedTo] = useState('1'); // Default to first user
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [loading, setLoading] = useState(false);

  // Reset form when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setOrganizationName('');
      setContactName('');
      setEmail('');
      setPhone('');
      setPriority('medium');
      setValue('');
      setSource('Website');
      setAssignedTo('1');
      setNotes('');
      setErrors({});
    }
  }, [isOpen]);

  const validateForm = () => {
    const newErrors: { [key: string]: string } = {};

    if (!organizationName.trim()) {
      newErrors.organizationName = 'Organization name is required';
    }

    if (!contactName.trim()) {
      newErrors.contactName = 'Contact name is required';
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      newErrors.email = 'Please enter a valid email address';
    }

    if (phone && !/^\+?[\d\s\-\(\)]{10,}$/.test(phone)) {
      newErrors.phone = 'Please enter a valid phone number';
    }

    if (value && (isNaN(Number(value)) || Number(value) < 0)) {
      newErrors.value = 'Please enter a valid deal value';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      const leadData = {
        organizationId: `org-${Date.now()}`, // Generate temporary ID
        organizationName: organizationName.trim(),
        contactName: contactName.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        stage: initialStage,
        priority,
        value: value ? Number(value) : 0,
        source,
        notes: notes.trim() || undefined,
        assignedTo: assignedTo
      };

      await onCreateLead(leadData);
      onClose();
    } catch (error) {
      console.error('Error creating lead:', error);
      setErrors({ submit: 'Failed to create lead. Please try again.' });
    } finally {
      setLoading(false);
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
    }
    return `(${phoneNumber.slice(0, 3)}) ${phoneNumber.slice(3, 6)}-${phoneNumber.slice(6, 10)}`;
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const formatted = formatPhoneNumber(e.target.value);
    setPhone(formatted);
  };

  return (
    <Transition appear show={isOpen} as={Fragment}>
      <Dialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="w-full max-w-2xl transform overflow-hidden rounded-xl bg-white dark:bg-slate-800 shadow-xl transition-all">
                <div className="bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-900/30 dark:to-indigo-900/30 px-6 py-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-purple-100 dark:bg-purple-500/20 rounded-xl flex items-center justify-center">
                        <Building2 className="w-5 h-5 text-purple-600 dark:text-purple-400" />
                      </div>
                      <div>
                        <Dialog.Title className="text-lg font-semibold text-theme-primary">
                          Create New Lead
                        </Dialog.Title>
                        <p className="text-sm text-theme-secondary">
                          Add a new lead to the {initialStage} stage
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={onClose}
                      className="p-2 text-theme-tertiary hover:text-theme-primary rounded-lg hover:bg-white/50 dark:hover:bg-slate-700/50"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-6">
                  {/* Required Fields */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="organizationName" className="block text-sm font-medium text-theme-secondary mb-1">
                        Organization Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                        <input
                          type="text"
                          id="organizationName"
                          value={organizationName}
                          onChange={(e) => setOrganizationName(e.target.value)}
                          className={`w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary ${
                            errors.organizationName ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : 'border-theme'
                          }`}
                          placeholder="Enter organization name"
                          required
                        />
                      </div>
                      {errors.organizationName && (
                        <p className="mt-1 text-sm text-red-600">{errors.organizationName}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="contactName" className="block text-sm font-medium text-theme-secondary mb-1">
                        Contact Name <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                        <input
                          type="text"
                          id="contactName"
                          value={contactName}
                          onChange={(e) => setContactName(e.target.value)}
                          className={`w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary ${
                            errors.contactName ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : 'border-theme'
                          }`}
                          placeholder="Enter contact name"
                          required
                        />
                      </div>
                      {errors.contactName && (
                        <p className="mt-1 text-sm text-red-600">{errors.contactName}</p>
                      )}
                    </div>
                  </div>

                  {/* Contact Information */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium text-theme-secondary mb-1">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                        <input
                          type="email"
                          id="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className={`w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary ${
                            errors.email ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : 'border-theme'
                          }`}
                          placeholder="contact@company.com"
                        />
                      </div>
                      {errors.email && (
                        <p className="mt-1 text-sm text-red-600">{errors.email}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="phone" className="block text-sm font-medium text-theme-secondary mb-1">
                        Phone Number
                      </label>
                      <div className="relative">
                        <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                        <input
                          type="tel"
                          id="phone"
                          value={phone}
                          onChange={handlePhoneChange}
                          className={`w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary ${
                            errors.phone ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : 'border-theme'
                          }`}
                          placeholder="(555) 123-4567"
                        />
                      </div>
                      {errors.phone && (
                        <p className="mt-1 text-sm text-red-600">{errors.phone}</p>
                      )}
                    </div>
                  </div>

                  {/* Deal Information */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="priority" className="block text-sm font-medium text-theme-secondary mb-1">
                        Priority
                      </label>
                      <div className="relative">
                        <Flag className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                        <select
                          id="priority"
                          value={priority}
                          onChange={(e) => setPriority(e.target.value as any)}
                          className="w-full pl-10 pr-4 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary"
                        >
                          {priorityOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="value" className="block text-sm font-medium text-theme-secondary mb-1">
                        Deal Value ($)
                      </label>
                      <div className="relative">
                        <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                        <input
                          type="number"
                          id="value"
                          value={value}
                          onChange={(e) => setValue(e.target.value)}
                          className={`w-full pl-10 pr-4 py-2 border rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary ${
                            errors.value ? 'border-red-300 bg-red-50 dark:bg-red-900/20' : 'border-theme'
                          }`}
                          placeholder="15000"
                          min="0"
                          step="100"
                        />
                      </div>
                      {errors.value && (
                        <p className="mt-1 text-sm text-red-600">{errors.value}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="source" className="block text-sm font-medium text-theme-secondary mb-1">
                        Lead Source
                      </label>
                      <select
                        id="source"
                        value={source}
                        onChange={(e) => setSource(e.target.value)}
                        className="w-full px-4 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary"
                      >
                        {sourceOptions.map((option) => (
                          <option key={option} value={option}>
                            {option}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Assignment */}
                  <div>
                    <label htmlFor="assignedTo" className="block text-sm font-medium text-theme-secondary mb-1">
                      Assigned To
                    </label>
                    <div className="relative">
                      <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
                      <select
                        id="assignedTo"
                        value={assignedTo}
                        onChange={(e) => setAssignedTo(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent bg-white dark:bg-slate-700/50 text-theme-primary"
                      >
                        {mockUsers.map((user) => (
                          <option key={user.id} value={user.id}>
                            {user.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Notes */}
                  <div>
                    <label htmlFor="notes" className="block text-sm font-medium text-theme-secondary mb-1">
                      Notes
                    </label>
                    <div className="relative">
                      <FileText className="absolute left-3 top-3 w-5 h-5 text-theme-tertiary" />
                      <textarea
                        id="notes"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={3}
                        className="w-full pl-10 pr-4 py-2 border border-theme rounded-lg focus:ring-2 focus:ring-purple-400 focus:border-transparent resize-none bg-white dark:bg-slate-700/50 text-theme-primary"
                        placeholder="Add any additional notes about this lead..."
                      />
                    </div>
                  </div>

                  {/* Stage Indicator */}
                  <div className="bg-purple-50 dark:bg-purple-500/20 rounded-lg p-4 border border-purple-200 dark:border-purple-400/50">
                    <div className="flex items-center gap-2">
                      <div className="w-3 h-3 rounded-full bg-purple-500"></div>
                      <span className="text-sm font-medium text-purple-700 dark:text-purple-300">
                        This lead will be created in the <strong className="capitalize">{initialStage}</strong> stage
                      </span>
                    </div>
                  </div>

                  {/* Error Message */}
                  {errors.submit && (
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-400/50 rounded-lg p-4">
                      <p className="text-sm text-red-600 dark:text-red-400">{errors.submit}</p>
                    </div>
                  )}

                  {/* Form Actions */}
                  <div className="flex justify-end gap-3 pt-4">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 text-theme-secondary bg-gray-100 dark:bg-slate-700/50 hover:bg-gray-200 dark:hover:bg-slate-600/50 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={loading}
                      className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-md shadow-purple-500/20"
                    >
                      {loading ? 'Creating...' : 'Create Lead'}
                    </button>
                  </div>
                </form>
              </Dialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </Dialog>
    </Transition>
  );
}