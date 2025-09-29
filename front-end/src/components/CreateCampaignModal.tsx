import React, { useState, useEffect } from 'react';
import { X, Target, Users, Phone, Clock, Settings, Zap, Bot, Sparkles, Building2, Calendar, Upload, AlertCircle, CheckCircle, Info, Briefcase } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { TransferModeSettings } from './TransferModeSettings';

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateCampaignModal({ isOpen, onClose, onSuccess }: CreateCampaignModalProps) {
  const { organization } = useOrganization();
  
  // Campaign Details
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [industry, setIndustry] = useState('');
  const [campaignType, setCampaignType] = useState('outbound');
  
  // Industry-Specific Fields
  const [targetAudience, setTargetAudience] = useState('');
  const [dealsOffers, setDealsOffers] = useState<string[]>(['']);
  const [callScriptRequirements, setCallScriptRequirements] = useState('');
  
  // Scheduling - Remove these as they're not in the current backend API
  // Using dialing_window fields instead based on actual backend implementation
  
  // Call Settings - align with backend CampaignService field names
  const [callHoursStart, setCallHoursStart] = useState('09:00');
  const [callHoursEnd, setCallHoursEnd] = useState('17:00');
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [attemptSpacing, setAttemptSpacing] = useState(60);
  const [autoFlagThreshold, setAutoFlagThreshold] = useState(3);
  const [timezone, setTimezone] = useState('America/New_York');
  const [transferMode, setTransferMode] = useState<'softphone' | 'phone'>('softphone');
  const [transferNumber, setTransferNumber] = useState('');
  
  // Form State
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [industries, setIndustries] = useState<string[]>([]);
  const [industryTemplates, setIndustryTemplates] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('');
  
  // Lead List Upload
  const [leadListFile, setLeadListFile] = useState<File | null>(null);
  const [leadListUploading, setLeadListUploading] = useState(false);

  // Load industries and templates
  useEffect(() => {
    if (isOpen) {
      loadIndustries();
    }
  }, [isOpen]);

  const loadIndustries = async () => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) return;

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/industry-templates/industries`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        }
      });

      if (response.ok) {
        const data = await response.json();
        setIndustries(data.industries || []);
      }
    } catch (error) {
      console.error('Error loading industries:', error);
    }
  };

  const loadIndustryTemplates = async (selectedIndustry: string) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) return;

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/industry-templates/${selectedIndustry}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || ''
        }
      });

      if (response.ok) {
        const data = await response.json();
        setIndustryTemplates(data.templates || []);
      }
    } catch (error) {
      console.error('Error loading industry templates:', error);
    }
  };

  const handleIndustryChange = (selectedIndustry: string) => {
    setIndustry(selectedIndustry);
    setSelectedTemplate(''); // Reset template selection
    loadIndustryTemplates(selectedIndustry);
  };

  const validateScheduling = () => {
    // For now, campaigns are created as draft and scheduling is handled later
    // This validation can be added when scheduling fields are implemented
    return true;
  };

  // Helper function to get minimum datetime for datetime-local input in local time
  const getMinDateTime = () => {
    const now = new Date();
    const minDate = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    // Format as YYYY-MM-DDTHH:mm for datetime-local input
    return minDate.toISOString().slice(0, 16);
  };

  const handleAddDealOffer = () => {
    setDealsOffers([...dealsOffers, '']);
  };

  const handleRemoveDealOffer = (index: number) => {
    if (dealsOffers.length > 1) {
      setDealsOffers(dealsOffers.filter((_, i) => i !== index));
    }
  };

  const handleDealOfferChange = (index: number, value: string) => {
    const updated = [...dealsOffers];
    updated[index] = value;
    setDealsOffers(updated);
  };

  const handleLeadListUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type - CSV only for now
      if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
        setError('Please upload a CSV file only');
        return;
      }
      
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        setError('File size must be less than 5MB');
        return;
      }
      
      setLeadListFile(file);
      setError(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      // Validate transfer settings
      if (transferMode === 'phone' && (!transferNumber || !transferNumber.trim())) {
        throw new Error('Phone number is required when transfer mode is set to phone');
      }

      // Only include fields supported by CampaignService.createCampaign
      const campaignData = {
        name,
        description,
        max_attempts: maxAttempts,
        attempt_spacing_minutes: attemptSpacing,
        dialing_window_start: callHoursStart + ':00', // Backend expects HH:mm:ss format
        dialing_window_end: callHoursEnd + ':00',
        dialing_window_timezone: timezone,
        auto_flag_attempts_threshold: autoFlagThreshold,
        transfer_mode: transferMode,
        transfer_phone_number: transferMode === 'phone' ? transferNumber.replace(/\D/g, '') : null,
        auto_flag_non_responsive: true,
        // Include industry template if selected (may need backend schema updates)
        ...(selectedTemplate && { industry_template_id: selectedTemplate })
      };

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(campaignData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create campaign');
      }

      const result = await response.json();
      
      // Upload lead list if provided
      if (leadListFile && result.campaign?.id) {
        await uploadLeadList(result.campaign.id);
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error creating campaign:', error);
      setError(error instanceof Error ? error.message : 'Failed to create campaign');
    } finally {
      setLoading(false);
    }
  };

  const parseCSVFile = (file: File): Promise<any[]> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const text = e.target?.result as string;
          const lines = text.split('\n');
          const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
          
          const leads = lines.slice(1)
            .filter(line => line.trim())
            .map(line => {
              const values = line.split(',').map(v => v.trim());
              const lead: any = {};
              
              headers.forEach((header, index) => {
                if (values[index]) {
                  // Map common CSV headers to expected lead fields
                  switch (header) {
                    case 'name':
                    case 'full_name':
                    case 'fullname':
                      lead.name = values[index];
                      break;
                    case 'phone':
                    case 'phone_number':
                    case 'telephone':
                      lead.phone_number = values[index].replace(/\D/g, '');
                      break;
                    case 'email':
                    case 'email_address':
                      lead.email = values[index];
                      break;
                    case 'company':
                    case 'company_name':
                      lead.company = values[index];
                      break;
                    default:
                      lead[header] = values[index];
                  }
                }
              });
              
              return lead;
            })
            .filter(lead => lead.phone_number); // Only include leads with phone numbers
          
          resolve(leads);
        } catch (error) {
          reject(new Error('Failed to parse CSV file'));
        }
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    });
  };

  const uploadLeadList = async (campaignId: string) => {
    if (!leadListFile) return;
    
    setLeadListUploading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      
      // Parse the file into leads array
      let leads: any[] = [];
      if (leadListFile.name.toLowerCase().endsWith('.csv')) {
        leads = await parseCSVFile(leadListFile);
      } else {
        throw new Error('Excel files not yet supported. Please use CSV format.');
      }
      
      if (leads.length === 0) {
        throw new Error('No valid leads found in file. Make sure it has phone numbers.');
      }
      
      // Send leads as JSON to backend
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/leads`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ leads })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to upload leads');
      }
      
      console.log(`Successfully uploaded ${leads.length} leads to campaign`);
    } catch (error) {
      console.error('Error uploading lead list:', error);
      setError(`Lead upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLeadListUploading(false);
    }
  };

  const resetForm = () => {
    setName('');
    setDescription('');
    setIndustry('');
    setCampaignType('outbound');
    setTargetAudience('');
    setDealsOffers(['']);
    setCallScriptRequirements('');
    setCallHoursStart('09:00');
    setCallHoursEnd('17:00');
    setMaxAttempts(3);
    setAttemptSpacing(60);
    setTransferMode('softphone');
    setTransferNumber('');
    setCurrentStep(1);
    setError(null);
    setLeadListFile(null);
  };

  const handleClose = () => {
    resetForm();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
        onClick={onClose}
      >
        <motion.div
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          className="bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-700/50
                   w-full max-w-2xl max-h-[85vh] overflow-hidden
                   shadow-[0_32px_80px_rgba(0,0,0,0.4)] flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Fixed Header */}
          <div className="flex items-center justify-between p-6 border-b border-slate-700/50 bg-slate-800/50 flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-indigo-600 
                           rounded-xl flex items-center justify-center shadow-lg">
                <Target className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Create Industry Campaign</h2>
                <p className="text-sm text-slate-400">Step {currentStep} of 3 - Build your campaign with industry-specific templates</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-700/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Progress Indicator */}
          <div className="px-6 py-3 bg-slate-800/30 border-b border-slate-700/50">
            <div className="flex justify-between items-center">
              {[
                { step: 1, label: 'Campaign Details', icon: Building2 },
                { step: 2, label: 'Scheduling & Leads', icon: Calendar },
                { step: 3, label: 'Call Configuration', icon: Phone }
              ].map(({ step, label, icon: Icon }) => (
                <div key={step} className="flex items-center gap-2">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${
                    currentStep >= step 
                      ? 'bg-purple-600 text-white' 
                      : 'bg-slate-600 text-slate-400'
                  }`}>
                    {currentStep > step ? <CheckCircle className="w-4 h-4" /> : step}
                  </div>
                  <span className={`text-sm font-medium ${
                    currentStep >= step ? 'text-white' : 'text-slate-400'
                  }`}>
                    {label}
                  </span>
                  {step < 3 && <div className="w-8 h-px bg-slate-600 ml-2" />}
                </div>
              ))}
            </div>
          </div>

          {/* Scrollable Content */}
          <div className="flex-1 overflow-y-auto min-h-0">
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Step 1: Campaign Details */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Building2 className="w-5 h-5 text-purple-400" />
                    <h3 className="text-lg font-semibold text-white">Campaign Details</h3>
                  </div>

                  {/* Industry Selection */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Industry *
                    </label>
                    <select
                      value={industry}
                      onChange={(e) => handleIndustryChange(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white focus:border-purple-400 focus:outline-none"
                      required
                    >
                      <option value="">Select your industry...</option>
                      {industries.map((ind) => (
                        <option key={ind} value={ind}>
                          {ind.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Campaign Name */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Campaign Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Q1 Lead Generation Campaign"
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none"
                      required
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Description
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the purpose and goals of your campaign..."
                      rows={3}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none resize-none"
                    />
                  </div>

                  {/* Target Audience */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Target Audience *
                    </label>
                    <textarea
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                      placeholder="Describe your ideal customer profile, demographics, and interests..."
                      rows={3}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none resize-none"
                      required
                    />
                  </div>

                  {/* Deals and Offers */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Special Offers or Deals
                    </label>
                    {dealsOffers.map((offer, index) => (
                      <div key={index} className="flex gap-2 mb-2">
                        <input
                          type="text"
                          value={offer}
                          onChange={(e) => handleDealOfferChange(index, e.target.value)}
                          placeholder="e.g., Free consultation, 10% discount, etc."
                          className="flex-1 px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                   text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none"
                        />
                        {dealsOffers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDealOffer(index)}
                            className="px-3 py-2 text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded-xl"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleAddDealOffer}
                      className="text-sm text-purple-400 hover:text-purple-300 flex items-center gap-1"
                    >
                      <Zap className="w-4 h-4" />
                      Add another offer
                    </button>
                  </div>

                  {/* Call Script Requirements */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Call Script Requirements
                    </label>
                    <textarea
                      value={callScriptRequirements}
                      onChange={(e) => setCallScriptRequirements(e.target.value)}
                      placeholder="Specific requirements for the AI agent script, compliance needs, or talking points..."
                      rows={4}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none resize-none"
                    />
                    <p className="text-xs text-slate-400 mt-1">
                      Our AI will use this along with industry templates to create your campaign script
                    </p>
                  </div>

                  {/* Industry Template Selection */}
                  {industryTemplates.length > 0 && (
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Industry Template (Optional)
                      </label>
                      <select
                        value={selectedTemplate}
                        onChange={(e) => setSelectedTemplate(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-purple-400 focus:outline-none"
                      >
                        <option value="">Use general template</option>
                        {industryTemplates.map((template) => (
                          <option key={template.id} value={template.id}>
                            {template.name} - {template.description}
                          </option>
                        ))}
                      </select>
                      
                      {selectedTemplate && (
                        <div className="mt-3 bg-blue-500/10 border border-blue-400/20 rounded-xl p-4">
                          <div className="flex items-start gap-3">
                            <Briefcase className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                            <div>
                              <h4 className="text-sm font-medium text-blue-300 mb-2">Template Features</h4>
                              <p className="text-sm text-blue-200/80">
                                This template includes specialized prompts for {industry} industry, 
                                including lead qualification strategies and objection handling techniques.
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Scheduling & Leads */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Calendar className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-lg font-semibold text-white">Scheduling & Lead Lists</h3>
                  </div>

                  {/* Campaign Info */}
                  <div className="bg-blue-500/10 border border-blue-400/20 rounded-xl p-4">
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-medium text-blue-300 mb-2">Campaign Setup Process</h4>
                        <p className="text-sm text-blue-200/80">
                          Your campaign will be created as a draft and assigned to a prompt engineer for setup. 
                          They will configure the AI agent and schedule according to your requirements. 
                          You'll be notified when it's ready for testing and launch.
                        </p>
                      </div>
                    </div>
                  </div>


                  {/* Lead List Upload */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-slate-300">
                        Lead List (Optional)
                      </label>
                      <span className="text-xs text-slate-400">CSV format only</span>
                    </div>
                    
                    <div className="border-2 border-dashed border-slate-600/50 rounded-xl p-6 text-center">
                      <input
                        type="file"
                        accept=".csv"
                        onChange={handleLeadListUpload}
                        className="hidden"
                        id="leadListUpload"
                      />
                      <label htmlFor="leadListUpload" className="cursor-pointer">
                        <div className="flex flex-col items-center gap-2">
                          <Upload className="w-8 h-8 text-slate-400" />
                          <p className="text-sm text-slate-300">
                            {leadListFile ? leadListFile.name : 'Click to upload your lead list'}
                          </p>
                          <p className="text-xs text-slate-400">
                            CSV format only (max 5MB)<br />
                            Required columns: name, phone_number (or phone)<br />
                            Optional: email, company
                          </p>
                        </div>
                      </label>
                    </div>
                    
                    {leadListFile && (
                      <div className="flex items-center gap-2 p-3 bg-green-500/20 border border-green-400/30 rounded-xl">
                        <CheckCircle className="w-5 h-5 text-green-400" />
                        <span className="text-sm text-green-300">
                          Ready to upload: {leadListFile.name} ({(leadListFile.size / 1024 / 1024).toFixed(1)}MB)
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Step 3: Call Configuration */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Phone className="w-5 h-5 text-emerald-400" />
                    <h3 className="text-lg font-semibold text-white">Call Configuration</h3>
                  </div>

                  {/* Call Hours */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Call Hours Start
                      </label>
                      <input
                        type="time"
                        value={callHoursStart}
                        onChange={(e) => setCallHoursStart(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                    
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Call Hours End
                      </label>
                      <input
                        type="time"
                        value={callHoursEnd}
                        onChange={(e) => setCallHoursEnd(e.target.value)}
                        className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Retry Settings */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Max Attempts per Lead
                      </label>
                      <input
                        type="number"
                        value={maxAttempts}
                        onChange={(e) => setMaxAttempts(parseInt(e.target.value))}
                        min="1"
                        max="10"
                        className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-purple-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Minutes Between Attempts
                      </label>
                      <input
                        type="number"
                        value={attemptSpacing}
                        onChange={(e) => setAttemptSpacing(parseInt(e.target.value))}
                        min="15"
                        max="1440"
                        className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                                 text-white focus:border-purple-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Transfer Configuration */}
                  <TransferModeSettings
                    transferMode={transferMode}
                    transferNumber={transferNumber}
                    onTransferModeChange={setTransferMode}
                    onTransferNumberChange={setTransferNumber}
                  />

                  {/* Timezone Selection */}
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Timezone
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl
                               text-white focus:border-purple-400 focus:outline-none"
                    >
                      <option value="America/New_York">Eastern Time (ET)</option>
                      <option value="America/Chicago">Central Time (CT)</option>
                      <option value="America/Denver">Mountain Time (MT)</option>
                      <option value="America/Los_Angeles">Pacific Time (PT)</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                </div>
              )}

              {/* Error Display */}
              {error && (
                <div className="flex items-center gap-2 p-4 bg-red-500/20 border border-red-400/50
                             text-red-300 rounded-xl">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}
            </form>
          </div>

          {/* Fixed Footer */}
          <div className="flex-shrink-0 p-6 border-t border-slate-700/50 bg-slate-800/50">
            <div className="flex justify-between items-center">
              <button
                type="button"
                onClick={handleClose}
                className="px-6 py-2 text-slate-300 hover:text-white bg-slate-700/50 
                         hover:bg-slate-600/50 border border-slate-600/50 
                         rounded-xl transition-all duration-200"
              >
                Cancel
              </button>
              
              <div className="flex gap-3">
                {currentStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(currentStep - 1)}
                    className="px-6 py-2 text-slate-300 hover:text-white bg-slate-700/50 
                             hover:bg-slate-600/50 border border-slate-600/50 
                             rounded-xl transition-all duration-200"
                  >
                    Previous
                  </button>
                )}
                
                {currentStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(currentStep + 1)}
                    disabled={currentStep === 1 && (!name.trim() || !industry || !targetAudience.trim()) || currentStep === 2 && !leadListFile}
                    className="px-6 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                             text-white rounded-xl hover:from-purple-700 hover:to-indigo-700 
                             transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                             flex items-center gap-2"
                  >
                    Next Step
                    <Zap className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    onClick={handleSubmit}
                    disabled={loading || !name.trim() || !industry || !targetAudience.trim() || 
                             (transferMode === 'phone' && !transferNumber.trim())}
                    className="px-6 py-2 bg-gradient-to-r from-purple-600 to-indigo-600 
                             text-white rounded-xl hover:from-purple-700 hover:to-indigo-700 
                             transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                             flex items-center gap-2"
                  >
                    {loading || leadListUploading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        {leadListUploading ? 'Uploading...' : 'Creating...'}
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4" />
                        Create Campaign
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}