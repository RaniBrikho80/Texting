import React, { useState } from 'react';
import { X, Target, Phone, Zap, Sparkles, Building2, Calendar, Upload, AlertCircle, CheckCircle, Info } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { TransferModeSettings } from './TransferModeSettings';
import { VoiceSelect } from './VoiceSelect';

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
  const [autoFlagThreshold] = useState(3);
  const [timezone, setTimezone] = useState('America/New_York');
  const [transferMode, setTransferMode] = useState<'softphone' | 'phone'>('softphone');
  const [transferNumber, setTransferNumber] = useState('');
  const [voiceConfig, setVoiceConfig] = useState<{ voice_id: string; voice_name: string } | null>(null);
  
  // Scheduled Launch Features
  const [scheduledLaunchDate, setScheduledLaunchDate] = useState('');
  const [scheduledLaunchTime, setScheduledLaunchTime] = useState('');
  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  
  // Form State
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Lead List Upload with AI Parsing
  const [leadListFile, setLeadListFile] = useState<File | null>(null);
  const [leadListUploading, setLeadListUploading] = useState(false);
  const [parsedLeads, setParsedLeads] = useState<any[]>([]);
  const [parseResults, setParseResults] = useState<any>(null);
  const [isParsingAI, setIsParsingAI] = useState(false);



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

  const handleLeadListUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type - now supports multiple formats
      const supportedExtensions = ['.csv', '.xlsx', '.xls', '.tsv', '.txt'];
      const fileExtension = file.name.toLowerCase().split('.').pop();
      if (!supportedExtensions.includes(`.${fileExtension}`)) {
        setError('Please upload CSV, Excel, TSV, or text files only');
        return;
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError('File size must be less than 10MB');
        return;
      }
      
      setLeadListFile(file);
      setError(null);
      
      // Automatically parse with AI when file is selected
      await parseLeadListWithAI(file);
    }
  };

  const parseLeadListWithAI = async (file: File) => {
    setIsParsingAI(true);
    setError(null);
    
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      const formData = new FormData();
      formData.append('leadList', file);

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/parse-lead-list`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
        },
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to parse lead list');
      }

      const result = await response.json();
      
      if (result.success && result.leads) {
        setParsedLeads(result.leads);
        setParseResults(result.metadata);
        setError(null);
        
        // Show warnings if any
        if (result.metadata?.warnings?.length > 0) {
          console.warn('[CreateCampaignModal] AI parsing warnings:', result.metadata.warnings);
        }
      } else {
        throw new Error(result.error || 'Invalid response from AI parsing service');
      }
      
    } catch (error) {
      console.error('Error parsing lead list with AI:', error);
      setError(`AI Parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      setParsedLeads([]);
      setParseResults(null);
    } finally {
      setIsParsingAI(false);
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

      // Validate scheduled launch date (must be at least 36 hours in advance)
      let scheduledLaunchDateTime = null;
      if (scheduledLaunchDate && scheduledLaunchTime) {
        scheduledLaunchDateTime = new Date(`${scheduledLaunchDate}T${scheduledLaunchTime}`);
        const now = new Date();
        const hoursUntilLaunch = (scheduledLaunchDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);
        
        if (hoursUntilLaunch < 36) {
          throw new Error('Scheduled launch date must be at least 36 hours in advance');
        }
      }

      // Only include fields supported by CampaignService.createCampaign
      const campaignData: any = {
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
        voice_config: voiceConfig,
      };

      // Add scheduled launch fields if provided
      if (scheduledLaunchDateTime) {
        campaignData.scheduled_launch_date = scheduledLaunchDateTime.toISOString();
        campaignData.auto_start_enabled = autoStartEnabled;
      }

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
      
      // Upload lead list if provided and parsed
      if (parsedLeads.length > 0 && result.campaign?.id) {
        await uploadParsedLeads(result.campaign.id);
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

  // Remove old CSV parsing - now handled by AI service

  const uploadParsedLeads = async (campaignId: string) => {
    if (parsedLeads.length === 0) return;
    
    setLeadListUploading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      
      // Transform AI-parsed leads to backend format
      const formattedLeads = parsedLeads.map(lead => ({
        name: `${lead.firstName} ${lead.lastName}`.trim() || '',
        phone_number: lead.phoneNumber || '',
        email: lead.emailAddress || '',
        company: lead.companyName || '',
        address: lead.address || '',
        notes: lead.notes || ''
      })).filter(lead => lead.phone_number); // Only include leads with phone numbers
      
      if (formattedLeads.length === 0) {
        throw new Error('No valid leads found with phone numbers.');
      }
      
      // Send formatted leads as JSON to backend
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/leads`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ leads: formattedLeads })
      });
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to upload leads');
      }
      
      console.log(`Successfully uploaded ${formattedLeads.length} AI-parsed leads to campaign`);
    } catch (error) {
      console.error('Error uploading AI-parsed leads:', error);
      setError(`Lead upload failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    } finally {
      setLeadListUploading(false);
    }
  };

  const resetForm = () => {
    setName('');
    setDescription('');
    setTargetAudience('');
    setDealsOffers(['']);
    setCallScriptRequirements('');
    setCallHoursStart('09:00');
    setCallHoursEnd('17:00');
    setMaxAttempts(3);
    setAttemptSpacing(60);
    setTransferMode('softphone');
    setTransferNumber('');
    setVoiceConfig(null);
    setScheduledLaunchDate('');
    setScheduledLaunchTime('');
    setAutoStartEnabled(false);
    setCurrentStep(1);
    setError(null);
    setLeadListFile(null);
    setParsedLeads([]);
    setParseResults(null);
    setIsParsingAI(false);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm pointer-events-auto z-[100] lg:ml-80"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed left-4 right-4 top-8 bottom-8 bg-[#1E2A3A] rounded-2xl border border-[#2A3F5F] z-[110] overflow-hidden flex flex-col pointer-events-auto lg:ml-80"
            onClick={(e) => e.stopPropagation()}
          >
          {/* Fixed Header */}
          <div className="flex items-center justify-between p-6 border-b border-[#2A3F5F]/70 bg-[#1A2332] flex-shrink-0">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gradient-to-br from-[#5B7A9F] to-[#4A6B8A] 
                           rounded-xl flex items-center justify-center shadow-lg">
                <Target className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-gray-100">Create Campaign</h2>
                <p className="text-sm text-gray-400">Step {currentStep} of 3 - Build your outbound campaign</p>
              </div>
            </div>
            <button
              onClick={resetForm}
              className="p-2 text-gray-400 hover:text-gray-200 rounded-lg hover:bg-[#2A3F5F]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Enhanced Progress Indicator */}
          <div className="px-6 py-4 bg-[#1A2332] border-b border-[#2A3F5F]/70">
            <div className="flex items-center justify-between">
              {[
                { step: 1, label: 'Campaign Details', icon: Building2 },
                { step: 2, label: 'Scheduling & Leads', icon: Calendar },
                { step: 3, label: 'Call Configuration', icon: Phone }
              ].map(({ step, label }, index) => (
                <React.Fragment key={step}>
                  <div className="flex items-center gap-2">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium transition-all duration-300 ${
                      currentStep > step 
                        ? 'bg-[#5B7A9F] text-white ring-2 ring-[#5B7A9F]/50' 
                        : currentStep === step
                        ? 'bg-[#5B7A9F] text-white ring-4 ring-[#5B7A9F]/30 shadow-lg shadow-[#5B7A9F]/30'
                        : 'bg-[#2A3F5F] text-gray-500'
                    }`}>
                      {currentStep > step ? <CheckCircle className="w-5 h-5" /> : step}
                    </div>
                    <span className={`text-sm font-medium transition-colors duration-300 ${
                      currentStep >= step ? 'text-gray-100' : 'text-gray-500'
                    }`}>
                      {label}
                    </span>
                  </div>
                  {index < 2 && (
                    <div className="flex-1 h-0.5 mx-4 relative">
                      <div className="absolute inset-0 bg-[#2A3F5F]" />
                      <div 
                        className={`absolute inset-0 bg-gradient-to-r from-[#5B7A9F] to-[#6A8AAF] transition-all duration-500 ${
                          currentStep > step + 1 ? 'w-full' : currentStep === step + 1 ? 'w-1/2' : 'w-0'
                        }`}
                      />
                    </div>
                  )}
                </React.Fragment>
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
                    <Building2 className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Campaign Details</h3>
                  </div>


                  {/* Campaign Name */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Campaign Name *
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Spring Outreach Campaign"
                      className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                               text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                      required
                    />
                  </div>

                  {/* Description */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Description
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe the purpose and goals of your campaign..."
                      rows={3}
                      className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                               text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none resize-none transition-colors"
                    />
                  </div>

                  {/* Target Audience */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Target Audience *
                    </label>
                    <textarea
                      value={targetAudience}
                      onChange={(e) => setTargetAudience(e.target.value)}
                      placeholder="Describe your ideal customer profile, demographics, and interests..."
                      rows={3}
                      className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                               text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none resize-none transition-colors"
                      required
                    />
                  </div>

                  {/* Deals and Offers */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Special Offers or Deals
                    </label>
                    {dealsOffers.map((offer, index) => (
                      <div key={index} className="flex gap-2 mb-2">
                        <input
                          type="text"
                          value={offer}
                          onChange={(e) => handleDealOfferChange(index, e.target.value)}
                          placeholder="e.g., Free consultation, 10% discount, etc."
                          className="flex-1 px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                   text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        />
                        {dealsOffers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveDealOffer(index)}
                            className="px-3 py-2 text-red-400 hover:text-red-300 hover:bg-red-400/10 rounded-xl transition-colors"
                          >
                            <X className="w-5 h-5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={handleAddDealOffer}
                      className="text-sm text-[#6A8AAF] hover:text-[#7A9ABF] flex items-center gap-1 transition-colors"
                    >
                      <Zap className="w-4 h-4" />
                      Add another offer
                    </button>
                    
                    {/* Industry-based offer suggestions */}
                    {(() => {
                      const industryOffers: Record<string, { icon: string; colorClass: string; name: string; offer: string }> = {
                        legal: { icon: '💼', colorClass: 'text-green-400', name: 'Legal', offer: 'Free consultation, No fees unless we win' },
                        real_estate: { icon: '🏠', colorClass: 'text-blue-400', name: 'Real Estate', offer: 'Free home valuation, No commission on first month' },
                        mortgage: { icon: '🏦', colorClass: 'text-purple-400', name: 'Mortgage', offer: 'No origination fees, Rate lock guarantee' },
                        cannabis: { icon: '🌿', colorClass: 'text-orange-400', name: 'Cannabis', offer: 'First-time discount, Free delivery over $50' }
                      };
                      
                      const currentIndustry = organization?.industry || 'mortgage';
                      const currentOffer = industryOffers[currentIndustry];
                      
                      if (!currentOffer) return null;
                      
                      const handleClickSuggestion = () => {
                        const emptyIndex = dealsOffers.findIndex(offer => !offer.trim());
                        if (emptyIndex !== -1) {
                          handleDealOfferChange(emptyIndex, currentOffer.offer);
                        } else {
                          setDealsOffers([...dealsOffers, currentOffer.offer]);
                        }
                      };
                      
                      return (
                        <div className="mt-3 space-y-2">
                          <p className="text-xs font-medium text-gray-400">Popular offers:</p>
                          <button
                            type="button"
                            onClick={handleClickSuggestion}
                            className="w-full bg-[#1A2332] hover:bg-[#253342] border border-[#3D5573] hover:border-[#5B7A9F] rounded-lg px-3 py-2 text-left transition-all duration-200 group flex items-center justify-between"
                          >
                            <div>
                              <span className="text-xs text-[#6A8AAF] font-medium">{currentOffer.icon} {currentOffer.name}:</span>
                              <span className="text-xs text-gray-400 group-hover:text-gray-300 ml-1">{currentOffer.offer}</span>
                            </div>
                            <Sparkles className="w-4 h-4 text-[#6A8AAF] group-hover:text-[#7A9ABF] flex-shrink-0 ml-2" />
                          </button>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Call Script Requirements */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Call Script Requirements
                    </label>
                    <textarea
                      value={callScriptRequirements}
                      onChange={(e) => setCallScriptRequirements(e.target.value)}
                      placeholder="Specific requirements for the AI agent script, compliance needs, or talking points..."
                      rows={4}
                      className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                               text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none resize-none transition-colors"
                    />
                    
                    {/* Industry-based suggestions */}
                    {(() => {
                      const industrySuggestions: Record<string, { icon: string; colorClass: string; name: string; text: string }> = {
                        legal: { icon: '💼', colorClass: 'text-green-400', name: 'Legal Services', text: 'Mention consultation confidentiality, case evaluation process, no upfront fees' },
                        real_estate: { icon: '🏠', colorClass: 'text-blue-400', name: 'Real Estate', text: 'Emphasize market knowledge, recent sales, competitive pricing analysis' },
                        mortgage: { icon: '🏦', colorClass: 'text-purple-400', name: 'Mortgage', text: 'Highlight rates, pre-approval speed, refinancing options, credit requirements' },
                        cannabis: { icon: '🌿', colorClass: 'text-orange-400', name: 'Cannabis', text: 'Focus on compliance, quality, delivery options, medical vs recreational' }
                      };
                      
                      const currentIndustry = organization?.industry || 'mortgage';
                      const currentSuggestion = industrySuggestions[currentIndustry];
                      
                      if (!currentSuggestion) return null;
                      
                      const handleClickSuggestion = () => {
                        const newText = callScriptRequirements 
                          ? `${callScriptRequirements}\n\n${currentSuggestion.text}` 
                          : currentSuggestion.text;
                        setCallScriptRequirements(newText);
                      };
                      
                      return (
                        <div className="mt-3 space-y-2">
                          <p className="text-xs font-medium text-gray-400">Industry-specific guidance:</p>
                          <button
                            type="button"
                            onClick={handleClickSuggestion}
                            className="w-full bg-[#1A2332] hover:bg-[#253342] border border-[#3D5573] hover:border-[#5B7A9F] rounded-lg p-3 text-left transition-all duration-200 group flex items-start justify-between"
                          >
                            <div className="flex-1">
                              <h4 className="text-xs font-medium text-[#6A8AAF] mb-1">{currentSuggestion.icon} {currentSuggestion.name}</h4>
                              <p className="text-xs text-gray-400 group-hover:text-gray-300">"{currentSuggestion.text}"</p>
                            </div>
                            <Sparkles className="w-4 h-4 text-[#6A8AAF] group-hover:text-[#7A9ABF] flex-shrink-0 ml-2 mt-0.5" />
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Step 2: Scheduling & Leads */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Calendar className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Scheduling & Lead Lists</h3>
                  </div>

                  {/* Campaign Info */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-4">
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 text-[#6A8AAF] flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-medium text-gray-200 mb-2">Campaign Setup Process</h4>
                        <p className="text-sm text-gray-400">
                          Your campaign will be created as a draft and assigned to a prompt engineer for setup. 
                          They will configure the AI agent and schedule according to your requirements. 
                          You'll be notified when it's ready for testing and launch.
                        </p>
                      </div>
                    </div>
                  </div>


                  {/* Lead List Upload with AI Parsing */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="block text-sm font-medium text-gray-300">
                        Lead List *
                      </label>
                      <span className="text-xs text-[#6A8AAF] flex items-center gap-1">
                        <Sparkles className="w-3 h-3" />
                        AI-Powered Smart Parsing
                      </span>
                    </div>
                    
                    <div className="border-2 border-dashed border-[#3D5573] rounded-xl p-6 text-center bg-[#1A2332]/30">
                      <input
                        type="file"
                        accept=".csv,.xlsx,.xls,.tsv,.txt"
                        onChange={handleLeadListUpload}
                        className="hidden"
                        id="leadListUpload"
                        disabled={isParsingAI}
                      />
                      <label htmlFor="leadListUpload" className={`cursor-pointer ${isParsingAI ? 'pointer-events-none opacity-50' : ''}`}>
                        <div className="flex flex-col items-center gap-2">
                          {isParsingAI ? (
                            <div className="flex items-center gap-2">
                              <div className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin"></div>
                              <Sparkles className="w-8 h-8 text-emerald-400 animate-pulse" />
                            </div>
                          ) : (
                            <Upload className="w-8 h-8 text-gray-500" />
                          )}
                          <p className="text-sm text-gray-300">
                            {isParsingAI 
                              ? 'AI is parsing your file...' 
                              : leadListFile 
                                ? leadListFile.name 
                                : 'Click to upload your lead list'
                            }
                          </p>
                          {!isParsingAI && (
                            <p className="text-xs text-gray-500">
                              Supports CSV, Excel, TSV, and text files (max 10MB)<br />
                              AI automatically detects: names, phone numbers, emails, companies<br />
                              No specific column format required - just upload your list!
                            </p>
                          )}
                        </div>
                      </label>
                    </div>
                    
                    {/* AI Parsing Progress */}
                    {isParsingAI && (
                      <div className="flex items-center gap-2 p-3 bg-[#1A2332] border border-[#3D5573] rounded-xl">
                        <div className="w-4 h-4 border-2 border-[#6A8AAF] border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-sm text-gray-300">
                          AI is intelligently parsing your file and extracting lead information...
                        </span>
                      </div>
                    )}
                    
                    {/* Parsing Results */}
                    {parseResults && parsedLeads.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 p-3 bg-[#1A2332] border border-[#3D5573] rounded-xl">
                          <CheckCircle className="w-5 h-5 text-[#6A8AAF]" />
                          <div className="flex-1">
                            <span className="text-sm text-gray-200">
                              ✨ AI successfully parsed {parseResults.validLeadCount} valid leads 
                              {parseResults.invalidLeadCount > 0 && ` (${parseResults.invalidLeadCount} invalid rows skipped)`}
                            </span>
                            <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                              <span>Method: {parseResults.fallbackUsed ? '🔄 Heuristic Fallback' : '🤖 AI Schema Mapping'}</span>
                              <span>Confidence: {parseResults.confidence?.toUpperCase()}</span>
                              {parseResults.rawRowCount && (
                                <span>Processed: {parseResults.rawRowCount} rows</span>
                              )}
                            </div>
                          </div>
                        </div>
                        
                        {/* Warnings */}
                        {parseResults.warnings && parseResults.warnings.length > 0 && (
                          <div className="flex items-start gap-2 p-3 bg-[#1A2332] border border-[#3D5573] rounded-xl">
                            <AlertCircle className="w-4 h-4 text-yellow-500 flex-shrink-0 mt-0.5" />
                            <div className="text-xs text-gray-300">
                              <div className="font-medium mb-1">Parsing Notes:</div>
                              {parseResults.warnings.map((warning: string, index: number) => (
                                <div key={index}>• {warning}</div>
                              ))}
                            </div>
                          </div>
                        )}
                        
                        {/* Lead Preview */}
                        <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-4">
                          <h4 className="text-sm font-medium text-gray-300 mb-2">Preview of Parsed Leads:</h4>
                          <div className="space-y-2 max-h-40 overflow-y-auto">
                            {parsedLeads.slice(0, 5).map((lead, index) => (
                              <div key={index} className="text-xs bg-[#2A3F5F]/30 rounded p-2">
                                <div className="flex justify-between items-start">
                                  <div>
                                    <span className="text-gray-100 font-medium">
                                      {lead.firstName} {lead.lastName}
                                    </span>
                                    {lead.companyName && (
                                      <span className="text-gray-400 ml-2">at {lead.companyName}</span>
                                    )}
                                  </div>
                                  <span className="text-[#6A8AAF]">{lead.phoneNumber}</span>
                                </div>
                                {lead.emailAddress && (
                                  <div className="text-gray-400 mt-1">{lead.emailAddress}</div>
                                )}
                              </div>
                            ))}
                            {parsedLeads.length > 5 && (
                              <div className="text-xs text-gray-400 text-center py-1">
                                + {parsedLeads.length - 5} more leads
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* File Selected but Not Parsed Yet */}
                    {leadListFile && !isParsingAI && parsedLeads.length === 0 && (
                      <div className="flex items-center gap-2 p-3 bg-[#1A2332] border border-[#3D5573] rounded-xl">
                        <AlertCircle className="w-5 h-5 text-yellow-500" />
                        <span className="text-sm text-gray-300">
                          File selected: {leadListFile.name} - AI parsing failed. Please try a different file.
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Scheduled Launch Date (Optional) */}
                  <div className="space-y-3 border-t border-[#2A3F5F] pt-6">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#6A8AAF]" />
                      <label className="block text-sm font-medium text-gray-300">
                        Scheduled Launch Date (Optional)
                      </label>
                    </div>
                    
                    <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-4">
                      <div className="flex items-start gap-3 mb-4">
                        <Info className="w-5 h-5 text-[#6A8AAF] flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm text-gray-400">
                            Schedule when this campaign should be ready to launch. Must be at least 36 hours in advance. 
                            Leave blank to launch manually after approval.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-2">
                            Launch Date
                          </label>
                          <input
                            type="date"
                            value={scheduledLaunchDate}
                            onChange={(e) => setScheduledLaunchDate(e.target.value)}
                            min={new Date(Date.now() + 36 * 60 * 60 * 1000).toISOString().split('T')[0]}
                            className="w-full px-3 py-2 bg-[#2A3F5F]/50 border border-[#3D5573] 
                                     text-gray-100 rounded-lg focus:ring-2 focus:ring-[#5B7A9F] 
                                     focus:border-[#5B7A9F] transition-all"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-gray-400 mb-2">
                            Launch Time
                          </label>
                          <input
                            type="time"
                            value={scheduledLaunchTime}
                            onChange={(e) => setScheduledLaunchTime(e.target.value)}
                            disabled={!scheduledLaunchDate}
                            className="w-full px-3 py-2 bg-[#2A3F5F]/50 border border-[#3D5573] 
                                     text-gray-100 rounded-lg focus:ring-2 focus:ring-[#5B7A9F] 
                                     focus:border-[#5B7A9F] transition-all disabled:opacity-50"
                          />
                        </div>
                      </div>

                      {/* Auto-Start Checkbox */}
                      {scheduledLaunchDate && scheduledLaunchTime && (
                        <div className="mt-4 p-3 bg-[#2A3F5F]/30 border border-[#3D5573] rounded-lg">
                          <label className="flex items-start gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoStartEnabled}
                              onChange={(e) => setAutoStartEnabled(e.target.checked)}
                              className="mt-1 w-4 h-4 text-[#5B7A9F] bg-[#2A3F5F] border-[#3D5573] 
                                       rounded focus:ring-[#5B7A9F] focus:ring-2"
                            />
                            <div className="flex-1">
                              <span className="text-sm font-medium text-gray-200">
                                Auto-start on launch date
                              </span>
                              <p className="text-xs text-gray-400 mt-1">
                                Automatically transition campaign from draft to active on the scheduled date 
                                (requires test call approval)
                              </p>
                            </div>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3: Call Configuration */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Phone className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Call Configuration</h3>
                  </div>

                  {/* Call Hours - Visual Group */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5 space-y-4">
                    <h4 className="text-sm font-medium text-gray-300 flex items-center gap-2">
                      <Calendar className="w-4 h-4 text-[#6A8AAF]" />
                      Call Schedule
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Call Hours Start
                        </label>
                        <input
                          type="time"
                          value={callHoursStart}
                          onChange={(e) => setCallHoursStart(e.target.value)}
                          className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                   text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        />
                      </div>
                      
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Call Hours End
                        </label>
                        <input
                          type="time"
                          value={callHoursEnd}
                          onChange={(e) => setCallHoursEnd(e.target.value)}
                          className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                   text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Retry Settings - Visual Group */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5 space-y-4">
                    <h4 className="text-sm font-medium text-gray-300 flex items-center gap-2">
                      <Zap className="w-4 h-4 text-[#6A8AAF]" />
                      Retry Configuration
                    </h4>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Max Attempts per Lead
                        </label>
                        <input
                          type="number"
                          value={maxAttempts}
                          onChange={(e) => setMaxAttempts(parseInt(e.target.value))}
                          min="1"
                          max="10"
                          className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                   text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-2">
                          Minutes Between Attempts
                        </label>
                        <input
                          type="number"
                          value={attemptSpacing}
                          onChange={(e) => setAttemptSpacing(parseInt(e.target.value))}
                          min="15"
                          max="1440"
                          className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                   text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Transfer Configuration */}
                  <TransferModeSettings
                    transferMode={transferMode}
                    transferNumber={transferNumber}
                    onTransferModeChange={setTransferMode}
                    onTransferNumberChange={setTransferNumber}
                  />

                  {/* Voice Selection */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      AI Voice (Optional)
                    </label>
                    <VoiceSelect
                      value={voiceConfig}
                      onChange={setVoiceConfig}
                      className="w-full"
                    />
                    <p className="text-xs text-gray-400 mt-2">
                      Choose the voice for your AI agent. If not selected, the default voice will be used.
                    </p>
                  </div>

                  {/* Timezone Selection */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Timezone
                    </label>
                    <select
                      value={timezone}
                      onChange={(e) => setTimezone(e.target.value)}
                      className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                               text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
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
                <div className="flex items-center gap-2 p-4 bg-[#1A2332] border border-red-500/50
                             text-red-400 rounded-xl">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm">{error}</p>
                </div>
              )}
            </form>
          </div>

          {/* Fixed Footer */}
          <div className="flex-shrink-0 p-6 border-t border-[#2A3F5F]/70 bg-[#1A2332]">
            <div className="flex justify-between items-center">
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 text-gray-300 hover:text-gray-100 bg-[#2A3F5F]/50 
                         hover:bg-[#2A3F5F] border border-[#3D5573] hover:border-[#5B7A9F]
                         rounded-xl transition-all duration-200 font-medium hover:scale-105"
              >
                Cancel
              </button>
              
              <div className="flex gap-3">
                {currentStep > 1 && (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(currentStep - 1)}
                    className="px-6 py-2.5 text-gray-300 hover:text-gray-100 bg-[#2A3F5F]/50 
                             hover:bg-[#2A3F5F] border border-[#3D5573] hover:border-[#5B7A9F]
                             rounded-xl transition-all duration-200 font-medium hover:scale-105"
                  >
                    Previous
                  </button>
                )}
                
                {currentStep < 3 ? (
                  <button
                    type="button"
                    onClick={() => setCurrentStep(currentStep + 1)}
                    disabled={currentStep === 1 && (!name.trim() || !targetAudience.trim()) || currentStep === 2 && parsedLeads.length === 0}
                    className="px-6 py-2.5 bg-gradient-to-r from-[#5B7A9F] to-[#4A6B8A] 
                             text-white rounded-xl hover:from-[#6A8AAF] hover:to-[#5B7A9F] 
                             hover:shadow-lg hover:shadow-[#5B7A9F]/30 hover:scale-105
                             transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                             disabled:hover:scale-100 disabled:hover:shadow-none
                             flex items-center gap-2 font-medium"
                  >
                    Next Step
                    <Zap className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    onClick={handleSubmit}
                    disabled={loading || !name.trim() || !targetAudience.trim() || 
                             (transferMode === 'phone' && !transferNumber.trim())}
                    className="px-6 py-2.5 bg-gradient-to-r from-[#5B7A9F] to-[#4A6B8A] 
                             text-white rounded-xl hover:from-[#6A8AAF] hover:to-[#5B7A9F] 
                             hover:shadow-lg hover:shadow-[#5B7A9F]/30 hover:scale-105
                             transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                             disabled:hover:scale-100 disabled:hover:shadow-none
                             flex items-center gap-2 font-medium"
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
        </>
      )}
    </AnimatePresence>
  );
}