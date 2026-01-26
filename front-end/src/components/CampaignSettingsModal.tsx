import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Settings, Loader2, AlertCircle, Clock, Target, Phone, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useOrganization } from '../lib/context';
import CampaignDialRateControl from './CampaignDialRateControl';

interface Campaign {
  id: string;
  name: string;
  description: string;
  status: string;
  max_attempts: number;
  attempt_spacing_minutes: number;
  dialing_window_start: string;
  dialing_window_end: string;
  auto_flag_threshold: number;
  transfer_mode?: 'softphone' | 'phone';
  transfer_number?: string | null;
  enable_amd?: boolean;
  supercharge_with_texting?: boolean;
  voicemail_followup_enabled?: boolean;
  voicemail_followup_delay_minutes?: number;
  dial_rate?: number;
  warm_transfer_enabled?: boolean;
  warm_transfer_v2_enabled?: boolean;
}

interface CampaignSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  campaign: Campaign;
  onSuccess: () => void;
}

export function CampaignSettingsModal({ isOpen, onClose, campaign, onSuccess }: CampaignSettingsModalProps) {
  const { organization } = useOrganization();
  const [name, setName] = useState(campaign.name);
  const [description, setDescription] = useState(campaign.description);
  const [maxAttempts, setMaxAttempts] = useState(campaign.max_attempts);
  const [attemptSpacing, setAttemptSpacing] = useState(campaign.attempt_spacing_minutes);
  const [dialingWindowStart, setDialingWindowStart] = useState(campaign.dialing_window_start);
  const [dialingWindowEnd, setDialingWindowEnd] = useState(campaign.dialing_window_end);
  const [autoFlagThreshold, setAutoFlagThreshold] = useState(campaign.auto_flag_threshold);
  const [transferMode, setTransferMode] = useState<'softphone' | 'phone'>(campaign.transfer_mode || 'softphone');
  const [transferNumber, setTransferNumber] = useState(campaign.transfer_number || '');
  const [enableAMD, setEnableAMD] = useState(campaign.enable_amd !== false); // Default to true
  const [superchargeWithTexting, setSuperchargeWithTexting] = useState(campaign.supercharge_with_texting || false);
  const [voicemailFollowupEnabled, setVoicemailFollowupEnabled] = useState(campaign.voicemail_followup_enabled || false);
  const [voicemailFollowupDelayMinutes, setVoicemailFollowupDelayMinutes] = useState(campaign.voicemail_followup_delay_minutes || 5);
  const [warmTransferEnabled, setWarmTransferEnabled] = useState(campaign.warm_transfer_enabled || false);
  const [warmTransferV2Enabled, setWarmTransferV2Enabled] = useState(campaign.warm_transfer_v2_enabled || false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'general' | 'timing' | 'transfer' | 'texting'>('general');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    if (isOpen) {
      window.addEventListener('mousemove', handleMouseMove);
      return () => window.removeEventListener('mousemove', handleMouseMove);
    }
  }, [isOpen]);

  useEffect(() => {
    if (campaign) {
      setName(campaign.name);
      setDescription(campaign.description);
      setMaxAttempts(campaign.max_attempts);
      setAttemptSpacing(campaign.attempt_spacing_minutes);
      setDialingWindowStart(campaign.dialing_window_start);
      setDialingWindowEnd(campaign.dialing_window_end);
      setAutoFlagThreshold(campaign.auto_flag_threshold);
      setEnableAMD(campaign.enable_amd !== false); // Default to true if undefined
      setSuperchargeWithTexting(campaign.supercharge_with_texting || false);
      setVoicemailFollowupEnabled(campaign.voicemail_followup_enabled || false);
      setVoicemailFollowupDelayMinutes(campaign.voicemail_followup_delay_minutes || 5);
      setWarmTransferEnabled(campaign.warm_transfer_enabled || false);
      setWarmTransferV2Enabled(campaign.warm_transfer_v2_enabled || false);
    }
    setTransferMode(campaign.transfer_mode || 'softphone');
    setTransferNumber(campaign.transfer_number || '');
  }, [campaign]);

  if (!isOpen) return null;

  const isValidPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    return cleaned.length === 10 || cleaned.length === 11;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    // Validate transfer number if phone mode is selected
    if (transferMode === 'phone' && !isValidPhoneNumber(transferNumber)) {
      setError('Please enter a valid phone number for Direct Cell Transfer');
      setLoading(false);
      return;
    }

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token) {
        throw new Error('No authentication token found');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/campaigns/${campaign.id}`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name,
          description,
          max_attempts: maxAttempts,
          attempt_spacing_minutes: attemptSpacing,
          dialing_window_start: dialingWindowStart,
          dialing_window_end: dialingWindowEnd,
          auto_flag_threshold: autoFlagThreshold,
          transfer_mode: transferMode,
          transfer_number: transferMode === 'phone' ? transferNumber.replace(/\D/g, '') : null,
          enable_amd: enableAMD,
          supercharge_with_texting: superchargeWithTexting,
          voicemail_followup_enabled: voicemailFollowupEnabled,
          voicemail_followup_delay_minutes: voicemailFollowupDelayMinutes,
          warm_transfer_enabled: warmTransferEnabled,
          warm_transfer_v2_enabled: warmTransferV2Enabled
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update campaign');
      }

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error updating campaign:', error);
      setError(error instanceof Error ? error.message : 'Failed to update campaign');
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = async (newTab: 'general' | 'timing' | 'transfer' | 'texting') => {
    if (newTab !== activeTab) {
      setIsTransitioning(true);
      await new Promise(resolve => setTimeout(resolve, 150));
      setActiveTab(newTab);
      setIsTransitioning(false);
    }
  };

  // Animation variants
  const overlayVariants = {
    hidden: { opacity: 0 },
    visible: { 
      opacity: 1,
      transition: { duration: 0.3, ease: "easeOut" }
    },
    exit: { 
      opacity: 0,
      transition: { duration: 0.2, ease: "easeIn" }
    }
  };

  const modalVariants = {
    hidden: { 
      opacity: 0,
      scale: 0.95,
      y: 40
    },
    visible: { 
      opacity: 1,
      scale: 1,
      y: 0,
      transition: { 
        duration: 0.4, 
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.05
      }
    },
    exit: { 
      opacity: 0,
      scale: 0.95,
      y: 40,
      transition: { duration: 0.3, ease: "easeIn" }
    }
  };

  const headerVariants = {
    hidden: { opacity: 0, y: -20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const contentVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const tabContentVariants = {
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

  const formFieldVariants = {
    hidden: { opacity: 0, y: 15 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" }
    }
  };

  const buttonVariants = {
    hover: { 
      scale: 1.02, 
      y: -2,
      transition: { duration: 0.2, ease: "easeOut" } 
    },
    tap: { 
      scale: 0.98,
      transition: { duration: 0.1 } 
    }
  };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          variants={overlayVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="fixed top-0 right-0 bottom-0 left-0 md:left-72 bg-black/60 backdrop-blur-sm z-50 overflow-hidden"
          style={{
            background: `
              radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
              linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
              radial-gradient(ellipse at 20% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
              radial-gradient(ellipse at 80% 20%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
            `
          }}
          onClick={onClose}
        >
          {/* Floating particles background */}
          <div className="absolute inset-0 overflow-hidden">
            {Array.from({ length: 30 }).map((_, i) => (
              <motion.div
                key={i}
                className="absolute w-2 h-2 bg-blue-400/20 rounded-full"
                style={{
                  left: `${Math.random() * 100}%`,
                  top: `${Math.random() * 100}%`,
                }}
                animate={{
                  y: [0, -30, 0],
                  opacity: [0.1, 0.6, 0.1],
                  scale: [1, 2, 1]
                }}
                transition={{
                  duration: 6 + Math.random() * 4,
                  repeat: Infinity,
                  delay: Math.random() * 8,
                  ease: "easeInOut"
                }}
              />
            ))}
          </div>

          <div className="flex items-center justify-center overflow-y-auto h-full p-8">
            <motion.div
              variants={modalVariants}
              initial="hidden"
              animate="visible"
              exit="exit"
              className="bg-slate-900/95 backdrop-blur-xl rounded-3xl border border-slate-700/50
                       w-full max-h-[calc(100vh-4rem)] shadow-[0_32px_80px_rgba(0,0,0,0.4)] flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Enhanced Header with animations */}
            <motion.div 
              variants={headerVariants}
              className="p-8 pt-10 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm relative overflow-visible"
            >
              {/* Animated background elements */}
              <div className="absolute inset-0 overflow-hidden">
                {Array.from({ length: 8 }).map((_, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ 
                      opacity: [0.1, 0.2, 0.1], 
                      scale: [1, 1.2, 1],
                      x: [0, Math.random() * 20 - 10, 0],
                      y: [0, Math.random() * 20 - 10, 0]
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 4 + Math.random() * 2,
                      delay: Math.random() * 2
                    }}
                    className="absolute rounded-full bg-blue-400/10"
                    style={{
                      width: `${Math.random() * 100 + 50}px`,
                      height: `${Math.random() * 100 + 50}px`,
                      left: `${Math.random() * 100}%`,
                      top: `${Math.random() * 100}%`,
                      transform: 'translate(-50%, -50%)'
                    }}
                  />
                ))}
              </div>
              
              <div className="flex items-center justify-between relative z-10">
                <div className="flex items-center gap-6">
                  <motion.div 
                    initial={{ scale: 0, rotate: -180 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                    className="relative"
                  >
                    <div className="w-20 h-20 bg-gradient-to-br from-blue-500 via-indigo-600 to-purple-600 
                                 rounded-3xl flex items-center justify-center
                                 shadow-[0_16px_40px_rgba(59,130,246,0.3)]
                                 hover:shadow-[0_20px_48px_rgba(59,130,246,0.4)]
                                 transition-all duration-300 border-2 border-white/20">
                      <Settings className="w-10 h-10 text-white" />
                    </div>
                    <motion.div
                      animate={{
                        scale: [1, 1.2, 1],
                        rotate: [0, 10, -10, 0]
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        repeatDelay: 3
                      }}
                      className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                               rounded-full flex items-center justify-center shadow-lg"
                    >
                      <Target className="w-4 h-4 text-white" />
                    </motion.div>
                  </motion.div>
                  <div>
                    <motion.h2 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ 
                        opacity: 1, 
                        x: 0,
                        backgroundPosition: ['0% 50%', '100% 50%', '0% 50%']
                      }}
                      transition={{ 
                        opacity: { delay: 0.2, duration: 0.4 },
                        x: { delay: 0.2, duration: 0.4 },
                        backgroundPosition: { duration: 8, repeat: Infinity, ease: "easeInOut" }
                      }}
                      className="text-4xl font-bold mb-2 leading-tight"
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
                      Campaign Settings
                    </motion.h2>
                    <motion.p 
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.3, duration: 0.4 }}
                      className="text-lg text-blue-100/80 font-light leading-relaxed"
                    >
                      {campaign.name}
                    </motion.p>
                  </div>
                </div>
                <motion.button
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.5, duration: 0.3 }}
                  whileHover={{ scale: 1.05, rotate: 90 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={onClose}
                  className="p-4 text-slate-300 hover:text-white rounded-xl hover:bg-slate-700/50
                           transition-all duration-200 shadow-lg hover:shadow-xl"
                >
                  <X className="w-7 h-7" />
                </motion.button>
              </div>
            </motion.div>

            {/* Enhanced Tab Navigation with animations */}
            <motion.div 
              variants={contentVariants}
              className="border-b border-slate-700/50 bg-slate-800/20 backdrop-blur-sm"
            >
              <nav className="flex px-8">
                {[
                  { id: 'general', label: 'General', icon: Target },
                  { id: 'timing', label: 'Timing', icon: Clock },
                  { id: 'transfer', label: 'Transfer', icon: Phone },
                  { id: 'texting', label: 'Texting', icon: MessageSquare }
                ].map((tab, index) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  
                  return (
                    <motion.button
                      key={tab.id}
                      initial={{ opacity: 0, y: -10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.1 + 0.2, duration: 0.4 }}
                      onClick={() => handleTabChange(tab.id as any)}
                      whileHover={{ scale: 1.02, y: -2 }}
                      whileTap={{ scale: 0.98 }}
                      className={`flex items-center gap-3 px-8 py-6 border-b-2 font-semibold text-base transition-all duration-300 ${
                        isActive
                          ? 'border-cyan-400 text-cyan-400 bg-cyan-500/10'
                          : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-700/30'
                      }`}
                    >
                      <motion.div
                        whileHover={{ rotate: 10, scale: 1.1 }}
                        transition={{ type: "spring", stiffness: 300 }}
                      >
                        <Icon className="w-5 h-5" />
                      </motion.div>
                      <span>{tab.label}</span>
                    </motion.button>
                  );
                })}
              </nav>
            </motion.div>

            {/* Enhanced Form Content with animations */}
            <form onSubmit={handleSubmit} className="flex flex-col flex-1">
              <div className="flex-1 overflow-y-auto p-8 bg-slate-800/20">
                <AnimatePresence mode="wait">
                  {!isTransitioning && (
                    <motion.div
                      key={activeTab}
                      variants={tabContentVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                    >
                      {activeTab === 'general' && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="space-y-8"
                        >
                          <motion.div 
                            variants={contentVariants}
                            className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50
                                      shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                                      transition-all duration-300"
                          >
                            <motion.h3 
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.1 }}
                              className="text-xl font-bold text-white mb-6 flex items-center gap-3"
                            >
                              <div className="w-8 h-8 bg-gradient-to-r from-cyan-400 to-blue-500 rounded-lg 
                                           flex items-center justify-center shadow-lg">
                                <Target className="w-5 h-5 text-white" />
                              </div>
                              Basic Information
                            </motion.h3>
                            
                            <div className="space-y-6">
                              <motion.div variants={formFieldVariants}>
                                <label htmlFor="name" className="block text-sm font-semibold text-slate-300 mb-3">
                                  Campaign Name <span className="text-red-400">*</span>
                                </label>
                                <motion.input
                                  type="text"
                                  id="name"
                                  value={name}
                                  onChange={(e) => setName(e.target.value)}
                                  whileFocus={{ scale: 1.02 }}
                                  className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                           focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                           bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                                           shadow-sm hover:border-slate-500/60 transition-all duration-200
                                           placeholder-slate-400"
                                  required
                                />
                              </motion.div>

                              <motion.div variants={formFieldVariants}>
                                <label htmlFor="description" className="block text-sm font-semibold text-slate-300 mb-3">
                                  Description
                                </label>
                                <motion.textarea
                                  id="description"
                                  value={description}
                                  onChange={(e) => setDescription(e.target.value)}
                                  rows={4}
                                  whileFocus={{ scale: 1.02 }}
                                  className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                           focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                           bg-slate-700/50 backdrop-blur-sm text-white text-base
                                           shadow-sm hover:border-slate-500/60 transition-all duration-200
                                           placeholder-slate-400 resize-none"
                                />
                              </motion.div>

                              <motion.div variants={formFieldVariants}>
                                <label htmlFor="autoFlagThreshold" className="block text-sm font-semibold text-slate-300 mb-3">
                                  Auto-Flag Threshold
                                </label>
                                <motion.input
                                  type="number"
                                  id="autoFlagThreshold"
                                  value={autoFlagThreshold}
                                  onChange={(e) => setAutoFlagThreshold(parseInt(e.target.value))}
                                  min="1"
                                  max="10"
                                  whileFocus={{ scale: 1.02 }}
                                  className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                           focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                           bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                                           shadow-sm hover:border-slate-500/60 transition-all duration-200"
                                />
                                <p className="text-sm font-medium text-slate-400 mt-2">
                                  Number of failed attempts before auto-flagging a lead
                                </p>
                              </motion.div>

                              <motion.div variants={formFieldVariants}>
                                <div className="flex items-center justify-between">
                                  <div className="flex-1">
                                    <label htmlFor="enableAMD" className="block text-sm font-semibold text-slate-300 mb-2">
                                      Voicemail Detection (AMD)
                                    </label>
                                    <p className="text-sm font-medium text-slate-400">
                                      Screen calls for voicemail to save on AI costs. Recommended for most campaigns.
                                    </p>
                                  </div>
                                  <motion.button
                                    type="button"
                                    onClick={() => setEnableAMD(!enableAMD)}
                                    whileTap={{ scale: 0.95 }}
                                    className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors duration-200 ${
                                      enableAMD ? 'bg-cyan-500' : 'bg-slate-600'
                                    }`}
                                  >
                                    <motion.span
                                      layout
                                      className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-lg transition-transform duration-200 ${
                                        enableAMD ? 'translate-x-7' : 'translate-x-1'
                                      }`}
                                    />
                                  </motion.button>
                                </div>
                              </motion.div>
                            </div>
                          </motion.div>
                        </motion.div>
                      )}

                      {activeTab === 'timing' && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="space-y-8"
                        >
                          <motion.div 
                            variants={contentVariants}
                            className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50
                                      shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                                      transition-all duration-300"
                          >
                            <motion.h3 
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.1 }}
                              className="text-xl font-bold text-white mb-6 flex items-center gap-3"
                            >
                              <div className="w-8 h-8 bg-gradient-to-r from-amber-400 to-orange-500 rounded-lg 
                                           flex items-center justify-center shadow-lg">
                                <Clock className="w-5 h-5 text-white" />
                              </div>
                              Call Timing Settings
                            </motion.h3>
                            
                            <div className="space-y-6">
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <motion.div variants={formFieldVariants}>
                                  <label htmlFor="maxAttempts" className="block text-sm font-semibold text-slate-300 mb-3">
                                    Max Attempts per Lead
                                  </label>
                                  <motion.input
                                    type="number"
                                    id="maxAttempts"
                                    value={maxAttempts}
                                    onChange={(e) => setMaxAttempts(parseInt(e.target.value))}
                                    min="1"
                                    max="10"
                                    whileFocus={{ scale: 1.02 }}
                                    className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                             focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                             bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                                             shadow-sm hover:border-slate-500/60 transition-all duration-200"
                                  />
                                </motion.div>

                                <motion.div variants={formFieldVariants}>
                                  <label htmlFor="attemptSpacing" className="block text-sm font-semibold text-slate-300 mb-3">
                                    Minutes Between Attempts
                                  </label>
                                  <motion.input
                                    type="number"
                                    id="attemptSpacing"
                                    value={attemptSpacing}
                                    onChange={(e) => setAttemptSpacing(parseInt(e.target.value))}
                                    min="15"
                                    max="1440"
                                    whileFocus={{ scale: 1.02 }}
                                    className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                             focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                             bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                                             shadow-sm hover:border-slate-500/60 transition-all duration-200"
                                  />
                                </motion.div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <motion.div variants={formFieldVariants}>
                                  <label htmlFor="dialingWindowStart" className="block text-sm font-semibold text-slate-300 mb-3">
                                    Dialing Window Start
                                  </label>
                                  <motion.input
                                    type="time"
                                    id="dialingWindowStart"
                                    value={dialingWindowStart}
                                    onChange={(e) => setDialingWindowStart(e.target.value)}
                                    whileFocus={{ scale: 1.02 }}
                                    className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                             focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                             bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                                             shadow-sm hover:border-slate-500/60 transition-all duration-200"
                                  />
                                </motion.div>

                                <motion.div variants={formFieldVariants}>
                                  <label htmlFor="dialingWindowEnd" className="block text-sm font-semibold text-slate-300 mb-3">
                                    Dialing Window End
                                  </label>
                                  <motion.input
                                    type="time"
                                    id="dialingWindowEnd"
                                    value={dialingWindowEnd}
                                    onChange={(e) => setDialingWindowEnd(e.target.value)}
                                    whileFocus={{ scale: 1.02 }}
                                    className="block w-full px-6 py-4 rounded-xl border border-slate-600/50 
                                             focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                             bg-slate-700/50 backdrop-blur-sm text-white text-base font-medium
                                             shadow-sm hover:border-slate-500/60 transition-all duration-200"
                                  />
                                </motion.div>
                              </div>
                            </div>
                          </motion.div>

                          {/* Enhanced Timing Guidelines */}
                          <motion.div 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.3 }}
                            className="bg-blue-500/20 border border-blue-400/50 p-6 rounded-2xl backdrop-blur-sm
                                     hover:bg-blue-500/30 hover:border-blue-400/70 transition-all duration-300"
                          >
                            <h4 className="font-bold text-blue-300 mb-3 text-lg flex items-center gap-2">
                              <motion.div
                                animate={{ rotate: [0, 10, -10, 0] }}
                                transition={{ duration: 2, repeat: Infinity }}
                              >
                                <Clock className="w-5 h-5" />
                              </motion.div>
                              Timing Guidelines
                            </h4>
                            <ul className="text-blue-200 space-y-2 font-medium">
                              {[
                                'Recommended: 15-60 minutes between attempts',
                                'Dialing window should respect local time zones',
                                'Consider business hours for B2B campaigns'
                              ].map((guideline, index) => (
                                <motion.li
                                  key={index}
                                  initial={{ opacity: 0, x: -10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: index * 0.1 + 0.4 }}
                                >
                                  • {guideline}
                                </motion.li>
                              ))}
                            </ul>
                          </motion.div>

                          {/* Dial Rate Control */}
                          <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.4 }}
                          >
                            <CampaignDialRateControl
                              campaignId={campaign.id}
                              currentDialRate={campaign.dial_rate || 1}
                              isActive={campaign.status === 'active'}
                            />
                          </motion.div>
                        </motion.div>
                      )}

                      {activeTab === 'transfer' && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="space-y-8"
                        >
                          <motion.div 
                            variants={contentVariants}
                            className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50
                                      shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                                      transition-all duration-300"
                          >
                            <div className="space-y-6">
                              <motion.h3 
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: 0.1 }}
                                className="text-xl font-bold text-white mb-6 flex items-center gap-3"
                              >
                                <div className="w-8 h-8 bg-gradient-to-r from-purple-400 to-indigo-500 rounded-lg 
                                             flex items-center justify-center shadow-lg">
                                  <Phone className="w-5 h-5 text-white" />
                                </div>
                                Transfer Settings
                              </motion.h3>
                              
                              {campaign.status === 'active' && (
                                <motion.div 
                                  initial={{ opacity: 0, scale: 0.95 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  transition={{ delay: 0.2 }}
                                  className="p-4 bg-blue-500/20 border border-blue-400/50 rounded-lg backdrop-blur-sm"
                                >
                                  <p className="text-sm text-blue-200 font-medium">
                                    <strong>Note:</strong> Changes to transfer settings will apply to all new transfers immediately.
                                  </p>
                                </motion.div>
                              )}
                              
                              <div className="mb-6">
                                <label className="block text-sm font-medium text-slate-300 mb-3">
                                  Transfer Mode
                                </label>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  <motion.button
                                    type="button"
                                    onClick={() => setTransferMode('softphone')}
                                    whileHover={{ scale: 1.02, y: -2 }}
                                    whileTap={{ scale: 0.98 }}
                                    className={`p-6 rounded-xl border-2 text-left transition-all duration-200 ${
                                      transferMode === 'softphone'
                                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                                        : 'border-slate-600/50 bg-slate-700/30 text-slate-300 hover:border-slate-500/60'
                                    }`}
                                  >
                                    <div className="flex items-center gap-3 mb-2">
                                      <motion.div 
                                        className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                                          transferMode === 'softphone' ? 'bg-cyan-400/20' : 'bg-slate-600/50'
                                        }`}
                                        whileHover={{ rotate: 10 }}
                                      >
                                        <Phone className={`w-5 h-5 ${
                                          transferMode === 'softphone' ? 'text-cyan-400' : 'text-slate-400'
                                        }`} />
                                      </motion.div>
                                      <span className="font-semibold">Panel-Based</span>
                                    </div>
                                    <p className="text-sm text-slate-400">
                                      Transfer calls to agents in the panel system
                                    </p>
                                  </motion.button>
                                  
                                  <motion.button
                                    type="button"
                                    onClick={() => setTransferMode('phone')}
                                    whileHover={{ scale: 1.02, y: -2 }}
                                    whileTap={{ scale: 0.98 }}
                                    className={`p-6 rounded-xl border-2 text-left transition-all duration-200 ${
                                      transferMode === 'phone'
                                        ? 'border-cyan-400 bg-cyan-500/20 text-cyan-300'
                                        : 'border-slate-600/50 bg-slate-700/30 text-slate-300 hover:border-slate-500/60'
                                    }`}
                                  >
                                    <div className="flex items-center gap-3 mb-2">
                                      <motion.div 
                                        className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                                          transferMode === 'phone' ? 'bg-cyan-400/20' : 'bg-slate-600/50'
                                        }`}
                                        whileHover={{ rotate: 10 }}
                                      >
                                        <Phone className={`w-5 h-5 ${
                                          transferMode === 'phone' ? 'text-cyan-400' : 'text-slate-400'
                                        }`} />
                                      </motion.div>
                                      <span className="font-semibold">Direct Cell Transfer</span>
                                    </div>
                                    <p className="text-sm text-slate-400">
                                      Transfer directly to a specific phone number
                                    </p>
                                  </motion.button>
                                </div>
                              </div>
                              
                              <AnimatePresence>
                                {transferMode === 'phone' && (
                                  <motion.div 
                                    initial={{ opacity: 0, height: 0 }}
                                    animate={{ opacity: 1, height: 'auto' }}
                                    exit={{ opacity: 0, height: 0 }}
                                    transition={{ duration: 0.3 }}
                                    className="space-y-2"
                                  >
                                    <label htmlFor="transferNumber" className="block text-sm font-medium text-slate-300">
                                      Transfer Phone Number <span className="text-red-400">*</span>
                                    </label>
                                    <motion.input
                                      type="tel"
                                      id="transferNumber"
                                      value={transferNumber}
                                      onChange={(e) => setTransferNumber(e.target.value)}
                                      placeholder="+1 (555) 123-4567"
                                      whileFocus={{ scale: 1.02 }}
                                      className={`w-full px-6 py-4 border rounded-xl focus:outline-none focus:ring-2 focus:ring-cyan-400/20 transition-colors
                                               bg-slate-700/50 border-slate-600/50 text-white font-medium
                                               ${transferMode === 'phone' && transferNumber && !isValidPhoneNumber(transferNumber)
                                                 ? 'border-red-400/50 bg-red-500/10'
                                                 : 'hover:border-slate-500/60'}`}
                                      required={transferMode === 'phone'}
                                    />
                                    {transferMode === 'phone' && transferNumber && !isValidPhoneNumber(transferNumber) && (
                                      <motion.p 
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className="text-sm text-red-400 font-medium"
                                      >
                                        Please enter a valid 10 or 11-digit phone number
                                      </motion.p>
                                    )}
                                    <p className="text-sm text-slate-400">
                                      All calls will be transferred to this number when a customer wants to speak with a manager
                                    </p>

                                    {/* Warm Transfer Toggle */}
                                    <motion.div
                                      initial={{ opacity: 0, y: 10 }}
                                      animate={{ opacity: 1, y: 0 }}
                                      transition={{ delay: 0.2 }}
                                      className="mt-6 pt-6 border-t border-slate-600/50"
                                    >
                                      <div className="flex items-center justify-between">
                                        <div className="flex-1">
                                          <label className="block text-base font-semibold text-white mb-1">
                                            Warm Transfer (Whisper Mode)
                                          </label>
                                          <p className="text-sm text-slate-400">
                                            When enabled, the AI will brief your rep before connecting the lead. The lead hears hold music while your rep receives a quick summary of the conversation.
                                          </p>
                                        </div>
                                        <motion.button
                                          type="button"
                                          onClick={() => setWarmTransferEnabled(!warmTransferEnabled)}
                                          whileTap={{ scale: 0.95 }}
                                          className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors duration-200 ml-4 ${
                                            warmTransferEnabled ? 'bg-cyan-500' : 'bg-slate-600'
                                          }`}
                                        >
                                          <motion.span
                                            layout
                                            className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-lg transition-transform duration-200 ${
                                              warmTransferEnabled ? 'translate-x-7' : 'translate-x-1'
                                            }`}
                                          />
                                        </motion.button>
                                      </div>
                                      {warmTransferEnabled && !warmTransferV2Enabled && (
                                        <motion.div
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: 'auto' }}
                                          className="mt-4 p-4 bg-cyan-500/10 border border-cyan-400/30 rounded-lg"
                                        >
                                          <p className="text-sm text-cyan-200">
                                            <strong>How it works:</strong> When the AI initiates a transfer, your lead is placed on hold while the system calls your representative. A whisper AI (same voice as your campaign agent) will brief your rep with the lead's name, conversation summary, and key points. Once your rep confirms they're ready, the lead is connected seamlessly.
                                          </p>
                                        </motion.div>
                                      )}

                                      {warmTransferEnabled && (
                                        <motion.div
                                          initial={{ opacity: 0, y: 10 }}
                                          animate={{ opacity: 1, y: 0 }}
                                          transition={{ delay: 0.1 }}
                                          className="mt-4 pt-4 border-t border-slate-600/30"
                                        >
                                          <div className="flex items-center justify-between">
                                            <div className="flex-1">
                                              <label className="block text-sm font-semibold text-white mb-1">
                                                Warm Transfer V2 (Faster)
                                              </label>
                                              <p className="text-xs text-slate-400">
                                                Lead connects to conference immediately (muted) while AI briefs rep. ~15 second transfers instead of 30-60+.
                                              </p>
                                            </div>
                                            <motion.button
                                              type="button"
                                              onClick={() => setWarmTransferV2Enabled(!warmTransferV2Enabled)}
                                              whileTap={{ scale: 0.95 }}
                                              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ml-4 ${
                                                warmTransferV2Enabled ? 'bg-violet-500' : 'bg-slate-600'
                                              }`}
                                            >
                                              <motion.span
                                                layout
                                                className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-lg transition-transform duration-200 ${
                                                  warmTransferV2Enabled ? 'translate-x-6' : 'translate-x-1'
                                                }`}
                                              />
                                            </motion.button>
                                          </div>
                                          {warmTransferV2Enabled && (
                                            <motion.div
                                              initial={{ opacity: 0, height: 0 }}
                                              animate={{ opacity: 1, height: 'auto' }}
                                              className="mt-3 p-3 bg-violet-500/10 border border-violet-400/30 rounded-lg"
                                            >
                                              <p className="text-xs text-violet-200">
                                                <strong>V2 Flow:</strong> Lead joins conference muted while AI delivers a quick brief to your rep. After ~10 seconds, the AI unmutes the lead and disconnects - no waiting for rep confirmation. Much faster handoff with built-in fallback if anything goes wrong.
                                              </p>
                                            </motion.div>
                                          )}
                                        </motion.div>
                                      )}
                                    </motion.div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          </motion.div>
                        </motion.div>
                      )}

                      {activeTab === 'texting' && (
                        <motion.div 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          className="space-y-8"
                        >
                          <motion.div 
                            variants={contentVariants}
                            className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50
                                      shadow-[0_8px_24px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                                      transition-all duration-300"
                          >
                            <motion.h3 
                              initial={{ opacity: 0, x: -20 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ delay: 0.1 }}
                              className="text-xl font-bold text-white mb-6 flex items-center gap-3"
                            >
                              <div className="w-8 h-8 bg-gradient-to-r from-green-400 to-emerald-500 rounded-lg 
                                           flex items-center justify-center shadow-lg">
                                <MessageSquare className="w-5 h-5 text-white" />
                              </div>
                              AI Texting Settings
                            </motion.h3>
                            
                            <div className="space-y-8">
                              {/* Master Toggle */}
                              <motion.div 
                                variants={formFieldVariants}
                                className="pb-6 border-b border-slate-700/50"
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex-1">
                                    <label className="block text-lg font-bold text-white mb-2">
                                      Supercharge with AI Texting
                                    </label>
                                    <p className="text-sm font-medium text-slate-400">
                                      Enable automated SMS follow-ups after voicemails and missed calls to increase engagement and response rates.
                                    </p>
                                  </div>
                                  <motion.button
                                    type="button"
                                    onClick={() => setSuperchargeWithTexting(!superchargeWithTexting)}
                                    whileTap={{ scale: 0.95 }}
                                    className={`relative inline-flex h-10 w-16 items-center rounded-full transition-colors duration-200 ${
                                      superchargeWithTexting ? 'bg-green-500' : 'bg-slate-600'
                                    }`}
                                  >
                                    <motion.span
                                      layout
                                      className={`inline-block h-8 w-8 transform rounded-full bg-white shadow-lg transition-transform duration-200 ${
                                        superchargeWithTexting ? 'translate-x-7' : 'translate-x-1'
                                      }`}
                                    />
                                  </motion.button>
                                </div>
                              </motion.div>

                              {/* Content with overlay when disabled */}
                              <div className="relative">
                                {!superchargeWithTexting && (
                                  <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm rounded-xl z-10 
                                             flex items-center justify-center"
                                  >
                                    <p className="text-slate-400 font-medium text-lg">
                                      Enable AI Texting to configure follow-up settings
                                    </p>
                                  </motion.div>
                                )}

                                <div className={`space-y-6 ${!superchargeWithTexting ? 'opacity-50' : ''}`}>
                                  {/* Voicemail/No Answer Follow-up Section */}
                                  <motion.div 
                                    variants={formFieldVariants}
                                    className="bg-slate-700/30 p-6 rounded-xl border border-slate-600/50"
                                  >
                                    <div className="flex items-center justify-between mb-4">
                                      <div className="flex-1">
                                        <label className="block text-base font-semibold text-white mb-1">
                                          Voicemail & No Answer Follow-up
                                        </label>
                                        <p className="text-sm text-slate-400">
                                          Send text follow-up when call goes to voicemail or gets no answer
                                        </p>
                                      </div>
                                      <motion.button
                                        type="button"
                                        onClick={() => setVoicemailFollowupEnabled(!voicemailFollowupEnabled)}
                                        disabled={!superchargeWithTexting}
                                        whileTap={{ scale: 0.95 }}
                                        className={`relative inline-flex h-8 w-14 items-center rounded-full transition-colors duration-200 ${
                                          voicemailFollowupEnabled ? 'bg-green-500' : 'bg-slate-600'
                                        } ${!superchargeWithTexting ? 'opacity-50 cursor-not-allowed' : ''}`}
                                      >
                                        <motion.span
                                          layout
                                          className={`inline-block h-6 w-6 transform rounded-full bg-white shadow-lg transition-transform duration-200 ${
                                            voicemailFollowupEnabled ? 'translate-x-7' : 'translate-x-1'
                                          }`}
                                        />
                                      </motion.button>
                                    </div>

                                    <AnimatePresence>
                                      {voicemailFollowupEnabled && (
                                        <motion.div
                                          initial={{ opacity: 0, height: 0 }}
                                          animate={{ opacity: 1, height: 'auto' }}
                                          exit={{ opacity: 0, height: 0 }}
                                          transition={{ duration: 0.3 }}
                                          className="mt-4 space-y-3"
                                        >
                                          <label htmlFor="voicemailDelay" className="block text-sm font-semibold text-slate-300">
                                            Delay Before Sending (Minutes)
                                          </label>
                                          <motion.input
                                            type="number"
                                            id="voicemailDelay"
                                            value={voicemailFollowupDelayMinutes}
                                            onChange={(e) => setVoicemailFollowupDelayMinutes(parseInt(e.target.value) || 5)}
                                            min="5"
                                            max="60"
                                            disabled={!superchargeWithTexting}
                                            whileFocus={{ scale: 1.02 }}
                                            className="block w-full px-4 py-3 rounded-lg border border-slate-600/50 
                                                     focus:ring-2 focus:ring-green-400/20 focus:border-green-400
                                                     bg-slate-800/50 backdrop-blur-sm text-white text-base font-medium
                                                     shadow-sm hover:border-slate-500/60 transition-all duration-200
                                                     disabled:opacity-50 disabled:cursor-not-allowed"
                                          />
                                          <div className="p-3 bg-blue-500/10 border border-blue-400/30 rounded-lg">
                                            <p className="text-xs text-blue-200 font-medium">
                                              💡 The AI will send a personalized follow-up text {voicemailFollowupDelayMinutes} minutes after the call 
                                              goes to voicemail or gets no answer, encouraging the lead to respond or book a callback.
                                            </p>
                                          </div>
                                        </motion.div>
                                      )}
                                    </AnimatePresence>
                                  </motion.div>
                                </div>
                              </div>
                            </div>
                          </motion.div>

                          {/* Info Box */}
                          <motion.div 
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.3 }}
                            className="bg-green-500/20 border border-green-400/50 p-6 rounded-2xl backdrop-blur-sm
                                     hover:bg-green-500/30 hover:border-green-400/70 transition-all duration-300"
                          >
                            <h4 className="font-bold text-green-300 mb-3 text-lg flex items-center gap-2">
                              <motion.div
                                animate={{ rotate: [0, 10, -10, 0] }}
                                transition={{ duration: 2, repeat: Infinity }}
                              >
                                <MessageSquare className="w-5 h-5" />
                              </motion.div>
                              How AI Texting Works
                            </h4>
                            <ul className="text-green-200 space-y-2 font-medium">
                              {[
                                'AI analyzes the call outcome and context to personalize each message',
                                'Same behavior applies to both voicemail and no-answer scenarios',
                                'Messages are sent only to leads who haven\'t opted out of SMS',
                                'Responses are tracked and routed to your team for follow-up',
                                'All messages comply with TCPA and A2P 10DLC requirements'
                              ].map((feature, index) => (
                                <motion.li
                                  key={index}
                                  initial={{ opacity: 0, x: -10 }}
                                  animate={{ opacity: 1, x: 0 }}
                                  transition={{ delay: index * 0.1 + 0.4 }}
                                >
                                  • {feature}
                                </motion.li>
                              ))}
                            </ul>
                          </motion.div>
                        </motion.div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Animated Error Display */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: 20, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 20, scale: 0.95 }}
                      transition={{ type: "spring", stiffness: 300, damping: 30 }}
                      className="flex items-center gap-3 p-6 bg-red-500/20 border border-red-400/50
                               text-red-300 rounded-2xl backdrop-blur-sm shadow-lg mt-6"
                    >
                      <motion.div
                        animate={{ rotate: [0, 10, -10, 0] }}
                        transition={{ duration: 0.5 }}
                      >
                        <AlertCircle className="w-6 h-6 flex-shrink-0" />
                      </motion.div>
                      <p className="text-base font-medium">{error}</p>
                      <motion.button
                        onClick={() => setError(null)}
                        whileHover={{ scale: 1.1, rotate: 90 }}
                        whileTap={{ scale: 0.9 }}
                        className="ml-auto p-2 hover:bg-red-500/30 rounded-lg transition-colors"
                      >
                        <X className="w-5 h-5" />
                      </motion.button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Enhanced Footer with animations */}
              <motion.div 
                variants={contentVariants}
                className="p-8 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm"
              >
                <div className="flex justify-end gap-4">
                  <motion.button
                    type="button"
                    onClick={onClose}
                    variants={buttonVariants}
                    whileHover="hover"
                    whileTap="tap"
                    className="px-6 py-3 text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                             border border-slate-600/50 hover:border-slate-500/50 
                             rounded-xl transition-all duration-200 font-medium
                             shadow-lg hover:shadow-xl backdrop-blur-sm"
                  >
                    Cancel
                  </motion.button>
                  
                  <motion.button
                      type="submit"
                      disabled={loading}
                      variants={buttonVariants}
                      whileHover={loading ? {} : "hover"}
                      whileTap={loading ? {} : "tap"}
                      className="px-8 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 
                               text-white rounded-xl hover:from-cyan-600 hover:to-blue-700 
                               transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                               flex items-center gap-3 shadow-lg hover:shadow-xl
                               font-semibold relative overflow-hidden"
                    >
                      {/* Button shine effect */}
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                        animate={{
                          x: ['-100%', '100%']
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          repeatDelay: 3,
                          ease: "easeInOut"
                        }}
                        style={{ transform: 'skewX(-45deg)' }}
                      />
                      
                      <motion.div className="relative z-10 flex items-center gap-3">
                        {loading ? (
                          <>
                            <motion.div
                              animate={{ rotate: 360 }}
                              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                            >
                              <Loader2 className="w-5 h-5" />
                            </motion.div>
                            Saving...
                          </>
                        ) : (
                          <>
                            <motion.div
                              whileHover={{ rotate: 15 }}
                              transition={{ type: "spring", stiffness: 300 }}
                            >
                              <Settings className="w-5 h-5" />
                            </motion.div>
                            Save Changes
                          </>
                        )}
                      </motion.div>
                    </motion.button>
                </div>
              </motion.div>
            </form>

            {/* Ambient lighting effects */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <motion.div
                className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl"
                style={{
                  background: `radial-gradient(circle, #3b82f6 0%, transparent 70%)`,
                  transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
                }}
                animate={{
                  scale: [1, 1.2, 1],
                  opacity: [0.1, 0.3, 0.1]
                }}
                transition={{
                  duration: 8,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
              />
              
              <motion.div
                className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full opacity-15 blur-3xl"
                style={{
                  background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
                  transform: `translate(${mousePosition.x * -0.03}px, ${mousePosition.y * -0.03}px)`
                }}
                animate={{
                  scale: [1.2, 1, 1.2],
                  opacity: [0.15, 0.25, 0.15]
                }}
                transition={{
                  duration: 10,
                  repeat: Infinity,
                  ease: "easeInOut"
                }}
              />
            </div>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}