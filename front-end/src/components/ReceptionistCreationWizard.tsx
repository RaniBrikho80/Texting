import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, ArrowLeft, CheckCircle2, Sparkles, Settings, Mic, Bot, User, AlertCircle, MessageSquare, Clock } from 'lucide-react';
import { VoiceCard } from './voice/VoiceCard';
import type { Voice as VoiceModalVoice } from './voice/VoiceCard';
import { useVoicePlayer } from '../hooks/useVoicePlayer';
import { PersonalityStep } from './PersonalityStep';
import { PhoneNumberStep } from './PhoneNumberStep';
import { ConfigurationStep } from './ConfigurationStep';
import { AIConsultationStep } from './AIConsultationStep';
import { BusinessHoursStep } from './BusinessHoursStep';
import type { BehaviorMode } from './TimeGridSelector';
import { useWizardNavigation, useNavigationGuard } from '../contexts/WizardNavigationContext';

interface Voice {
  id: string;
  voice_id: string;
  name: string;
  gender: 'male' | 'female';
  age: number;
  description: string;
  language: string;
  personality_traits: {
    traits: string[];
  };
  is_active: boolean;
}

interface IndustryDefaults {
  defaultPrompt: string;
  defaultVoiceId: string;
  greetingVariations: string[];
}

interface AfterHoursSettings {
  action: 'voicemail' | 'custom_message' | 'transfer' | 'ai_available';
  customMessage?: string;
  transferNumber?: string;
}

interface VIPNumber {
  id: string;
  phone_number: string;
  name?: string;
  transfer_to: string;
  transfer_to_name?: string;
  notes?: string;
  is_active: boolean;
}

interface BusinessLineSettings {
  originalBusinessLine?: string;
  humanTransferNumber?: string;
  transferExtension?: string;
  transferMethod?: 'direct' | 'extension' | 'ring_group' | 'cell';
  routingMode?: 'forward' | 'direct';
}

interface CreateReceptionistData {
  name: string;
  voiceId: string;
  prompt: string;
  greetingVariations: string[];
  transferSettings: {
    transferTimeout: number;
    voicemailEnabled: boolean;
  };
  businessHours: {
    [key: string]: {
      open?: string;
      close?: string;
      closed: boolean;
    };
  };
  businessHoursGrid?: boolean[][];
  receptionistOperationHoursGrid?: boolean[][];
  behaviorSchedule?: BehaviorMode[][];
  afterHoursSettings?: AfterHoursSettings;
  useIndustryDefaults: boolean;
  selectedPhoneNumber?: string;
  selectedPhoneId?: string;
  phoneBookData?: any;
  contextMemoryEnabled?: boolean;
  vipTransfersEnabled?: boolean;
  vipNumbers?: VIPNumber[];
  transcriptSummaryEnabled?: boolean;
  enableCallRecording?: boolean;
  intakeSessionId?: string;
  businessLineSettings?: BusinessLineSettings;
}

interface WizardStep {
  id: string;
  title: string;
  subtitle: string;
  icon: React.ComponentType<any>;
}

const WIZARD_STEPS: WizardStep[] = [
  {
    id: 'voice',
    title: 'Select Voice',
    subtitle: 'Choose the perfect voice for your brand',
    icon: Mic
  },
  {
    id: 'name',
    title: 'Name Your Receptionist',
    subtitle: 'Give your AI assistant a friendly name',
    icon: Sparkles
  },
  {
    id: 'ai_consultation',
    title: 'AI Consultation',
    subtitle: 'Let our AI learn about your business',
    icon: MessageSquare
  },
  {
    id: 'configuration',
    title: 'Configure Settings',
    subtitle: 'Fine-tune advanced behaviors',
    icon: Settings
  },
  {
    id: 'business_hours',
    title: 'Business Hours',
    subtitle: 'Set operating hours and after-hours behavior',
    icon: Clock
  },
  {
    id: 'phone',
    title: 'Phone & Summary',
    subtitle: 'Select phone number and review settings',
    icon: Bot
  }
];

interface ReceptionistCreationWizardProps {
  organization: any;
  editingReceptionist?: any;
  onClose: () => void;
  onSuccess: (receptionist: any) => void;
  agentType?: 'receptionist' | 'custom';
}

export function ReceptionistCreationWizard({ 
  organization, 
  editingReceptionist,
  onClose, 
  onSuccess,
  agentType = 'receptionist'
}: ReceptionistCreationWizardProps) {
  const isCustomAgent = agentType === 'custom';
  const [currentStep, setCurrentStep] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [industryDefaults, setIndustryDefaults] = useState<IndustryDefaults | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  
  // AI Consultation State - persisted across step navigation
  const [consultationState, setConsultationState] = useState<{
    messages: Array<{ role: 'user' | 'assistant'; content: string; timestamp: string }>;
    sessionId: string | null;
    phase: 'connecting' | 'greeting' | 'chatting' | 'complete';
    extractedData: any;
  }>({
    messages: [],
    sessionId: null,
    phase: 'connecting',
    extractedData: null
  });
  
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

  // Voice player hook
  const voicePlayer = useVoicePlayer({
    onEnded: () => setPlayingVoiceId(null),
  });

  // Navigation guard context - track wizard state for navigation warnings
  const { setWizardState, clearWizardState } = useWizardNavigation();
  const { guardNavigation, shouldBlockNavigation } = useNavigationGuard();

  // Guarded close handler - shows confirmation dialog if user has unsaved progress
  const handleGuardedClose = () => {
    if (shouldBlockNavigation()) {
      guardNavigation(() => {
        onClose();
      });
    } else {
      onClose();
    }
  };

  // Update wizard navigation state when wizard opens/closes or step changes
  useEffect(() => {
    setWizardState({
      isWizardOpen: true,
      currentStep,
      wizardType: isCustomAgent ? 'custom_agent' : 'receptionist',
      hasUnsavedProgress: currentStep >= 2
    });

    return () => {
      clearWizardState();
    };
  }, [currentStep, isCustomAgent, setWizardState, clearWizardState]);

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

  // Mouse tracking for parallax effects - REMOVED TO FIX FLICKERING
  // The constant mouse position updates were causing backdrop-filter re-renders
  // useEffect(() => {
  //   const handleMouseMove = (e: MouseEvent) => {
  //     setMousePosition({
  //       x: (e.clientX / window.innerWidth) * 100,
  //       y: (e.clientY / window.innerHeight) * 100
  //     });
  //   };

  //   if (isOpen) {
  //     window.addEventListener('mousemove', handleMouseMove);
  //     return () => window.removeEventListener('mousemove', handleMouseMove);
  //   }
  // }, [isOpen]);

  const [formData, setFormData] = useState<CreateReceptionistData>({
    name: editingReceptionist?.name || '',
    voiceId: editingReceptionist?.voice_id || '',
    prompt: editingReceptionist?.prompt || '',
    greetingVariations: editingReceptionist?.greeting_variations || [],
    transferSettings: {
      transferTimeout: 30,
      voicemailEnabled: editingReceptionist?.voicemail_enabled ?? true
    },
    businessHours: {
      monday: { open: '09:00', close: '17:00', closed: false },
      tuesday: { open: '09:00', close: '17:00', closed: false },
      wednesday: { open: '09:00', close: '17:00', closed: false },
      thursday: { open: '09:00', close: '17:00', closed: false },
      friday: { open: '09:00', close: '17:00', closed: false },
      saturday: { closed: true },
      sunday: { closed: true }
    },
    afterHoursSettings: {
      action: editingReceptionist?.after_hours_action || 'voicemail',
      customMessage: editingReceptionist?.after_hours_message || '',
      transferNumber: editingReceptionist?.after_hours_transfer_number || ''
    },
    useIndustryDefaults: true,
    contextMemoryEnabled: editingReceptionist?.context_memory_enabled ?? true,
    vipTransfersEnabled: editingReceptionist?.vip_transfers_enabled ?? false,
    transcriptSummaryEnabled: editingReceptionist?.receptionist_config_summary?.transcript_summary_enabled ?? false,
    enableCallRecording: editingReceptionist?.receptionist_config_summary?.enable_call_recording ?? true
  });

  // Check balance requirements when wizard opens (skip check when editing)
  useEffect(() => {
    const checkRequirements = async () => {
      if (!organization?.id || editingReceptionist) {
        setRequirementsCheck(prev => ({ ...prev, loading: false, meetsAllRequirements: true }));
        return;
      }
      
      setRequirementsCheck(prev => ({ ...prev, loading: true }));
      
      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/payments/balance-requirements`,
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
          
          if (!data.hasPaymentMethod) {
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
  }, [organization?.id, editingReceptionist]);

  // Load initial data
  useEffect(() => {
    const loadInitialData = async () => {
      setIsLoading(true);
      try {
        // Fetch voices from API
        const voicesResponse = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/voices`,
          {
            headers: {
              'Authorization': `Bearer ${localStorage.getItem('jwt_token')}`,
              'X-Organization-ID': organization?.id || ''
            }
          }
        );

        let loadedVoices: Voice[] = [];
        if (voicesResponse.ok) {
          const voicesData = await voicesResponse.json();
          loadedVoices = Array.isArray(voicesData) ? voicesData : (voicesData.voices || []);
          console.log('[ReceptionistCreationWizard] Loaded voices from API:', loadedVoices);
        } else {
          console.warn('[ReceptionistCreationWizard] Failed to fetch voices, using fallback');
          // Fallback voices if API fails
          loadedVoices = [
            {
              id: "237e3a96-3330-4857-a702-2ffb4cea3c52",
              voice_id: "Conversationalist-English",
              name: "Kyle",
              gender: "male",
              age: 35,
              description: "Professional male voice with clear articulation",
              language: "en-US",
              personality_traits: {
                traits: ["professional", "confident", "clear", "articulate"]
              },
              is_active: true
            },
            {
              id: "2a643d79-bb04-4a9a-9a60-f013d1a83fc7",
              voice_id: "e5562b04-3d9b-401d-95de-27817ef40083",
              name: "Sophia",
              gender: "female",
              age: 23,
              description: "Friendly female voice with warm tone",
              language: "en-US",
              personality_traits: {
                traits: ["friendly", "warm", "approachable", "energetic"]
              },
              is_active: true
            }
          ];
        }

        // Determine default voice (prefer Sophia for mortgage, Kyle otherwise)
        const defaultVoice = organization?.organization_type === 'mortgage'
          ? loadedVoices.find(v => v.name === 'Kyle') || loadedVoices[0]
          : loadedVoices.find(v => v.name === 'Sophia') || loadedVoices[0];

        const mockDefaults: IndustryDefaults = {
          defaultPrompt: `You are a professional AI receptionist for ${organization?.name || 'our company'}. Your role is to:

- Greet callers warmly and professionally
- Gather information about their needs
- Route calls to the appropriate department
- Take detailed messages when needed
- Provide basic company information

Always maintain a helpful, courteous tone and ensure callers feel valued.`,
          defaultVoiceId: defaultVoice?.id || loadedVoices[0]?.id || '',
          greetingVariations: [
            `Thank you for calling ${organization?.name || 'our company'}, this is your AI assistant. How may I help you today?`,
            `Good morning! You've reached ${organization?.name || 'our company'}. How can I assist you?`,
            `Hello! Thank you for calling ${organization?.name || 'our company'}. What can I do for you today?`
          ]
        };

        setVoices(loadedVoices);
        setIndustryDefaults(mockDefaults);
        
        // Auto-select recommended voice and defaults if not editing
        if (!editingReceptionist && mockDefaults.defaultVoiceId) {
          setFormData(prev => ({
            ...prev,
            voiceId: mockDefaults.defaultVoiceId,
            prompt: mockDefaults.defaultPrompt,
            greetingVariations: mockDefaults.greetingVariations
          }));
        }
      } catch (error) {
        console.error('Failed to load initial data:', error);
        setError('Failed to load voice options');
      } finally {
        setIsLoading(false);
      }
    };

    loadInitialData();
  }, [organization, editingReceptionist]);

  const updateFormData = (updates: Partial<CreateReceptionistData>) => {
    setFormData(prev => ({ ...prev, ...updates }));
  };

  // Ref for scrollable content container
  const contentRef = useRef<HTMLDivElement>(null);

  // Scroll to top when step changes
  useEffect(() => {
    if (contentRef.current) {
      contentRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentStep]);

  const handleNext = async () => {
    if (currentStep < WIZARD_STEPS.length - 1) {
      setIsTransitioning(true);
      await new Promise(resolve => setTimeout(resolve, 150));
      setCurrentStep(prev => prev + 1);
      setIsTransitioning(false);
    }
  };

  const handlePrevious = async () => {
    if (currentStep > 0) {
      setIsTransitioning(true);
      await new Promise(resolve => setTimeout(resolve, 150));
      
      // If going back from AI Consultation step (step 2) to Name step (step 1),
      // reset the consultation state so it starts fresh when the user returns
      // This ensures the AI Consultant uses the updated name if changed
      const AI_CONSULTATION_STEP = 2;
      const NAME_STEP = 1;
      if (currentStep === AI_CONSULTATION_STEP && currentStep - 1 === NAME_STEP) {
        setConsultationState({
          messages: [],
          sessionId: null,
          phase: 'connecting',
          extractedData: null
        });
        // Also clear the intake session ID since we're restarting the consultation
        updateFormData({ intakeSessionId: undefined });
      }
      
      setCurrentStep(prev => prev - 1);
      setIsTransitioning(false);
    }
  };

  const handleCreate = async () => {
    try {
      setIsLoading(true);
      setError(null);
      
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      // Check payment method AND balance requirements before creating receptionist (skip check when editing)
      if (!editingReceptionist) {
        try {
          const requirementsCheck = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/payments/balance-requirements`, {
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
              
              throw new Error(issues.join('. ') + '. Please update your billing settings before creating receptionists.');
            }
          }
        } catch (requirementsError) {
          // Re-throw if it's our formatted error (payment method OR balance requirements)
          if (requirementsError instanceof Error && requirementsError.message.includes('required')) {
            throw requirementsError;
          }
          console.warn('Could not verify balance requirements:', requirementsError);
        }
      }

      if (!formData.selectedPhoneId) {
        throw new Error('Please select a phone number for the receptionist');
      }

      // Auto-inject human transfer number into phone book if provided
      // This ensures AI always has a human fallback contact to transfer to
      let phoneBookDataWithHumanFallback = formData.phoneBookData || {
        entries: [],
        totalEntries: 0,
        categories: 5
      };
      const humanTransferNumber = formData.businessLineSettings?.humanTransferNumber;
      
      if (humanTransferNumber) {
        const existingEntries = phoneBookDataWithHumanFallback?.entries || [];
        
        // Check if human fallback already exists in phone book (by flag)
        const hasExistingHumanFallback = existingEntries.some(
          (entry: any) => entry.is_human_escalation_contact === true
        );
        
        // Check if this exact number already exists (by normalized phone number)
        const normalizePhone = (phone: string) => phone.replace(/\D/g, '');
        const normalizedTransferNumber = normalizePhone(humanTransferNumber);
        const hasExactNumber = existingEntries.some(
          (entry: any) => normalizePhone(entry.phone_number || '') === normalizedTransferNumber
        );
        
        if (hasExistingHumanFallback) {
          // Update the existing human fallback contact with the new number if different
          const updatedEntries = existingEntries.map((entry: any) => {
            if (entry.is_human_escalation_contact === true) {
              // Check if number changed
              if (normalizePhone(entry.phone_number || '') !== normalizedTransferNumber) {
                const transferMethod = formData.businessLineSettings?.transferMethod || 'direct';
                const methodLabels: Record<string, string> = {
                  'direct': 'Direct Line',
                  'cell': 'Cell Phone',
                  'extension': 'Extension',
                  'ring_group': 'Ring Group'
                };
                return {
                  ...entry,
                  name: `Human Fallback (${methodLabels[transferMethod] || 'Direct Line'})`,
                  phone_number: humanTransferNumber,
                  extension: formData.businessLineSettings?.transferExtension || '',
                  notes: 'Auto-updated from Human Transfer Destination settings'
                };
              }
            }
            return entry;
          });
          phoneBookDataWithHumanFallback = {
            ...phoneBookDataWithHumanFallback,
            entries: updatedEntries,
            totalEntries: updatedEntries.length
          };
        } else if (!hasExactNumber) {
          // No human fallback exists and number not already added - create new entry
          const transferMethod = formData.businessLineSettings?.transferMethod || 'direct';
          const methodLabels: Record<string, string> = {
            'direct': 'Direct Line',
            'cell': 'Cell Phone',
            'extension': 'Extension',
            'ring_group': 'Ring Group'
          };
          const contactName = `Human Fallback (${methodLabels[transferMethod] || 'Direct Line'})`;
          
          const humanFallbackEntry = {
            id: `auto-human-fallback-${Date.now()}`,
            name: contactName,
            phone_number: humanTransferNumber,
            extension: formData.businessLineSettings?.transferExtension || '',
            department: '',
            category_id: 'emergency',
            notes: 'Auto-generated from Human Transfer Destination settings',
            is_active: true,
            entry_type: 'employee',
            transfer_circumstances: 'When caller requests to speak with a human or real person',
            is_human_escalation_contact: true,
            created_at: new Date().toISOString()
          };
          
          const updatedEntries = [...existingEntries, humanFallbackEntry];
          phoneBookDataWithHumanFallback = {
            ...phoneBookDataWithHumanFallback,
            entries: updatedEntries,
            totalEntries: updatedEntries.length,
            categories: phoneBookDataWithHumanFallback?.categories || 5
          };
        } else {
          // Exact number exists but not marked as human fallback - mark it
          const updatedEntries = existingEntries.map((entry: any) => {
            if (normalizePhone(entry.phone_number || '') === normalizedTransferNumber) {
              return {
                ...entry,
                is_human_escalation_contact: true,
                transfer_circumstances: entry.transfer_circumstances || 'When caller requests to speak with a human or real person'
              };
            }
            return entry;
          });
          phoneBookDataWithHumanFallback = {
            ...phoneBookDataWithHumanFallback,
            entries: updatedEntries,
            totalEntries: updatedEntries.length
          };
        }
      }

      // Step 1: Create receptionist
      const endpoint = editingReceptionist 
        ? `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${editingReceptionist.id}`
        : `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists`;
      
      const method = editingReceptionist ? 'PUT' : 'POST';

      const response = await fetch(endpoint, {
        method,
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          organizationId: organization.id,
          name: formData.name,
          voice_id: formData.voiceId,
          agentName: formData.name,
          transfer_settings: formData.transferSettings,
          phoneNumber: formData.selectedPhoneId,
          phoneBookData: phoneBookDataWithHumanFallback,
          businessHours: formData.businessHours,
          businessHoursGrid: formData.businessHoursGrid,
          receptionistOperationHoursGrid: formData.receptionistOperationHoursGrid,
          behavior_schedule: formData.behaviorSchedule,
          afterHoursAction: formData.afterHoursSettings?.action || 'voicemail',
          afterHoursMessage: formData.afterHoursSettings?.customMessage,
          afterHoursTransferNumber: formData.afterHoursSettings?.transferNumber,
          voicemailEnabled: formData.transferSettings.voicemailEnabled,
          contextMemoryEnabled: formData.contextMemoryEnabled,
          vipTransfersEnabled: formData.vipTransfersEnabled,
          vipNumbers: formData.vipNumbers,
          transcriptSummaryEnabled: formData.transcriptSummaryEnabled ?? false,
          enableCallRecording: formData.enableCallRecording ?? true,
          agentType: agentType,
          intakeSessionId: formData.intakeSessionId,
          businessLineSettings: formData.businessLineSettings
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to save receptionist');
      }

      const receptionistData = await response.json();
      
      if (!receptionistData.success) {
        throw new Error(receptionistData.error || 'Failed to create receptionist');
      }

      const newReceptionist = receptionistData.agent;
      onSuccess(newReceptionist);
    } catch (error) {
      console.error('Error creating receptionist:', error);
      setError(error instanceof Error ? error.message : 'Failed to create receptionist');
    } finally {
      setIsLoading(false);
    }
  };

  const isFormValid = () => {
    // Step-specific validation
    switch (currentStep) {
      case 0: // Voice Selection
        return formData.voiceId;
      case 1: // Personality/Name
        return formData.name.trim();
      case 2: // AI Consultation
        // Any user can proceed once consultation is complete
        return consultationState.phase === 'complete';
      case 3: // Configuration
        return true; // Configuration step is always valid
      case 4: // Business Hours
        return true; // Business hours step is always valid (has sensible defaults)
      case 5: // Phone Number & Summary
        return formData.selectedPhoneNumber && formData.selectedPhoneId; // Must have both phone number and ID selected
      default:
        return false;
    }
  };

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: {
        duration: 0.6,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    exit: { 
      opacity: 0,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const modalVariants = {
    hidden: { 
      scale: 0.95, 
      opacity: 0,
      y: 20
    },
    visible: { 
      scale: 1, 
      opacity: 1,
      y: 0,
      transition: { 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      scale: 0.95, 
      opacity: 0,
      y: 20,
      transition: { duration: 0.3, ease: "easeIn" }
    }
  };

  const stepContentVariants = {
    initial: { opacity: 0, x: 20 },
    animate: { 
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    },
    exit: { 
      opacity: 0, 
      x: -20,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  // Hide support widget when modal is open
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('receptionist-modal-open', { detail: { isOpen: true } }));
    return () => {
      window.dispatchEvent(new CustomEvent('receptionist-modal-open', { detail: { isOpen: false } }));
    };
  }, []);

  return createPortal(
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 lg:left-80 bg-slate-900 lg:border-l border-slate-700/50 flex flex-col z-[9999] m-0 p-0"
      style={{ margin: 0, padding: 0 }}
    >
      <motion.div
        variants={modalVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="flex flex-col h-full w-full m-0 p-0"
        style={{ margin: 0, padding: 0 }}
      >
        {/* Premium Header */}
        <div className={`border-b relative overflow-hidden flex-shrink-0 px-4 sm:px-6 m-0 ${
          isCustomAgent 
            ? 'border-emerald-500/30 bg-slate-800' 
            : 'border-slate-700/50 bg-slate-800'
        }`}
             style={{ margin: 0, paddingTop: '1.5rem', paddingBottom: '1.5rem' }}>
            {/* Premium green glow border for custom agents */}
            {isCustomAgent && (
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-500 via-green-400 to-emerald-500 opacity-80" />
            )}
            <div className={`absolute inset-0 ${
              isCustomAgent
                ? 'bg-gradient-to-br from-emerald-500/10 via-green-600/10 to-teal-600/10'
                : 'bg-gradient-to-br from-blue-500/10 via-indigo-600/10 to-purple-600/10'
            }`}></div>
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-4">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className={`w-12 h-12 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl flex items-center justify-center border ${
                    isCustomAgent
                      ? 'bg-gradient-to-br from-emerald-500 via-green-600 to-teal-600 shadow-2xl shadow-emerald-500/25 border-emerald-400/20'
                      : 'bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 shadow-2xl shadow-blue-500/25 border-blue-400/20'
                  }`}
                >
                  <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center ${
                    isCustomAgent
                      ? 'bg-gradient-to-br from-emerald-500 via-green-600 to-teal-600'
                      : 'bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600'
                  }`}>
                    <Bot className="w-6 h-6 sm:w-8 sm:h-8 text-white" />
                  </div>
                </motion.div>
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-xl sm:text-3xl font-bold mb-1 sm:mb-2 leading-tight"
                      style={{
                        background: isCustomAgent
                          ? `linear-gradient(135deg, #ffffff 0%, #d1fae5 25%, #a7f3d0 50%, #6ee7b7 75%, #10b981 100%)`
                          : `linear-gradient(135deg, #ffffff 0%, #e0e7ff 25%, #c7d2fe 50%, #a5b4fc 75%, #8b5cf6 100%)`,
                        WebkitBackgroundClip: 'text',
                        WebkitTextFillColor: 'transparent',
                        backgroundClip: 'text'
                      }}
                    >
                      {editingReceptionist ? 'Edit' : 'Create'} {isCustomAgent ? 'Custom Agent' : 'AI Receptionist'}
                    </h2>
                  </div>
                  <p className={`text-sm sm:text-base font-light leading-relaxed hidden sm:block ${
                    isCustomAgent ? 'text-emerald-100/80' : 'text-blue-100/80'
                  }`}>
                    {WIZARD_STEPS[currentStep].subtitle}
                  </p>
                </div>
              </div>
              <button
                onClick={handleGuardedClose}
                className="p-3 sm:p-4 text-slate-300 hover:text-white rounded-lg sm:rounded-xl hover:bg-slate-700/50
                         transition-all duration-200 shadow-lg hover:shadow-xl"
              >
                <X className="w-6 h-6 sm:w-7 sm:h-7" />
              </button>
            </div>

            {/* Step Progress Indicator */}
            <div className="pt-2 sm:pt-4">
              <div className="flex items-center justify-between">
                {WIZARD_STEPS.map((step, index) => (
                  <React.Fragment key={step.id}>
                    <motion.div
                      className={`relative z-10 w-5 h-5 sm:w-6 sm:h-6 rounded-full flex items-center justify-center
                                font-semibold text-xs sm:text-sm transition-all duration-300 ${
                        currentStep >= index
                          ? isCustomAgent 
                            ? 'bg-gradient-to-r from-emerald-500 to-green-600 text-white shadow-lg shadow-emerald-500/25'
                            : 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg'
                          : 'bg-gray-200 text-gray-500'
                      }`}
                      whileHover={{ scale: 1.05 }}
                    >
                      {currentStep > index ? (
                        <motion.div
                          initial={{ scale: 0 }}
                          animate={{ scale: 1 }}
                          transition={{ type: "spring", stiffness: 300 }}
                        >
                          <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        </motion.div>
                      ) : (
                        <step.icon className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                      )}
                    </motion.div>
                    
                    {index < WIZARD_STEPS.length - 1 && (
                      <div className="flex-1 h-0.5 mx-1 sm:mx-2 bg-gray-200 rounded-full overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${
                            isCustomAgent 
                              ? 'bg-gradient-to-r from-emerald-500 to-green-600'
                              : 'bg-gradient-to-r from-indigo-500 to-purple-600'
                          }`}
                          initial={{ width: '0%' }}
                          animate={{ 
                            width: currentStep > index ? '100%' : '0%' 
                          }}
                          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                        />
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
              
              <div className="text-center" style={{ marginTop: '8px' }}>
                <h3 className="text-xs sm:text-sm font-semibold text-white">
                  {WIZARD_STEPS[currentStep].title}
                </h3>
              </div>
            </div>
        </div>

        {/* Step Content */}
        <div ref={contentRef} className="flex-1 overflow-y-auto bg-slate-800/20 px-4 py-3 sm:px-8 sm:py-4">
          {console.log('[Wizard] Step Content area rendering, currentStep:', currentStep)}
          <AnimatePresence mode="wait">
            <motion.div
              key={currentStep}
              variants={stepContentVariants}
              initial="initial"
              animate="animate"
              exit="exit"
              className="min-h-full"
            >
                {/* Balance Requirements Warning */}
                {!requirementsCheck.loading && !requirementsCheck.meetsAllRequirements && (
                  <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-4 mb-6 max-w-6xl mx-auto">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <h4 className="text-red-400 font-semibold mb-2">Cannot Create Receptionist</h4>
                        <p className="text-sm text-red-300 mb-3">
                          Please address the following requirements before creating a receptionist:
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

                {currentStep === 0 && (
                  <div className="space-y-3 sm:space-y-4 max-w-6xl mx-auto">
                    {/* Voice Selection Header - Sticky on mobile */}
                    <div className="sticky top-0 z-10 text-center py-2 sm:py-0 mb-1 sm:mb-3 bg-slate-900/95 sm:bg-transparent backdrop-blur-sm sm:backdrop-blur-none -mx-4 px-4 sm:mx-0 sm:px-0">
                      <h2 className="text-lg sm:text-xl font-bold text-white">Choose Your AI Voice</h2>
                    </div>

                    {/* Inline Voice Library Grid */}
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-4">
                      {voices.map((voice, index) => (
                        <div
                          key={voice.id}
                          className="animate-card-in"
                          style={{ animationDelay: `${index * 100}ms` }}
                        >
                          <VoiceCard
                            voice={{...voice, age: String(voice.age)} as VoiceModalVoice}
                            isSelected={formData.voiceId === voice.id}
                            isPlaying={playingVoiceId === voice.id && voicePlayer.isPlaying}
                            onSelect={() => updateFormData({ voiceId: voice.id })}
                            onPlayToggle={() => handlePlayToggle(voice)}
                          />
                        </div>
                      ))}
                    </div>

                    {/* Selected Voice Preview */}
                    {formData.voiceId && (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-3 sm:p-4 border border-slate-700/50 max-w-md mx-auto mt-3 sm:mt-4"
                      >
                        <div className="flex items-center gap-3 sm:gap-4">
                          <div className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl flex items-center justify-center ${
                            voices.find(v => v.id === formData.voiceId)?.gender === 'male'
                              ? 'bg-gradient-to-br from-blue-500/20 to-blue-600/20 border-2 border-blue-400/30'
                              : 'bg-gradient-to-br from-pink-500/20 to-pink-600/20 border-2 border-pink-400/30'
                          }`}>
                            <User className={`w-6 h-6 sm:w-8 sm:h-8 ${
                              voices.find(v => v.id === formData.voiceId)?.gender === 'male' ? 'text-blue-400' : 'text-pink-400'
                            }`} />
                          </div>
                          
                          <div className="flex-1 text-left min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 flex-shrink-0" />
                              <h4 className="font-bold text-base sm:text-lg text-white truncate">
                                {voices.find(v => v.id === formData.voiceId)?.name}
                              </h4>
                            </div>
                            <p className="text-xs sm:text-sm text-slate-400 line-clamp-2">
                              {voices.find(v => v.id === formData.voiceId)?.description}
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </div>
                )}
                
                {currentStep === 1 && (
                  <PersonalityStep
                    formData={formData}
                    industryDefaults={industryDefaults}
                    organization={organization}
                    onChange={updateFormData}
                    onEnterPress={handleNext}
                  />
                )}

                {currentStep === 2 && (
                  <div className="h-full max-w-4xl mx-auto">
                    <AIConsultationStep
                      receptionistName={formData.name}
                      agentType={agentType}
                      initialState={consultationState}
                      onStateChange={(state) => {
                        setConsultationState(state);
                        // Also update formData when session is established
                        if (state.sessionId && state.sessionId !== formData.intakeSessionId) {
                          updateFormData({ intakeSessionId: state.sessionId });
                        }
                      }}
                      onComplete={(extractedData, sessionId) => {
                        console.log('[Wizard] AI Consultation complete:', extractedData, 'sessionId:', sessionId);
                        if (sessionId) {
                          updateFormData({ intakeSessionId: sessionId });
                        }
                        // Note: We no longer auto-advance - user clicks Next button
                      }}
                      onSkip={() => {
                        console.log('[Wizard] AI Consultation skipped');
                        handleNext();
                      }}
                    />
                  </div>
                )}
                
                {currentStep === 3 && (
                  <ConfigurationStep
                    formData={formData}
                    onChange={updateFormData}
                    organizationId={organization?.id || 'demo-org'}
                  />
                )}

                {currentStep === 4 && (
                  <BusinessHoursStep
                    formData={formData}
                    onChange={updateFormData}
                  />
                )}

                {currentStep === 5 && (
                  <div style={{ minHeight: '200px', border: '2px solid red' }}>
                    {console.log('[Wizard] Rendering PhoneNumberStep at step 5, organizationId:', organization?.id)}
                    <div style={{ padding: '20px', color: 'white' }}>DEBUG: Step 5 container rendered</div>
                    <PhoneNumberStep
                      formData={formData}
                      voices={voices}
                      organizationId={organization?.id || ''}
                      onChange={updateFormData}
                      billingModel={organization?.billing_model}
                    />
                  </div>
                )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-6 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm flex-shrink-0">
          <div className="flex justify-between">
            <button
              onClick={handleGuardedClose}
              className="px-3 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                       border border-slate-600/50 hover:border-slate-500/50 
                       rounded-lg sm:rounded-xl transition-all duration-200 font-medium
                       shadow-lg hover:shadow-xl backdrop-blur-sm"
            >
              Cancel
            </button>
            
            <div className="flex gap-2 sm:gap-3">
              <button
                onClick={handlePrevious}
                disabled={currentStep === 0}
                className="flex items-center gap-1.5 sm:gap-2 px-3 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                         border border-slate-600/50 hover:border-slate-500/50 
                         rounded-lg sm:rounded-xl transition-all duration-200 disabled:opacity-50
                         shadow-lg hover:shadow-xl backdrop-blur-sm font-medium"
              >
                <ArrowLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                <span className="hidden sm:inline">Previous</span>
              </button>
              
              {currentStep < WIZARD_STEPS.length - 1 ? (
                <button
                  onClick={handleNext}
                  disabled={!isFormValid()}
                  className="flex items-center gap-1.5 sm:gap-2 px-4 sm:px-8 py-2 sm:py-3 bg-gradient-to-r from-cyan-500 to-blue-600 
                           text-white text-xs sm:text-sm rounded-lg sm:rounded-xl hover:from-indigo-700 hover:to-purple-700 
                           transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                           shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 font-semibold"
                >
                  Next
                  <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
              ) : (
                <button
                  onClick={handleCreate}
                  disabled={isLoading || !isFormValid()}
                  className="flex items-center gap-1.5 sm:gap-2 px-4 sm:px-8 py-2 sm:py-3 bg-gradient-to-r from-cyan-500 to-blue-600 
                           text-white text-xs sm:text-sm rounded-lg sm:rounded-xl hover:from-cyan-600 hover:to-blue-700 
                           transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                           shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 font-semibold"
                >
                  {isLoading ? (
                    <>
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                      >
                        <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
                      </motion.div>
                      {editingReceptionist ? 'Updating...' : 'Creating...'}
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                      {editingReceptionist ? 'Update Receptionist' : 'Create Receptionist'}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="absolute bottom-3 sm:bottom-4 left-3 sm:left-4 right-3 sm:right-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-2 sm:gap-3 p-3 sm:p-4 bg-red-500/20 text-red-300 rounded-lg sm:rounded-xl border border-red-400/50 backdrop-blur-sm"
            >
              <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5 flex-shrink-0" />
              <p className="text-xs sm:text-sm font-medium">{error}</p>
              <button
                onClick={() => setError(null)}
                className="ml-auto text-red-300 hover:text-white"
              >
                <X className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>
            </motion.div>
          </div>
        )}
      </motion.div>

    </motion.div>,
    document.body
  );
}