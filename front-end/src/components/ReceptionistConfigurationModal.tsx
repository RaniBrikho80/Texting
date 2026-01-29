import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings, Save, Loader2, AlertCircle, CheckCircle2, Phone, User, Mic, Route, Zap, Star, Bot, Trash2, Users, BookOpen, Edit2, Mail, Clock } from 'lucide-react';
import { useOrganization } from '../lib/context';
import VIPNumbersManager from './VIPNumbersManager';
import { PhoneBookModal } from './PhoneBookModal';
import { VoiceSelectionModal } from './voice/VoiceSelectionModal';
import type { Voice as VoiceSelectionVoice } from './voice/VoiceCard';
import { getVoiceAsset } from '../config/voiceAssets';
import { EmailIntakeTab } from './EmailIntakeTab';
import { HoursScheduleTab } from './HoursScheduleTab';
import type { BehaviorMode } from './TimeGridSelector';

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

interface ReceptionistConfigSummary {
  id: string;
  agent_id: string;
  receptionist_name: string;
  business_name: string;
  industry_type?: string;
  formality_level?: number;
  voice_id?: string;
  context_memory_enabled?: boolean;
}

interface ReceptionistConfig {
  id: string;
  name: string;
  organization_id: string;
  voice_id: string;
  prompt: string;
  greeting_variations: string[];
  transfer_settings: object;
  status: 'active' | 'inactive';
  created_at: string;
  updated_at: string;
  calls_today: number;
  avg_duration: number;
  total_calls: number;
  business_hours?: { [key: string]: { open?: string; close?: string; closed: boolean } };
  business_hours_grid?: boolean[][];
  receptionist_operation_hours?: boolean[][];
  behavior_schedule?: BehaviorMode[][];
  after_hours_action?: string;
  after_hours_message?: string;
  after_hours_transfer_number?: string;
  timezone?: string;
  voice?: Voice;
  receptionist_config_summary?: ReceptionistConfigSummary;
  context_memory_enabled?: boolean;
}

interface ReceptionistConfigurationModalProps {
  isOpen: boolean;
  onClose: () => void;
  receptionist: ReceptionistConfig;
  onSuccess: (updatedReceptionist: ReceptionistConfig) => void;
}

export function ReceptionistConfigurationModal({ 
  isOpen, 
  onClose, 
  receptionist, 
  onSuccess 
}: ReceptionistConfigurationModalProps) {
  const { organization } = useOrganization();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  
  // Form state
  const [name, setName] = useState(receptionist.name);
  const [status, setStatus] = useState(receptionist.status);
  const [voicemailEnabled, setVoicemailEnabled] = useState(true);
  const [contextMemoryEnabled, setContextMemoryEnabled] = useState(receptionist.receptionist_config_summary?.context_memory_enabled ?? receptionist.context_memory_enabled ?? false);
  const [transferTimeout, setTransferTimeout] = useState(30);
  const [smartRoutingEnabled, setSmartRoutingEnabled] = useState(true);
  const [callRecordingEnabled, setCallRecordingEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState<'general' | 'features' | 'routing' | 'hours' | 'vip' | 'voicemail' | 'email-intake'>('general');
  const [showPhoneBookModal, setShowPhoneBookModal] = useState(false);
  const [phoneBookData, setPhoneBookData] = useState<{ totalEntries: number; categories: number; entries: any[] } | null>(null);
  const [showVoiceLibrary, setShowVoiceLibrary] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<VoiceSelectionVoice[]>([]);

  useEffect(() => {
    if (isOpen && receptionist) {
      setName(receptionist.name);
      setStatus(receptionist.status);
      setContextMemoryEnabled(receptionist.receptionist_config_summary?.context_memory_enabled ?? receptionist.context_memory_enabled ?? false);
      setSuccess(false);
      setError(null);
    }
  }, [isOpen, receptionist]);

  // Fetch phone book data when modal opens
  useEffect(() => {
    const fetchPhoneBookData = async () => {
      if (!isOpen || !receptionist?.id || !organization?.id) return;

      try {
        const token = localStorage.getItem('jwt_token');
        const response = await fetch(
          `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionist.id}/phone-book/entries`,
          {
            headers: {
              'Authorization': `Bearer ${token}`,
              'X-Organization-ID': organization.id
            }
          }
        );
        
        if (response.ok) {
          const result = await response.json();
          
          if (result.success && result.data) {
            const entries = Array.isArray(result.data) ? result.data : (result.data.entries || []);
            const categories = new Set(entries.map((e: any) => e.category_id).filter(Boolean)).size;
            
            setPhoneBookData({
              totalEntries: entries.length,
              categories: categories,
              entries: entries
            });
          }
        }
      } catch (error) {
        console.error('Error fetching phone book data:', error);
      }
    };

    fetchPhoneBookData();
  }, [isOpen, receptionist?.id, organization?.id]);

  // Fetch available voices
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/ai-agents/${receptionist.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          agent_name: name,
          // Add other updatable fields as needed
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update receptionist');
      }

      setSuccess(true);
      
      // Show success message briefly before closing
      setTimeout(() => {
        const updatedReceptionist = { ...receptionist, name, status };
        onSuccess(updatedReceptionist);
        onClose();
      }, 1500);
      
    } catch (error) {
      console.error('Error updating receptionist:', error);
      setError(error instanceof Error ? error.message : 'Failed to update receptionist');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Are you sure you want to delete the receptionist "${receptionist.name}"? This action cannot be undone.`)) {
      return;
    }

    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      
      const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/v1/ai-agents/${receptionist.id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`,
          'X-Organization-ID': organization?.id || '',
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to delete receptionist');
      }

      const result = await response.json();
      
      if (result.status !== 'success') {
        throw new Error(result.message || 'Failed to delete receptionist');
      }

      onSuccess(receptionist); // Trigger refresh of parent list
      onClose();
    } catch (error) {
      console.error('Error deleting receptionist:', error);
      setError(error instanceof Error ? error.message : 'Failed to delete receptionist');
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneBookSave = async (data: { totalEntries: number; categories: number; entries: any[] }) => {
    setPhoneBookData(data);
    setShowPhoneBookModal(false);
    
    // Refetch phone book data to get the latest entries
    try {
      const token = localStorage.getItem('jwt_token');
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionist.id}/phone-book/entries`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization?.id || ''
          }
        }
      );

      if (response.ok) {
        const result = await response.json();
        if (result.success && result.data) {
          const entries = Array.isArray(result.data) ? result.data : (result.data.entries || []);
          const categories = new Set(entries.map((e: any) => e.category_id).filter(Boolean)).size;
          
          setPhoneBookData({
            totalEntries: entries.length,
            categories: categories,
            entries: entries
          });
        }
      }
    } catch (error) {
      console.error('Error refetching phone book data:', error);
    }
  };

  const handleHoursSave = async (hoursData: {
    businessHours: { [key: string]: { open?: string; close?: string; closed: boolean } };
    businessHoursGrid: boolean[][];
    operationHoursGrid: boolean[][];
    behaviorSchedule: string[][];
    afterHoursAction?: string;
    afterHoursMessage?: string;
    afterHoursTransferNumber?: string;
  }) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionist.receptionist_config_summary?.id || receptionist.id}`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            business_hours: hoursData.businessHours,
            business_hours_grid: hoursData.businessHoursGrid,
            receptionist_operation_hours: hoursData.operationHoursGrid,
            behavior_schedule: hoursData.behaviorSchedule,
            after_hours_action: hoursData.afterHoursAction,
            after_hours_message: hoursData.afterHoursMessage,
            after_hours_transfer_number: hoursData.afterHoursTransferNumber
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update hours');
      }

      setSuccess(true);
      setTimeout(() => setSuccess(false), 2000);
    } catch (error) {
      console.error('Error updating hours:', error);
      setError(error instanceof Error ? error.message : 'Failed to update hours');
      throw error;
    }
  };

  const handleVoiceChange = async (voice: VoiceSelectionVoice) => {
    try {
      const token = localStorage.getItem('jwt_token');
      if (!token || !organization?.id) {
        throw new Error('Authentication required');
      }

      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/api/v1/ai-agents/${receptionist.id}/voice`,
        {
          method: 'PATCH',
          headers: {
            'Authorization': `Bearer ${token}`,
            'X-Organization-ID': organization.id,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            voice_id: voice.id
          })
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to update voice');
      }

      const updatedReceptionist = { ...receptionist, voice_id: voice.id, voice: voice as any };
      onSuccess(updatedReceptionist);
      setSuccess(true);
      setTimeout(() => setSuccess(false), 3000);
      
    } catch (error) {
      console.error('Error updating voice:', error);
      setError(error instanceof Error ? error.message : 'Failed to update voice');
    }
  };

  const tabs = [
    { id: 'general', label: 'General', icon: User },
    { id: 'features', label: 'Features', icon: Star },
    { id: 'routing', label: 'Routing', icon: Route },
    { id: 'hours', label: 'Hours', icon: Clock },
    { id: 'vip', label: 'VIP Numbers', icon: Users },
    { id: 'email-intake', label: 'Email Intake', icon: Mail }
  ];

  if (!isOpen) return null;

  const modalContent = (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto flex items-center p-0 sm:p-4 lg:ml-80 z-[100]"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-slate-900/95 backdrop-blur-xl rounded-none sm:rounded-3xl border-0 sm:border border-slate-700/50
                 w-full h-full sm:h-[90vh] flex flex-col z-[110]
                 shadow-[0_32px_80px_rgba(0,0,0,0.4)]"
        style={{ maxWidth: '100%' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex-shrink-0 p-3 sm:p-6 lg:p-8 border-b border-slate-700/50 bg-slate-800/30 backdrop-blur-sm relative overflow-hidden">
          <div className="absolute inset-0 overflow-hidden">
            {Array.from({ length: 6 }).map((_, i) => (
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
            <div className="flex items-center gap-3 sm:gap-4 lg:gap-6">
              <motion.div 
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
                className="relative flex-shrink-0"
              >
                <div className="w-14 h-14 sm:w-16 sm:h-16 lg:w-20 lg:h-20 bg-gradient-to-br from-indigo-500 via-purple-600 to-blue-600 
                             rounded-2xl sm:rounded-3xl flex items-center justify-center
                             shadow-[0_16px_40px_rgba(79,70,229,0.3)]
                             hover:shadow-[0_20px_48px_rgba(79,70,229,0.4)]
                             transition-all duration-300 border-2 border-white/20">
                  <Settings className="w-7 h-7 sm:w-8 sm:h-8 lg:w-10 lg:h-10 text-white" />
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
                  className="absolute -top-1 -right-1 sm:-top-2 sm:-right-2 w-6 h-6 sm:w-8 sm:h-8 bg-gradient-to-r from-cyan-400 to-blue-500 
                           rounded-full flex items-center justify-center shadow-lg"
                >
                  <Bot className="w-3 h-3 sm:w-4 sm:h-4 text-white" />
                </motion.div>
              </motion.div>
              <div className="min-w-0 flex-1">
                <motion.h2 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2, duration: 0.4 }}
                  className="text-xl sm:text-2xl lg:text-4xl font-bold mb-1 sm:mb-2 leading-tight truncate"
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
                  Configure {receptionist.name}
                </motion.h2>
                <motion.p 
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.3, duration: 0.4 }}
                  className="text-xs sm:text-sm lg:text-lg text-blue-100/80 font-light leading-relaxed hidden sm:block"
                >
                  Manage settings and behavior for your AI receptionist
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
              className="p-2 sm:p-3 lg:p-4 text-slate-300 hover:text-white rounded-xl hover:bg-slate-700/50
                       transition-all duration-200 shadow-lg hover:shadow-xl flex-shrink-0"
            >
              <X className="w-5 h-5 sm:w-6 sm:h-6 lg:w-7 lg:h-7" />
            </motion.button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex-shrink-0 border-b border-slate-700/50 bg-slate-800/20 backdrop-blur-sm overflow-x-auto">
          <nav className="flex px-1 sm:px-4 lg:px-8 min-w-max sm:min-w-0">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              
              return (
                <motion.button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-6 lg:px-8 py-2 sm:py-4 lg:py-6 border-b-2 font-semibold text-xs sm:text-sm lg:text-base transition-all duration-300 whitespace-nowrap ${
                    isActive
                      ? 'border-cyan-400 text-cyan-400 bg-cyan-500/10'
                      : 'border-transparent text-slate-400 hover:text-white hover:bg-slate-700/30'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  <span className="sm:hidden">{tab.label.split(' ')[0]}</span>
                </motion.button>
              );
            })}
          </nav>
        </div>

        {/* Tab Content */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 bg-slate-800/20" style={{ minHeight: 0 }}>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.3 }}
            >
              {activeTab === 'general' && (
                <div className="space-y-4 sm:space-y-6 lg:space-y-8">
                  {/* Basic Information */}
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-4 sm:p-6 lg:p-8 border border-slate-700/50">
                    <h3 className="text-base sm:text-lg lg:text-xl font-bold text-white mb-4 sm:mb-5 lg:mb-6 flex items-center gap-2 sm:gap-3">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 bg-gradient-to-r from-cyan-400 to-blue-500 rounded-lg 
                                   flex items-center justify-center shadow-lg">
                        <User className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                      </div>
                      Basic Information
                    </h3>
                    
                    <div className="space-y-4 sm:space-y-5 lg:space-y-6">
                      <div>
                        <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-2 sm:mb-3">
                          Receptionist Name
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          className="w-full px-3 py-2.5 sm:px-4 sm:py-3 lg:px-6 lg:py-4 rounded-lg sm:rounded-xl border border-slate-600/50 
                                   focus:ring-2 focus:ring-cyan-400/20 focus:border-cyan-400
                                   bg-slate-700/50 backdrop-blur-sm text-white text-sm sm:text-base font-medium
                                   shadow-sm hover:border-slate-500/60 transition-all duration-200"
                        />
                      </div>

                      <div>
                        <label className="block text-xs sm:text-sm font-semibold text-slate-300 mb-2 sm:mb-3">
                          Status
                        </label>
                        <div className="flex items-center gap-2 sm:gap-3 lg:gap-4">
                          <motion.button
                            onClick={() => setStatus('active')}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className={`flex items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 lg:px-6 lg:py-3 rounded-lg sm:rounded-xl border-2 transition-all duration-200 text-sm sm:text-base ${
                              status === 'active'
                                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                                : 'border-slate-600/50 bg-slate-700/30 text-slate-300 hover:border-slate-500/60'
                            }`}
                          >
                            <div className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full ${
                              status === 'active' ? 'bg-emerald-400' : 'bg-slate-500'
                            }`} />
                            <span className="font-medium">Active</span>
                          </motion.button>
                          
                          <motion.button
                            onClick={() => setStatus('inactive')}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className={`flex items-center gap-2 sm:gap-3 px-3 py-2 sm:px-4 sm:py-2.5 lg:px-6 lg:py-3 rounded-lg sm:rounded-xl border-2 transition-all duration-200 text-sm sm:text-base ${
                              status === 'inactive'
                                ? 'border-red-400 bg-red-500/20 text-red-300'
                                : 'border-slate-600/50 bg-slate-700/30 text-slate-300 hover:border-slate-500/60'
                            }`}
                          >
                            <div className={`w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full ${
                              status === 'inactive' ? 'bg-red-400' : 'bg-slate-500'
                            }`} />
                            <span className="font-medium">Inactive</span>
                          </motion.button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Voice Information */}
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-xl sm:rounded-2xl p-4 sm:p-6 lg:p-8 border border-slate-700/50">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-purple-400 to-indigo-500 rounded-lg 
                                   flex items-center justify-center shadow-lg">
                        <Mic className="w-5 h-5 text-white" />
                      </div>
                      Voice Configuration
                    </h3>
                    
                    {receptionist.voice ? (
                      <div className="flex items-center gap-4 p-6 bg-slate-700/30 rounded-xl border border-slate-600/50">
                        {(() => {
                          const voiceAsset = getVoiceAsset(receptionist.voice.name || '');
                          return voiceAsset?.videoUrl ? (
                            <div className="w-32 h-32 rounded-xl overflow-hidden border border-slate-600/50 bg-slate-800/50 flex-shrink-0 shadow-lg">
                              <video
                                src={voiceAsset.videoUrl}
                                autoPlay
                                loop
                                muted
                                playsInline
                                className="w-full h-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className={`w-32 h-32 rounded-xl flex items-center justify-center flex-shrink-0 ${
                              receptionist.voice.gender === 'male' 
                                ? 'bg-gradient-to-br from-blue-500/20 to-blue-600/20 border border-blue-400/30' 
                                : 'bg-gradient-to-br from-pink-500/20 to-pink-600/20 border border-pink-400/30'
                            }`}>
                              <User className={`w-12 h-12 ${
                                receptionist.voice.gender === 'male' ? 'text-blue-400' : 'text-pink-400'
                              }`} />
                            </div>
                          );
                        })()}
                        <div className="flex-1">
                          <div className="font-bold text-white text-lg">{receptionist.voice.name || 'Unknown Voice'}</div>
                          <div className="text-sm text-slate-400 mb-2">{receptionist.voice.description || 'No description available'}</div>
                          <div className="flex flex-wrap gap-2">
                            {receptionist.voice.personality_traits?.traits?.length > 0 ? (
                              receptionist.voice.personality_traits.traits.map((trait) => (
                                <span
                                  key={trait}
                                  className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium 
                                           bg-slate-600/50 text-slate-300 border border-slate-500/50"
                                >
                                  {trait}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-500 italic">No personality traits available</span>
                            )}
                          </div>
                        </div>
                        <button 
                          onClick={() => setShowVoiceLibrary(true)}
                          className="px-4 py-2 text-blue-400 hover:text-blue-300 bg-blue-500/20 
                                         hover:bg-blue-500/30 rounded-lg transition-all duration-200
                                         text-sm font-medium">
                          Change Voice
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-4 p-6 bg-slate-700/30 rounded-xl border border-slate-600/50">
                        <div className="w-16 h-16 rounded-xl flex items-center justify-center bg-slate-600/30 border border-slate-500/30">
                          <User className="w-8 h-8 text-slate-500" />
                        </div>
                        <div className="flex-1">
                          <div className="font-bold text-white text-lg">No Voice Configured</div>
                          <div className="text-sm text-slate-400">Configure a voice for this receptionist</div>
                        </div>
                        <button 
                          onClick={() => setShowVoiceLibrary(true)}
                          className="px-4 py-2 text-blue-400 hover:text-blue-300 bg-blue-500/20 
                                         hover:bg-blue-500/30 rounded-lg transition-all duration-200
                                         text-sm font-medium">
                          Configure Voice
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'features' && (
                <div className="space-y-8">
                  {/* AI Features */}
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-purple-400 to-violet-500 rounded-lg 
                                   flex items-center justify-center shadow-lg">
                        <Bot className="w-5 h-5 text-white" />
                      </div>
                      AI Features
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
                          <div className="flex-1">
                            <label className="text-sm font-medium text-slate-300">Context Memory</label>
                            <p className="text-xs text-slate-400 mt-1">Remember caller details across conversations</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={contextMemoryEnabled}
                            onChange={async (e) => {
                              const enabled = e.target.checked;
                              const previousValue = contextMemoryEnabled;
                              setContextMemoryEnabled(enabled);
                              
                              const token = localStorage.getItem('jwt_token');
                              if (!token || !organization?.id) {
                                setError('Authentication required');
                                setContextMemoryEnabled(previousValue);
                                return;
                              }
                              
                              try {
                                const response = await fetch(
                                  `${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/${receptionist.receptionist_config_summary?.id || receptionist.id}/config`,
                                  {
                                    method: 'PATCH',
                                    headers: {
                                      'Authorization': `Bearer ${token}`,
                                      'X-Organization-ID': organization.id,
                                      'Content-Type': 'application/json'
                                    },
                                    body: JSON.stringify({ context_memory_enabled: enabled })
                                  }
                                );
                                
                                if (!response.ok) {
                                  throw new Error('Failed to save setting');
                                }
                              } catch (error) {
                                console.error('Failed to update context memory setting:', error);
                                setError('Failed to update context memory setting');
                                setContextMemoryEnabled(previousValue);
                              }
                            }}
                            className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
                          />
                        </div>

                        <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
                          <div>
                            <label className="text-sm font-medium text-slate-300">Call Recording</label>
                            <p className="text-xs text-slate-400 mt-1">Record calls for quality and training</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={callRecordingEnabled}
                            onChange={(e) => setCallRecordingEnabled(e.target.checked)}
                            className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
                          />
                        </div>
                      </div>

                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
                          <div>
                            <label className="text-sm font-medium text-slate-300">Voicemail</label>
                            <p className="text-xs text-slate-400 mt-1">Take messages when transfers fail</p>
                          </div>
                          <input
                            type="checkbox"
                            checked={voicemailEnabled}
                            onChange={(e) => setVoicemailEnabled(e.target.checked)}
                            className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Performance Metrics */}
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-emerald-400 to-teal-500 rounded-lg 
                                   flex items-center justify-center shadow-lg">
                        <Star className="w-5 h-5 text-white" />
                      </div>
                      Performance Overview
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="text-center p-6 bg-slate-700/30 rounded-xl border border-slate-600/50">
                        <div className="text-3xl font-bold text-emerald-400 mb-2">{receptionist.calls_today || 0}</div>
                        <div className="text-slate-400 font-medium">Calls Today</div>
                      </div>
                      <div className="text-center p-6 bg-slate-700/30 rounded-xl border border-slate-600/50">
                        <div className="text-3xl font-bold text-purple-400 mb-2">
                          {Math.round((receptionist.avg_duration || 0) / 60)}m
                        </div>
                        <div className="text-slate-400 font-medium">Avg Duration</div>
                      </div>
                      <div className="text-center p-6 bg-slate-700/30 rounded-xl border border-slate-600/50">
                        <div className="text-3xl font-bold text-blue-400 mb-2">
                          {(receptionist.total_calls || 0).toLocaleString()}
                        </div>
                        <div className="text-slate-400 font-medium">Total Calls</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'routing' && (
                <div className="space-y-8">
                  {/* Phone Book */}
                  <div className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-8 border border-slate-700/50">
                    <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
                      <div className="w-8 h-8 bg-gradient-to-r from-indigo-400 to-purple-500 rounded-lg 
                                   flex items-center justify-center shadow-lg">
                        <BookOpen className="w-5 h-5 text-white" />
                      </div>
                      Phone Book
                    </h3>
                    
                    <div className="bg-slate-700/30 rounded-xl p-6 border border-slate-600/50">
                      {phoneBookData && phoneBookData.totalEntries > 0 ? (
                        <div>
                          <div className="flex items-center justify-between mb-4">
                            <div>
                              <div className="flex items-center gap-3 mb-2">
                                <Phone className="w-5 h-5 text-indigo-400" />
                                <span className="text-white font-medium">
                                  {phoneBookData.totalEntries} {phoneBookData.totalEntries === 1 ? 'Contact' : 'Contacts'} Configured
                                </span>
                              </div>
                              <p className="text-slate-400 text-sm">
                                Manage transfer contacts across {phoneBookData.categories} {phoneBookData.categories === 1 ? 'category' : 'categories'}
                              </p>
                            </div>
                            <motion.button
                              onClick={() => setShowPhoneBookModal(true)}
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              className="p-2 text-indigo-400 hover:text-indigo-300 rounded-lg hover:bg-indigo-500/20
                                       transition-all duration-200"
                            >
                              <Edit2 className="w-4 h-4" />
                            </motion.button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-center py-4">
                          <Phone className="w-12 h-12 text-slate-500 mx-auto mb-3" />
                          <p className="text-slate-400 text-sm mb-4">
                            No phone book contacts configured yet
                          </p>
                          <motion.button
                            onClick={() => setShowPhoneBookModal(true)}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white 
                                     rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-all duration-200
                                     shadow-lg hover:shadow-xl font-medium inline-flex items-center gap-2"
                          >
                            <BookOpen className="w-4 h-4" />
                            Manage Phone Book
                          </motion.button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'hours' && (
                <HoursScheduleTab
                  agentId={receptionist.id}
                  organizationId={organization?.id || ''}
                  businessHours={receptionist.business_hours}
                  businessHoursGrid={receptionist.business_hours_grid}
                  operationHoursGrid={receptionist.receptionist_operation_hours}
                  behaviorSchedule={receptionist.behavior_schedule}
                  afterHoursAction={receptionist.after_hours_action}
                  afterHoursMessage={receptionist.after_hours_message}
                  afterHoursTransferNumber={receptionist.after_hours_transfer_number}
                  timezone={receptionist.timezone}
                  onSave={handleHoursSave}
                />
              )}

              {activeTab === 'vip' && (
                <div>
                  <VIPNumbersManager 
                    organizationId={organization?.id || ''}
                    receptionistConfigId={receptionist.receptionist_config_summary?.id || ''}
                  />
                </div>
              )}

              {activeTab === 'email-intake' && (
                <div>
                  <EmailIntakeTab receptionistId={receptionist.id} />
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 p-3 sm:p-6 lg:p-8 border-t border-slate-700/50 bg-slate-800/30 backdrop-blur-sm">
          <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3 sm:gap-0">
            <motion.button
              onClick={handleDelete}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center gap-2 px-4 sm:px-5 lg:px-6 py-2.5 sm:py-3 text-sm sm:text-base text-red-300 bg-red-500/20 
                       hover:bg-red-500/30 border border-red-400/50 hover:border-red-400/70 
                       rounded-lg sm:rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl font-medium"
            >
              <Trash2 className="w-4 h-4 sm:w-5 sm:h-5" />
              Delete Receptionist
            </motion.button>
            
            <div className="flex flex-col sm:flex-row gap-2 sm:gap-4 flex-1 sm:flex-initial">
              <motion.button
                type="button"
                onClick={onClose}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="px-4 sm:px-5 lg:px-6 py-2.5 sm:py-3 text-sm sm:text-base text-slate-300 hover:text-white bg-slate-700/50 hover:bg-slate-600/50 
                         border border-slate-600/50 hover:border-slate-500/50 
                         rounded-lg sm:rounded-xl transition-all duration-200 font-medium
                         shadow-lg hover:shadow-xl backdrop-blur-sm"
              >
                Cancel
              </motion.button>
              
              <motion.button
                onClick={handleSubmit}
                disabled={loading}
                whileHover={{ scale: loading ? 1 : 1.02 }}
                whileTap={{ scale: loading ? 1 : 0.98 }}
                className="px-6 sm:px-7 lg:px-8 py-2.5 sm:py-3 text-sm sm:text-base bg-gradient-to-r from-cyan-500 to-blue-600 
                         text-white rounded-lg sm:rounded-xl hover:from-cyan-600 hover:to-blue-700 
                         transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed 
                         flex items-center justify-center gap-2 sm:gap-3 shadow-lg hover:shadow-xl font-semibold"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
                    Saving...
                  </>
                ) : success ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                    Saved!
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 sm:w-5 sm:h-5" />
                    Save Changes
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>

        {/* Success/Error Messages */}
        {error && (
          <div className="absolute bottom-4 left-4 right-4">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 p-4 bg-red-500/20 text-red-300 rounded-xl border border-red-400/50 backdrop-blur-sm"
            >
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p className="text-sm font-medium">{error}</p>
              <button
                onClick={() => setError(null)}
                className="ml-auto text-red-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </motion.div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );

  const portalContent = (
    <>
      {modalContent}
      
      {/* Phone Book Modal */}
      <PhoneBookModal
        isOpen={showPhoneBookModal}
        onClose={() => setShowPhoneBookModal(false)}
        organizationId={organization?.id || ''}
        receptionistAgentId={receptionist.id}
        onSave={handlePhoneBookSave}
        initialData={phoneBookData}
      />

      {/* Voice Selection Modal */}
      <VoiceSelectionModal
        isOpen={showVoiceLibrary}
        onClose={() => setShowVoiceLibrary(false)}
        currentVoiceId={receptionist.voice?.id}
        voices={availableVoices}
        onVoiceSelect={handleVoiceChange}
      />
    </>
  );

  return createPortal(portalContent, document.body);
}