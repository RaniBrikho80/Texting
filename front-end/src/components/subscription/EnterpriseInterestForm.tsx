import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Building2, User, Mail, Phone, Users, PhoneCall, FileText, Send, Loader2 } from 'lucide-react';
import { EnterpriseInterest, ServiceType } from '../../types/subscription';

interface EnterpriseInterestFormProps {
  service: ServiceType;
  onBack: () => void;
  onSubmitSuccess: () => void;
  userEmail?: string;
  userName?: string;
}

const companySizeOptions = [
  { value: '1-10', label: '1-10 employees' },
  { value: '11-50', label: '11-50 employees' },
  { value: '51-200', label: '51-200 employees' },
  { value: '201-500', label: '201-500 employees' },
  { value: '501-1000', label: '501-1000 employees' },
  { value: '1000+', label: '1000+ employees' }
];

const callVolumeOptions = [
  { value: '1000-5000', label: '1,000-5,000 calls/month' },
  { value: '5000-10000', label: '5,000-10,000 calls/month' },
  { value: '10000-25000', label: '10,000-25,000 calls/month' },
  { value: '25000-50000', label: '25,000-50,000 calls/month' },
  { value: '50000+', label: '50,000+ calls/month' }
];

const useCaseOptions = [
  { value: 'inbound_reception', label: 'AI Receptionist / Inbound Calls' },
  { value: 'outbound_sales', label: 'Outbound Sales Campaigns' },
  { value: 'customer_service', label: 'Customer Service Automation' },
  { value: 'appointment_scheduling', label: 'Appointment Scheduling' },
  { value: 'lead_qualification', label: 'Lead Qualification' },
  { value: 'multi_purpose', label: 'Multiple Use Cases' },
  { value: 'other', label: 'Other (please describe)' }
];

export function EnterpriseInterestForm({
  service,
  onBack,
  onSubmitSuccess,
  userEmail = '',
  userName = ''
}: EnterpriseInterestFormProps) {
  const [formData, setFormData] = useState<Partial<EnterpriseInterest>>({
    organizationName: '',
    contactName: userName,
    email: userEmail,
    phone: '',
    companySize: '',
    expectedCallVolume: '',
    useCase: '',
    additionalNotes: ''
  });
  
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};
    
    if (!formData.organizationName?.trim()) {
      newErrors.organizationName = 'Organization name is required';
    }
    if (!formData.contactName?.trim()) {
      newErrors.contactName = 'Contact name is required';
    }
    if (!formData.email?.trim()) {
      newErrors.email = 'Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Please enter a valid email address';
    }
    if (!formData.companySize) {
      newErrors.companySize = 'Please select your company size';
    }
    if (!formData.expectedCallVolume) {
      newErrors.expectedCallVolume = 'Please select expected call volume';
    }
    if (!formData.useCase) {
      newErrors.useCase = 'Please select a primary use case';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsSubmitting(true);
    
    try {
      const token = localStorage.getItem('auth_token');
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/subscriptions/enterprise-interest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(formData)
      });
      
      const result = await response.json();
      
      if (!response.ok) {
        throw new Error(result.error || result.message || 'Failed to submit');
      }
      
      onSubmitSuccess();
    } catch (error: any) {
      console.error('Failed to submit enterprise interest:', error);
      setErrors({
        submit: error.message || 'Failed to submit. Please try again.'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (field: keyof EnterpriseInterest, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const Icon = service.icon;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -20 }}
      className="space-y-8"
    >
      <div className="text-center space-y-4">
        <motion.div
          className={`w-20 h-20 mx-auto rounded-3xl bg-gradient-to-br ${service.color.gradient} 
                   flex items-center justify-center shadow-2xl`}
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
        >
          <Icon className="w-10 h-10 text-white" />
        </motion.div>
        
        <h1 className="text-3xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
          Enterprise Solutions
        </h1>
        <p className="text-lg text-white/80 max-w-2xl mx-auto">
          Tell us about your organization and we'll create a custom solution tailored to your needs.
          Our team will contact you within 24-48 hours.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="max-w-2xl mx-auto space-y-6">
        <div className="bg-white/10 backdrop-blur-xl rounded-2xl border border-white/20 p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-white/90">
                <Building2 className="w-4 h-4" />
                Organization Name *
              </label>
              <input
                type="text"
                value={formData.organizationName}
                onChange={(e) => handleInputChange('organizationName', e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-white/10 border ${errors.organizationName ? 'border-red-400' : 'border-white/20'} 
                         text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-amber-500/50`}
                placeholder="Your company name"
              />
              {errors.organizationName && (
                <p className="text-red-400 text-sm">{errors.organizationName}</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-white/90">
                <User className="w-4 h-4" />
                Contact Name *
              </label>
              <input
                type="text"
                value={formData.contactName}
                onChange={(e) => handleInputChange('contactName', e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-white/10 border ${errors.contactName ? 'border-red-400' : 'border-white/20'} 
                         text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-amber-500/50`}
                placeholder="Your full name"
              />
              {errors.contactName && (
                <p className="text-red-400 text-sm">{errors.contactName}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-white/90">
                <Mail className="w-4 h-4" />
                Email Address *
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-white/10 border ${errors.email ? 'border-red-400' : 'border-white/20'} 
                         text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-amber-500/50`}
                placeholder="you@company.com"
              />
              {errors.email && (
                <p className="text-red-400 text-sm">{errors.email}</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-white/90">
                <Phone className="w-4 h-4" />
                Phone Number
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 
                         text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                placeholder="+1 (555) 000-0000"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-white/90">
                <Users className="w-4 h-4" />
                Company Size *
              </label>
              <select
                value={formData.companySize}
                onChange={(e) => handleInputChange('companySize', e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-white/10 border ${errors.companySize ? 'border-red-400' : 'border-white/20'} 
                         text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50`}
              >
                <option value="" className="bg-gray-800">Select company size</option>
                {companySizeOptions.map(opt => (
                  <option key={opt.value} value={opt.value} className="bg-gray-800">{opt.label}</option>
                ))}
              </select>
              {errors.companySize && (
                <p className="text-red-400 text-sm">{errors.companySize}</p>
              )}
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-sm font-medium text-white/90">
                <PhoneCall className="w-4 h-4" />
                Expected Call Volume *
              </label>
              <select
                value={formData.expectedCallVolume}
                onChange={(e) => handleInputChange('expectedCallVolume', e.target.value)}
                className={`w-full px-4 py-3 rounded-xl bg-white/10 border ${errors.expectedCallVolume ? 'border-red-400' : 'border-white/20'} 
                         text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50`}
              >
                <option value="" className="bg-gray-800">Select expected volume</option>
                {callVolumeOptions.map(opt => (
                  <option key={opt.value} value={opt.value} className="bg-gray-800">{opt.label}</option>
                ))}
              </select>
              {errors.expectedCallVolume && (
                <p className="text-red-400 text-sm">{errors.expectedCallVolume}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-white/90">
              <FileText className="w-4 h-4" />
              Primary Use Case *
            </label>
            <select
              value={formData.useCase}
              onChange={(e) => handleInputChange('useCase', e.target.value)}
              className={`w-full px-4 py-3 rounded-xl bg-white/10 border ${errors.useCase ? 'border-red-400' : 'border-white/20'} 
                       text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50`}
            >
              <option value="" className="bg-gray-800">Select primary use case</option>
              {useCaseOptions.map(opt => (
                <option key={opt.value} value={opt.value} className="bg-gray-800">{opt.label}</option>
              ))}
            </select>
            {errors.useCase && (
              <p className="text-red-400 text-sm">{errors.useCase}</p>
            )}
          </div>

          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-medium text-white/90">
              <FileText className="w-4 h-4" />
              Additional Notes
            </label>
            <textarea
              value={formData.additionalNotes}
              onChange={(e) => handleInputChange('additionalNotes', e.target.value)}
              rows={4}
              className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/20 
                       text-white placeholder-white/50 focus:outline-none focus:ring-2 focus:ring-amber-500/50 resize-none"
              placeholder="Tell us more about your specific needs, integrations, or any questions you have..."
            />
          </div>

          {errors.submit && (
            <div className="p-4 rounded-xl bg-red-500/20 border border-red-400/50">
              <p className="text-red-300 text-sm">{errors.submit}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 
                     border border-white/20 text-white font-medium transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>

          <button
            type="submit"
            disabled={isSubmitting}
            className={`flex items-center gap-2 px-8 py-3 rounded-xl font-semibold text-white
                     bg-gradient-to-r ${service.color.gradient} hover:shadow-lg hover:shadow-amber-500/25
                     transition-all disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                Submit Interest
              </>
            )}
          </button>
        </div>
      </form>
    </motion.div>
  );
}
