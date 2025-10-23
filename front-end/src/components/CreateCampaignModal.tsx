import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Target, Phone, Zap, Sparkles, Building2, Calendar, Upload, AlertCircle, CheckCircle, Info, Mic, Search, Filter } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { TransferModeSettings } from './TransferModeSettings';
import { VoiceCard, type Voice } from './voice/VoiceCard';
import { AgentCard } from './AgentCard';
import { useVoicePlayer } from '../hooks/useVoicePlayer';
import { getVoiceAsset } from '../config/voiceAssets';

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateCampaignModal({ isOpen, onClose, onSuccess }: CreateCampaignModalProps) {
  const { organization } = useOrganization();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  // Voice player hook
  const voicePlayer = useVoicePlayer({
    onEnded: () => setPlayingVoiceId(null),
  });
  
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
  const [transferMode, setTransferMode] = useState<'softphone' | 'phone'>('phone');
  const [transferNumber, setTransferNumber] = useState('');
  const [voiceConfig, setVoiceConfig] = useState<{ voice_id: string; voice_name: string } | null>(null);
  const [callerIdMode, setCallerIdMode] = useState<'lojiq_number' | 'customer_number'>('lojiq_number');
  
  // Voice Selection
  const [availableVoices, setAvailableVoices] = useState<Voice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<Voice | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  
  // Agent Library - Reuse approved agents
  const [agentMode, setAgentMode] = useState<'new' | 'reuse' | null>(null);
  const [savedAgents, setSavedAgents] = useState<any[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<any | null>(null);
  const [loadingAgents, setLoadingAgents] = useState(false);
  const [agentSearchQuery, setAgentSearchQuery] = useState('');
  const [agentKpiFilter, setAgentKpiFilter] = useState('all');
  const [showAgentFilters, setShowAgentFilters] = useState(false);
  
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
  
  // Balance Requirements Preflight Check
  const [requirementsCheck, setRequirementsCheck] = useState<{
    loading: boolean;
    meetsAllRequirements: boolean;
    hasPaymentMethod: boolean;
    hasMinimumBalance: boolean;
    currentBalance: number;
    minimumBalance: number;
    issues: string[];
  }>({
    loading: true,
    meetsAllRequirements: false,
    hasPaymentMethod: false,
    hasMinimumBalance: false,
    currentBalance: 0,
    minimumBalance: 20,
    issues: []
  });

  // Check balance requirements when modal opens
  useEffect(() => {
    const checkRequirements = async () => {
      if (!isOpen || !organization?.id) return;
      
      setRequirementsCheck(prev => ({ ...prev, loading: true }));
      
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/billing/balance-requirements`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organization.id
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          const issues: string[] = [];
          
          // Only check payment method if bypass is not enabled
          if (!data.bypassPayment && !data.hasPaymentMethod) {
            issues.push('No payment method on file');
          }
          
          if (!data.hasMinimumBalance) {
            const shortfall = data.balanceShortfall || (data.minimumBalance - data.currentBalance);
            issues.push(`Insufficient balance (need $${shortfall.toFixed(2)} more)`);
          }
          
          setRequirementsCheck({
            loading: false,
            meetsAllRequirements: data.meetsAllRequirements,
            hasPaymentMethod: data.hasPaymentMethod,
            hasMinimumBalance: data.hasMinimumBalance,
            currentBalance: data.currentBalance,
            minimumBalance: data.minimumBalance,
            issues
          });
        }
      } catch (error) {
        console.error('Error checking requirements:', error);
        setRequirementsCheck(prev => ({ ...prev, loading: false }));
      }
    };
    
    checkRequirements();
  }, [isOpen, organization?.id]);

  // Reset state when modal opens to prevent stale state from previous sessions
  useEffect(() => {
    if (isOpen) {
      // Reset upload-related state
      setIsParsingAI(false);
      setLeadListFile(null);
      setParsedLeads([]);
      setParseResults(null);
      setError(null);
      
      // Reset file input
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }, [isOpen]);

  // Auto-scroll to top when step changes
  useEffect(() => {
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentStep]);

  // Fetch saved agents when modal opens
  useEffect(() => {
    const fetchSavedAgents = async () => {
      if (!isOpen || !organization?.id) return;
      
      setLoadingAgents(true);
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/campaign-agents`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organization.id
            }
          }
        );
        
        if (response.ok) {
          const result = await response.json();
          if (result.success && result.agents) {
            setSavedAgents(result.agents);
          }
        }
      } catch (error) {
        console.error('Error fetching saved agents:', error);
      } finally {
        setLoadingAgents(false);
      }
    };

    fetchSavedAgents();
  }, [isOpen, organization?.id]);

  // Fetch available voices when modal opens
  useEffect(() => {
    const fetchVoices = async () => {
      if (!isOpen) return;
      
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/voices`,
          {
            headers: {
              'Authorization': `Bearer ${token}`
            }
          }
        );
        
        if (response.ok) {
          const result = await response.json();
          if (result.success && result.data) {
            setAvailableVoices(result.data);
          }
        }
      } catch (error) {
        console.error('Error fetching voices:', error);
      }
    };

    fetchVoices();
  }, [isOpen]);

  // Auto-detect timezone from IP address
  useEffect(() => {
    const detectTimezone = async () => {
      if (!isOpen) return;
      
      try {
        // Try ipapi.co for timezone detection (free, no API key required)
        const response = await fetch('https://ipapi.co/json/');
        if (response.ok) {
          const data = await response.json();
          if (data.timezone) {
            console.log('Detected timezone from IP:', data.timezone);
            setTimezone(data.timezone);
          }
        }
      } catch (error) {
        console.log('Could not auto-detect timezone, using default:', error);
        // Keep default America/New_York if detection fails
      }
    };

    detectTimezone();
  }, [isOpen]);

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

  const handleVoiceSelect = (voice: Voice) => {
    setSelectedVoice(voice);
    setVoiceConfig({
      voice_id: voice.voice_id,
      voice_name: voice.name
    });
  };

  const handlePlayToggle = (voice: Voice) => {
    const voiceAsset = getVoiceAsset(voice.voice_id);
    if (!voiceAsset) return;

    if (playingVoiceId === voice.id && voicePlayer.isPlaying) {
      voicePlayer.pause();
      setPlayingVoiceId(null);
    } else {
      if (playingVoiceId && playingVoiceId !== voice.id) {
        voicePlayer.stop();
      }
      setPlayingVoiceId(voice.id);
      voicePlayer.play(voiceAsset.audioSampleUrl);
    }
  };

  const handleAgentDelete = async (agentId: string) => {
    if (!confirm('Are you sure you want to delete this agent? This action cannot be undone.')) {
      return;
    }

    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/campaign-agents/${agentId}`,
        {
          method: 'DELETE',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization!.id
          }
        }
      );

      if (response.ok) {
        // Remove from local state
        setSavedAgents(prev => prev.filter(a => a.id !== agentId));
        
        // Clear selection if the deleted agent was selected
        if (selectedAgent?.id === agentId) {
          setSelectedAgent(null);
        }
      } else {
        const errorData = await response.json();
        // Display the specific error message from the API
        alert(errorData.error || 'Failed to delete agent');
      }
    } catch (error) {
      console.error('Error deleting agent:', error);
      alert('Failed to delete agent. Please try again.');
    }
  };

  const handleAgentSelect = (agent: any) => {
    setSelectedAgent(agent);
    
    // Pre-fill voice config if available
    if (agent.voice_config) {
      setVoiceConfig(agent.voice_config);
      
      // Find the matching voice from available voices
      const matchingVoice = availableVoices.find(v => v.voice_id === agent.voice_config.voice_id);
      if (matchingVoice) {
        setSelectedVoice(matchingVoice);
      }
    }
    
    // Pre-fill transfer settings if available
    if (agent.transfer_mode) {
      setTransferMode(agent.transfer_mode);
    }
    if (agent.transfer_phone_number) {
      setTransferNumber(agent.transfer_phone_number);
    }
  };

  const handleLeadListUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file type - now supports multiple formats
      const supportedExtensions = ['.csv', '.xlsx', '.xls', '.tsv', '.txt'];
      const fileExtension = file.name.toLowerCase().split('.').pop();
      if (!supportedExtensions.includes(`.${fileExtension}`)) {
        setError('Please upload CSV, Excel, TSV, or text files only');
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        return;
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError('File size must be less than 10MB');
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
        return;
      }
      
      setLeadListFile(file);
      setError(null);
      
      // Automatically parse with AI when file is selected
      await parseLeadListWithAI(file);
      
      // Reset the input so the same file can be uploaded again if needed
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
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

      // Create abort controller for timeout
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000); // 30 second timeout

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/parse-lead-list`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
        },
        body: formData,
        signal: controller.signal
      });

      clearTimeout(timeoutId);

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
      if (error instanceof Error && error.name === 'AbortError') {
        setError('Upload timeout - please try again with a smaller file or check your connection');
      } else {
        setError(`AI Parsing failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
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

      // Check payment method AND balance requirements before creating campaign
      try {
        const requirementsCheck = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/billing/balance-requirements`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id
          }
        });

        if (requirementsCheck.ok) {
          const requirements = await requirementsCheck.json();
          
          if (!requirements.meetsAllRequirements) {
            const issues: string[] = [];
            
            if (!requirements.hasPaymentMethod) {
              issues.push('A payment method is required');
            }
            
            if (!requirements.hasMinimumBalance) {
              const shortfall = requirements.balanceShortfall || (requirements.minimumBalance - requirements.currentBalance);
              issues.push(`Minimum balance of $${requirements.minimumBalance} required (current: $${requirements.currentBalance.toFixed(2)}, need $${shortfall.toFixed(2)} more)`);
            }
            
            throw new Error('REQUIREMENTS_NOT_MET:' + issues.join('. ') + '. Please update your billing settings before creating campaigns.');
          }
        }
      } catch (requirementsError) {
        if (requirementsError instanceof Error && requirementsError.message.startsWith('REQUIREMENTS_NOT_MET:')) {
          throw requirementsError;
        }
        console.warn('Could not verify balance requirements:', requirementsError);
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

      // Build campaign data based on agent mode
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
        caller_id_mode: callerIdMode,
      };

      // If reusing an agent, pass library_agent_id to backend
      // Backend will handle configuration, prompt creation, and workflow state
      if (agentMode === 'reuse' && selectedAgent) {
        campaignData.library_agent_id = selectedAgent.id;
      }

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
        
        // Handle payment/balance requirements (402) error from middleware
        if (response.status === 402) {
          const issues: string[] = [];
          
          if (errorData.requiresPaymentMethod) {
            issues.push('A payment method is required');
          }
          
          if (errorData.requiresBalance) {
            const current = errorData.currentBalance || 0;
            const minimum = errorData.minimumBalance || 20;
            const shortfall = minimum - current;
            issues.push(`Minimum balance of $${minimum} required (current: $${current.toFixed(2)}, need $${shortfall.toFixed(2)} more)`);
          }
          
          const message = issues.length > 0 ? issues.join('. ') + '. Please update your billing settings before creating campaigns.' : (errorData.message || 'Payment requirements not met');
          throw new Error('REQUIREMENTS_NOT_MET:' + message);
        }
        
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
    if (parsedLeads.length === 0) {
      console.log('[uploadParsedLeads] No parsed leads to upload, returning early');
      return;
    }
    
    console.log('[uploadParsedLeads] Starting upload process', {
      campaignId,
      parsedLeadsCount: parsedLeads.length,
      hasOrganization: !!organization,
      organizationId: organization?.id
    });
    
    setLeadListUploading(true);
    try {
      const token = localStorage.getItem('jwt_token');
      
      if (!organization?.id) {
        throw new Error('Organization context is missing. Please refresh the page and try again.');
      }
      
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
      
      // Upload in batches to avoid payload size limits
      const BATCH_SIZE = 500;
      const totalBatches = Math.ceil(formattedLeads.length / BATCH_SIZE);
      let uploadedCount = 0;
      
      console.log(`[uploadParsedLeads] Uploading ${formattedLeads.length} leads in ${totalBatches} batches of ${BATCH_SIZE}`);
      
      for (let i = 0; i < totalBatches; i++) {
        const start = i * BATCH_SIZE;
        const end = Math.min(start + BATCH_SIZE, formattedLeads.length);
        const batch = formattedLeads.slice(start, end);
        
        console.log(`[uploadParsedLeads] Uploading batch ${i + 1}/${totalBatches} (${batch.length} leads)`);
        
        // Send batch to backend
        const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/leads`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ leads: batch })
        });
        
        if (!response.ok) {
          let errorMessage = `Failed to upload batch ${i + 1}/${totalBatches} (HTTP ${response.status})`;
          try {
            const errorData = await response.json();
            errorMessage = errorData.message || errorData.error || errorMessage;
          } catch (e) {
            // Response wasn't JSON, try to get text
            try {
              const errorText = await response.text();
              if (errorText) errorMessage = errorText;
            } catch (textError) {
              // Couldn't parse response at all
            }
          }
          throw new Error(errorMessage);
        }
        
        uploadedCount += batch.length;
        console.log(`[uploadParsedLeads] Progress: ${uploadedCount}/${formattedLeads.length} leads uploaded`);
      }
      
      console.log(`Successfully uploaded ${uploadedCount} AI-parsed leads to campaign in ${totalBatches} batches`);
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
    setTransferMode('phone');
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

  const modalContent = (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm pointer-events-auto z-[100]"
          />

          {/* Modal */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed left-4 right-4 top-8 bottom-8 bg-[#1E2A3A] rounded-2xl border border-[#2A3F5F] z-[110] overflow-hidden flex flex-col pointer-events-auto"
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
                <p className="text-sm text-gray-400">Step {currentStep} of {agentMode === 'reuse' ? '3' : '5'} - Build your outbound campaign</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-gray-400 hover:text-gray-200 rounded-lg hover:bg-[#2A3F5F]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Enhanced Progress Indicator */}
          <div className="px-6 py-4 bg-[#1A2332] border-b border-[#2A3F5F]/70">
            <div className="flex items-center justify-between">
              {(agentMode === 'reuse' 
                ? [
                    { step: 1, label: 'Select Agent', icon: Sparkles },
                    { step: 2, label: 'Scheduling & Leads', icon: Calendar },
                    { step: 3, label: 'Review & Launch', icon: Phone }
                  ]
                : [
                    { step: 1, label: 'Agent Setup', icon: Sparkles },
                    { step: 2, label: 'Voice Selection', icon: Mic },
                    { step: 3, label: 'Campaign Details', icon: Building2 },
                    { step: 4, label: 'Scheduling & Leads', icon: Calendar },
                    { step: 5, label: 'Call Configuration', icon: Phone }
                  ]
              ).map(({ step, label }, index, array) => (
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
                  {index < array.length - 1 && (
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
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto min-h-0">
            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Balance Requirements Warning */}
              {!requirementsCheck.loading && !requirementsCheck.meetsAllRequirements && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <h4 className="text-red-400 font-semibold mb-2">Cannot Create Campaign</h4>
                      <p className="text-sm text-red-300 mb-3">
                        Please address the following requirements before creating a campaign:
                      </p>
                      <ul className="space-y-1 text-sm text-red-300">
                        {requirementsCheck.issues.map((issue, index) => (
                          <li key={index} className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 bg-red-400 rounded-full"></span>
                            {issue}
                          </li>
                        ))}
                      </ul>
                      <div className="mt-3 pt-3 border-t border-red-500/30">
                        <p className="text-sm text-red-300">
                          <strong>Current Balance:</strong> ${requirementsCheck.currentBalance.toFixed(2)} | 
                          <strong className="ml-2">Required:</strong> ${requirementsCheck.minimumBalance.toFixed(2)}
                        </p>
                        <a 
                          href="/billing" 
                          className="inline-flex items-center gap-1 text-sm text-red-400 hover:text-red-300 mt-2 underline"
                        >
                          Go to Billing Settings →
                        </a>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 1: Agent Mode Selection */}
              {currentStep === 1 && agentMode === null && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Sparkles className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Choose Agent Configuration</h3>
                  </div>

                  <p className="text-gray-400 mb-6">
                    Start by selecting whether to configure a new agent or reuse a previously tested agent from your library.
                  </p>

                  {/* Agent Mode Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Configure New Agent Card */}
                    <button
                      type="button"
                      onClick={() => {
                        setAgentMode('new');
                        setCurrentStep(2);
                      }}
                      className="p-6 bg-gradient-to-br from-[#2A3F5F] to-[#1E2A3A] border-2 border-[#3D5573] 
                               hover:border-[#5B7A9F] rounded-xl transition-all duration-200 hover:scale-105
                               group cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-12 h-12 bg-gradient-to-br from-[#5B7A9F] to-[#4A6B8A] 
                                     rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                          <Sparkles className="w-6 h-6 text-white" />
                        </div>
                        <h4 className="text-lg font-semibold text-gray-100">Configure New Agent</h4>
                      </div>
                      <p className="text-sm text-gray-400">
                        Set up a new AI agent with custom voice, script, and call configuration for this campaign.
                      </p>
                    </button>

                    {/* Use Previous Agent Card */}
                    <button
                      type="button"
                      onClick={() => setAgentMode('reuse')}
                      className="p-6 bg-gradient-to-br from-[#2A3F5F] to-[#1E2A3A] border-2 border-[#3D5573] 
                               hover:border-[#5B7A9F] rounded-xl transition-all duration-200 hover:scale-105
                               group cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-12 h-12 bg-gradient-to-br from-[#6A8AAF] to-[#5B7A9F] 
                                     rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform">
                          <CheckCircle className="w-6 h-6 text-white" />
                        </div>
                        <h4 className="text-lg font-semibold text-gray-100">Use Previous Agent</h4>
                      </div>
                      <p className="text-sm text-gray-400">
                        Select a pre-configured, tested agent from your library to speed up campaign launch.
                      </p>
                    </button>
                  </div>
                </div>
              )}

              {/* Agent Selection Premium UI (when reuse mode is selected) */}
              {currentStep === 1 && agentMode === 'reuse' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-[#6A8AAF]" />
                      <h3 className="text-lg font-semibold text-gray-100">Select Agent from Library</h3>
                    </div>
                  </div>

                  {loadingAgents ? (
                    <div className="flex items-center justify-center py-8">
                      <div className="w-8 h-8 border-2 border-[#5B7A9F] border-t-transparent rounded-full animate-spin"></div>
                      <span className="ml-3 text-gray-400">Loading saved agents...</span>
                    </div>
                  ) : savedAgents.length > 0 ? (
                    <>
                      <p className="text-gray-400 mb-4">
                        Choose a previously configured agent to use for this campaign. The agent's voice and settings will be applied automatically.
                      </p>

                      {/* Search and Filter Bar */}
                      <div className="flex flex-col sm:flex-row gap-3">
                        {/* Search Input */}
                        <div className="relative flex-1">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                          <input
                            type="text"
                            placeholder="Search agents by name or industry..."
                            value={agentSearchQuery}
                            onChange={(e) => setAgentSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-[#1A2332] border border-[#2A3F5F] rounded-xl
                                     text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                          />
                        </div>

                        {/* Filter Toggle Button */}
                        <button
                          type="button"
                          onClick={() => setShowAgentFilters(!showAgentFilters)}
                          className={`px-4 py-2.5 rounded-xl border transition-all flex items-center gap-2 whitespace-nowrap
                                    ${showAgentFilters 
                                      ? 'bg-[#5B7A9F]/20 border-[#5B7A9F] text-[#6A8AAF]' 
                                      : 'bg-[#1A2332] border-[#2A3F5F] text-gray-400 hover:border-[#3D5573]'}`}
                        >
                          <Filter className="w-5 h-5" />
                          <span>Filters</span>
                          {agentKpiFilter !== 'all' && (
                            <span className="px-2 py-0.5 bg-[#5B7A9F] text-white text-xs rounded-full">1</span>
                          )}
                        </button>
                      </div>

                      {/* Filter Pills (shown when filters are active) */}
                      {showAgentFilters && (
                        <div className="flex flex-wrap gap-2 p-4 bg-[#1A2332] border border-[#2A3F5F] rounded-xl">
                          <span className="text-sm text-gray-400 mr-2">Filter by KPI:</span>
                          <button
                            type="button"
                            onClick={() => setAgentKpiFilter('all')}
                            className={`px-3 py-1.5 rounded-lg text-sm transition-all
                                      ${agentKpiFilter === 'all'
                                        ? 'bg-[#5B7A9F] text-white'
                                        : 'bg-[#2A3F5F] text-gray-400 hover:bg-[#3D5573]'}`}
                          >
                            All Agents
                          </button>
                          <button
                            type="button"
                            onClick={() => setAgentKpiFilter('transfers_completed')}
                            className={`px-3 py-1.5 rounded-lg text-sm transition-all
                                      ${agentKpiFilter === 'transfers_completed'
                                        ? 'bg-blue-500 text-white'
                                        : 'bg-[#2A3F5F] text-gray-400 hover:bg-[#3D5573]'}`}
                          >
                            Transfers
                          </button>
                          <button
                            type="button"
                            onClick={() => setAgentKpiFilter('interest_expressed')}
                            className={`px-3 py-1.5 rounded-lg text-sm transition-all
                                      ${agentKpiFilter === 'interest_expressed'
                                        ? 'bg-green-500 text-white'
                                        : 'bg-[#2A3F5F] text-gray-400 hover:bg-[#3D5573]'}`}
                          >
                            Interest
                          </button>
                          <button
                            type="button"
                            onClick={() => setAgentKpiFilter('appointments_set')}
                            className={`px-3 py-1.5 rounded-lg text-sm transition-all
                                      ${agentKpiFilter === 'appointments_set'
                                        ? 'bg-purple-500 text-white'
                                        : 'bg-[#2A3F5F] text-gray-400 hover:bg-[#3D5573]'}`}
                          >
                            Appointments
                          </button>
                          <button
                            type="button"
                            onClick={() => setAgentKpiFilter('information_captured')}
                            className={`px-3 py-1.5 rounded-lg text-sm transition-all
                                      ${agentKpiFilter === 'information_captured'
                                        ? 'bg-orange-500 text-white'
                                        : 'bg-[#2A3F5F] text-gray-400 hover:bg-[#3D5573]'}`}
                          >
                            Info Captured
                          </button>
                          <button
                            type="button"
                            onClick={() => setAgentKpiFilter('positive_sentiment')}
                            className={`px-3 py-1.5 rounded-lg text-sm transition-all
                                      ${agentKpiFilter === 'positive_sentiment'
                                        ? 'bg-yellow-500 text-white'
                                        : 'bg-[#2A3F5F] text-gray-400 hover:bg-[#3D5573]'}`}
                          >
                            Sentiment
                          </button>
                        </div>
                      )}

                      {/* Agent Cards Grid */}
                      {(() => {
                        const filteredAgents = savedAgents.filter(agent => {
                          const matchesSearch = agentSearchQuery === '' || 
                            agent.name?.toLowerCase().includes(agentSearchQuery.toLowerCase()) ||
                            agent.industry?.toLowerCase().includes(agentSearchQuery.toLowerCase()) ||
                            agent.ai_generated_summary?.toLowerCase().includes(agentSearchQuery.toLowerCase());
                          
                          const matchesKpi = agentKpiFilter === 'all' || agent.success_kpi_type === agentKpiFilter;
                          
                          return matchesSearch && matchesKpi;
                        });

                        return filteredAgents.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-[500px] overflow-y-auto pr-2">
                            {filteredAgents.map((agent) => (
                              <AgentCard
                                key={agent.id}
                                agent={agent}
                                isSelected={selectedAgent?.id === agent.id}
                                onSelect={() => handleAgentSelect(agent)}
                                onDelete={handleAgentDelete}
                                showDeleteButton={true}
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="p-8 bg-[#1A2332] border-2 border-dashed border-[#2A3F5F] rounded-xl text-center">
                            <AlertCircle className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                            <h4 className="text-lg font-semibold text-gray-100 mb-2">No matching agents found</h4>
                            <p className="text-gray-400">Try adjusting your search or filter criteria</p>
                          </div>
                        );
                      })()}
                    </>
                  ) : (
                    <div className="p-8 bg-[#1A2332] border-2 border-dashed border-[#2A3F5F] rounded-xl text-center">
                      <AlertCircle className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                      <h4 className="text-lg font-semibold text-gray-100 mb-2">No saved agents yet</h4>
                      <p className="text-gray-400 mb-4">Configure your first agent to start building your library</p>
                      <button
                        type="button"
                        onClick={() => {
                          setAgentMode('new');
                          setCurrentStep(2);
                        }}
                        className="px-4 py-2 bg-gradient-to-r from-[#5B7A9F] to-[#4A6B8A] 
                                 text-white rounded-xl hover:from-[#6A8AAF] hover:to-[#5B7A9F] 
                                 transition-all duration-200"
                      >
                        Configure New Agent
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Voice Selection (only for new agents) */}
              {currentStep === 2 && agentMode === 'new' && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Mic className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Voice Selection</h3>
                  </div>
                  
                  <p className="text-gray-400 mb-4">
                    Choose the AI voice for your campaign agent. This voice will be used in all outbound calls.
                  </p>

                  {/* Voice Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                    {availableVoices.map((voice) => (
                      <VoiceCard
                        key={voice.id}
                        voice={voice}
                        isSelected={selectedVoice?.id === voice.id}
                        isPlaying={playingVoiceId === voice.id && voicePlayer.isPlaying}
                        onSelect={() => handleVoiceSelect(voice)}
                        onPlayToggle={() => handlePlayToggle(voice)}
                      />
                    ))}
                  </div>

                  {availableVoices.length === 0 && (
                    <div className="p-8 bg-[#1A2332] border-2 border-dashed border-[#2A3F5F] rounded-xl text-center">
                      <Mic className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                      <p className="text-gray-400">Loading voices...</p>
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Campaign Details (only for new agents) */}
              {currentStep === 3 && agentMode === 'new' && (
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
                    {dealsOffers.map((offer, index) => {
                      // Define suggestion logic inside map for each field
                      const industryOffers: Record<string, { icon: string; colorClass: string; name: string; offer: string }> = {
                        legal: { icon: '💼', colorClass: 'text-green-400', name: 'Legal', offer: 'Free consultation, No fees unless we win' },
                        real_estate: { icon: '🏠', colorClass: 'text-blue-400', name: 'Real Estate', offer: 'Free home valuation, No commission on first month' },
                        mortgage: { icon: '🏦', colorClass: 'text-purple-400', name: 'Mortgage', offer: 'No origination fees, Rate lock guarantee' },
                        cannabis: { icon: '🌿', colorClass: 'text-orange-400', name: 'Cannabis', offer: 'First-time discount, Free delivery over $50' }
                      };
                      
                      const currentIndustry = organization?.industry || 'mortgage';
                      const currentOffer = industryOffers[currentIndustry];
                      
                      const handleClickSuggestion = () => {
                        if (currentOffer) {
                          handleDealOfferChange(index, currentOffer.offer);
                        }
                      };
                      
                      return (
                        <div key={index} className="flex gap-2 mb-2">
                          <div className="relative flex-1">
                            <input
                              type="text"
                              value={offer}
                              onChange={(e) => handleDealOfferChange(index, e.target.value)}
                              placeholder="e.g., Free consultation, 10% discount, etc."
                              className="w-full px-4 py-3 pr-10 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                       text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                            />
                            {currentOffer && (
                              <button
                                type="button"
                                onClick={handleClickSuggestion}
                                title={`Suggest: ${currentOffer.offer}`}
                                className="absolute top-2 right-2 p-1.5 text-[#6A8AAF] hover:text-[#7A9ABF] hover:bg-[#3D5573]/50 rounded-lg transition-all"
                              >
                                <Sparkles className="w-4 h-4" />
                              </button>
                            )}
                          </div>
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
                      );
                    })}
                    <button
                      type="button"
                      onClick={handleAddDealOffer}
                      className="text-sm text-[#6A8AAF] hover:text-[#7A9ABF] flex items-center gap-1 transition-colors"
                    >
                      <Zap className="w-4 h-4" />
                      Add another offer
                    </button>
                  </div>

                  {/* Call Script Requirements */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Call Script Requirements
                    </label>
                    <div className="relative">
                      <textarea
                        value={callScriptRequirements}
                        onChange={(e) => setCallScriptRequirements(e.target.value)}
                        placeholder="Specific requirements for the AI agent script, compliance needs, or talking points..."
                        rows={4}
                        className="w-full px-4 py-3 pr-10 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                 text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none resize-none transition-colors"
                      />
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
                          <button
                            type="button"
                            onClick={handleClickSuggestion}
                            title={`Suggest: ${currentSuggestion.text}`}
                            className="absolute top-2 right-2 p-1.5 text-[#6A8AAF] hover:text-[#7A9ABF] hover:bg-[#3D5573]/50 rounded-lg transition-all"
                          >
                            <Sparkles className="w-4 h-4" />
                          </button>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4 for new agents, Step 2 for reuse: Scheduling & Leads */}
              {((currentStep === 4 && agentMode === 'new') || (currentStep === 2 && agentMode === 'reuse')) && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Calendar className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Campaign Details & Scheduling</h3>
                  </div>

                  {/* Campaign Name for reuse mode */}
                  {agentMode === 'reuse' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        Campaign Name *
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Q1 Outreach Campaign"
                        className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                 text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        required
                      />
                    </div>
                  )}

                  {/* Target Audience for reuse mode */}
                  {agentMode === 'reuse' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        Target Audience *
                      </label>
                      <input
                        type="text"
                        value={targetAudience}
                        onChange={(e) => setTargetAudience(e.target.value)}
                        placeholder="e.g., Property owners in Florida"
                        className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                 text-gray-100 placeholder-gray-500 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                        required
                      />
                    </div>
                  )}

                  {/* Transfer Configuration for reuse mode */}
                  {agentMode === 'reuse' && (
                    <TransferModeSettings
                      transferMode={transferMode}
                      transferNumber={transferNumber}
                      onTransferModeChange={setTransferMode}
                      onTransferNumberChange={setTransferNumber}
                      callerIdMode={callerIdMode}
                      onCallerIdModeChange={setCallerIdMode}
                    />
                  )}

                  {/* Call Hours for reuse mode */}
                  {agentMode === 'reuse' && (
                    <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5 space-y-4">
                      <div className="flex items-center gap-2 mb-2">
                        <h4 className="text-sm font-medium text-gray-300 flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-[#6A8AAF]" />
                          Call Schedule
                        </h4>
                        <div className="group relative">
                          <Info className="w-4 h-4 text-gray-500 cursor-help" />
                          <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                            <p className="text-xs text-gray-300">
                              <strong>Dialing Window</strong>: Set the hours when the AI agent can make outbound calls. Calls will only be placed during these hours in your selected timezone. This ensures you don't contact leads at inappropriate times.
                            </p>
                          </div>
                        </div>
                      </div>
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
                  )}

                  {/* Retry Settings for reuse mode */}
                  {agentMode === 'reuse' && (
                    <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5 space-y-4">
                      <h4 className="text-sm font-medium text-gray-300 flex items-center gap-2">
                        <Zap className="w-4 h-4 text-[#6A8AAF]" />
                        Retry Configuration
                      </h4>
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <label className="text-sm font-medium text-gray-300">
                              Max Attempts per Lead
                            </label>
                            <div className="group relative">
                              <Info className="w-4 h-4 text-gray-500 cursor-help" />
                              <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                                <p className="text-xs text-gray-300">
                                  <strong>Retry Limit</strong>: How many times the AI agent will attempt to reach each lead before marking them as unreachable. For example, '3' means the agent will try calling up to 3 times before giving up.
                                </p>
                              </div>
                            </div>
                          </div>
                          <input
                            type="number"
                            value={maxAttempts}
                            onChange={(e) => setMaxAttempts(parseInt(e.target.value) || 3)}
                            min="1"
                            max="10"
                            className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                     text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                          />
                        </div>
                        
                        <div>
                          <div className="flex items-center gap-2 mb-2">
                            <label className="text-sm font-medium text-gray-300">
                              Retry Spacing (minutes)
                            </label>
                            <div className="group relative">
                              <Info className="w-4 h-4 text-gray-500 cursor-help" />
                              <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                                <p className="text-xs text-gray-300">
                                  <strong>Cooling Period</strong>: The minimum wait time between retry attempts for the same lead. This prevents the AI from calling the same person too frequently. For example, '60' means waiting at least 1 hour before trying again.
                                </p>
                              </div>
                            </div>
                          </div>
                          <input
                            type="number"
                            value={attemptSpacing}
                            onChange={(e) => setAttemptSpacing(parseInt(e.target.value) || 60)}
                            min="15"
                            max="1440"
                            className="w-full px-4 py-3 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-xl
                                     text-gray-100 focus:border-[#5B7A9F] focus:outline-none transition-colors"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Campaign Info */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-4">
                    <div className="flex items-start gap-3">
                      <Info className="w-5 h-5 text-[#6A8AAF] flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-medium text-gray-200 mb-2">Campaign Setup Process</h4>
                        <p className="text-sm text-gray-400">
                          {agentMode === 'reuse' 
                            ? 'Your campaign will be created using the selected pre-configured agent and will be ready to launch immediately after uploading your lead list.'
                            : 'Your campaign will be created as a draft and assigned to a prompt engineer for setup. They will configure the AI agent and schedule according to your requirements. You\'ll be notified when it\'s ready for testing and launch.'
                          }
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
                        ref={fileInputRef}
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
                        
                        {/* Cost Estimator */}
                        <div className="bg-gradient-to-br from-emerald-900/20 to-blue-900/20 border border-emerald-500/30 rounded-xl p-4">
                          <div className="flex items-start gap-3">
                            <div className="p-2 bg-emerald-500/20 rounded-lg">
                              <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            </div>
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-emerald-300 mb-2">Campaign Cost Estimate</h4>
                              <div className="space-y-1.5 text-sm">
                                <div className="flex justify-between items-center">
                                  <span className="text-gray-300">Total Leads:</span>
                                  <span className="font-medium text-white">{parsedLeads.length}</span>
                                </div>
                                <div className="h-px bg-emerald-500/20 my-2"></div>
                                <div className="flex justify-between items-center">
                                  <span className="text-emerald-200 font-semibold">Estimated Total:</span>
                                  <span className="text-lg font-bold text-emerald-300">
                                    ${(parsedLeads.length * 0.13).toFixed(2)}
                                  </span>
                                </div>
                              </div>
                              <p className="text-xs text-gray-400 mt-3">
                                💡 This is an estimate based on all leads. Actual cost may vary based on successful connections and retries.
                              </p>
                            </div>
                          </div>
                        </div>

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

                  {/* Scheduled Launch Date - Coming Soon */}
                  <div className="space-y-3 border-t border-[#2A3F5F] pt-6">
                    <div className="flex items-center gap-2 justify-between">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#6A8AAF]" />
                        <label className="block text-sm font-medium text-gray-300">
                          Scheduled Launch Date
                        </label>
                      </div>
                      <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-blue-500/20 text-blue-300 border border-blue-400/30">
                        Coming Soon
                      </span>
                    </div>
                    
                    <div className="bg-[#1A2332]/50 border border-[#3D5573]/50 rounded-xl p-4 opacity-60">
                      <div className="flex items-start gap-3">
                        <Info className="w-5 h-5 text-[#6A8AAF] flex-shrink-0 mt-0.5" />
                        <div>
                          <p className="text-sm text-gray-400">
                            Schedule when this campaign should be ready to launch. This feature will be available soon.
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 3 for reuse: Review & Launch */}
              {currentStep === 3 && agentMode === 'reuse' && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <CheckCircle className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Review & Launch</h3>
                  </div>

                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-6">
                    <div className="flex items-start gap-3 mb-4">
                      <Info className="w-5 h-5 text-[#6A8AAF] flex-shrink-0 mt-0.5" />
                      <div>
                        <h4 className="text-sm font-medium text-gray-200 mb-2">Ready to Launch</h4>
                        <p className="text-sm text-gray-400">
                          Your campaign is configured with a pre-tested agent. Review the details below and click "Create Campaign" to launch.
                        </p>
                      </div>
                    </div>

                    <div className="space-y-3 mt-4">
                      <div className="flex justify-between items-center py-2 border-b border-[#2A3F5F]">
                        <span className="text-sm text-gray-400">Agent:</span>
                        <span className="text-sm text-gray-100 font-medium">{selectedAgent?.name || 'Selected Agent'}</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-[#2A3F5F]">
                        <span className="text-sm text-gray-400">Voice:</span>
                        <span className="text-sm text-gray-100">{selectedAgent?.voice_config?.voice_name || 'Not set'}</span>
                      </div>
                      <div className="flex justify-between items-center py-2 border-b border-[#2A3F5F]">
                        <span className="text-sm text-gray-400">Leads:</span>
                        <span className="text-sm text-gray-100">{parsedLeads.length} contacts</span>
                      </div>
                      <div className="flex justify-between items-center py-2">
                        <span className="text-sm text-gray-400">Status:</span>
                        <span className="text-sm text-emerald-400 flex items-center gap-1">
                          <CheckCircle className="w-4 h-4" />
                          Agent Tested & Ready
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 5 for new agents only: Call Configuration (hidden for reuse) */}
              {currentStep === 5 && agentMode === 'new' && (
                <div className="space-y-6">
                  <div className="flex items-center gap-2 mb-4">
                    <Phone className="w-5 h-5 text-[#6A8AAF]" />
                    <h3 className="text-lg font-semibold text-gray-100">Call Configuration</h3>
                  </div>

                  {/* Transfer Configuration */}
                  <TransferModeSettings
                    transferMode={transferMode}
                    transferNumber={transferNumber}
                    onTransferModeChange={setTransferMode}
                    onTransferNumberChange={setTransferNumber}
                    callerIdMode={callerIdMode}
                    onCallerIdModeChange={setCallerIdMode}
                  />

                  {/* Call Hours - Visual Group */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5 space-y-4">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="text-sm font-medium text-gray-300 flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#6A8AAF]" />
                        Call Schedule
                      </h4>
                      <div className="group relative">
                        <Info className="w-4 h-4 text-gray-500 cursor-help" />
                        <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                          <p className="text-xs text-gray-300">
                            <strong>Dialing Window</strong>: Set the hours when the AI agent can make outbound calls. Calls will only be placed during these hours in your selected timezone. This ensures you don't contact leads at inappropriate times.
                          </p>
                        </div>
                      </div>
                    </div>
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
                        <div className="flex items-center gap-2 mb-2">
                          <label className="text-sm font-medium text-gray-300">
                            Max Attempts per Lead
                          </label>
                          <div className="group relative">
                            <Info className="w-4 h-4 text-gray-500 cursor-help" />
                            <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                              <p className="text-xs text-gray-300">
                                <strong>Retry Limit</strong>: How many times the AI agent will attempt to reach each lead before marking them as unreachable. For example, '3' means the agent will try calling up to 3 times before giving up.
                              </p>
                            </div>
                          </div>
                        </div>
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
                        <div className="flex items-center gap-2 mb-2">
                          <label className="text-sm font-medium text-gray-300">
                            Minutes Between Attempts
                          </label>
                          <div className="group relative">
                            <Info className="w-4 h-4 text-gray-500 cursor-help" />
                            <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                              <p className="text-xs text-gray-300">
                                <strong>Cooling Period</strong>: The minimum wait time between retry attempts for the same lead. This prevents the AI from calling the same person too frequently. For example, '60' means waiting at least 1 hour before trying again.
                              </p>
                            </div>
                          </div>
                        </div>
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

                  {/* Timezone Selection */}
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <label className="text-sm font-medium text-gray-300">
                        Timezone
                      </label>
                      <div className="group relative">
                        <Info className="w-4 h-4 text-gray-500 cursor-help" />
                        <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                          <p className="text-xs text-gray-300">
                            <strong>Campaign Timezone</strong>: The timezone used to determine when to make calls based on your Call Schedule. Select the timezone where most of your leads are located.
                          </p>
                        </div>
                      </div>
                    </div>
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
                <div className="p-4 bg-[#1A2332] border rounded-xl"
                     style={{
                       borderColor: error.startsWith('PAYMENT_METHOD_REQUIRED:') ? 'rgb(251, 146, 60)' : 'rgba(239, 68, 68, 0.5)'
                     }}>
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5"
                                style={{
                                  color: error.startsWith('PAYMENT_METHOD_REQUIRED:') ? 'rgb(251, 146, 60)' : 'rgb(248, 113, 113)'
                                }} />
                    <div className="flex-1">
                      <p className="text-sm"
                         style={{
                           color: error.startsWith('PAYMENT_METHOD_REQUIRED:') ? 'rgb(254, 215, 170)' : 'rgb(248, 113, 113)'
                         }}>
                        {error.startsWith('PAYMENT_METHOD_REQUIRED:') ? error.slice(24) : error}
                      </p>
                      {error.startsWith('PAYMENT_METHOD_REQUIRED:') && (
                        <a
                          href="/billing"
                          onClick={(e) => {
                            e.preventDefault();
                            onClose();
                            window.location.href = '/billing';
                          }}
                          className="inline-block mt-2 text-sm font-medium text-orange-300 hover:text-orange-200 underline"
                        >
                          Go to Billing →
                        </a>
                      )}
                    </div>
                  </div>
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
                    onClick={() => {
                      // Handle back button based on agent mode
                      if (currentStep === 2) {
                        // Going back to agent mode/selection from Voice (new) or Scheduling (reuse)
                        setAgentMode(null);
                        setCurrentStep(1);
                      } else {
                        setCurrentStep(currentStep - 1);
                      }
                    }}
                    className="px-6 py-2.5 text-gray-300 hover:text-gray-100 bg-[#2A3F5F]/50 
                             hover:bg-[#2A3F5F] border border-[#3D5573] hover:border-[#5B7A9F]
                             rounded-xl transition-all duration-200 font-medium hover:scale-105"
                  >
                    Previous
                  </button>
                )}
                
                {/* Determine if this is the final step */}
                {(() => {
                  const finalStep = agentMode === 'reuse' ? 3 : 5;
                  const isValidStep1 = currentStep === 1 && (agentMode === null || (agentMode === 'reuse' && !selectedAgent));
                  const isValidStep2New = currentStep === 2 && agentMode === 'new' && !selectedVoice;
                  const isValidStep2Reuse = currentStep === 2 && agentMode === 'reuse' && (!name.trim() || !targetAudience.trim() || parsedLeads.length === 0);
                  const isValidStep3New = currentStep === 3 && agentMode === 'new' && (!name.trim() || !targetAudience.trim());
                  const isValidStep4New = currentStep === 4 && agentMode === 'new' && parsedLeads.length === 0;
                  
                  return currentStep < finalStep ? (
                    <button
                      type="button"
                      onClick={() => {
                        // Validate agent selection at step 1 for reuse mode
                        if (currentStep === 1 && agentMode === 'reuse' && !selectedAgent) {
                          setError('Please select an agent from your library');
                          return;
                        }
                        
                        // Validate voice selection at step 2 for new agents
                        if (currentStep === 2 && agentMode === 'new' && !selectedVoice) {
                          setError('Please select a voice for your AI agent');
                          return;
                        }
                        
                        // Clear any previous errors
                        setError(null);
                        
                        // Advance to next step
                        if (currentStep === 1 && agentMode === 'reuse' && selectedAgent) {
                          setCurrentStep(2);
                        } else {
                          setCurrentStep(currentStep + 1);
                        }
                      }}
                      disabled={isValidStep1 || isValidStep2New || isValidStep2Reuse || isValidStep3New || isValidStep4New}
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
                      disabled={loading || 
                               (agentMode === 'new' && (!name.trim() || !targetAudience.trim() || (transferMode === 'phone' && !transferNumber.trim()))) ||
                               (agentMode === 'reuse' && (!selectedAgent || !name.trim() || !targetAudience.trim() || (transferMode === 'phone' && !transferNumber.trim())))}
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
                  );
                })()}
              </div>
            </div>
          </div>
        </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  return createPortal(modalContent, document.body);
}