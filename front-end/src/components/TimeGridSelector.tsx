import { useState, useCallback, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';

interface TimeSlot {
  day: number;
  slot: number;
}

interface TimeGridSelectorProps {
  value: boolean[][];
  onChange: (value: boolean[][]) => void;
  label?: string;
  description?: string;
  startHour?: number;
  endHour?: number;
  slotDurationMinutes?: number;
  className?: string;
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

export function TimeGridSelector({
  value,
  onChange,
  label = 'Select Hours',
  description,
  startHour = 7,
  endHour = 23,
  slotDurationMinutes = 30,
  className = ''
}: TimeGridSelectorProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragMode, setDragMode] = useState<'select' | 'deselect'>('select');
  const [dragStart, setDragStart] = useState<TimeSlot | null>(null);
  const [previewSelection, setPreviewSelection] = useState<Set<string>>(new Set());
  const gridRef = useRef<HTMLDivElement>(null);

  const slotsPerHour = 60 / slotDurationMinutes;
  const totalSlots = (endHour - startHour) * slotsPerHour;

  const grid = value && value.length === 7 && value[0]?.length === totalSlots 
    ? value 
    : createEmptyGrid(startHour, endHour, slotDurationMinutes);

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
    const currentValue = grid[day][slot];
    setDragMode(currentValue ? 'deselect' : 'select');
    setDragStart({ day, slot });
    setIsDragging(true);
    setPreviewSelection(new Set([getSlotKey(day, slot)]));
  }, [grid]);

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

    const newGrid = grid.map((daySlots, dayIndex) =>
      daySlots.map((slotValue, slotIndex) => {
        const key = getSlotKey(dayIndex, slotIndex);
        if (previewSelection.has(key)) {
          return dragMode === 'select';
        }
        return slotValue;
      })
    );

    onChange(newGrid);
    setIsDragging(false);
    setDragStart(null);
    setPreviewSelection(new Set());
  }, [isDragging, previewSelection, grid, dragMode, onChange]);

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
    const daySlots = grid[dayIndex];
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
  };

  const hourMarkers = [];
  for (let h = startHour; h <= endHour; h += 2) {
    hourMarkers.push(h);
  }

  return (
    <div className={`select-none ${className}`}>
      {label && (
        <div className="mb-3">
          <h4 className="text-sm font-semibold text-slate-300">{label}</h4>
          {description && (
            <p className="text-xs text-slate-400 mt-1">{description}</p>
          )}
        </div>
      )}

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
          onMouseLeave={() => {
            if (isDragging) {
            }
          }}
        >
          {DAYS.map((day, dayIndex) => (
            <div key={day} className="flex items-center gap-2">
              <div className="w-14 flex-shrink-0">
                <span className="text-xs font-medium text-slate-300">{day}</span>
              </div>

              <div className="flex-1 flex gap-px">
                {grid[dayIndex].map((selected, slotIndex) => {
                  const key = getSlotKey(dayIndex, slotIndex);
                  const isInPreview = previewSelection.has(key);
                  const willBeSelected = isInPreview 
                    ? dragMode === 'select' 
                    : selected;

                  const isHourBoundary = slotIndex % slotsPerHour === 0;

                  return (
                    <motion.div
                      key={slotIndex}
                      className={`
                        h-6 flex-1 cursor-pointer transition-colors duration-75
                        ${isHourBoundary ? 'border-l border-slate-600/50' : ''}
                        ${willBeSelected 
                          ? 'bg-emerald-500/80 hover:bg-emerald-400/80' 
                          : 'bg-slate-600/50 hover:bg-slate-500/50'}
                        ${isInPreview && dragMode === 'select' ? 'ring-1 ring-emerald-400' : ''}
                        ${isInPreview && dragMode === 'deselect' ? 'ring-1 ring-red-400 bg-red-500/30' : ''}
                        ${slotIndex === 0 ? 'rounded-l' : ''}
                        ${slotIndex === grid[dayIndex].length - 1 ? 'rounded-r' : ''}
                      `}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handleMouseDown(dayIndex, slotIndex);
                      }}
                      onMouseEnter={() => handleMouseEnter(dayIndex, slotIndex)}
                      title={`${FULL_DAYS[dayIndex]} ${getSlotTime(slotIndex)}`}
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
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-emerald-500/80 rounded" />
              <span>Active</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-slate-600/50 rounded" />
              <span>Inactive</span>
            </div>
          </div>
          <p className="text-xs text-slate-400">
            Click and drag to select hours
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
