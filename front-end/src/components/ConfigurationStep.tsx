import { useState } from 'react';
import { motion } from 'framer-motion';
import { Settings, MessageSquare, Phone, Route, Zap, Star, Edit2, X, Voicemail, Clock, HardDrive, Mail, Users, Plus, Trash2, AlertCircle, UserCheck } from 'lucide-react';
import { PhoneBookModal } from './PhoneBookModal';
import { Toggle } from './ui/Toggle';
import { 
  BehaviorMode,
  createDefaultBehaviorGrid,
  convertBooleanGridToBehaviorGrid
} from './TimeGridSelector';

interface AfterHoursSettings {
  action: 'voicemail' | 'custom_message' | 'transfer' | 'ai_available';
  customMessage?: string;
  transferNumber?: string;
  voicemailGreeting?: string;
  voicemailMaxDuration?: number;
  voicemailQuota?: number;
}

interface NotificationSettings {
  notificationType: 'admins' | 'custom';
  customEmail?: string;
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
  notificationSettings?: NotificationSettings;
  useIndustryDefaults: boolean;
  phoneBookSummary?: { totalEntries: number; categories: number } | null;
  phoneBookData?: any;
  contextMemoryEnabled?: boolean;
  vipTransfersEnabled?: boolean;
  vipNumbers?: VIPNumber[];
  transcriptSummaryEnabled?: boolean;
  enableCallRecording?: boolean;
  businessLineSettings?: BusinessLineSettings;
}

interface ConfigurationStepProps {
  formData: CreateReceptionistData;
  onChange: (updates: Partial<CreateReceptionistData>) => void;
  organizationId: string;
}

export function ConfigurationStep({ 
  formData, 
  onChange, 
  organizationId 
}: ConfigurationStepProps) {
  const [vipTransfersEnabled, setVipTransfersEnabled] = useState(formData.vipTransfersEnabled ?? false);
  const [voicemailEnabled, setVoicemailEnabled] = useState(formData.transferSettings.voicemailEnabled);
  const [showPhoneBookModal, setShowPhoneBookModal] = useState(false);
  const [phoneBookData, setPhoneBookData] = useState(formData.phoneBookData || null);
  const [showVIPForm, setShowVIPForm] = useState(false);
  const [vipNumbers, setVipNumbers] = useState<VIPNumber[]>(formData.vipNumbers || []);
  const [newVipNumber, setNewVipNumber] = useState<Partial<VIPNumber>>({
    phone_number: '',
    name: '',
    transfer_to: '',
    transfer_to_name: '',
    notes: '',
    is_active: true
  });
  const [vipFormError, setVipFormError] = useState('');
  const [afterHoursSettings, setAfterHoursSettings] = useState<AfterHoursSettings>(
    formData.afterHoursSettings || { action: 'ai_available' }
  );
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(
    formData.notificationSettings || { notificationType: 'admins' }
  );
  const [transcriptSummaryEnabled, setTranscriptSummaryEnabled] = useState(formData.transcriptSummaryEnabled ?? false);
  const [enableCallRecording, setEnableCallRecording] = useState(formData.enableCallRecording ?? true);
  const [businessLineSettings, setBusinessLineSettings] = useState<BusinessLineSettings>(
    formData.businessLineSettings || {
      originalBusinessLine: '',
      humanTransferNumber: '',
      transferExtension: '',
      transferMethod: 'direct'
    }
  );
  
  const handleBusinessLineChange = (updates: Partial<BusinessLineSettings>) => {
    const newSettings = { ...businessLineSettings, ...updates };
    setBusinessLineSettings(newSettings);
    onChange({ businessLineSettings: newSettings });
  };
  
  const normalizePhone = (phone: string) => phone.replace(/\D/g, '');
  
  const transferLoopWarning = businessLineSettings.originalBusinessLine && 
    businessLineSettings.humanTransferNumber &&
    normalizePhone(businessLineSettings.originalBusinessLine) === normalizePhone(businessLineSettings.humanTransferNumber);
  
  const behaviorSchedule: BehaviorMode[][] = (() => {
    if (formData.behaviorSchedule && formData.behaviorSchedule.length === 7) {
      return formData.behaviorSchedule;
    }
    if (formData.receptionistOperationHoursGrid && formData.receptionistOperationHoursGrid.length === 7) {
      return convertBooleanGridToBehaviorGrid(formData.receptionistOperationHoursGrid);
    }
    return createDefaultBehaviorGrid();
  })();

  const handleVipTransfersToggle = (enabled: boolean) => {
    setVipTransfersEnabled(enabled);
    onChange({ vipTransfersEnabled: enabled });
  };

  const formatPhoneNumber = (phone: string) => {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 10) {
      return `(${cleaned.slice(0, 3)}) ${cleaned.slice(3, 6)}-${cleaned.slice(6)}`;
    } else if (cleaned.length === 11 && cleaned.startsWith('1')) {
      return `+1 (${cleaned.slice(1, 4)}) ${cleaned.slice(4, 7)}-${cleaned.slice(7)}`;
    }
    return phone;
  };

  const handleAddVipNumber = () => {
    setVipFormError('');
    
    if (!newVipNumber.phone_number) {
      setVipFormError('VIP phone number is required');
      return;
    }
    if (!newVipNumber.transfer_to) {
      setVipFormError('Transfer to number is required');
      return;
    }

    const vipEntry: VIPNumber = {
      id: `temp-${Date.now()}`,
      phone_number: formatPhoneNumber(newVipNumber.phone_number || ''),
      name: newVipNumber.name || '',
      transfer_to: formatPhoneNumber(newVipNumber.transfer_to || ''),
      transfer_to_name: newVipNumber.transfer_to_name || '',
      notes: newVipNumber.notes || '',
      is_active: true
    };

    const updatedVipNumbers = [...vipNumbers, vipEntry];
    setVipNumbers(updatedVipNumbers);
    onChange({ vipNumbers: updatedVipNumbers });
    
    // Reset form
    setNewVipNumber({
      phone_number: '',
      name: '',
      transfer_to: '',
      transfer_to_name: '',
      notes: '',
      is_active: true
    });
    setShowVIPForm(false);
  };

  const handleRemoveVipNumber = (id: string) => {
    const updatedVipNumbers = vipNumbers.filter(v => v.id !== id);
    setVipNumbers(updatedVipNumbers);
    onChange({ vipNumbers: updatedVipNumbers });
  };

  const handlePhoneBookSave = (data: { totalEntries: number; categories: number; entries: any[] }) => {
    setPhoneBookData(data);
    onChange({ 
      phoneBookSummary: { totalEntries: data.totalEntries, categories: data.categories },
      phoneBookData: data 
    });
    setShowPhoneBookModal(false);
  };

  const handleVoicemailToggle = (enabled: boolean) => {
    setVoicemailEnabled(enabled);
    onChange({
      transferSettings: {
        ...formData.transferSettings,
        voicemailEnabled: enabled
      }
    });
  };

  const handleAfterHoursChange = (updates: Partial<AfterHoursSettings>) => {
    const newSettings = { ...afterHoursSettings, ...updates };
    setAfterHoursSettings(newSettings);
    onChange({ afterHoursSettings: newSettings });
  };

  const handleNotificationSettingsChange = (updates: Partial<NotificationSettings>) => {
    const newSettings = { ...notificationSettings, ...updates };
    setNotificationSettings(newSettings);
    onChange({ notificationSettings: newSettings });
  };

  // Helper to detect which behaviors are painted on the grid
  const getPaintedBehaviors = (): Set<BehaviorMode> => {
    const behaviors = new Set<BehaviorMode>();
    for (const day of behaviorSchedule) {
      for (const slot of day) {
        behaviors.add(slot);
      }
    }
    return behaviors;
  };

  const paintedBehaviors = getPaintedBehaviors();
  const hasVoicemailSlots = paintedBehaviors.has('voicemail');
  const hasCustomMessageSlots = paintedBehaviors.has('custom_message');
  const hasTransferSlots = paintedBehaviors.has('transfer');
  const hasConfigurableBehaviors = hasVoicemailSlots || hasCustomMessageSlots || hasTransferSlots;

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-8"
    >
      {/* Header */}
      <motion.div variants={itemVariants} className="text-center space-y-4">
        <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-indigo-600 
                     rounded-2xl flex items-center justify-center mx-auto shadow-lg">
          <Settings className="w-8 h-8 text-white" />
        </div>
        <div>
          <h2 className="text-2xl font-bold text-white mb-2">
            Configure Settings
          </h2>
          <p className="text-blue-100/80 max-w-2xl mx-auto leading-relaxed font-light">
            Fine-tune your receptionist's behavior and operational settings.
          </p>
        </div>
      </motion.div>

      {/* Business Line & Human Transfers Section */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500/20 to-blue-500/20 
                       rounded-xl flex items-center justify-center border border-indigo-400/30">
            <Phone className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Business Line & Human Transfers</h3>
            <p className="text-xs text-slate-400 mt-0.5">Configure your main business number and how calls transfer to your team</p>
          </div>
        </div>

        <div className="space-y-6">
          {/* Original Business Line */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-300">
              Your Current Business Number
            </label>
            <p className="text-xs text-slate-400 mb-2">
              This is the number customers call today. You'll set up call forwarding from this number to your AI receptionist.
            </p>
            <input
              type="tel"
              value={businessLineSettings.originalBusinessLine || ''}
              onChange={(e) => handleBusinessLineChange({ originalBusinessLine: formatPhoneNumber(e.target.value) })}
              placeholder="(555) 123-4567"
              className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50"
            />
          </div>

          {/* Human Transfer Destination */}
          <div className="space-y-2">
            <label className="block text-sm font-medium text-slate-300">
              Human Transfer Destination
            </label>
            <p className="text-xs text-slate-400 mb-2">
              When the AI needs to transfer to a human, where should it send the call? This must be different from your forwarded business line to avoid loops.
            </p>
            
            {/* Transfer Method Selection */}
            <div className="flex flex-wrap gap-2 mb-3">
              {[
                { id: 'direct', label: 'Direct Line' },
                { id: 'cell', label: 'Cell Phone' },
                { id: 'extension', label: 'Extension' },
                { id: 'ring_group', label: 'Ring Group' }
              ].map((method) => (
                <button
                  key={method.id}
                  type="button"
                  onClick={() => handleBusinessLineChange({ transferMethod: method.id as BusinessLineSettings['transferMethod'] })}
                  className={`px-3 py-1.5 text-sm rounded-lg border transition-all ${
                    businessLineSettings.transferMethod === method.id
                      ? 'bg-indigo-500/20 border-indigo-500 text-indigo-300'
                      : 'bg-slate-700/30 border-slate-600/50 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {method.label}
                </button>
              ))}
            </div>
            
            <div className="flex gap-3">
              <input
                type="tel"
                value={businessLineSettings.humanTransferNumber || ''}
                onChange={(e) => handleBusinessLineChange({ humanTransferNumber: formatPhoneNumber(e.target.value) })}
                placeholder="(555) 987-6543"
                className={`flex-1 px-4 py-3 bg-slate-700/50 border rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-indigo-500/50 ${
                  transferLoopWarning ? 'border-red-500/50' : 'border-slate-600/50 focus:border-indigo-500/50'
                }`}
              />
              {businessLineSettings.transferMethod === 'extension' && (
                <input
                  type="text"
                  value={businessLineSettings.transferExtension || ''}
                  onChange={(e) => handleBusinessLineChange({ transferExtension: e.target.value })}
                  placeholder="Ext. 101"
                  className="w-28 px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50"
                />
              )}
            </div>
            
            {/* Transfer Loop Warning */}
            {transferLoopWarning && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-start gap-2 p-3 bg-red-500/10 border border-red-500/30 rounded-lg mt-2"
              >
                <AlertCircle className="w-4 h-4 text-red-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm text-red-400 font-medium">Transfer Loop Detected</p>
                  <p className="text-xs text-red-400/80 mt-0.5">
                    The transfer number matches your forwarded business line. This will create an infinite loop. 
                    Please use a different number like a direct line, cell phone, or extension.
                  </p>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>

      {/* VIP Transfers Section */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-amber-500/20 to-yellow-500/20 
                         rounded-xl flex items-center justify-center border border-amber-400/30">
              <Star className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">VIP Transfers</h3>
              <p className="text-xs text-slate-400 mt-0.5">Route important callers to designated contacts</p>
            </div>
          </div>
          <Toggle
            enabled={vipTransfersEnabled}
            onChange={handleVipTransfersToggle}
            size="md"
          />
        </div>

        {vipTransfersEnabled && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="space-y-4"
          >
            {/* Existing VIP Numbers List */}
            {vipNumbers.length > 0 ? (
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-300">Configured VIP Numbers:</p>
                {vipNumbers.map((vip) => (
                  <div 
                    key={vip.id} 
                    className="flex items-center justify-between p-3 bg-slate-700/50 rounded-lg border border-slate-600/50"
                  >
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Star className="w-4 h-4 text-amber-400" />
                        <span className="text-white font-medium">{vip.name || 'VIP Caller'}</span>
                        <span className="text-slate-400 text-sm">({vip.phone_number})</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        Transfers to: {vip.transfer_to_name || vip.transfer_to}
                      </p>
                    </div>
                    <button
                      onClick={() => handleRemoveVipNumber(vip.id)}
                      className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : !showVIPForm && (
              <div className="flex flex-col items-center py-8 px-4 bg-slate-700/20 rounded-xl border border-dashed border-slate-600/50">
                <div className="w-16 h-16 bg-gradient-to-br from-amber-500/10 to-yellow-500/10 rounded-2xl flex items-center justify-center mb-4 border border-amber-400/20">
                  <UserCheck className="w-8 h-8 text-amber-400/60" />
                </div>
                <h4 className="text-sm font-medium text-slate-300 mb-1">No VIP Numbers Yet</h4>
                <p className="text-xs text-slate-500 text-center max-w-xs mb-4">
                  Add phone numbers of your most important callers so they're automatically transferred to the right person.
                </p>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowVIPForm(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-600 to-yellow-600 
                           text-white rounded-lg hover:from-amber-700 hover:to-yellow-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl font-medium text-sm"
                >
                  <Plus className="w-4 h-4" />
                  Add Your First VIP
                </motion.button>
              </div>
            )}

            {/* Add VIP Number Form */}
            {showVIPForm ? (
              <div className="bg-slate-700/30 rounded-xl p-4 border border-amber-500/30 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-medium text-white">Add VIP Number</h4>
                    <button
                      onClick={() => {
                        setShowVIPForm(false);
                        setVipFormError('');
                      }}
                      className="p-1 hover:bg-slate-600/50 rounded-lg transition-colors"
                    >
                      <X className="w-4 h-4 text-slate-400" />
                    </button>
                  </div>

                  {vipFormError && (
                    <div className="flex items-center gap-2 p-2 bg-red-500/10 border border-red-500/30 rounded-lg">
                      <AlertCircle className="w-4 h-4 text-red-400" />
                      <span className="text-sm text-red-400">{vipFormError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">VIP Phone Number *</label>
                      <input
                        type="tel"
                        placeholder="(555) 123-4567"
                        value={newVipNumber.phone_number || ''}
                        onChange={(e) => setNewVipNumber(prev => ({ ...prev, phone_number: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-600/50 border border-slate-500/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">VIP Name (optional)</label>
                      <input
                        type="text"
                        placeholder="John Smith"
                        value={newVipNumber.name || ''}
                        onChange={(e) => setNewVipNumber(prev => ({ ...prev, name: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-600/50 border border-slate-500/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Transfer To Number *</label>
                      <input
                        type="tel"
                        placeholder="(555) 987-6543"
                        value={newVipNumber.transfer_to || ''}
                        onChange={(e) => setNewVipNumber(prev => ({ ...prev, transfer_to: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-600/50 border border-slate-500/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-slate-400 mb-1">Transfer To Name (optional)</label>
                      <input
                        type="text"
                        placeholder="Sales Team"
                        value={newVipNumber.transfer_to_name || ''}
                        onChange={(e) => setNewVipNumber(prev => ({ ...prev, transfer_to_name: e.target.value }))}
                        className="w-full px-3 py-2 bg-slate-600/50 border border-slate-500/50 rounded-lg text-white text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500/50"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => {
                        setShowVIPForm(false);
                        setVipFormError('');
                      }}
                      className="px-3 py-1.5 text-sm text-slate-300 hover:bg-slate-600/50 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleAddVipNumber}
                      className="px-3 py-1.5 text-sm bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg transition-colors"
                    >
                      Add VIP Number
                    </button>
                  </div>
                </div>
              ) : vipNumbers.length > 0 && (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowVIPForm(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-600 to-yellow-600 
                           text-white rounded-lg hover:from-amber-700 hover:to-yellow-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl font-medium text-sm"
                >
                  <Plus className="w-4 h-4" />
                  Add Another VIP
                </motion.button>
              )}
          </motion.div>
        )}
      </motion.div>

      {/* Call Routing Section */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gradient-to-br from-blue-500/20 to-indigo-500/20 
                       rounded-xl flex items-center justify-center border border-blue-400/30">
            <Phone className="w-5 h-5 text-blue-400" />
          </div>
          <h3 className="text-lg font-bold text-white">Call Routing & Management</h3>
        </div>

        <div className="space-y-6">
          {/* Voicemail Settings */}
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-indigo-500/20 rounded-lg flex items-center justify-center border border-indigo-400/30">
                  <MessageSquare className="w-4 h-4 text-indigo-400" />
                </div>
                <div>
                  <span className="text-sm font-medium text-slate-300">
                    Voicemail Recording
                  </span>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Record messages when calls cannot be transferred
                  </p>
                </div>
              </div>
              <Toggle
                enabled={voicemailEnabled}
                onChange={handleVoicemailToggle}
                size="md"
              />
            </div>

            {voicemailEnabled && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="bg-slate-700/30 rounded-xl p-4 border border-slate-600/50"
              >
                <div className="grid grid-cols-1 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-300 mb-2">
                      Email Notifications
                    </label>
                    <div className="px-3 py-2 bg-slate-600/50 border border-slate-500/50 rounded-lg text-slate-300">
                      Immediate (sent when voicemail is received)
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {/* Route Management */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-semibold text-slate-300">Call Route Management</h4>
                <p className="text-xs text-slate-400 mt-1">Configure advanced routing rules and destinations</p>
              </div>
              <motion.button
                onClick={() => setShowPhoneBookModal(true)}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-blue-600 
                         text-white rounded-lg hover:from-indigo-700 hover:to-blue-700 
                         transition-all duration-200 shadow-lg hover:shadow-xl font-medium text-sm"
              >
                <Route className="w-4 h-4" />
                Contact Book
              </motion.button>
            </div>

            {/* Phone Book Summary */}
            {formData.phoneBookSummary && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="bg-slate-700/30 border border-slate-600/50 rounded-xl p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-emerald-500/20 rounded-lg flex items-center justify-center border border-emerald-400/30">
                    <Phone className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-white">
                      Phone Book Configured
                    </div>
                    <div className="text-xs text-slate-400">
                      {formData.phoneBookSummary.totalEntries} contacts in {formData.phoneBookSummary.categories} categories
                    </div>
                  </div>
                  <motion.button
                    onClick={() => setShowPhoneBookModal(true)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="ml-auto p-2 text-blue-400 hover:text-blue-300 rounded-lg hover:bg-blue-500/20"
                  >
                    <Edit2 className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Notification Settings */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-3 mb-4">
          <div className="w-8 h-8 bg-gradient-to-br from-blue-500/20 to-cyan-500/20 
                       rounded-lg flex items-center justify-center border border-blue-400/30">
            <Mail className="w-4 h-4 text-blue-400" />
          </div>
          <h4 className="text-md font-semibold text-white">Notification Settings</h4>
        </div>
        <p className="text-sm text-slate-400 mb-4">
          Configure behavior settings and notification preferences
        </p>

        {/* Behavior-specific settings - only show when those behaviors are painted on the grid */}
        <div className="space-y-4">
          {!hasConfigurableBehaviors && (
            <div className="p-4 bg-emerald-500/10 border border-emerald-400/30 rounded-xl">
              <div className="flex items-center gap-2 text-emerald-400">
                <Zap className="w-4 h-4" />
                <span className="text-sm font-medium">AI Available 24/7</span>
              </div>
              <p className="text-xs text-slate-400 mt-2">
                Your AI receptionist will answer calls at any time with full capabilities. Paint Voicemail, Custom Message, or Transfer behaviors on the schedule above to configure additional settings.
              </p>
            </div>
          )}

          {hasVoicemailSlots && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-4 p-4 bg-slate-700/30 rounded-xl border border-slate-600/50"
            >
              <div className="flex items-center gap-2 mb-2">
                <Voicemail className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-medium text-slate-300">Voicemail Settings</span>
                <span className="text-xs text-slate-500 ml-2">(for amber time slots)</span>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-slate-300">
                  Voicemail Greeting Message
                </label>
                <textarea
                  value={afterHoursSettings.voicemailGreeting || ''}
                  onChange={(e) => handleAfterHoursChange({ voicemailGreeting: e.target.value })}
                  placeholder="Please leave your message after the tone, and we will get back to you as soon as possible."
                  className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50 resize-none"
                  rows={3}
                />
                <p className="text-xs text-slate-500">
                  This message will be read to callers before they leave a voicemail
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-300">
                    <Clock className="w-4 h-4 text-slate-400" />
                    Max Duration (seconds)
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={600}
                    value={afterHoursSettings.voicemailMaxDuration || 180}
                    onChange={(e) => handleAfterHoursChange({ voicemailMaxDuration: parseInt(e.target.value) || 180 })}
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-slate-200 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50"
                  />
                  <p className="text-xs text-slate-500">
                    Maximum recording length (30-600 seconds)
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-sm font-medium text-slate-300">
                    <HardDrive className="w-4 h-4 text-slate-400" />
                    Storage Quota
                  </label>
                  <select
                    value={afterHoursSettings.voicemailQuota || 100}
                    onChange={(e) => handleAfterHoursChange({ voicemailQuota: parseInt(e.target.value) })}
                    className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-slate-200 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50"
                  >
                    <option value={50}>50 voicemails</option>
                    <option value={100}>100 voicemails</option>
                    <option value={250}>250 voicemails</option>
                    <option value={500}>500 voicemails</option>
                    <option value={-1}>Unlimited</option>
                  </select>
                  <p className="text-xs text-slate-500">
                    Max voicemails to store before auto-deletion of oldest
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {hasCustomMessageSlots && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2 p-4 bg-slate-700/30 rounded-xl border border-slate-600/50"
            >
              <div className="flex items-center gap-2 mb-2">
                <MessageSquare className="w-4 h-4 text-purple-400" />
                <span className="text-sm font-medium text-slate-300">Custom Message Settings</span>
                <span className="text-xs text-slate-500 ml-2">(for purple time slots)</span>
              </div>
              <label className="block text-sm font-medium text-slate-300">
                Custom Message
              </label>
              <textarea
                value={afterHoursSettings.customMessage || ''}
                onChange={(e) => handleAfterHoursChange({ customMessage: e.target.value })}
                placeholder="Thank you for calling. Our office is currently closed. Please leave a message and we will return your call during business hours."
                className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50 resize-none"
                rows={3}
              />
              <p className="text-xs text-slate-500">
                This message will be played to callers during custom message time slots
              </p>
            </motion.div>
          )}

          {hasTransferSlots && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="space-y-2 p-4 bg-slate-700/30 rounded-xl border border-slate-600/50"
            >
              <div className="flex items-center gap-2 mb-2">
                <Phone className="w-4 h-4 text-cyan-400" />
                <span className="text-sm font-medium text-slate-300">Transfer Settings</span>
                <span className="text-xs text-slate-500 ml-2">(for cyan time slots)</span>
              </div>
              <label className="block text-sm font-medium text-slate-300">
                Transfer Number
              </label>
              <input
                type="tel"
                value={afterHoursSettings.transferNumber || ''}
                onChange={(e) => handleAfterHoursChange({ transferNumber: e.target.value })}
                placeholder="+1 (555) 123-4567"
                className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50"
              />
              <p className="text-xs text-slate-500">
                Calls during transfer time slots will be forwarded to this number
              </p>
            </motion.div>
          )}
        </div>

        {/* Email Notification Settings */}
        <div className="mt-6 pt-6 border-t border-slate-600/50">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-8 h-8 bg-gradient-to-br from-indigo-500/20 to-blue-500/20 
                         rounded-lg flex items-center justify-center border border-indigo-400/30">
              <Users className="w-4 h-4 text-indigo-400" />
            </div>
            <h4 className="text-md font-semibold text-white">Email Notifications</h4>
          </div>
          <p className="text-sm text-slate-400 mb-4">
            Configure where to send voicemail and call notifications
          </p>

          <div className="space-y-4">
            <div className="flex gap-4">
              <label className="flex items-center gap-3 p-3 bg-slate-700/30 rounded-xl border border-slate-600/50 cursor-pointer flex-1">
                <input
                  type="radio"
                  name="notificationType"
                  value="admins"
                  checked={notificationSettings.notificationType === 'admins'}
                  onChange={() => handleNotificationSettingsChange({ notificationType: 'admins', customEmail: undefined })}
                  className="w-4 h-4 text-blue-600 bg-slate-600 border-slate-500 focus:ring-blue-500"
                />
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-400" />
                  <div>
                    <span className="text-sm font-medium text-slate-300">Send to Admins</span>
                    <p className="text-xs text-slate-500">All organization admins receive notifications</p>
                  </div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-slate-700/30 rounded-xl border border-slate-600/50 cursor-pointer flex-1">
                <input
                  type="radio"
                  name="notificationType"
                  value="custom"
                  checked={notificationSettings.notificationType === 'custom'}
                  onChange={() => handleNotificationSettingsChange({ notificationType: 'custom' })}
                  className="w-4 h-4 text-blue-600 bg-slate-600 border-slate-500 focus:ring-blue-500"
                />
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-400" />
                  <div>
                    <span className="text-sm font-medium text-slate-300">Custom Email</span>
                    <p className="text-xs text-slate-500">Send to a specific email address</p>
                  </div>
                </div>
              </label>
            </div>

            {notificationSettings.notificationType === 'custom' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="space-y-2"
              >
                <label className="block text-sm font-medium text-slate-300">
                  Notification Email Address
                </label>
                <input
                  type="email"
                  value={notificationSettings.customEmail || ''}
                  onChange={(e) => handleNotificationSettingsChange({ customEmail: e.target.value })}
                  placeholder="notifications@yourcompany.com"
                  className="w-full px-4 py-3 bg-slate-700/50 border border-slate-600/50 rounded-xl text-slate-200 placeholder-slate-500 focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50"
                />
                <p className="text-xs text-slate-500">
                  Voicemail and call notifications will be sent to this email
                </p>
              </motion.div>
            )}
          </div>
        </div>
      </motion.div>

      {/* Advanced Features */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gradient-to-br from-indigo-500/20 to-blue-500/20 
                       rounded-xl flex items-center justify-center border border-indigo-400/30">
            <Zap className="w-5 h-5 text-indigo-400" />
          </div>
          <h3 className="text-lg font-bold text-white">Advanced Features</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div>
                <span className="text-sm font-medium text-slate-300">Call Recording Access</span>
                <p className="text-xs text-slate-400 mt-0.5">Enable access to call recordings in call history</p>
              </div>
              <Toggle
                enabled={enableCallRecording}
                onChange={(enabled) => {
                  setEnableCallRecording(enabled);
                  onChange({ enableCallRecording: enabled });
                }}
                size="sm"
              />
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div>
                <span className="text-sm font-medium text-slate-300">Appointment Booking</span>
                <p className="text-xs text-slate-400 mt-0.5">Advanced scheduling capabilities</p>
              </div>
              <Toggle
                enabled={false}
                onChange={() => {}}
                size="sm"
                disabled
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div>
                <span className="text-sm font-medium text-slate-300">Transcript Summary</span>
                <p className="text-xs text-slate-400 mt-0.5">Enable call transcripts in call logs</p>
              </div>
              <Toggle
                enabled={transcriptSummaryEnabled}
                onChange={(enabled) => {
                  setTranscriptSummaryEnabled(enabled);
                  onChange({ transcriptSummaryEnabled: enabled });
                }}
                size="sm"
              />
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50 opacity-60">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-400">Context Memory</span>
                  <span className="inline-flex items-center px-2 py-0.5 bg-slate-600/50 text-slate-400 border border-slate-500/50 rounded-full text-xs font-medium">
                    Coming Soon
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">Remember conversation context throughout the call</p>
              </div>
              <Toggle
                enabled={false}
                onChange={() => {}}
                size="sm"
                disabled
              />
            </div>
          </div>
        </div>
      </motion.div>

      {/* Phone Book Modal */}
      <PhoneBookModal
        isOpen={showPhoneBookModal}
        onClose={() => setShowPhoneBookModal(false)}
        initialData={phoneBookData} // This should contain the full data structure
        organizationId={organizationId}
        onSave={handlePhoneBookSave}
      />

    </motion.div>
  );
}