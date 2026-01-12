import { useState, useCallback, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';

export type BehaviorMode = 'active' | 'inactive' | 'voicemail' | 'custom_message' | 'transfer';

export const BEHAVIOR_COLORS: Record<BehaviorMode, { bg: string; hover: string; ring: string; label: string }> = {
  active: { 
    bg: 'bg-emerald-500/80', 
    hover: 'hover:bg-emerald-400/80', 
    ring: 'ring-emerald-400',
    label: 'AI Active'
  },
  inactive: { 
    bg: 'bg-slate-600/50', 
    hover: 'hover:bg-slate-500/50', 
    ring: 'ring-slate-400',
    label: 'After-Hours Behavior'
  },
  voicemail: { 
    bg: 'bg-amber-500/80', 
    hover: 'hover:bg-amber-400/80', 
    ring: 'ring-amber-400',
    label: 'Voicemail'
  },
  custom_message: { 
    bg: 'bg-purple-500/80', 
    hover: 'hover:bg-purple-400/80', 
    ring: 'ring-purple-400',
    label: 'Custom Message'
  },
  transfer: { 
    bg: 'bg-cyan-500/80', 
    hover: 'hover:bg-cyan-400/80', 
    ring: 'ring-cyan-400',
    label: 'Transfer'
  }
};

interface TimeSlot {
  day: number;
  slot: number;
}

interface TimeGridSelectorProps {
  value: boolean[][] | BehaviorMode[][];
  onChange: (value: boolean[][] | BehaviorMode[][]) => void;
  label?: string;
  description?: string;
  startHour?: number;
  endHour?: number;
  slotDurationMinutes?: number;
  className?: string;
  multiBehaviorMode?: boolean;
  selectedBehavior?: BehaviorMode;
  onBehaviorChange?: (behavior: BehaviorMode) => void;
  showLegend?: boolean;
  legendPosition?: 'bottom' | 'top-right';
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function formatHour(hour: number): string {
  if (hour === 0 || hour === 24) return '12am';
  if (hour === 12) return '12pm';
  if (hour < 12) return `${hour}am`;
  return `${hour - 12}pm`;
}

function createEmptyGrid(startHour: number, endHour: number, slotDurationMinutes: number): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill(false));
}

function createEmptyBehaviorGrid(startHour: number, endHour: number, slotDurationMinutes: number): BehaviorMode[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill('inactive' as BehaviorMode));
}

function isBooleanGrid(grid: boolean[][] | BehaviorMode[][]): grid is boolean[][] {
  return typeof grid[0]?.[0] === 'boolean';
}

export function TimeGridSelector({
  value,
  onChange,
  label = 'Select Hours',
  description,
  startHour = 7,
  endHour = 23,
  slotDurationMinutes = 30,
  className = '',
  multiBehaviorMode = false,
  selectedBehavior = 'active',
  onBehaviorChange,
  showLegend = true,
  legendPosition = 'bottom'
}: TimeGridSelectorProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState<'paint' | 'erase'>('paint');
  const [dragStart, setDragStart] = useState<TimeSlot | null>(null);
  const [previewSelection, setPreviewSelection] = useState<Set<string>>(new Set());
  const gridRef = useRef<HTMLDivElement>(null);

  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;

  const isBooleanMode = !multiBehaviorMode;

  const booleanGrid = isBooleanMode && value && value.length === 7 && value[0]?.length === totalSlots && isBooleanGrid(value)
    ? value 
    : (isBooleanMode ? createEmptyGrid(startHour, endHour, slotDurationMinutes) : null);

  const behaviorGrid = multiBehaviorMode && value && value.length === 7 && value[0]?.length === totalSlots && !isBooleanGrid(value)
    ? value as BehaviorMode[][]
    : (multiBehaviorMode ? createEmptyBehaviorGrid(startHour, endHour, slotDurationMinutes) : null);

  const getSlotKey = (day: number, slot: number) => `${day}-${slot}`;

  const getSlotsBetween = useCallback((start: TimeSlot, end: TimeSlot): Set<string> => {
    const slots = new Set<string>();
    const minDay = Math.min(start.day, end.day);
    const maxDay = Math.max(start.day, end.day);
    const minSlot = Math.min(start.slot, end.slot);
    const maxSlot = Math.max(start.slot, end.slot);

    for (let d = minDay; d <= maxDay; d++) {
      for (let s = minSlot; s <= maxSlot; s++) {
        slots.add(getSlotKey(d, s));
      }
    }
    return slots;
  }, []);

  const handleMouseDown = useCallback((day: number, slot: number) => {
    if (isBooleanMode && booleanGrid) {
      const currentValue = booleanGrid[day][slot];
      setDragMode(currentValue ? 'erase' : 'paint');
    } else if (behaviorGrid) {
      const currentValue = behaviorGrid[day][slot];
      setDragMode(currentValue === selectedBehavior ? 'erase' : 'paint');
    }
    setDragStart({ day, slot });
    setIsDragging(true);
    setPreviewSelection(new Set([getSlotKey(day, slot)]));
  }, [booleanGrid, behaviorGrid, isBooleanMode, selectedBehavior]);

  const handleMouseEnter = useCallback((day: number, slot: number) => {
    if (!isDragging || !dragStart) return;
    const slots = getSlotsBetween(dragStart, { day, slot });
    setPreviewSelection(slots);
  }, [isDragging, dragStart, getSlotsBetween]);

  const handleMouseUp = useCallback(() => {
    if (!isDragging || previewSelection.size === 0) {
      setIsDragging(false);
      setDragStart(null);
      setPreviewSelection(new Set());
      return;
    }

    if (isBooleanMode && booleanGrid) {
      const newGrid = booleanGrid.map((daySlots, dayIndex) =>
        daySlots.map((slotValue, slotIndex) => {
          const key = getSlotKey(dayIndex, slotIndex);
          if (previewSelection.has(key)) {
            return dragMode === 'paint';
          }
          return slotValue;
        })
      );
      onChange(newGrid);
    } else if (behaviorGrid) {
      const newGrid = behaviorGrid.map((daySlots, dayIndex) =>
        daySlots.map((slotValue, slotIndex) => {
          const key = getSlotKey(dayIndex, slotIndex);
          if (previewSelection.has(key)) {
            return dragMode === 'paint' ? selectedBehavior : 'inactive';
          }
          return slotValue;
        })
      );
      onChange(newGrid);
    }

    setIsDragging(false);
    setDragStart(null);
    setPreviewSelection(new Set());
  }, [isDragging, previewSelection, booleanGrid, behaviorGrid, dragMode, onChange, isBooleanMode, selectedBehavior]);

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isDragging) {
        handleMouseUp();
      }
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, [isDragging, handleMouseUp]);

  const getSlotTime = (slotIndex: number): string => {
    const totalMinutes = startHour * 60 + slotIndex * slotDurationMinutes;
    const hour = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hour.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
  };

  const getSelectedRangeForDay = (dayIndex: number): string => {
    if (isBooleanMode && booleanGrid) {
      const daySlots = booleanGrid[dayIndex];
      const selectedIndices = daySlots
        .map((selected, idx) => selected ? idx : -1)
        .filter(idx => idx !== -1);

      if (selectedIndices.length === 0) return 'Closed';

      const ranges: string[] = [];
      let rangeStart = selectedIndices[0];
      let rangeEnd = selectedIndices[0];

      for (let i = 1; i <= selectedIndices.length; i++) {
        if (i < selectedIndices.length && selectedIndices[i] === rangeEnd + 1) {
          rangeEnd = selectedIndices[i];
        } else {
          const startTime = getSlotTime(rangeStart);
          const endTime = getSlotTime(rangeEnd + 1);
          ranges.push(`${startTime}-${endTime}`);
          if (i < selectedIndices.length) {
            rangeStart = selectedIndices[i];
            rangeEnd = selectedIndices[i];
          }
        }
      }

      return ranges.join(', ');
    } else if (behaviorGrid) {
      const daySlots = behaviorGrid[dayIndex];
      const activeIndices = daySlots
        .map((behavior, idx) => behavior !== 'inactive' ? idx : -1)
        .filter(idx => idx !== -1);

      if (activeIndices.length === 0) return 'Closed';
      if (activeIndices.length === totalSlots) return 'All Day';

      const startTime = getSlotTime(activeIndices[0]);
      const endTime = getSlotTime(activeIndices[activeIndices.length - 1] + 1);
      return `${startTime}-${endTime}`;
    }
    return 'Closed';
  };

  const getSlotColor = (dayIndex: number, slotIndex: number): { bg: string; hover: string } => {
    if (isBooleanMode && booleanGrid) {
      const selected = booleanGrid[dayIndex][slotIndex];
      return selected 
        ? { bg: BEHAVIOR_COLORS.active.bg, hover: BEHAVIOR_COLORS.active.hover }
        : { bg: BEHAVIOR_COLORS.inactive.bg, hover: BEHAVIOR_COLORS.inactive.hover };
    } else if (behaviorGrid) {
      const behavior = behaviorGrid[dayIndex][slotIndex];
      return { bg: BEHAVIOR_COLORS[behavior].bg, hover: BEHAVIOR_COLORS[behavior].hover };
    }
    return { bg: BEHAVIOR_COLORS.inactive.bg, hover: BEHAVIOR_COLORS.inactive.hover };
  };

  const hourMarkers = [];
  for (let h = startHour; h <= endHour; h += 2) {
    hourMarkers.push(h);
  }

  const LegendContent = () => (
    <div className={`flex flex-wrap items-center gap-3 text-xs text-slate-400 ${legendPosition === 'top-right' ? 'justify-end' : ''}`}>
      {multiBehaviorMode ? (
        <>
          {(Object.keys(BEHAVIOR_COLORS) as BehaviorMode[]).map((behavior) => (
            <label 
              key={behavior}
              className={`flex items-center gap-2 cursor-pointer px-2 py-1 rounded-lg transition-all ${
                selectedBehavior === behavior 
                  ? 'bg-slate-600/50 ring-1 ring-slate-400' 
                  : 'hover:bg-slate-700/50'
              }`}
            >
              <input
                type="radio"
                name="behaviorMode"
                value={behavior}
                checked={selectedBehavior === behavior}
                onChange={() => onBehaviorChange?.(behavior)}
                className="sr-only"
              />
              <div className={`w-4 h-4 rounded ${BEHAVIOR_COLORS[behavior].bg}`} />
              <span className={selectedBehavior === behavior ? 'text-slate-200 font-medium' : ''}>
                {BEHAVIOR_COLORS[behavior].label}
              </span>
            </label>
          ))}
        </>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-emerald-500/80 rounded" />
            <span>Active</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 bg-slate-600/50 rounded" />
            <span>Inactive</span>
          </div>
        </>
      )}
    </div>
  );

  return (
    <div className={`select-none ${className}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          {label && (
            <h4 className="text-sm font-semibold text-slate-300">{label}</h4>
          )}
          {description && (
            <p className="text-xs text-slate-400 mt-1">{description}</p>
          )}
        </div>
        {showLegend && legendPosition === 'top-right' && (
          <div className="flex-shrink-0 ml-4">
            <LegendContent />
          </div>
        )}
      </div>

      <div className="bg-slate-700/30 rounded-xl p-4 border border-slate-600/50">
        <div className="flex">
          <div className="w-16 flex-shrink-0" />
          <div className="flex-1 relative">
            <div className="flex justify-between text-xs text-slate-400 mb-2 px-0.5">
              {hourMarkers.map((hour) => (
                <span key={hour} className="w-8 text-center">{formatHour(hour)}</span>
              ))}
            </div>
          </div>
        </div>

        <div 
          ref={gridRef}
          className="space-y-1"
        >
          {DAYS.map((day, dayIndex) => (
            <div key={day} className="flex items-center gap-2">
              <div className="w-14 flex-shrink-0">
                <span className="text-xs font-medium text-slate-300">{day}</span>
              </div>

              <div className="flex-1 flex gap-px">
                {(isBooleanMode ? booleanGrid?.[dayIndex] : behaviorGrid?.[dayIndex])?.map((_, slotIndex) => {
                  const key = getSlotKey(dayIndex, slotIndex);
                  const isInPreview = previewSelection.has(key);
                  const colors = getSlotColor(dayIndex, slotIndex);
                  
                  let previewBg = colors.bg;
                  let ringClass = '';
                  
                  if (isInPreview) {
                    if (dragMode === 'paint') {
                      previewBg = multiBehaviorMode 
                        ? BEHAVIOR_COLORS[selectedBehavior].bg 
                        : BEHAVIOR_COLORS.active.bg;
                      ringClass = `ring-1 ${multiBehaviorMode ? BEHAVIOR_COLORS[selectedBehavior].ring : 'ring-emerald-400'}`;
                    } else {
                      previewBg = 'bg-red-500/30';
                      ringClass = 'ring-1 ring-red-400';
                    }
                  }

                  const isHourBoundary = slotIndex % slotsPerHour === 0;
                  const gridLength = isBooleanMode ? booleanGrid?.[dayIndex]?.length : behaviorGrid?.[dayIndex]?.length;

                  return (
                    <motion.div
                      key={slotIndex}
                      className={`
                        h-6 flex-1 cursor-pointer transition-colors duration-75
                        ${isHourBoundary ? 'border-l border-slate-600/50' : ''}
                        ${previewBg} ${!isInPreview ? colors.hover : ''}
                        ${ringClass}
                        ${slotIndex === 0 ? 'rounded-l' : ''}
                        ${slotIndex === (gridLength ?? 0) - 1 ? 'rounded-r' : ''}
                      `}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleMouseDown(dayIndex, slotIndex);
                      }}
                      onMouseEnter={() => handleMouseEnter(dayIndex, slotIndex)}
                      title={`${FULL_DAYS[dayIndex]} ${getSlotTime(slotIndex)}${multiBehaviorMode && behaviorGrid ? ` - ${BEHAVIOR_COLORS[behaviorGrid[dayIndex][slotIndex]].label}` : ''}`}
                    />
                  );
                })}
              </div>

              <div className="w-24 flex-shrink-0 text-right">
                <span className="text-xs text-slate-400">
                  {getSelectedRangeForDay(dayIndex)}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-600/50 flex items-center justify-between">
          {showLegend && legendPosition === 'bottom' && <LegendContent />}
          {(!showLegend || legendPosition === 'top-right') && <div />}
          <p className="text-xs text-slate-400">
            Click and drag to {multiBehaviorMode ? 'paint behaviors' : 'select hours'}
          </p>
        </div>
      </div>
    </div>
  );
}

export function convertLegacyBusinessHours(
  legacy: { [key: string]: { open?: string; close?: string; closed: boolean } },
  startHour: number = 7,
  endHour: number = 23,
  slotDurationMinutes: number = 30
): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  const grid: boolean[][] = Array(7).fill(null).map(() => Array(totalSlots).fill(false));

  const dayMapping: { [key: string]: number } = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6
  };

  for (const [dayName, hours] of Object.entries(legacy)) {
    const dayIndex = dayMapping[dayName.toLowerCase()];
    if (dayIndex === undefined) continue;

    if (hours.closed || !hours.open || !hours.close) continue;

    const [openHour, openMin] = hours.open.split(':').map(Number);
    const [closeHour, closeMin] = hours.close.split(':').map(Number);

    const openMinutes = openHour * 60 + openMin;
    const closeMinutes = closeHour * 60 + closeMin;
    const startMinutes = startHour * 60;

    const startSlot = Math.max(0, Math.floor((openMinutes - startMinutes) / slotDurationMinutes));
    const endSlot = Math.min(totalSlots, Math.ceil((closeMinutes - startMinutes) / slotDurationMinutes));

    for (let s = startSlot; s < endSlot; s++) {
      grid[dayIndex][s] = true;
    }
  }

  return grid;
}

export function convertGridToLegacyBusinessHours(
  grid: boolean[][],
  startHour: number = 7,
  slotDurationMinutes: number = 30
): { [key: string]: { open?: string; close?: string; closed: boolean } } {
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const result: { [key: string]: { open?: string; close?: string; closed: boolean } } = {};

  for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
    const daySlots = grid[dayIndex];
    const selectedIndices = daySlots
      .map((selected, idx) => selected ? idx : -1)
      .filter(idx => idx !== -1);

    if (selectedIndices.length === 0) {
      result[dayNames[dayIndex]] = { closed: true };
    } else {
      const firstSlot = selectedIndices[0];
      const lastSlot = selectedIndices[selectedIndices.length - 1];

      const openMinutes = startHour * 60 + firstSlot * slotDurationMinutes;
      const closeMinutes = startHour * 60 + (lastSlot + 1) * slotDurationMinutes;

      const openHour = Math.floor(openMinutes / 60);
      const openMin = openMinutes % 60;
      const closeHour = Math.floor(closeMinutes / 60);
      const closeMin = closeMinutes % 60;

      result[dayNames[dayIndex]] = {
        open: `${openHour.toString().padStart(2, '0')}:${openMin.toString().padStart(2, '0')}`,
        close: `${closeHour.toString().padStart(2, '0')}:${closeMin.toString().padStart(2, '0')}`,
        closed: false
      };
    }
  }

  return result;
}

export function createDefaultBusinessHoursGrid(startHour: number = 7, endHour: number = 23, slotDurationMinutes: number = 30): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  const grid: boolean[][] = Array(7).fill(null).map(() => Array(totalSlots).fill(false));

  const nineAMSlot = (9 - startHour) * slotsPerHour;
  const fivePMSlot = (17 - startHour) * slotsPerHour;

  for (let day = 1; day <= 5; day++) {
    for (let slot = nineAMSlot; slot < fivePMSlot; slot++) {
      grid[day][slot] = true;
    }
  }

  return grid;
}

export function create24x7Grid(startHour: number = 7, endHour: number = 23, slotDurationMinutes: number = 30): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill(true));
}

export function createEmptyHoursGrid(startHour: number = 7, endHour: number = 23, slotDurationMinutes: number = 30): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill(false));
}

export function createDefaultBehaviorGrid(startHour: number = 7, endHour: number = 23, slotDurationMinutes: number = 30): BehaviorMode[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  const grid: BehaviorMode[][] = Array(7).fill(null).map(() => Array(totalSlots).fill('inactive' as BehaviorMode));

  const nineAMSlot = (9 - startHour) * slotsPerHour;
  const fivePMSlot = (17 - startHour) * slotsPerHour;

  for (let day = 1; day <= 5; day++) {
    for (let slot = nineAMSlot; slot < fivePMSlot; slot++) {
      grid[day][slot] = 'active';
    }
  }

  return grid;
}

export function createEmptyBehaviorSchedule(startHour: number = 7, endHour: number = 23, slotDurationMinutes: number = 30): BehaviorMode[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill('inactive' as BehaviorMode));
}

export function create24x7BehaviorGrid(startHour: number = 7, endHour: number = 23, slotDurationMinutes: number = 30): BehaviorMode[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill('active' as BehaviorMode));
}

export function convertBooleanGridToBehaviorGrid(
  booleanGrid: boolean[][],
  activeBehavior: BehaviorMode = 'active'
): BehaviorMode[][] {
  return booleanGrid.map(daySlots =>
    daySlots.map(isActive => isActive ? activeBehavior : 'inactive')
  );
}

export function convertBehaviorGridToBooleanGrid(behaviorGrid: BehaviorMode[][]): boolean[][] {
  return behaviorGrid.map(daySlots =>
    daySlots.map(behavior => behavior !== 'inactive')
  );
}
