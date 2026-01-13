import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Building2, Headphones, Clock, Phone, Voicemail, Zap, Copy, Loader2, Save, Mail, MessageSquare } from 'lucide-react';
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
}

interface HoursScheduleTabProps {
  agentId: string;
  organizationId: string;
  businessHours?: { [key: string]: { open?: string; close?: string; closed: boolean } };
  businessHoursGrid?: boolean[][];
  operationHoursGrid?: boolean[][];
  behaviorSchedule?: BehaviorMode[][];
  afterHoursAction?: string;
  afterHoursMessage?: string;
  afterHoursTransferNumber?: string;
  timezone?: string;
  onSave: (data: {
    businessHours: { [key: string]: { open?: string; close?: string; closed: boolean } };
    businessHoursGrid: boolean[][];
    operationHoursGrid: boolean[][];
    behaviorSchedule: BehaviorMode[][];
    afterHoursAction?: string;
    afterHoursMessage?: string;
    afterHoursTransferNumber?: string;
  }) => Promise<void>;
  isLoading?: boolean;
}

export function HoursScheduleTab({
  businessHours,
  businessHoursGrid: initialBusinessHoursGrid,
  operationHoursGrid: initialOperationHoursGrid,
  behaviorSchedule: initialBehaviorSchedule,
  afterHoursAction: initialAfterHoursAction,
  afterHoursMessage: initialAfterHoursMessage,
  afterHoursTransferNumber: initialAfterHoursTransferNumber,
  timezone,
  onSave,
  isLoading = false
}: HoursScheduleTabProps) {
  const [saving, setSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [selectedBehavior, setSelectedBehavior] = useState<BehaviorMode>('active');

  const [businessHoursGridState, setBusinessHoursGridState] = useState<boolean[][]>(() => {
    if (initialBusinessHoursGrid && initialBusinessHoursGrid.length === 7) {
      return initialBusinessHoursGrid;
    }
    if (businessHours) {
      return convertLegacyBusinessHours(businessHours);
    }
    return createDefaultBusinessHoursGrid();
  });

  const [behaviorScheduleState, setBehaviorScheduleState] = useState<BehaviorMode[][]>(() => {
    if (initialBehaviorSchedule && initialBehaviorSchedule.length === 7) {
      return initialBehaviorSchedule;
    }
    if (initialOperationHoursGrid && initialOperationHoursGrid.length === 7) {
      return convertBooleanGridToBehaviorGrid(initialOperationHoursGrid);
    }
    if (initialBusinessHoursGrid && initialBusinessHoursGrid.length === 7) {
      return convertBooleanGridToBehaviorGrid(initialBusinessHoursGrid);
    }
    if (businessHours) {
      return convertBooleanGridToBehaviorGrid(convertLegacyBusinessHours(businessHours));
    }
    return createDefaultBehaviorGrid();
  });

  const [afterHoursSettings, setAfterHoursSettings] = useState<AfterHoursSettings>({
    action: (initialAfterHoursAction as AfterHoursSettings['action']) || 'ai_available',
    customMessage: initialAfterHoursMessage,
    transferNumber: initialAfterHoursTransferNumber
  });

  useEffect(() => {
    if (initialBusinessHoursGrid && initialBusinessHoursGrid.length === 7) {
      setBusinessHoursGridState(initialBusinessHoursGrid);
    }
  }, [initialBusinessHoursGrid]);

  useEffect(() => {
    if (initialBehaviorSchedule && initialBehaviorSchedule.length === 7) {
      setBehaviorScheduleState(initialBehaviorSchedule);
    } else if (initialOperationHoursGrid && initialOperationHoursGrid.length === 7) {
      setBehaviorScheduleState(convertBooleanGridToBehaviorGrid(initialOperationHoursGrid));
    }
  }, [initialBehaviorSchedule, initialOperationHoursGrid]);

  const handleBusinessHoursGridChange = (newGrid: boolean[][] | BehaviorMode[][]) => {
    if (typeof newGrid[0]?.[0] === 'boolean') {
      setBusinessHoursGridState(newGrid as boolean[][]);
      setHasChanges(true);
    }
  };

  const handleBehaviorScheduleChange = (newGrid: boolean[][] | BehaviorMode[][]) => {
    if (typeof newGrid[0]?.[0] === 'string') {
      setBehaviorScheduleState(newGrid as BehaviorMode[][]);
      setHasChanges(true);
    }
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
    setBusinessHoursGridState(newGrid);
    setHasChanges(true);
  };

  const applyBehaviorSchedulePreset = (preset: 'match' | 'weekdays' | '24x7' | 'clear') => {
    let newGrid: BehaviorMode[][];
    switch (preset) {
      case 'match':
        newGrid = convertBooleanGridToBehaviorGrid(businessHoursGridState);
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
    setBehaviorScheduleState(newGrid);
    setHasChanges(true);
  };

  const handleAfterHoursChange = (updates: Partial<AfterHoursSettings>) => {
    setAfterHoursSettings(prev => ({ ...prev, ...updates }));
    setHasChanges(true);
  };

  // Helper to detect which behaviors are painted on the grid
  const getPaintedBehaviors = (): Set<BehaviorMode> => {
    const behaviors = new Set<BehaviorMode>();
    for (const day of behaviorScheduleState) {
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

  const handleSave = async () => {
    setSaving(true);
    try {
      const legacyFormat = convertGridToLegacyBusinessHours(businessHoursGridState);
      const operationHoursGrid = convertBehaviorGridToBooleanGrid(behaviorScheduleState);
      await onSave({
        businessHours: legacyFormat,
        businessHoursGrid: businessHoursGridState,
        operationHoursGrid: operationHoursGrid,
        behaviorSchedule: behaviorScheduleState,
        afterHoursAction: afterHoursSettings.action,
        afterHoursMessage: afterHoursSettings.action === 'custom_message' 
          ? afterHoursSettings.customMessage 
          : afterHoursSettings.action === 'voicemail'
            ? afterHoursSettings.customMessage
            : undefined,
        afterHoursTransferNumber: afterHoursSettings.action === 'transfer'
          ? afterHoursSettings.transferNumber
          : undefined
      });
      setHasChanges(false);
    } finally {
      setSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-1">
      {/* Side-by-side Schedule Grids */}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6">
        {/* Business Hours Section */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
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
            value={businessHoursGridState}
            onChange={handleBusinessHoursGridChange}
            label=""
            showLegend={false}
          />
        </motion.div>

        {/* AI Agent Behavior Schedule Section */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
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
            value={behaviorScheduleState}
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
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15 }}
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
          Configure behavior settings based on painted schedule behaviors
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
                Your AI agent will answer calls at any time with full capabilities. Paint Voicemail, Custom Message, or Transfer behaviors on the schedule above to configure additional settings.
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
                <Voicemail className="w-4 h-4 text-orange-400" />
                <span className="text-sm font-medium text-slate-300">Voicemail Settings</span>
                <span className="text-xs text-slate-500 ml-2">(for purple time slots)</span>
              </div>
              <p className="text-xs text-slate-400">
                Callers will be sent to voicemail to leave a message during voicemail time slots.
              </p>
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
                <MessageSquare className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-medium text-slate-300">Custom Message Settings</span>
                <span className="text-xs text-slate-500 ml-2">(for amber time slots)</span>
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
                <Phone className="w-4 h-4 text-rose-400" />
                <span className="text-sm font-medium text-slate-300">Transfer Settings</span>
                <span className="text-xs text-slate-500 ml-2">(for rose time slots)</span>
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
      </motion.div>

      {/* Timezone Info */}
      {timezone && (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="flex items-center gap-2 px-4 py-3 bg-slate-700/30 rounded-xl border border-slate-600/50"
        >
          <Clock className="w-4 h-4 text-slate-400" />
          <span className="text-sm text-slate-400">Timezone: <span className="text-slate-300 font-medium">{timezone}</span></span>
        </motion.div>
      )}

      {/* Save Button */}
      {hasChanges && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex justify-end"
        >
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 
                     text-white rounded-xl hover:from-blue-700 hover:to-purple-700 
                     transition-all duration-200 shadow-lg hover:shadow-xl font-medium
                     disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                Save Changes
              </>
            )}
          </button>
        </motion.div>
      )}
    </div>
  );
}

export default HoursScheduleTab;
