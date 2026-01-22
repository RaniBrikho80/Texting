import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Phone, Voicemail, MessageSquare, Zap, Settings2, Calendar, PhoneForwarded, Sparkles, Trash2, RotateCcw, X, Check } from 'lucide-react';
import { 
  TimeGridSelector, 
  BehaviorMode,
  createDefaultBehaviorGrid,
  BEHAVIOR_COLORS
} from './TimeGridSelector';

interface AfterHoursSettings {
  action: 'voicemail' | 'custom_message' | 'transfer' | 'ai_available';
  customMessage?: string;
  transferNumber?: string;
  voicemailGreeting?: string;
  voicemailMaxDuration?: number;
  voicemailQuota?: number;
}

interface BusinessHoursData {
  businessHours: {
    [key: string]: {
      open?: string;
      close?: string;
      closed: boolean;
    };
  };
  businessHoursGrid?: boolean[][];
  behaviorSchedule?: BehaviorMode[][];
  afterHoursSettings?: AfterHoursSettings;
}

interface BusinessHoursStepProps {
  formData: BusinessHoursData;
  onChange: (updates: Partial<BusinessHoursData>) => void;
}

type HoursPreset = 'standard' | 'extended' | '24_7' | 'custom';

const PRESETS: { id: HoursPreset; label: string; description: string; icon: React.ReactNode }[] = [
  { id: 'standard', label: 'Standard Business Hours', description: '9 AM - 5 PM, Monday to Friday', icon: <Clock className="w-5 h-5" /> },
  { id: 'extended', label: 'Extended Hours', description: '8 AM - 8 PM, Monday to Saturday', icon: <Zap className="w-5 h-5" /> },
  { id: '24_7', label: '24/7 Availability', description: 'AI available around the clock', icon: <Zap className="w-5 h-5" /> },
  { id: 'custom', label: 'Custom Schedule', description: 'Set your own hours per day', icon: <Settings2 className="w-5 h-5" /> },
];

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
const DAY_LABELS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const TIME_OPTIONS = Array.from({ length: 48 }, (_, i) => {
  const hour = Math.floor(i / 2);
  const minute = i % 2 === 0 ? '00' : '30';
  const period = hour < 12 ? 'AM' : 'PM';
  const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return {
    value: `${hour.toString().padStart(2, '0')}:${minute}`,
    label: `${displayHour}:${minute} ${period}`
  };
});

function getPresetFromBusinessHours(businessHours: BusinessHoursData['businessHours']): HoursPreset {
  if (!businessHours) return 'standard';
  
  const weekdays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'];
  const allDays = [...weekdays, 'saturday', 'sunday'];
  
  const is247 = allDays.every(day => {
    const h = businessHours[day];
    return h && !h.closed && h.open === '00:00' && h.close === '24:00';
  });
  if (is247) return '24_7';
  
  const isStandard = weekdays.every(day => {
    const h = businessHours[day];
    return h && !h.closed && h.open === '09:00' && h.close === '17:00';
  }) && ['saturday', 'sunday'].every(day => businessHours[day]?.closed);
  if (isStandard) return 'standard';
  
  const isExtended = [...weekdays, 'saturday'].every(day => {
    const h = businessHours[day];
    return h && !h.closed && h.open === '08:00' && h.close === '20:00';
  }) && businessHours['sunday']?.closed;
  if (isExtended) return 'extended';
  
  return 'custom';
}

function createBusinessHoursFromPreset(preset: HoursPreset): BusinessHoursData['businessHours'] {
  const hours: BusinessHoursData['businessHours'] = {};
  
  DAYS.forEach((day, idx) => {
    switch (preset) {
      case 'standard':
        if (idx < 5) {
          hours[day] = { open: '09:00', close: '17:00', closed: false };
        } else {
          hours[day] = { closed: true };
        }
        break;
      case 'extended':
        if (idx < 6) {
          hours[day] = { open: '08:00', close: '20:00', closed: false };
        } else {
          hours[day] = { closed: true };
        }
        break;
      case '24_7':
        hours[day] = { open: '00:00', close: '24:00', closed: false };
        break;
      case 'custom':
        if (idx < 5) {
          hours[day] = { open: '09:00', close: '17:00', closed: false };
        } else {
          hours[day] = { closed: true };
        }
        break;
    }
  });
  
  return hours;
}

function createBehaviorGridFromPreset(preset: HoursPreset, afterHoursAction: AfterHoursSettings['action']): BehaviorMode[][] {
  const grid: BehaviorMode[][] = Array(7).fill(null).map(() => Array(48).fill('inactive' as BehaviorMode));
  
  const afterBehavior: BehaviorMode = afterHoursAction === 'ai_available' ? 'active' : 
    afterHoursAction === 'voicemail' ? 'voicemail' :
    afterHoursAction === 'custom_message' ? 'custom_message' : 'transfer';
  
  grid.forEach((day) => {
    day.fill(afterBehavior);
  });
  
  const setActiveHours = (dayIdx: number, startHour: number, endHour: number) => {
    const startSlot = startHour * 2;
    const endSlot = endHour * 2;
    for (let i = Math.max(0, startSlot); i < Math.min(48, endSlot); i++) {
      grid[dayIdx][i] = 'active';
    }
  };
  
  switch (preset) {
    case 'standard':
      for (let i = 1; i <= 5; i++) {
        setActiveHours(i, 9, 17);
      }
      break;
    case 'extended':
      for (let i = 1; i <= 6; i++) {
        setActiveHours(i, 8, 20);
      }
      break;
    case '24_7':
      grid.forEach(day => day.fill('active'));
      break;
  }
  
  return grid;
}

export function BusinessHoursStep({ formData, onChange }: BusinessHoursStepProps) {
  const [selectedPreset, setSelectedPreset] = useState<HoursPreset>(() => 
    getPresetFromBusinessHours(formData.businessHours)
  );
  
  const [customHours, setCustomHours] = useState<BusinessHoursData['businessHours']>(() => 
    formData.businessHours || createBusinessHoursFromPreset('standard')
  );
  
  const [afterHoursSettings, setAfterHoursSettings] = useState<AfterHoursSettings>(
    formData.afterHoursSettings || { action: 'voicemail' }
  );
  
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [hasAdvancedEdits, setHasAdvancedEdits] = useState(!!formData.behaviorSchedule);
  const [behaviorSchedule, setBehaviorSchedule] = useState<BehaviorMode[][]>(
    formData.behaviorSchedule || createDefaultBehaviorGrid()
  );
  const [selectedBehavior, setSelectedBehavior] = useState<BehaviorMode>('active');
  
  useEffect(() => {
    const businessHours = selectedPreset === 'custom' ? customHours : createBusinessHoursFromPreset(selectedPreset);
    
    let finalBehaviorSchedule: BehaviorMode[][];
    if (showAdvanced || hasAdvancedEdits) {
      finalBehaviorSchedule = behaviorSchedule;
    } else {
      finalBehaviorSchedule = createBehaviorGridFromPreset(selectedPreset, afterHoursSettings.action);
    }
    
    onChange({
      businessHours,
      behaviorSchedule: finalBehaviorSchedule,
      afterHoursSettings
    });
  }, [selectedPreset, customHours, afterHoursSettings, showAdvanced, behaviorSchedule, hasAdvancedEdits]);
  
  const handleBehaviorScheduleChange = (newSchedule: BehaviorMode[][]) => {
    setHasAdvancedEdits(true);
    setBehaviorSchedule(newSchedule);
  };
  
  const getScheduleSummary = useMemo(() => {
    const formatTime = (time: string) => {
      const [hour, minute] = time.split(':').map(Number);
      const period = hour >= 12 ? 'PM' : 'AM';
      const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
      return minute === 0 ? `${displayHour}${period}` : `${displayHour}:${minute.toString().padStart(2, '0')}${period}`;
    };
    
    const hours = selectedPreset === 'custom' ? customHours : createBusinessHoursFromPreset(selectedPreset);
    
    if (selectedPreset === '24_7') {
      return { hours: 'Available 24/7', days: 'Every day' };
    }
    
    const openDays = DAYS.filter(day => !hours[day]?.closed);
    const closedDays = DAYS.filter(day => hours[day]?.closed);
    
    if (openDays.length === 0) {
      return { hours: 'Closed', days: 'All days' };
    }
    
    const firstOpenDay = hours[openDays[0]];
    const hoursSummary = firstOpenDay?.open && firstOpenDay?.close 
      ? `${formatTime(firstOpenDay.open)} - ${formatTime(firstOpenDay.close)}`
      : 'Custom';
    
    let daysSummary = '';
    if (openDays.length === 7) {
      daysSummary = 'Every day';
    } else if (openDays.length === 5 && closedDays.includes('saturday') && closedDays.includes('sunday')) {
      daysSummary = 'Mon - Fri';
    } else if (openDays.length === 6 && closedDays.includes('sunday')) {
      daysSummary = 'Mon - Sat';
    } else {
      daysSummary = openDays.map(d => d.slice(0, 3).charAt(0).toUpperCase() + d.slice(1, 3)).join(', ');
    }
    
    return { hours: hoursSummary, days: daysSummary };
  }, [selectedPreset, customHours]);
  
  const getAfterHoursSummary = useMemo(() => {
    switch (afterHoursSettings.action) {
      case 'voicemail': return { label: 'Voicemail', icon: <Voicemail className="w-4 h-4" /> };
      case 'transfer': return { label: 'Transfer Call', icon: <PhoneForwarded className="w-4 h-4" /> };
      case 'custom_message': return { label: 'Custom Message', icon: <MessageSquare className="w-4 h-4" /> };
      case 'ai_available': return { label: 'AI Active', icon: <Zap className="w-4 h-4" /> };
      default: return { label: 'Voicemail', icon: <Voicemail className="w-4 h-4" /> };
    }
  }, [afterHoursSettings.action]);
  
  const handlePresetChange = (preset: HoursPreset) => {
    setSelectedPreset(preset);
    if (preset !== 'custom') {
      setCustomHours(createBusinessHoursFromPreset(preset));
    }
  };
  
  // Quick-fill actions for Advanced Schedule Editor
  // Fill weekdays 9AM-5PM with selected behavior (slots 18-33 in 48-slot grid)
  const fillWeekdays = (behavior: BehaviorMode) => {
    const nineAMSlot = 9 * 2;  // Slot 18
    const fivePMSlot = 17 * 2; // Slot 34
    const newSchedule = behaviorSchedule.map((day, dayIdx) => {
      if (dayIdx >= 1 && dayIdx <= 5) { // Monday (1) through Friday (5)
        return day.map((currentBehavior, slotIdx) => 
          slotIdx >= nineAMSlot && slotIdx < fivePMSlot ? behavior : currentBehavior
        );
      }
      return day;
    });
    handleBehaviorScheduleChange(newSchedule);
  };
  
  const clearSchedule = () => {
    handleBehaviorScheduleChange(createDefaultBehaviorGrid());
  };
  
  const resetToPreset = () => {
    setHasAdvancedEdits(false);
    setBehaviorSchedule(createBehaviorGridFromPreset(selectedPreset, afterHoursSettings.action));
  };
  
  const handleDayHoursChange = (day: string, field: 'open' | 'close' | 'closed', value: string | boolean) => {
    setCustomHours(prev => ({
      ...prev,
      [day]: {
        ...prev[day],
        [field]: value,
        ...(field === 'closed' && value === true ? { open: undefined, close: undefined } : {})
      }
    }));
  };
  
  const afterHoursOptions = [
    { id: 'voicemail', label: 'Take Voicemail', description: 'Record a message for follow-up', icon: <Voicemail className="w-5 h-5" /> },
    { id: 'transfer', label: 'Transfer Call', description: 'Forward to another number', icon: <Phone className="w-5 h-5" /> },
    { id: 'custom_message', label: 'Play Message', description: 'Play a custom recording', icon: <MessageSquare className="w-5 h-5" /> },
    { id: 'ai_available', label: 'AI Still Available', description: 'Keep AI active 24/7', icon: <Zap className="w-5 h-5" /> },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="px-1">
        <h3 className="text-base sm:text-lg font-semibold text-white mb-1">Business Hours</h3>
        <p className="text-xs sm:text-sm text-slate-400">When is your business open for calls?</p>
      </div>
      
      {/* Schedule Summary Card */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-lg sm:rounded-xl bg-gradient-to-r from-slate-800/80 to-slate-800/60 
                   border border-slate-700/50 backdrop-blur-xl p-3 sm:p-4
                   shadow-[0_8px_32px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.05)]"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-500/5 via-transparent to-amber-500/5" />
        <div className="relative flex flex-wrap items-center gap-4 sm:gap-6">
          {/* Operating Hours */}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-indigo-500/20 to-blue-500/20 
                         rounded-lg sm:rounded-xl flex items-center justify-center border border-indigo-400/30">
              <Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
            </div>
            <div>
              <div className="text-xs text-slate-500 uppercase tracking-wider hidden sm:block">Operating Hours</div>
              <div className="text-xs sm:text-sm font-semibold text-white">{getScheduleSummary.days}</div>
              <div className="text-xs text-slate-400">{getScheduleSummary.hours}</div>
            </div>
          </div>
          
          {/* Divider */}
          <div className="hidden sm:block w-px h-12 bg-gradient-to-b from-transparent via-slate-600 to-transparent" />
          
          {/* After Hours Behavior */}
          {selectedPreset !== '24_7' && (
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-amber-500/20 to-orange-500/20 
                           rounded-lg sm:rounded-xl flex items-center justify-center border border-amber-400/30">
                <span className="text-amber-400">{getAfterHoursSummary.icon}</span>
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider hidden sm:block">After Hours</div>
                <div className="text-xs sm:text-sm font-semibold text-white">{getAfterHoursSummary.label}</div>
                {afterHoursSettings.action === 'transfer' && afterHoursSettings.transferNumber && (
                  <div className="text-xs text-slate-400">{afterHoursSettings.transferNumber}</div>
                )}
              </div>
            </div>
          )}
          
          {selectedPreset === '24_7' && (
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-8 h-8 sm:w-10 sm:h-10 bg-gradient-to-br from-emerald-500/20 to-green-500/20 
                           rounded-lg sm:rounded-xl flex items-center justify-center border border-emerald-400/30">
                <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-xs text-slate-500 uppercase tracking-wider hidden sm:block">AI Status</div>
                <div className="text-xs sm:text-sm font-semibold text-emerald-400">Always Active</div>
                <div className="text-xs text-slate-400">No after-hours needed</div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 sm:gap-3">
        {PRESETS.map((preset) => (
          <motion.button
            key={preset.id}
            type="button"
            onClick={() => handlePresetChange(preset.id)}
            className={`relative p-3 sm:p-4 rounded-lg sm:rounded-xl border text-left transition-all ${
              selectedPreset === preset.id
                ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/30 shadow-[0_0_20px_rgba(99,102,241,0.15)]'
                : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/70 hover:bg-slate-700/30'
            }`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <div className="flex items-start gap-2 sm:gap-3">
              <div className={`p-1.5 sm:p-2 rounded-lg transition-colors ${selectedPreset === preset.id ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-700/50 text-slate-400'}`}>
                {preset.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className={`text-sm sm:text-base font-medium ${selectedPreset === preset.id ? 'text-white' : 'text-slate-300'}`}>
                  {preset.label}
                </div>
                <div className="text-xs text-slate-500 mt-0.5 truncate">{preset.description}</div>
              </div>
            </div>
            {selectedPreset === preset.id && (
              <motion.div
                layoutId="preset-indicator"
                className="absolute top-2 right-2 w-2 h-2 bg-indigo-500 rounded-full"
              />
            )}
          </motion.button>
        ))}
      </div>
      
      <AnimatePresence>
        {selectedPreset === 'custom' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-slate-800/50 rounded-xl p-4 border border-slate-700/50 space-y-3">
              <div className="text-sm font-medium text-slate-300 mb-2">Set hours for each day</div>
              {DAYS.map((day, idx) => (
                <div key={day} className="flex items-center gap-3">
                  <div className="w-24 text-sm text-slate-400">{DAY_LABELS[idx]}</div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!customHours[day]?.closed}
                      onChange={(e) => handleDayHoursChange(day, 'closed', !e.target.checked)}
                      className="w-4 h-4 rounded border-slate-600 bg-slate-700 text-indigo-500 focus:ring-indigo-500/30"
                    />
                    <span className="text-xs text-slate-500">Open</span>
                  </label>
                  {!customHours[day]?.closed && (
                    <>
                      <select
                        value={customHours[day]?.open || '09:00'}
                        onChange={(e) => handleDayHoursChange(day, 'open', e.target.value)}
                        className="flex-1 px-2 py-1.5 text-sm bg-slate-700/50 border border-slate-600/50 rounded-lg text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30"
                      >
                        {TIME_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                      <span className="text-slate-500 text-sm">to</span>
                      <select
                        value={customHours[day]?.close || '17:00'}
                        onChange={(e) => handleDayHoursChange(day, 'close', e.target.value)}
                        className="flex-1 px-2 py-1.5 text-sm bg-slate-700/50 border border-slate-600/50 rounded-lg text-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500/30"
                      >
                        {TIME_OPTIONS.map(opt => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      {selectedPreset !== '24_7' && (
        <>
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative bg-gradient-to-b from-amber-500/5 to-transparent rounded-2xl p-5 
                       border border-amber-500/20 backdrop-blur-sm"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 bg-gradient-to-br from-amber-500/20 to-orange-500/20 
                           rounded-xl flex items-center justify-center border border-amber-400/30">
                <Clock className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-white">After Hours Behavior</h3>
                <p className="text-sm text-slate-400">What happens outside business hours?</p>
              </div>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {afterHoursOptions.map((option) => (
                <motion.button
                  key={option.id}
                  type="button"
                  onClick={() => setAfterHoursSettings(prev => ({ ...prev, action: option.id as AfterHoursSettings['action'] }))}
                  className={`relative p-4 rounded-xl border text-left transition-all ${
                    afterHoursSettings.action === option.id
                      ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/30 shadow-[0_0_20px_rgba(245,158,11,0.15)]'
                      : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/70 hover:bg-slate-700/30'
                  }`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg transition-colors ${afterHoursSettings.action === option.id ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-700/50 text-slate-400'}`}>
                      {option.icon}
                    </div>
                    <div>
                      <div className={`font-medium ${afterHoursSettings.action === option.id ? 'text-white' : 'text-slate-300'}`}>
                        {option.label}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{option.description}</div>
                    </div>
                  </div>
                  {afterHoursSettings.action === option.id && (
                    <motion.div
                      layoutId="afterhours-indicator"
                      className="absolute top-2 right-2 w-2 h-2 bg-amber-500 rounded-full"
                    />
                  )}
                </motion.button>
              ))}
            </div>
            
            {/* Call Flow Preview */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="mt-4 p-3 bg-slate-900/50 rounded-xl border border-slate-700/30"
            >
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <Phone className="w-3 h-3" />
                <span className="uppercase tracking-wider">Call Flow Preview</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-700/50 rounded-lg text-slate-300">
                  <Clock className="w-3 h-3 text-amber-400" />
                  <span>After Hours Call</span>
                </div>
                <div className="text-amber-400">→</div>
                <div className="flex items-center gap-1.5 px-2 py-1 bg-amber-500/20 rounded-lg text-amber-400 border border-amber-500/30">
                  {getAfterHoursSummary.icon}
                  <span>{getAfterHoursSummary.label}</span>
                </div>
                {afterHoursSettings.action === 'transfer' && afterHoursSettings.transferNumber && (
                  <>
                    <div className="text-slate-500">→</div>
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-700/50 rounded-lg text-slate-300">
                      <PhoneForwarded className="w-3 h-3 text-emerald-400" />
                      <span>{afterHoursSettings.transferNumber}</span>
                    </div>
                  </>
                )}
                {afterHoursSettings.action === 'voicemail' && (
                  <>
                    <div className="text-slate-500">→</div>
                    <div className="flex items-center gap-1.5 px-2 py-1 bg-slate-700/50 rounded-lg text-slate-300">
                      <MessageSquare className="w-3 h-3 text-blue-400" />
                      <span>Email Notification</span>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
            
            <AnimatePresence>
              {afterHoursSettings.action === 'transfer' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4"
                >
                  <label className="block text-sm text-slate-400 mb-2">Transfer to phone number</label>
                  <input
                    type="tel"
                    value={afterHoursSettings.transferNumber || ''}
                    onChange={(e) => setAfterHoursSettings(prev => ({ ...prev, transferNumber: e.target.value }))}
                    placeholder="(555) 123-4567"
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white placeholder:text-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                  />
                </motion.div>
              )}
              {afterHoursSettings.action === 'custom_message' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4"
                >
                  <label className="block text-sm text-slate-400 mb-2">Custom message to play</label>
                  <textarea
                    value={afterHoursSettings.customMessage || ''}
                    onChange={(e) => setAfterHoursSettings(prev => ({ ...prev, customMessage: e.target.value }))}
                    placeholder="Thank you for calling. Our office is currently closed. Please call back during business hours..."
                    rows={3}
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white placeholder:text-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 resize-none"
                  />
                </motion.div>
              )}
              {afterHoursSettings.action === 'voicemail' && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="mt-4 space-y-4"
                >
                  <div>
                    <label className="block text-sm text-slate-400 mb-2">Voicemail greeting (optional)</label>
                    <textarea
                      value={afterHoursSettings.voicemailGreeting || ''}
                      onChange={(e) => setAfterHoursSettings(prev => ({ ...prev, voicemailGreeting: e.target.value }))}
                      placeholder="Leave your greeting blank to use the default, or customize it here..."
                      rows={2}
                      className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white placeholder:text-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 resize-none"
                    />
                  </div>
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm text-slate-400 mb-2">Max Duration</label>
                      <select
                        value={afterHoursSettings.voicemailMaxDuration || 180}
                        onChange={(e) => setAfterHoursSettings(prev => ({ ...prev, voicemailMaxDuration: parseInt(e.target.value) }))}
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                      >
                        <option value={60}>1 minute</option>
                        <option value={120}>2 minutes</option>
                        <option value={180}>3 minutes</option>
                        <option value={300}>5 minutes</option>
                        <option value={600}>10 minutes</option>
                      </select>
                    </div>
                    
                    <div>
                      <label className="block text-sm text-slate-400 mb-2">Storage Limit</label>
                      <select
                        value={afterHoursSettings.voicemailQuota || 100}
                        onChange={(e) => setAfterHoursSettings(prev => ({ ...prev, voicemailQuota: parseInt(e.target.value) }))}
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20"
                      >
                        <option value={50}>50 voicemails</option>
                        <option value={100}>100 voicemails</option>
                        <option value={250}>250 voicemails</option>
                        <option value={500}>500 voicemails</option>
                        <option value={-1}>Unlimited</option>
                      </select>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </>
      )}
      
      <div className="border-t border-slate-700/50 pt-6">
        <motion.button
          type="button"
          onClick={() => setShowAdvanced(true)}
          whileHover={{ scale: 1.01 }}
          whileTap={{ scale: 0.99 }}
          className="w-full p-4 rounded-xl bg-gradient-to-r from-indigo-500/20 via-purple-500/20 to-indigo-500/20 
                     border border-indigo-500/40 hover:border-indigo-400/60 
                     transition-all duration-300 group"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-indigo-500/30 border border-indigo-500/40 group-hover:bg-indigo-500/40 transition-colors">
                <Calendar className="w-5 h-5 text-indigo-300" />
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white">Advanced Schedule Editor</span>
                  {hasAdvancedEdits && (
                    <span className="px-2 py-0.5 text-xs bg-amber-500/30 text-amber-300 rounded-full border border-amber-500/40">
                      Custom
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-400">Paint custom behaviors for each time block</p>
              </div>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-500/30 text-indigo-300 font-medium text-sm
                          group-hover:bg-indigo-500/40 transition-colors">
              <Settings2 className="w-4 h-4" />
              Open Editor
            </div>
          </div>
        </motion.button>
      </div>
      
      {/* Full Screen Schedule Editor Modal */}
      {showAdvanced && createPortal(
        <AnimatePresence>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            onClick={() => setShowAdvanced(false)}
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-slate-950/95 backdrop-blur-md" />
            
            {/* Modal Content */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-[95vw] h-[90vh] max-w-[1400px] overflow-hidden
                        bg-gradient-to-b from-slate-800 to-slate-900 rounded-2xl 
                        border border-slate-700/50 shadow-2xl flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50 bg-slate-800/80">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-indigo-500/20 border border-indigo-500/30">
                    <Calendar className="w-5 h-5 text-indigo-400" />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-white">Advanced Schedule Editor</h2>
                    <p className="text-sm text-slate-400">Paint behaviors on the grid. Each block is 30 minutes.</p>
                  </div>
                </div>
                
                <div className="flex items-center gap-3">
                  <motion.button
                    type="button"
                    onClick={() => setShowAdvanced(false)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 
                             text-white rounded-xl font-medium transition-colors shadow-lg"
                  >
                    <Check className="w-4 h-4" />
                    Done
                  </motion.button>
                  
                  <button
                    type="button"
                    onClick={() => setShowAdvanced(false)}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-xl transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4 bg-slate-800/50 border-b border-slate-700/30">
                {/* Behavior Palette */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500 uppercase tracking-wider mr-2">Paint:</span>
                  {Object.entries(BEHAVIOR_COLORS).map(([mode, config]) => (
                    <motion.button
                      key={mode}
                      type="button"
                      onClick={() => setSelectedBehavior(mode as BehaviorMode)}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 ${
                        selectedBehavior === mode 
                          ? `${config.bg} text-white ring-2 ${config.ring} shadow-lg` 
                          : 'bg-slate-700/50 text-slate-400 hover:bg-slate-600/50 border border-slate-600/50'
                      }`}
                    >
                      <div className={`w-3 h-3 rounded-full ${config.bg}`} />
                      {config.label}
                    </motion.button>
                  ))}
                </div>
                
                {/* Quick Actions */}
                <div className="flex items-center gap-2">
                  <motion.button
                    type="button"
                    onClick={() => fillWeekdays(selectedBehavior)}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium 
                             bg-indigo-500/20 text-indigo-400 rounded-lg border border-indigo-500/30
                             hover:bg-indigo-500/30 transition-colors"
                    title="Fill weekdays 9AM-5PM with selected behavior"
                  >
                    <Sparkles className="w-4 h-4" />
                    Fill Weekdays
                  </motion.button>
                  
                  <motion.button
                    type="button"
                    onClick={resetToPreset}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium 
                             bg-slate-700/50 text-slate-400 rounded-lg border border-slate-600/50
                             hover:bg-slate-600/50 hover:text-slate-300 transition-colors"
                    title="Reset to match your preset selection"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset
                  </motion.button>
                  
                  <motion.button
                    type="button"
                    onClick={clearSchedule}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-4 py-2 text-sm font-medium 
                             bg-slate-700/50 text-slate-400 rounded-lg border border-slate-600/50
                             hover:bg-red-500/20 hover:text-red-400 hover:border-red-500/30 transition-colors"
                    title="Clear all painted behaviors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Clear
                  </motion.button>
                </div>
              </div>
              
              {/* Grid Container - Scrollable */}
              <div className="flex-1 overflow-auto p-6">
                <div className="min-w-[900px]">
                  <TimeGridSelector
                    value={behaviorSchedule}
                    onChange={(val) => handleBehaviorScheduleChange(val as BehaviorMode[][])}
                    multiBehaviorMode={true}
                    selectedBehavior={selectedBehavior}
                    onBehaviorChange={setSelectedBehavior}
                    showLegend={false}
                  />
                </div>
              </div>
              
              {/* Footer with Legend */}
              <div className="px-6 py-4 border-t border-slate-700/30 bg-slate-800/50 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-xs text-slate-500 uppercase tracking-wider">Legend:</span>
                  {Object.entries(BEHAVIOR_COLORS).map(([mode, config]) => (
                    <div key={mode} className="flex items-center gap-2 text-sm text-slate-400">
                      <div className={`w-4 h-4 rounded ${config.bg}`} />
                      {config.label}
                    </div>
                  ))}
                </div>
                
                <motion.button
                  type="button"
                  onClick={() => setShowAdvanced(false)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-500 
                           text-white rounded-xl font-medium transition-colors shadow-lg"
                >
                  <Check className="w-4 h-4" />
                  Save & Close
                </motion.button>
              </div>
            </motion.div>
          </motion.div>
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
