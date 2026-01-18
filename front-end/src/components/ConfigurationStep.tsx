import { useState } from 'react';
import { motion } from 'framer-motion';
import { Settings, MessageSquare, Phone, Route, Zap, Star, Edit2, X, Copy, Building2, Headphones, Voicemail, Clock, HardDrive, Mail, Users, Plus, Trash2, AlertCircle } from 'lucide-react';
import { PhoneBookModal } from './PhoneBookModal';
import { 
  TimeGridSelector, 
  convertLegacyBusinessHours, 
  convertGridToLegacyBusinessHours,
  createDefaultBusinessHoursGrid,
  create24x7Grid,
  createEmptyHoursGrid,
  BehaviorMode,
  createDefaultBehaviorGrid,
  create24x7BehaviorGrid,
  createEmptyBehaviorSchedule,
  convertBooleanGridToBehaviorGrid,
  convertBehaviorGridToBooleanGrid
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
  
  const [businessHoursGrid, setBusinessHoursGrid] = useState<boolean[][]>(() => {
    if (formData.businessHoursGrid && formData.businessHoursGrid.length === 7) {
      return formData.businessHoursGrid;
    }
    if (formData.businessHours) {
      return convertLegacyBusinessHours(formData.businessHours);
    }
    return createDefaultBusinessHoursGrid();
  });

  const [_receptionistHoursGrid, setReceptionistHoursGrid] = useState<boolean[][]>(() => {
    if (formData.receptionistOperationHoursGrid && formData.receptionistOperationHoursGrid.length === 7) {
      return formData.receptionistOperationHoursGrid;
    }
    if (formData.businessHoursGrid && formData.businessHoursGrid.length === 7) {
      return formData.businessHoursGrid.map(day => [...day]);
    }
    if (formData.businessHours) {
      return convertLegacyBusinessHours(formData.businessHours);
    }
    return createDefaultBusinessHoursGrid();
  });

  const [behaviorSchedule, setBehaviorSchedule] = useState<BehaviorMode[][]>(() => {
    if (formData.behaviorSchedule && formData.behaviorSchedule.length === 7) {
      return formData.behaviorSchedule;
    }
    if (formData.receptionistOperationHoursGrid && formData.receptionistOperationHoursGrid.length === 7) {
      return convertBooleanGridToBehaviorGrid(formData.receptionistOperationHoursGrid);
    }
    if (formData.businessHoursGrid && formData.businessHoursGrid.length === 7) {
      return convertBooleanGridToBehaviorGrid(formData.businessHoursGrid);
    }
    return createDefaultBehaviorGrid();
  });

  const [selectedBehavior, setSelectedBehavior] = useState<BehaviorMode>('active');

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

  const handleBusinessHoursGridChange = (newGrid: boolean[][] | BehaviorMode[][]) => {
    const booleanGrid = newGrid as boolean[][];
    setBusinessHoursGrid(booleanGrid);
    const legacyFormat = convertGridToLegacyBusinessHours(booleanGrid);
    onChange({ 
      businessHours: legacyFormat,
      businessHoursGrid: booleanGrid
    });
  };

  const applyBusinessHoursPreset = (preset: 'weekdays' | '24x7' | 'clear') => {
    let newGrid: boolean[][];
    switch (preset) {
      case 'weekdays':
        newGrid = createDefaultBusinessHoursGrid();
        break;
      case '24x7':
        newGrid = create24x7Grid();
        break;
      case 'clear':
        newGrid = createEmptyHoursGrid();
        break;
      default:
        return;
    }
    setBusinessHoursGrid(newGrid);
    const legacyFormat = convertGridToLegacyBusinessHours(newGrid);
    onChange({ businessHours: legacyFormat, businessHoursGrid: newGrid });
  };

  const handleBehaviorScheduleChange = (newGrid: boolean[][] | BehaviorMode[][]) => {
    const behaviorGrid = newGrid as BehaviorMode[][];
    setBehaviorSchedule(behaviorGrid);
    const operationHoursGrid = convertBehaviorGridToBooleanGrid(behaviorGrid);
    setReceptionistHoursGrid(operationHoursGrid);
    onChange({ 
      behaviorSchedule: behaviorGrid,
      receptionistOperationHoursGrid: operationHoursGrid
    });
  };

  const applyBehaviorSchedulePreset = (preset: 'match' | 'weekdays' | '24x7' | 'clear') => {
    let newGrid: BehaviorMode[][];
    switch (preset) {
      case 'match':
        newGrid = convertBooleanGridToBehaviorGrid(businessHoursGrid);
        break;
      case 'weekdays':
        newGrid = createDefaultBehaviorGrid();
        break;
      case '24x7':
        newGrid = create24x7BehaviorGrid();
        break;
      case 'clear':
        newGrid = createEmptyBehaviorSchedule();
        break;
      default:
        return;
    }
    setBehaviorSchedule(newGrid);
    const operationHoursGrid = convertBehaviorGridToBooleanGrid(newGrid);
    setReceptionistHoursGrid(operationHoursGrid);
    onChange({ 
      behaviorSchedule: newGrid,
      receptionistOperationHoursGrid: operationHoursGrid
    });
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

      {/* VIP Transfers Section */}
      <motion.div 
        variants={itemVariants}
        className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-6 border border-slate-700/50 
                 shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 bg-gradient-to-br from-yellow-500/20 to-amber-500/20 
                       rounded-xl flex items-center justify-center border border-yellow-400/30">
            <Star className="w-5 h-5 text-yellow-400" />
          </div>
          <h3 className="text-lg font-bold text-white">VIP Transfer Settings</h3>
        </div>

        <div className="space-y-6">
          <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="vipTransfers"
                checked={vipTransfersEnabled}
                onChange={(e) => handleVipTransfersToggle(e.target.checked)}
                className="w-4 h-4 text-yellow-600 bg-slate-600 border-slate-500 rounded focus:ring-yellow-500 cursor-pointer"
              />
              <div>
                <label htmlFor="vipTransfers" className="text-sm font-medium text-slate-300 cursor-pointer">
                  Enable VIP Transfer Detection
                </label>
                <p className="text-xs text-slate-400 mt-1">
                  Automatically transfer VIP callers to designated numbers
                </p>
              </div>
            </div>
          </div>

          {vipTransfersEnabled && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="mt-4 space-y-4"
            >
              {/* Existing VIP Numbers List */}
              {vipNumbers.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-300">Configured VIP Numbers:</p>
                  {vipNumbers.map((vip) => (
                    <div 
                      key={vip.id} 
                      className="flex items-center justify-between p-3 bg-slate-700/50 rounded-lg border border-slate-600/50"
                    >
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Star className="w-4 h-4 text-yellow-400" />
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
              )}

              {/* Add VIP Number Form */}
              {showVIPForm ? (
                <div className="bg-slate-700/30 rounded-xl p-4 border border-yellow-500/30 space-y-4">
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
              ) : (
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => setShowVIPForm(true)}
                  className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-yellow-600 to-amber-600 
                           text-white rounded-lg hover:from-yellow-700 hover:to-amber-700 
                           transition-all duration-200 shadow-lg hover:shadow-xl font-medium"
                >
                  <Plus className="w-4 h-4" />
                  Add VIP Number
                </motion.button>
              )}
            </motion.div>
          )}
        </div>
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
                <input
                  type="checkbox"
                  id="voicemail"
                  checked={voicemailEnabled}
                  onChange={(e) => handleVoicemailToggle(e.target.checked)}
                  className="w-4 h-4 text-blue-600 bg-slate-600 border-slate-500 rounded focus:ring-blue-500"
                />
                <div>
                  <label htmlFor="voicemail" className="text-sm font-medium text-slate-300">
                    Enable Voicemail Recording
                  </label>
                  <p className="text-xs text-slate-400 mt-1">
                    Record messages when calls cannot be transferred
                  </p>
                </div>
              </div>
              <MessageSquare className="w-5 h-5 text-blue-400" />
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
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 
                         text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 
                         transition-all duration-200 shadow-lg hover:shadow-xl font-medium"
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

      {/* Side-by-side Schedule Grids */}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
        {/* Business Hours Section */}
        <motion.div 
          variants={itemVariants}
          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-5 border border-slate-700/50 
                   shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 bg-gradient-to-br from-emerald-500/20 to-teal-500/20 
                         rounded-xl flex items-center justify-center border border-emerald-400/30">
              <Building2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">Business Hours</h3>
              <p className="text-xs text-slate-400">When your business is open</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            <button
              type="button"
              onClick={() => applyBusinessHoursPreset('weekdays')}
              className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors"
            >
              9-5
            </button>
            <button
              type="button"
              onClick={() => applyBusinessHoursPreset('24x7')}
              className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors"
            >
              24/7
            </button>
            <button
              type="button"
              onClick={() => applyBusinessHoursPreset('clear')}
              className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors"
            >
              Clear
            </button>
            <span className="text-xs text-slate-400 ml-2">Click and drag to select hours</span>
          </div>

          <TimeGridSelector
            value={businessHoursGrid}
            onChange={handleBusinessHoursGridChange}
            label=""
            showLegend={false}
          />
        </motion.div>

        {/* AI Agent Behavior Schedule Section */}
        <motion.div 
          variants={itemVariants}
          className="bg-slate-800/50 backdrop-blur-xl rounded-2xl p-5 border border-slate-700/50 
                   shadow-[0_8px_24px_rgba(0,0,0,0.3)]"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-9 h-9 bg-gradient-to-br from-blue-500/20 to-cyan-500/20 
                         rounded-xl flex items-center justify-center border border-blue-400/30">
              <Headphones className="w-4 h-4 text-blue-400" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-bold text-white">AI Agent Schedule</h3>
              <p className="text-xs text-slate-400">Paint behaviors onto schedule</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 mb-3">
            <button
              type="button"
              onClick={() => applyBehaviorSchedulePreset('match')}
              className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors flex items-center gap-1"
            >
              <Copy className="w-3 h-3" />
              Match
            </button>
            <button
              type="button"
              onClick={() => applyBehaviorSchedulePreset('weekdays')}
              className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors"
            >
              9-5
            </button>
            <button
              type="button"
            onClick={() => applyBehaviorSchedulePreset('24x7')}
            className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors"
          >
            24/7
          </button>
          <button
            type="button"
            onClick={() => applyBehaviorSchedulePreset('clear')}
            className="px-2.5 py-1 text-xs font-medium bg-slate-700/50 hover:bg-slate-600/50 text-slate-300 rounded-lg border border-slate-600/50 transition-colors"
          >
            Clear
          </button>
          <span className="text-xs text-slate-400 ml-2">Click and drag to paint behaviors</span>
        </div>

          <TimeGridSelector
            value={behaviorSchedule}
            onChange={handleBehaviorScheduleChange}
            label=""
            multiBehaviorMode={true}
            selectedBehavior={selectedBehavior}
            onBehaviorChange={setSelectedBehavior}
            legendPosition="bottom"
          />
        </motion.div>
      </div>

      {/* Notification Settings - Contextual based on painted behaviors */}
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
            <div className="w-8 h-8 bg-gradient-to-br from-indigo-500/20 to-purple-500/20 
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
          <div className="w-10 h-10 bg-gradient-to-br from-cyan-500/20 to-blue-500/20 
                       rounded-xl flex items-center justify-center border border-cyan-400/30">
            <Zap className="w-5 h-5 text-cyan-400" />
          </div>
          <h3 className="text-lg font-bold text-white">Advanced Features</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div>
                <label className="text-sm font-medium text-slate-300">Call Recording Access</label>
                <p className="text-xs text-slate-400 mt-1">Enable access to call recordings in call history</p>
              </div>
              <input
                type="checkbox"
                checked={enableCallRecording}
                onChange={(e) => {
                  setEnableCallRecording(e.target.checked);
                  onChange({ enableCallRecording: e.target.checked });
                }}
                className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
              />
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div>
                <label className="text-sm font-medium text-slate-300">Appointment Booking</label>
                <p className="text-xs text-slate-400 mt-1">Advanced scheduling capabilities</p>
              </div>
              <input
                type="checkbox"
                className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50">
              <div>
                <label className="text-sm font-medium text-slate-300">Transcript Summary</label>
                <p className="text-xs text-slate-400 mt-1">Enable call transcripts in call logs</p>
              </div>
              <input
                type="checkbox"
                checked={transcriptSummaryEnabled}
                onChange={(e) => {
                  setTranscriptSummaryEnabled(e.target.checked);
                  onChange({ transcriptSummaryEnabled: e.target.checked });
                }}
                className="w-4 h-4 text-cyan-600 bg-slate-600 border-slate-500 rounded focus:ring-cyan-500"
              />
            </div>

            <div className="flex items-center justify-between p-4 bg-slate-700/30 rounded-xl border border-slate-600/50 opacity-60">
              <div>
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-slate-400">Context Memory</label>
                  <span className="inline-flex items-center px-2 py-0.5 bg-slate-600/50 text-slate-400 border border-slate-500/50 rounded-full text-xs font-medium">
                    Coming Soon
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">Remember conversation context throughout the call</p>
              </div>
              <input
                type="checkbox"
                disabled
                className="w-4 h-4 text-slate-600 bg-slate-700 border-slate-600 rounded cursor-not-allowed"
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