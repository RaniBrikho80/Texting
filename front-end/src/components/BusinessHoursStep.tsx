import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Clock, Phone, Voicemail, MessageSquare, Zap, ChevronDown, ChevronUp, Settings2 } from 'lucide-react';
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
  const grid: BehaviorMode[][] = Array(7).fill(null).map(() => Array(32).fill('inactive' as BehaviorMode));
  
  const afterBehavior: BehaviorMode = afterHoursAction === 'ai_available' ? 'active' : 
    afterHoursAction === 'voicemail' ? 'voicemail' :
    afterHoursAction === 'custom_message' ? 'custom_message' : 'transfer';
  
  grid.forEach((day) => {
    day.fill(afterBehavior);
  });
  
  const setActiveHours = (dayIdx: number, startHour: number, endHour: number) => {
    const startSlot = (startHour - 7) * 2;
    const endSlot = (endHour - 7) * 2;
    for (let i = Math.max(0, startSlot); i < Math.min(32, endSlot); i++) {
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
  
  const handlePresetChange = (preset: HoursPreset) => {
    setSelectedPreset(preset);
    if (preset !== 'custom') {
      setCustomHours(createBusinessHoursFromPreset(preset));
    }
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
    <div className="space-y-6">
      <div>
        <h3 className="text-lg font-semibold text-white mb-1">Business Hours</h3>
        <p className="text-sm text-slate-400">When is your business open for calls?</p>
      </div>
      
      <div className="grid grid-cols-2 gap-3">
        {PRESETS.map((preset) => (
          <motion.button
            key={preset.id}
            type="button"
            onClick={() => handlePresetChange(preset.id)}
            className={`relative p-4 rounded-xl border text-left transition-all ${
              selectedPreset === preset.id
                ? 'border-indigo-500 bg-indigo-500/10 ring-2 ring-indigo-500/30'
                : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/70 hover:bg-slate-700/30'
            }`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <div className="flex items-start gap-3">
              <div className={`p-2 rounded-lg ${selectedPreset === preset.id ? 'bg-indigo-500/20 text-indigo-400' : 'bg-slate-700/50 text-slate-400'}`}>
                {preset.icon}
              </div>
              <div>
                <div className={`font-medium ${selectedPreset === preset.id ? 'text-white' : 'text-slate-300'}`}>
                  {preset.label}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{preset.description}</div>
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
          <div className="border-t border-slate-700/50 pt-6">
            <h3 className="text-lg font-semibold text-white mb-1">After Hours Behavior</h3>
            <p className="text-sm text-slate-400 mb-4">What should happen when calls come in outside business hours?</p>
            
            <div className="grid grid-cols-2 gap-3">
              {afterHoursOptions.map((option) => (
                <motion.button
                  key={option.id}
                  type="button"
                  onClick={() => setAfterHoursSettings(prev => ({ ...prev, action: option.id as AfterHoursSettings['action'] }))}
                  className={`relative p-4 rounded-xl border text-left transition-all ${
                    afterHoursSettings.action === option.id
                      ? 'border-amber-500 bg-amber-500/10 ring-2 ring-amber-500/30'
                      : 'border-slate-600/50 bg-slate-800/30 hover:border-slate-500/70 hover:bg-slate-700/30'
                  }`}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                >
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg ${afterHoursSettings.action === option.id ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-700/50 text-slate-400'}`}>
                      {option.icon}
                    </div>
                    <div>
                      <div className={`font-medium ${afterHoursSettings.action === option.id ? 'text-white' : 'text-slate-300'}`}>
                        {option.label}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{option.description}</div>
                    </div>
                  </div>
                </motion.button>
              ))}
            </div>
            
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
                  className="mt-4"
                >
                  <label className="block text-sm text-slate-400 mb-2">Voicemail greeting (optional)</label>
                  <textarea
                    value={afterHoursSettings.voicemailGreeting || ''}
                    onChange={(e) => setAfterHoursSettings(prev => ({ ...prev, voicemailGreeting: e.target.value }))}
                    placeholder="Leave your greeting blank to use the default, or customize it here..."
                    rows={2}
                    className="w-full px-4 py-3 bg-slate-800/50 border border-slate-600/50 rounded-xl text-white placeholder:text-slate-500 focus:border-amber-500 focus:ring-2 focus:ring-amber-500/20 resize-none"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </>
      )}
      
      <div className="border-t border-slate-700/50 pt-4">
        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          className="flex items-center gap-2 text-sm text-slate-400 hover:text-slate-300 transition-colors"
        >
          <Settings2 className="w-4 h-4" />
          Advanced Schedule Editor
          {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        
        <AnimatePresence>
          {showAdvanced && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 overflow-hidden"
            >
              <div className="bg-slate-800/30 rounded-xl p-4 border border-slate-700/50">
                <p className="text-sm text-slate-400 mb-4">
                  Click and drag to paint different behaviors for specific time blocks. This gives you fine-grained control over what the AI does at different times.
                </p>
                
                <div className="flex flex-wrap gap-2 mb-4">
                  {Object.entries(BEHAVIOR_COLORS).map(([mode, config]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setSelectedBehavior(mode as BehaviorMode)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                        selectedBehavior === mode 
                          ? `${config.bg} text-white ring-2 ${config.ring}` 
                          : 'bg-slate-700/50 text-slate-400 hover:bg-slate-600/50'
                      }`}
                    >
                      {config.label}
                    </button>
                  ))}
                </div>
                
                <TimeGridSelector
                  value={behaviorSchedule}
                  onChange={(val) => handleBehaviorScheduleChange(val as BehaviorMode[][])}
                  multiBehaviorMode={true}
                  selectedBehavior={selectedBehavior}
                  onBehaviorChange={setSelectedBehavior}
                  showLegend={false}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
