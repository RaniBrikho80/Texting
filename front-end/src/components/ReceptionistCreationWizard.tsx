import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight, ArrowLeft, CheckCircle2, Sparkles, Settings, Mic, Bot, Play, Pause, Star, User, Volume2, AlertCircle, Search } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { VoiceSelectionStep } from './VoiceSelectionStep';
import { PersonalityStep } from './PersonalityStep';
import { ConfigurationStep } from './ConfigurationStep';
import { PhoneNumberStep } from './PhoneNumberStep';
import { EscalationSummary } from '../types/escalation-chat.types';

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
  useIndustryDefaults: boolean;
  selectedPhoneNumber?: string;
  selectedPhoneId?: string;
  escalationRules?: EscalationSummary | null;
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
    id: 'configuration',
    title: 'Configure Settings',
    subtitle: 'Fine-tune advanced behaviors',
    icon: Settings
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
}

export function ReceptionistCreationWizard({ 
  organization, 
  editingReceptionist,
  onClose, 
  onSuccess 
}: ReceptionistCreationWizardProps) {
  const { user } = useAuth();
  const [currentStep, setCurrentStep] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [voices, setVoices] = useState<Voice[]>([]);
  const [industryDefaults, setIndustryDefaults] = useState<IndustryDefaults | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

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
      voicemailEnabled: true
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
    useIndustryDefaults: true
  });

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

      if (!formData.selectedPhoneId) {
        throw new Error('Please select a phone number for the receptionist');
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
          escalation_rules: formData.escalationRules,
          phoneBookData: formData.phoneBookData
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
      case 1: // Personality
        return formData.name.trim();
      case 2: // Configuration
        return true; // Configuration step is always valid
      case 3: // Phone Number & Summary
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

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 lg:left-80 bg-slate-900/95 backdrop-blur-xl lg:border-l border-slate-700/50 flex flex-col z-[999] m-0 p-0"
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
        <div className="border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm relative overflow-hidden flex-shrink-0 px-4 sm:px-6 m-0"
             style={{ margin: 0, paddingTop: '1.5rem', paddingBottom: '1.5rem' }}>
            <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 via-indigo-600/10 to-purple-600/10 
                           backdrop-blur-sm"></div>
            <div className="flex items-center justify-between relative z-10">
              <div className="flex items-center gap-4">
                <motion.div 
                  initial={{ scale: 0, rotate: -180 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                  className="w-12 h-12 sm:w-16 sm:h-16 bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 
                           rounded-2xl sm:rounded-3xl flex items-center justify-center
                           shadow-2xl shadow-blue-500/25 border border-blue-400/20"
                >
                  <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 
                               rounded-lg sm:rounded-xl flex items-center justify-center">
                    <Bot className="w-6 h-6 sm:w-8 sm:h-8 text-white" />
                  </div>
                </motion.div>
                <div>
                  <h2 className="text-xl sm:text-3xl font-bold mb-1 sm:mb-2 leading-tight"
                    style={{
                      background: `linear-gradient(135deg, 
                        #ffffff 0%, 
                        #e0e7ff 25%, 
                        #c7d2fe 50%, 
                        #a5b4fc 75%, 
                        #8b5cf6 100%
                      )`,
                      WebkitBackgroundClip: 'text',
                      WebkitTextFillColor: 'transparent',
                      backgroundClip: 'text'
                    }}
                  >
                    {editingReceptionist ? 'Edit' : 'Create'} AI Receptionist
                  </h2>
                  <p className="text-sm sm:text-base text-blue-100/80 font-light leading-relaxed hidden sm:block">
                    {WIZARD_STEPS[currentStep].subtitle}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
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
                          ? 'bg-gradient-to-r from-indigo-500 to-purple-600 text-white shadow-lg'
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
                          className="h-full bg-gradient-to-r from-indigo-500 to-purple-600 rounded-full"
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
        <div className="flex-1 overflow-y-auto bg-slate-800/20 px-4 py-4 sm:px-8 sm:py-6">
          <AnimatePresence mode="wait">
            {!isTransitioning && (
              <motion.div
                key={currentStep}
                variants={stepContentVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="h-full overflow-y-auto"
              >
                {currentStep === 0 && (
                  <div className="space-y-4 sm:space-y-6 max-w-4xl mx-auto">
                    {/* Compact Header */}
                    <div className="text-center space-y-3">
                      <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gradient-to-br from-blue-500 to-indigo-600 
                                   rounded-lg sm:rounded-xl flex items-center justify-center mx-auto shadow-lg">
                        <Mic className="w-5 h-5 sm:w-6 sm:h-6 text-white" />
                      </div>
                      <div>
                        <h2 className="text-lg sm:text-xl font-bold text-white mb-1">Choose Your AI Voice</h2>
                        <p className="text-blue-100/80 text-xs sm:text-sm leading-relaxed">
                          Select the perfect voice that represents your brand
                        </p>
                      </div>
                    </div>

                    {/* Compact Search and Filters */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sm:gap-4 bg-slate-800/50 backdrop-blur-xl rounded-lg sm:rounded-xl p-3 border border-slate-700/50">
                      <div className="flex-1 relative">
                        <Search className="absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          placeholder="Search voices..."
                          className="w-full pl-8 sm:pl-9 pr-3 sm:pr-4 py-1.5 sm:py-2 bg-slate-700/50 border border-slate-600/50 rounded-lg
                                   text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none
                                   transition-all duration-300 text-xs sm:text-sm"
                        />
                      </div>
                      
                      <div className="flex items-center gap-1 sm:gap-2">
                        <button className="flex-1 sm:flex-none px-2 sm:px-3 py-1.5 sm:py-2 bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white
                                         border border-slate-600/50 rounded-lg transition-all duration-200 text-[11px] sm:text-sm font-medium">
                          All Voices
                        </button>
                        <button className="flex-1 sm:flex-none px-2 sm:px-3 py-1.5 sm:py-2 bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white
                                         border border-slate-600/50 rounded-lg transition-all duration-200 text-[11px] sm:text-sm font-medium">
                          Male
                        </button>
                        <button className="flex-1 sm:flex-none px-2 sm:px-3 py-1.5 sm:py-2 bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 hover:text-white
                                         border border-slate-600/50 rounded-lg transition-all duration-200 text-[11px] sm:text-sm font-medium">
                          Female
                        </button>
                      </div>
                    </div>
                    {/* Voice Selection Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {voices.map((voice) => {
                        const isSelected = formData.voiceId === voice.id;
                        const isRecommended = voice.id === industryDefaults?.defaultVoiceId;
                        
                        return (
                          <motion.button
                            key={voice.id}
                            onClick={() => updateFormData({ voiceId: voice.id })}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className={`relative p-3 sm:p-4 rounded-lg sm:rounded-xl border sm:border-2 text-left transition-all duration-200 ${
                              isSelected
                                ? 'border-indigo-400 bg-indigo-500/20 text-indigo-300'
                                : 'border-slate-600/50 hover:border-slate-500/50 bg-slate-700/30 text-slate-300'
                            }`}
                          >
                            {/* Recommended Badge */}
                            {isRecommended && (
                              <div className="absolute -top-2 -right-2 bg-emerald-500 text-white px-1.5 sm:px-2 py-0.5 sm:py-1 
                                           rounded-full text-[10px] sm:text-xs font-medium">
                                Recommended
                              </div>
                            )}
                            
                            {/* Selection Indicator */}
                            {isSelected && (
                              <div className="absolute top-2 right-2 sm:top-3 sm:right-3 w-4 h-4 sm:w-5 sm:h-5 bg-indigo-500 rounded-full 
                                           flex items-center justify-center">
                                <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white" />
                              </div>
                            )}

                            <div className="flex items-start gap-3 sm:gap-4">
                              <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-xl flex items-center justify-center ${
                                voice.gender === 'male' 
                                  ? 'bg-gradient-to-br from-blue-500/20 to-blue-600/20 border border-blue-400/30' 
                                  : 'bg-gradient-to-br from-pink-500/20 to-pink-600/20 border border-pink-400/30'
                              }`}>
                                <User className={`w-5 h-5 sm:w-6 sm:h-6 ${
                                  voice.gender === 'male' ? 'text-blue-400' : 'text-pink-400'
                                }`} />
                              </div>
                              
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 sm:gap-2 mb-0.5 sm:mb-1">
                                  <span className="font-bold text-sm sm:text-base text-white">{voice.name}</span>
                                  <span className="text-[10px] sm:text-xs text-slate-400">Age {voice.age}</span>
                                </div>
                                <p className="text-xs sm:text-sm text-slate-400 mb-1.5 sm:mb-2 line-clamp-2">{voice.description}</p>
                                
                                {/* Compact Personality Traits */}
                                <div className="flex flex-wrap gap-1">
                                  {voice.personality_traits.traits.slice(0, 3).map((trait) => (
                                    <span
                                      key={trait}
                                      className="inline-flex items-center px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-medium 
                                               bg-slate-600/50 text-slate-300 border border-slate-500/50"
                                    >
                                      {trait}
                                    </span>
                                  ))}
                                  {voice.personality_traits.traits.length > 3 && (
                                    <span className="text-[10px] sm:text-xs text-slate-500">
                                      +{voice.personality_traits.traits.length - 3}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Selected Voice Preview */}
                    {formData.voiceId && (
                      <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-slate-800/50 backdrop-blur-xl rounded-lg sm:rounded-xl p-3 sm:p-4 border border-slate-700/50"
                      >
                        <div className="flex items-center gap-2 sm:gap-3">
                          <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400 flex-shrink-0" />
                          <div className="min-w-0">
                            <h4 className="font-medium text-sm sm:text-base text-white truncate">
                              {voices.find(v => v.id === formData.voiceId)?.name} Selected
                            </h4>
                            <p className="text-xs sm:text-sm text-slate-400 line-clamp-1">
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
                  />
                )}
                
                {currentStep === 2 && (
                  <ConfigurationStep
                    formData={formData}
                    onChange={updateFormData}
                    userId={user?.id || 'demo-user'}
                    organizationId={organization?.id || 'demo-org'}
                  />
                )}

                {currentStep === 3 && (
                  <PhoneNumberStep
                    formData={formData}
                    voices={voices}
                    organizationId={organization?.id || ''}
                    onChange={updateFormData}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-6 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm flex-shrink-0">
          <div className="flex justify-between">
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
            
            <div className="flex gap-2 sm:gap-3">
              <button
                onClick={onClose}
                className="px-3 sm:px-6 py-2 sm:py-3 text-xs sm:text-sm text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                         border border-slate-600/50 hover:border-slate-500/50 
                         rounded-lg sm:rounded-xl transition-all duration-200 font-medium
                         shadow-lg hover:shadow-xl backdrop-blur-sm"
              >
                Cancel
              </button>
              
              {currentStep < 3 ? (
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
    </motion.div>
  );
}