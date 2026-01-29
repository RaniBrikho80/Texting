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
  startHour = 0,
  endHour = 24,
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

  // Touch event handlers for mobile
  const handleTouchStart = useCallback((day: number, slot: number, e: React.TouchEvent) => {
    e.preventDefault();
    handleMouseDown(day, slot);
  }, [handleMouseDown]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging || !gridRef.current) return;
    
    const touch = e.touches[0];
    const cells = gridRef.current.querySelectorAll('[data-cell]');
    
    // Find which cell the touch is over
    for (const cell of cells) {
      const rect = cell.getBoundingClientRect();
      if (touch.clientX >= rect.left && touch.clientX <= rect.right &&
          touch.clientY >= rect.top && touch.clientY <= rect.bottom) {
        const day = parseInt(cell.getAttribute('data-day') || '0');
        const slot = parseInt(cell.getAttribute('data-slot') || '0');
        handleMouseEnter(day, slot);
        break;
      }
    }
  }, [isDragging, handleMouseEnter]);

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isDragging) {
        handleMouseUp();
      }
    };

    const handleGlobalTouchEnd = () => {
      if (isDragging) {
        handleMouseUp();
      }
    };

    window.addEventListener('mouseup', handleGlobalMouseUp);
    window.addEventListener('touchend', handleGlobalTouchEnd);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
      window.removeEventListener('touchend', handleGlobalTouchEnd);
    };
  }, [isDragging, handleMouseUp]);

  const getSlotTime = (slotIndex: number): string => {
    const totalMinutes = startHour * 60 + slotIndex * slotDurationMinutes;
    const hour = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hour.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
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

  const LegendContent = () => (
    <div className={`flex flex-wrap items-center gap-2 sm:gap-3 text-[10px] sm:text-xs text-slate-400 ${legendPosition === 'top-right' ? 'justify-end' : ''}`}>
      {multiBehaviorMode ? (
        <>
          {(Object.keys(BEHAVIOR_COLORS) as BehaviorMode[]).map((behavior) => (
            <label 
              key={behavior}
              className={`flex items-center gap-1.5 sm:gap-2 cursor-pointer px-1.5 sm:px-2 py-1 rounded-lg transition-all ${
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
              <div className={`w-3 h-3 sm:w-4 sm:h-4 rounded ${BEHAVIOR_COLORS[behavior].bg}`} />
              <span className={`${selectedBehavior === behavior ? 'text-slate-200 font-medium' : ''} hidden sm:inline`}>
                {BEHAVIOR_COLORS[behavior].label}
              </span>
              <span className={`${selectedBehavior === behavior ? 'text-slate-200 font-medium' : ''} sm:hidden`}>
                {behavior === 'active' ? 'Active' : 
                 behavior === 'inactive' ? 'Off' : 
                 behavior === 'voicemail' ? 'VM' : 
                 behavior === 'custom_message' ? 'Msg' : 
                 'Xfer'}
              </span>
            </label>
          ))}
        </>
      ) : (
        <>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-3 h-3 sm:w-4 sm:h-4 bg-emerald-500/80 rounded" />
            <span>Active</span>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <div className="w-3 h-3 sm:w-4 sm:h-4 bg-slate-600/50 rounded" />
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

      <div className="bg-slate-700/30 rounded-xl p-2 sm:p-3 border border-slate-600/50 overflow-x-auto">
        {/* Header row with day names */}
        <div className="flex mb-1.5" style={{ minWidth: '320px' }}>
          <div className="w-8 sm:w-10 flex-shrink-0" />
          <div className="flex-1 grid grid-cols-7 gap-0.5 sm:gap-px">
            {DAYS.map((day) => (
              <div key={day} className="text-center min-w-[36px] sm:min-w-0">
                <span className="text-[10px] sm:text-xs font-medium text-slate-300">
                  {/* Show single letter on mobile, 3 letters on larger screens */}
                  <span className="sm:hidden">{day.charAt(0)}</span>
                  <span className="hidden sm:inline">{day}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Grid with time slots as rows, days as columns */}
        {/* Grid with time slots as rows, days as columns */}
        <div 
          ref={gridRef}
          className="space-y-0.5 sm:space-y-px"
          style={{ minWidth: '320px' }}
          onTouchMove={handleTouchMove}
        >
          {Array.from({ length: totalSlots }).map((_, slotIndex) => {
            const isHourBoundary = slotIndex % slotsPerHour === 0;
            const hour = startHour + Math.floor(slotIndex / slotsPerHour);
            
            return (
              <div key={slotIndex} className="flex items-center" style={{ minWidth: '320px' }}>
                {/* Hour label - only show on hour boundaries */}
                <div className="w-8 sm:w-10 flex-shrink-0 pr-0.5 sm:pr-1 text-right">
                  {isHourBoundary && (
                    <span className="text-[9px] sm:text-xs text-slate-400">{formatHour(hour)}</span>
                  )}
                </div>

                {/* Day cells for this time slot */}
                <div className="flex-1 grid grid-cols-7 gap-0.5 sm:gap-px">
                  {DAYS.map((_, dayIndex) => {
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

                    return (
                      <motion.div
                        key={dayIndex}
                        data-cell="true"
                        data-day={dayIndex}
                        data-slot={slotIndex}
                        className={`
                          h-3 sm:h-2 cursor-pointer transition-colors duration-75 min-w-[36px] sm:min-w-0
                          ${isHourBoundary ? 'border-t border-slate-600/50' : ''}
                          ${previewBg} ${!isInPreview ? colors.hover : ''}
                          ${ringClass}
                          ${slotIndex === 0 ? 'rounded-t' : ''}
                          ${slotIndex === totalSlots - 1 ? 'rounded-b' : ''}
                        `}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleMouseDown(dayIndex, slotIndex);
                        }}
                        onMouseEnter={() => handleMouseEnter(dayIndex, slotIndex)}
                        onTouchStart={(e) => handleTouchStart(dayIndex, slotIndex, e)}
                        title={`${FULL_DAYS[dayIndex]} ${getSlotTime(slotIndex)}${multiBehaviorMode && behaviorGrid ? ` - ${BEHAVIOR_COLORS[behaviorGrid[dayIndex][slotIndex]].label}` : ''}`}
                      />
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer row with day names */}
        <div className="flex mt-1.5" style={{ minWidth: '320px' }}>
          <div className="w-8 sm:w-10 flex-shrink-0" />
          <div className="flex-1 grid grid-cols-7 gap-0.5 sm:gap-px">
            {DAYS.map((day) => (
              <div key={`footer-${day}`} className="text-center min-w-[36px] sm:min-w-0">
                <span className="text-[10px] sm:text-xs font-medium text-slate-300">
                  <span className="sm:hidden">{day.charAt(0)}</span>
                  <span className="hidden sm:inline">{day}</span>
                </span>
              </div>
            ))}
          </div>
        </div>

        {showLegend && legendPosition === 'bottom' && (
          <div className="mt-3 pt-2 border-t border-slate-600/50">
            <LegendContent />
          </div>
        )}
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
  startHour: number = 0,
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

export function createDefaultBusinessHoursGrid(startHour: number = 0, endHour: number = 24, slotDurationMinutes: number = 30): boolean[][] {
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

export function create24x7Grid(startHour: number = 0, endHour: number = 24, slotDurationMinutes: number = 30): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill(true));
}

export function createEmptyHoursGrid(startHour: number = 0, endHour: number = 24, slotDurationMinutes: number = 30): boolean[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill(false));
}

export function createDefaultBehaviorGrid(startHour: number = 0, endHour: number = 24, slotDurationMinutes: number = 30): BehaviorMode[][] {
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

export function createEmptyBehaviorSchedule(startHour: number = 0, endHour: number = 24, slotDurationMinutes: number = 30): BehaviorMode[][] {
  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;
  return Array(7).fill(null).map(() => Array(totalSlots).fill('inactive' as BehaviorMode));
}

export function create24x7BehaviorGrid(startHour: number = 0, endHour: number = 24, slotDurationMinutes: number = 30): BehaviorMode[][] {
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
