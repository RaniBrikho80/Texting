import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Target, Phone, Zap, Sparkles, Building2, Calendar, Upload, AlertCircle, CheckCircle, Info, Mic, FileText, MessageSquare, Gauge } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { TransferModeSettings } from './TransferModeSettings';
import { VoiceCard, type Voice } from './voice/VoiceCard';
import { AgentLibraryGrid } from './AgentLibraryGrid';
import { useVoicePlayer } from '../hooks/useVoicePlayer';
import { getVoiceAsset } from '../config/voiceAssets';
import { CampaignIntakeChatbot } from './CampaignIntakeChatbot';
import { IntakeData } from '../types/campaign-intake.types';
import { WeeklyCallSchedule, WeeklyScheduleData, getDefaultSchedule, getSimpleScheduleFromWeekly } from './WeeklyCallSchedule';

interface CreateCampaignModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function CreateCampaignModal({ isOpen, onClose, onSuccess }: CreateCampaignModalProps) {
  const { organization } = useOrganization();
  const { isMasterAdmin } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  
  // Voice player hook
  const voicePlayer = useVoicePlayer({
    onEnded: () => setPlayingVoiceId(null),
  });
  
  // Quick Form mode for master admins (vs AI Assistant chatbot)
  const [intakeMode, setIntakeMode] = useState<'assistant' | 'quickForm'>('assistant');
  
  // Campaign Details
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  
  // Industry-Specific Fields (populated by AI Intake Chatbot in Step 3)
  const [targetAudience, setTargetAudience] = useState('');
  
  // Scheduling - Remove these as they're not in the current backend API
  // Using dialing_window fields instead based on actual backend implementation
  
  // Call Settings - align with backend CampaignService field names
  const [weeklySchedule, setWeeklySchedule] = useState<WeeklyScheduleData>(getDefaultSchedule());
  const [maxAttempts, setMaxAttempts] = useState(3);
  const [attemptSpacing, setAttemptSpacing] = useState(60);
  const [autoFlagThreshold] = useState(3);
  const [dialRate, setDialRate] = useState(1);
  const [cpsBudget, setCpsBudget] = useState<{ cps_limit: number; available_cps: number; used_cps: number } | null>(null);
  const [timezone, setTimezone] = useState('America/New_York');
  const [transferMode, setTransferMode] = useState<'softphone' | 'phone'>('phone');
  const [transferNumber, setTransferNumber] = useState('');
  const [warmTransferEnabled, setWarmTransferEnabled] = useState(false);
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
  
  // Scheduled Launch Features
  const [scheduledLaunchDate, setScheduledLaunchDate] = useState('');
  const [scheduledLaunchTime, setScheduledLaunchTime] = useState('');
  const [autoStartEnabled, setAutoStartEnabled] = useState(false);
  
  // Form State
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // AI Intake Chatbot State - tracks if chatbot has collected data
  const [, setIntakeCompleted] = useState(false);
  const [, setIntakeData] = useState<IntakeData | null>(null);
  const [campaignTone, setCampaignTone] = useState('');
  const [complianceNotes, setComplianceNotes] = useState('');
  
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

  // Lock body scroll when modal is open to prevent background scrolling
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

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

  // Fetch CPS budget when modal opens
  useEffect(() => {
    const fetchCpsBudget = async () => {
      if (!isOpen || !organization?.id) return;
      
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/cps-budget`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organization.id
            }
          }
        );
        
        if (response.ok) {
          const data = await response.json();
          setCpsBudget(data);
          // Set default dial rate to 1 or max available if less than 1
          if (data.available_cps < dialRate) {
            setDialRate(Math.min(1, data.available_cps));
          }
        }
      } catch (error) {
        console.error('Error fetching CPS budget:', error);
      }
    };
    
    fetchCpsBudget();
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

  // Auto-detect timezone from browser
  useEffect(() => {
    if (!isOpen) return;
    
    try {
      const browserTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (browserTimezone) {
        console.log('Detected timezone from browser:', browserTimezone);
        setTimezone(browserTimezone);
      }
    } catch (error) {
      console.log('Could not auto-detect timezone, using default:', error);
    }
  }, [isOpen]);

  const handleVoiceSelect = (voice: Voice) => {
    setSelectedVoice(voice);
    setVoiceConfig({
      voice_id: voice.voice_id,
      voice_name: voice.name
    });
  };

  // Handle voice play toggle - uses Ultravox voice preview API
  const handlePlayToggle = (voice: Voice) => {
    if (playingVoiceId === voice.id && voicePlayer.isPlaying) {
      voicePlayer.pause();
      setPlayingVoiceId(null);
    } else {
      if (playingVoiceId && playingVoiceId !== voice.id) {
        voicePlayer.stop();
      }
      setPlayingVoiceId(voice.id);
      // Use the Ultravox voice preview API
      voicePlayer.playVoicePreview(voice.voice_id);
    }
  };

  const handleIntakeComplete = (data: IntakeData) => {
    console.log('[CreateCampaign] AI Intake completed:', data);
    setIntakeData(data);
    setIntakeCompleted(true);
    
    setName(data.suggestedTitle || '');
    setDescription(data.summary || '');
    setTargetAudience(data.extractedInfo.targetAudience || '');
    setCampaignTone(data.extractedInfo.tone || '');
    setComplianceNotes(data.extractedInfo.complianceNotes || '');
    
    setCurrentStep(4);
  };

  const handleIntakeCancel = () => {
    setCurrentStep(1);
    setAgentMode(null);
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

      // Validate dial rate against CPS budget
      if (cpsBudget && dialRate > cpsBudget.available_cps) {
        throw new Error(`Dial rate (${dialRate} CPS) exceeds available budget (${cpsBudget.available_cps.toFixed(1)} CPS). Please reduce the dial rate.`);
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

      // Validate weekly schedule - at least one day must be enabled
      const enabledDays = Object.values(weeklySchedule).filter((day: any) => day.enabled);
      if (enabledDays.length === 0) {
        throw new Error('At least one day must be enabled in the call schedule');
      }

      // Extract simple schedule from weekly schedule for backend compatibility
      const simpleSchedule = getSimpleScheduleFromWeekly(weeklySchedule);
      
      // Build campaign data based on agent mode
      const campaignData: any = {
        name,
        description,
        max_attempts: maxAttempts,
        attempt_spacing_minutes: attemptSpacing,
        dialing_window_start: simpleSchedule.start + ':00', // Backend expects HH:mm:ss format
        dialing_window_end: simpleSchedule.end + ':00',
        dialing_window_timezone: timezone,
        weekly_schedule: weeklySchedule, // Full weekly schedule for future backend support
        auto_flag_attempts_threshold: autoFlagThreshold,
        transfer_mode: transferMode,
        transfer_phone_number: transferMode === 'phone' ? transferNumber.replace(/\D/g, '') : null,
        warm_transfer_enabled: transferMode === 'phone' ? warmTransferEnabled : false,
        auto_flag_non_responsive: true,
        voice_config: voiceConfig,
        caller_id_mode: callerIdMode,
        dial_rate: dialRate,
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
        setLeadListUploading(true);
        try {
          await uploadParsedLeads(result.campaign.id);
        } catch (uploadError) {
          console.error('Error uploading leads:', uploadError);
          setLeadListUploading(false);
          throw new Error(`Campaign created, but lead upload failed: ${uploadError instanceof Error ? uploadError.message : 'Unknown error'}. Please try uploading leads manually.`);
        }
        setLeadListUploading(false);
      }

      onSuccess();
      resetForm();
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
    
    console.log(`[uploadParsedLeads] Uploading ${formattedLeads.length} leads in single request (backend handles internal batching)`);
    
    // Send all leads in one request - backend handles internal batching
    const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaignId}/leads`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'X-Organization-ID': organization.id,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ leads: formattedLeads })
    });
    
    if (!response.ok) {
      let errorMessage = `Failed to upload leads (HTTP ${response.status})`;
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
    
    const result = await response.json();
    console.log(`Successfully uploaded ${result.leads?.uploaded || formattedLeads.length} AI-parsed leads to campaign`);
  };

  const resetForm = () => {
    setName('');
    setDescription('');
    setTargetAudience('');
    setWeeklySchedule(getDefaultSchedule());
    setMaxAttempts(3);
    setAttemptSpacing(60);
    setDialRate(1);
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
    setAgentMode(null);
    setSelectedAgent(null);
    setSelectedVoice(null);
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
            onClick={() => {
              resetForm();
              onClose();
            }}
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
              onClick={() => {
                resetForm();
                onClose();
              }}
              className="p-2 text-gray-400 hover:text-gray-200 rounded-lg hover:bg-[#2A3F5F]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Enhanced Progress Indicator - Hidden on step 1 */}
          {currentStep > 1 && (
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
          )}

          {/* Scrollable Content */}
          <div ref={scrollContainerRef} className={`flex-1 min-h-0 flex flex-col ${currentStep === 3 && agentMode === 'new' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
            <form onSubmit={handleSubmit} className={`p-6 flex-1 flex flex-col ${currentStep === 3 && agentMode === 'new' ? 'min-h-0 overflow-hidden' : 'space-y-6'}`}>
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
                <div className="h-full flex flex-col">
                  {/* Agent Mode Cards - Full Height */}
                  <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Configure New Agent Card */}
                    <button
                      type="button"
                      onClick={() => {
                        setAgentMode('new');
                        setCurrentStep(2);
                      }}
                      className="relative overflow-hidden rounded-2xl transition-all duration-300 hover:scale-[1.02]
                               group cursor-pointer text-left border-2 border-transparent hover:border-cyan-500/50
                               shadow-lg hover:shadow-2xl hover:shadow-cyan-500/20"
                    >
                      {/* Background Image */}
                      <div className="absolute inset-0">
                        <img 
                          src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/ai_robot_construction_hologram.png" 
                          alt="Configure New Agent"
                          className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-105 transition-all duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/70 to-transparent" />
                      </div>
                      
                      {/* Content Overlay */}
                      <div className="relative h-full flex flex-col justify-end p-8">
                        <div className="flex items-center gap-4 mb-4">
                          <div className="w-16 h-16 bg-gradient-to-br from-cyan-500 to-blue-600 
                                       rounded-2xl flex items-center justify-center group-hover:scale-110 
                                       transition-transform shadow-lg shadow-cyan-500/30">
                            <Sparkles className="w-8 h-8 text-white" />
                          </div>
                          <div>
                            <h4 className="text-2xl font-bold text-white group-hover:text-cyan-300 transition-colors">
                              Configure New Agent
                            </h4>
                            <p className="text-cyan-400/80 text-sm font-medium">Build from scratch</p>
                          </div>
                        </div>
                        <p className="text-gray-300 text-base leading-relaxed">
                          Set up a new AI agent with custom voice, script, and call configuration tailored for this campaign.
                        </p>
                      </div>
                    </button>

                    {/* Use Previous Agent Card */}
                    <button
                      type="button"
                      onClick={() => setAgentMode('reuse')}
                      className="relative overflow-hidden rounded-2xl transition-all duration-300 hover:scale-[1.02]
                               group cursor-pointer text-left border-2 border-transparent hover:border-blue-500/50
                               shadow-lg hover:shadow-2xl hover:shadow-blue-500/20"
                    >
                      {/* Background Image */}
                      <div className="absolute inset-0">
                        <img 
                          src="https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/ai_agent_library_hologram.png" 
                          alt="Use Previous Agent"
                          className="w-full h-full object-cover opacity-60 group-hover:opacity-80 group-hover:scale-105 transition-all duration-500"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/70 to-transparent" />
                      </div>
                      
                      {/* Content Overlay */}
                      <div className="relative h-full flex flex-col justify-end p-8">
                        <div className="flex items-center gap-4 mb-4">
                          <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 
                                       rounded-2xl flex items-center justify-center group-hover:scale-110 
                                       transition-transform shadow-lg shadow-blue-500/30">
                            <CheckCircle className="w-8 h-8 text-white" />
                          </div>
                          <div>
                            <h4 className="text-2xl font-bold text-white group-hover:text-blue-300 transition-colors">
                              Use Previous Agent
                            </h4>
                            <p className="text-blue-400/80 text-sm font-medium">Select from library</p>
                          </div>
                        </div>
                        <p className="text-gray-300 text-base leading-relaxed">
                          Select a pre-configured, tested agent from your library to speed up campaign launch.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Premium Holographic Agent Library (when reuse mode is selected) */}
              {currentStep === 1 && agentMode === 'reuse' && (
                <div className="h-full flex flex-col">
                  {savedAgents.length > 0 ? (
                    <AgentLibraryGrid
                      agents={savedAgents}
                      loading={loadingAgents}
                      onSelectAgent={handleAgentSelect}
                      onViewDetails={(agentId) => {
                        const agent = savedAgents.find(a => a.id === agentId);
                        if (agent) handleAgentSelect(agent);
                      }}
                      onDelete={handleAgentDelete}
                      isMasterAdmin={false}
                    />
                  ) : loadingAgents ? (
                    <div className="flex items-center justify-center py-12">
                      <div className="w-12 h-12 border-4 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
                    </div>
                  ) : (
                    <div className="p-12 bg-slate-800/60 backdrop-blur-xl border-2 border-dashed border-slate-700/40 rounded-2xl text-center">
                      <div className="w-20 h-20 bg-slate-700/60 backdrop-blur-xl border border-slate-600/40 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Sparkles className="w-10 h-10 text-slate-400" />
                      </div>
                      <h4 className="text-xl font-bold text-white mb-2">No AI Agents Yet</h4>
                      <p className="text-slate-400 mb-6">Create your first AI agent to start building your holographic library</p>
                      <button
                        type="button"
                        onClick={() => {
                          setAgentMode('new');
                          setCurrentStep(2);
                        }}
                        className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500
                                 text-white font-medium rounded-xl transition-all duration-200
                                 shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40"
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

              {/* Step 3: AI Campaign Setup Assistant OR Quick Form (for new agents) */}
              {currentStep === 3 && agentMode === 'new' && organization?.id && (
                <div className="flex-1 flex flex-col min-h-0 -mx-6 -mb-6">
                  {/* Master Admin Mode Toggle */}
                  {isMasterAdmin && (
                    <div className="px-6 pt-4 pb-2 border-b border-[#3D5573]/50 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-gray-400">Setup Mode:</span>
                        <div className="flex items-center bg-[#1A2332] rounded-lg p-1 gap-1">
                          <button
                            type="button"
                            onClick={() => setIntakeMode('assistant')}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                              intakeMode === 'assistant'
                                ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
                                : 'text-gray-400 hover:text-gray-300'
                            }`}
                          >
                            <MessageSquare className="w-4 h-4" />
                            AI Assistant
                          </button>
                          <button
                            type="button"
                            onClick={() => setIntakeMode('quickForm')}
                            className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                              intakeMode === 'quickForm'
                                ? 'bg-gradient-to-r from-orange-500 to-red-500 text-white'
                                : 'text-gray-400 hover:text-gray-300'
                            }`}
                          >
                            <FileText className="w-4 h-4" />
                            Quick Form
                          </button>
                        </div>
                      </div>
                      <span className="text-xs text-gray-500">Master Admin</span>
                    </div>
                  )}
                  
                  {/* AI Assistant Mode (Chatbot) */}
                  {intakeMode === 'assistant' && (
                    <CampaignIntakeChatbot
                      organizationId={organization.id}
                      onComplete={handleIntakeComplete}
                      onCancel={handleIntakeCancel}
                      embedded={true}
                    />
                  )}
                  
                  {/* Quick Form Mode - Orange/Red Branding with Glass-Morphism */}
                  {intakeMode === 'quickForm' && (
                    <div className="flex-1 overflow-y-auto p-6 space-y-6 relative">
                      {/* Ambient Background Glow */}
                      <div className="absolute inset-0 pointer-events-none overflow-hidden">
                        <div 
                          className="absolute top-10 right-10 w-64 h-64 rounded-full opacity-30 blur-3xl"
                          style={{ background: 'radial-gradient(circle, rgba(249, 115, 22, 0.15) 0%, transparent 70%)' }}
                        />
                        <div 
                          className="absolute bottom-20 left-10 w-48 h-48 rounded-full opacity-20 blur-3xl"
                          style={{ background: 'radial-gradient(circle, rgba(239, 68, 68, 0.12) 0%, transparent 70%)' }}
                        />
                      </div>
                      
                      <div className="relative z-10 bg-slate-900/60 backdrop-blur-xl border border-orange-500/20 rounded-2xl p-6 shadow-xl">
                        {/* Header with Icon */}
                        <div className="flex items-center gap-3 mb-5">
                          <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-red-500 rounded-xl flex items-center justify-center shadow-lg">
                            <Zap className="w-5 h-5 text-white" />
                          </div>
                          <div>
                            <h3 className="text-lg font-semibold text-white">Quick Campaign Setup</h3>
                            <p className="text-sm text-slate-400">Fast-track your campaign with key details</p>
                          </div>
                        </div>
                        
                        {/* Campaign Name */}
                        <div className="mb-5">
                          <label className="block text-sm font-medium text-slate-300 mb-2">
                            Campaign Name <span className="text-orange-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g., Q1 Solar Lead Outreach"
                            className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl
                                     text-white placeholder-slate-500 focus:border-orange-500/60 focus:ring-1 focus:ring-orange-500/30 focus:outline-none transition-all"
                          />
                        </div>
                        
                        {/* Description */}
                        <div className="mb-5">
                          <label className="block text-sm font-medium text-slate-300 mb-2">
                            Campaign Description
                          </label>
                          <textarea
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Brief description of this campaign's purpose..."
                            rows={2}
                            className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl
                                     text-white placeholder-slate-500 focus:border-orange-500/60 focus:ring-1 focus:ring-orange-500/30 focus:outline-none transition-all resize-none"
                          />
                        </div>
                        
                        {/* Target Audience */}
                        <div className="mb-5">
                          <label className="block text-sm font-medium text-slate-300 mb-2">
                            Target Audience <span className="text-orange-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={targetAudience}
                            onChange={(e) => setTargetAudience(e.target.value)}
                            placeholder="e.g., Homeowners in Florida interested in solar"
                            className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl
                                     text-white placeholder-slate-500 focus:border-orange-500/60 focus:ring-1 focus:ring-orange-500/30 focus:outline-none transition-all"
                          />
                        </div>
                        
                        {/* Campaign Tone */}
                        <div className="mb-5">
                          <label className="block text-sm font-medium text-slate-300 mb-2">
                            Campaign Tone
                          </label>
                          <select
                            value={campaignTone}
                            onChange={(e) => setCampaignTone(e.target.value)}
                            className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl
                                     text-white focus:border-orange-500/60 focus:ring-1 focus:ring-orange-500/30 focus:outline-none transition-all cursor-pointer"
                          >
                            <option value="" className="bg-slate-800">Select a tone...</option>
                            <option value="professional" className="bg-slate-800">Professional</option>
                            <option value="friendly" className="bg-slate-800">Friendly</option>
                            <option value="casual" className="bg-slate-800">Casual</option>
                            <option value="urgent" className="bg-slate-800">Urgent</option>
                            <option value="consultative" className="bg-slate-800">Consultative</option>
                          </select>
                        </div>
                        
                        {/* Compliance Notes */}
                        <div>
                          <label className="block text-sm font-medium text-slate-300 mb-2">
                            Compliance Notes
                          </label>
                          <textarea
                            value={complianceNotes}
                            onChange={(e) => setComplianceNotes(e.target.value)}
                            placeholder="Any regulatory or compliance requirements to follow..."
                            rows={2}
                            className="w-full px-4 py-3 bg-slate-800/60 border border-slate-600/40 rounded-xl
                                     text-white placeholder-slate-500 focus:border-orange-500/60 focus:ring-1 focus:ring-orange-500/30 focus:outline-none transition-all resize-none"
                          />
                        </div>
                      </div>
                    </div>
                  )}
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

                  {/* Warm Transfer Toggle - Only show when phone transfer mode is selected */}
                  {agentMode === 'reuse' && transferMode === 'phone' && (
                    <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-medium text-gray-300">Warm Transfer (AI Briefing)</h4>
                            <div className="group relative">
                              <Info className="w-4 h-4 text-gray-500 cursor-help" />
                              <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-80 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                                <p className="text-xs text-gray-300">
                                  <strong>Warm Transfer</strong>: When enabled, the AI will briefly call your sales rep first to provide a quick briefing about the lead before connecting them. This helps your rep be prepared for the conversation.
                                </p>
                              </div>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">AI briefs your rep before connecting the lead</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setWarmTransferEnabled(!warmTransferEnabled)}
                          className={`relative w-14 h-8 rounded-full transition-colors duration-200 ${
                            warmTransferEnabled ? 'bg-cyan-500' : 'bg-slate-600'
                          }`}
                        >
                          <div
                            className={`absolute top-1 w-6 h-6 bg-white rounded-full shadow-md transition-transform duration-200 ${
                              warmTransferEnabled ? 'translate-x-7' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Call Schedule for reuse mode */}
                  {agentMode === 'reuse' && (
                    <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5">
                      <WeeklyCallSchedule 
                        schedule={weeklySchedule}
                        onChange={setWeeklySchedule}
                      />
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

                  {/* Dial Rate Control */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5 space-y-4">
                    <h4 className="text-sm font-medium text-gray-300 flex items-center gap-2">
                      <Gauge className="w-4 h-4 text-orange-500" />
                      Dial Rate (Calls Per Second)
                    </h4>
                    
                    {cpsBudget && (
                      <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-400">Organization CPS Budget</span>
                          <span className="text-white font-medium">
                            {cpsBudget.used_cps.toFixed(1)} / {cpsBudget.cps_limit} CPS used
                          </span>
                        </div>
                        <div className="h-2 bg-[#2A3F5F] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              (cpsBudget.used_cps / cpsBudget.cps_limit) * 100 > 90 ? 'bg-red-500' : 
                              (cpsBudget.used_cps / cpsBudget.cps_limit) * 100 > 70 ? 'bg-amber-500' : 
                              'bg-green-500'
                            }`}
                            style={{ width: `${Math.min((cpsBudget.used_cps / cpsBudget.cps_limit) * 100, 100)}%` }}
                          />
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-500">Used by other campaigns: {cpsBudget.used_cps.toFixed(1)}</span>
                          <span className="text-green-400">Available: {cpsBudget.available_cps.toFixed(1)} CPS</span>
                        </div>
                      </div>
                    )}
                    
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <label className="text-sm font-medium text-gray-300">
                          Campaign Dial Rate
                        </label>
                        <div className="group relative">
                          <Info className="w-4 h-4 text-gray-500 cursor-help" />
                          <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-72 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                            <p className="text-xs text-gray-300">
                              <strong>Calls Per Second (CPS)</strong>: Controls how fast the AI agent dials leads. Higher values = more calls per second. Must fit within your organization's CPS budget.
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="1"
                          max={Math.max(Math.floor(cpsBudget?.available_cps || 1), 1)}
                          step="1"
                          value={dialRate}
                          onChange={(e) => {
                            const maxCps = Math.floor(cpsBudget?.available_cps || 1);
                            const newRate = Math.min(parseInt(e.target.value), maxCps);
                            setDialRate(Math.max(1, newRate));
                          }}
                          className="flex-1 h-2 bg-[#2A3F5F] rounded-lg appearance-none cursor-pointer accent-orange-500"
                        />
                        <input
                          type="number"
                          min="1"
                          max={Math.max(Math.floor(cpsBudget?.available_cps || 100), 100)}
                          step="1"
                          value={dialRate}
                          onChange={(e) => {
                            const maxCps = Math.floor(cpsBudget?.available_cps || 100);
                            const newRate = Math.min(parseInt(e.target.value) || 1, maxCps);
                            setDialRate(Math.max(1, newRate));
                          }}
                          className="w-20 px-3 py-2 bg-[#2A3F5F]/50 border border-[#3D5573] rounded-lg text-white text-center"
                        />
                      </div>
                      <p className="text-xs text-gray-500 mt-2">
                        {dialRate} calls per second
                      </p>
                    </div>
                  </div>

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
                    
                    <div 
                      className={`border-2 border-dashed border-[#3D5573] rounded-xl p-6 text-center bg-[#1A2332]/30 cursor-pointer hover:border-[#4D6583] transition-colors ${isParsingAI ? 'pointer-events-none opacity-50' : ''}`}
                      onClick={() => {
                        if (!isParsingAI && fileInputRef.current) {
                          fileInputRef.current.click();
                        }
                      }}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv,.xlsx,.xls,.tsv,.txt"
                        onChange={handleLeadListUpload}
                        className="hidden"
                        disabled={isParsingAI}
                      />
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

                  {/* Warm Transfer Toggle - Only show when phone transfer mode is selected */}
                  {transferMode === 'phone' && (
                    <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <h4 className="text-sm font-medium text-gray-300">Warm Transfer (AI Briefing)</h4>
                            <div className="group relative">
                              <Info className="w-4 h-4 text-gray-500 cursor-help" />
                              <div className="absolute left-0 bottom-full mb-2 hidden group-hover:block w-80 p-3 bg-[#1A2332] border border-[#3D5573] rounded-lg shadow-xl z-50">
                                <p className="text-xs text-gray-300">
                                  <strong>Warm Transfer</strong>: When enabled, the AI will briefly call your sales rep first to provide a quick briefing about the lead before connecting them. This helps your rep be prepared for the conversation.
                                </p>
                              </div>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mt-1">AI briefs your rep before connecting the lead</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setWarmTransferEnabled(!warmTransferEnabled)}
                          className={`relative w-14 h-8 rounded-full transition-colors duration-200 ${
                            warmTransferEnabled ? 'bg-cyan-500' : 'bg-slate-600'
                          }`}
                        >
                          <div
                            className={`absolute top-1 w-6 h-6 bg-white rounded-full shadow-md transition-transform duration-200 ${
                              warmTransferEnabled ? 'translate-x-7' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Call Schedule - Visual Group */}
                  <div className="bg-[#1A2332] border border-[#3D5573] rounded-xl p-5">
                    <WeeklyCallSchedule 
                      schedule={weeklySchedule}
                      onChange={setWeeklySchedule}
                    />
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
                onClick={() => {
                  resetForm();
                  onClose();
                }}
                className="px-6 py-2.5 text-gray-300 hover:text-gray-100 bg-[#2A3F5F]/50 
                         hover:bg-[#2A3F5F] border border-[#3D5573] hover:border-[#5B7A9F]
                         rounded-xl transition-all duration-200 font-medium hover:scale-105"
              >
                Cancel
              </button>
              
              <div className="flex gap-3">
                {(currentStep > 1 || (currentStep === 1 && agentMode === 'reuse')) && (
                  <button
                    type="button"
                    onClick={() => {
                      // Handle back button based on agent mode and step
                      if (currentStep === 1 && agentMode === 'reuse') {
                        // Going back from agent library to mode selection
                        setAgentMode(null);
                        setSelectedAgent(null);
                      } else if (currentStep === 2) {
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
                  // Step 3: In assistant mode, chatbot handles navigation. In quickForm mode, require name & targetAudience
                  const isValidStep3New = currentStep === 3 && agentMode === 'new' && (
                    intakeMode === 'assistant' || // Disable in assistant mode (chatbot handles it)
                    (intakeMode === 'quickForm' && (!name.trim() || !targetAudience.trim())) // Enable when form is filled
                  );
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