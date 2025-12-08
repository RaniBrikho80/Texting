import { useState } from 'react';
import { Clock, Calendar, ToggleLeft, ToggleRight } from 'lucide-react';

export interface DaySchedule {
  enabled: boolean;
  start: string;
  end: string;
}

export interface WeeklyScheduleData {
  monday: DaySchedule;
  tuesday: DaySchedule;
  wednesday: DaySchedule;
  thursday: DaySchedule;
  friday: DaySchedule;
  saturday: DaySchedule;
  sunday: DaySchedule;
}

const defaultSchedule: WeeklyScheduleData = {
  monday: { enabled: true, start: '09:00', end: '20:00' },
  tuesday: { enabled: true, start: '09:00', end: '20:00' },
  wednesday: { enabled: true, start: '09:00', end: '20:00' },
  thursday: { enabled: true, start: '09:00', end: '20:00' },
  friday: { enabled: true, start: '09:00', end: '20:00' },
  saturday: { enabled: false, start: '10:00', end: '16:00' },
  sunday: { enabled: false, start: '10:00', end: '16:00' },
};

const dayLabels: { key: keyof WeeklyScheduleData; label: string; short: string }[] = [
  { key: 'monday', label: 'Monday', short: 'Mon' },
  { key: 'tuesday', label: 'Tuesday', short: 'Tue' },
  { key: 'wednesday', label: 'Wednesday', short: 'Wed' },
  { key: 'thursday', label: 'Thursday', short: 'Thu' },
  { key: 'friday', label: 'Friday', short: 'Fri' },
  { key: 'saturday', label: 'Saturday', short: 'Sat' },
  { key: 'sunday', label: 'Sunday', short: 'Sun' },
];

interface WeeklyCallScheduleProps {
  schedule: WeeklyScheduleData;
  onChange: (schedule: WeeklyScheduleData) => void;
}

export function getDefaultSchedule(): WeeklyScheduleData {
  return JSON.parse(JSON.stringify(defaultSchedule));
}

export function getSimpleScheduleFromWeekly(schedule: WeeklyScheduleData): { start: string; end: string } {
  const enabledDays = dayLabels.filter(d => schedule[d.key].enabled);
  
  if (enabledDays.length === 0) {
    return { start: '09:00', end: '17:00' };
  }
  
  let earliestStart = schedule[enabledDays[0].key].start;
  let latestEnd = schedule[enabledDays[0].key].end;
  
  enabledDays.forEach(d => {
    const dayStart = schedule[d.key].start;
    const dayEnd = schedule[d.key].end;
    
    if (dayStart < earliestStart) {
      earliestStart = dayStart;
    }
    if (dayEnd > latestEnd) {
      latestEnd = dayEnd;
    }
  });
  
  return { start: earliestStart, end: latestEnd };
}

export function WeeklyCallSchedule({ schedule, onChange }: WeeklyCallScheduleProps) {
  const [applyToAll, setApplyToAll] = useState(false);

  const handleDayToggle = (day: keyof WeeklyScheduleData) => {
    onChange({
      ...schedule,
      [day]: { ...schedule[day], enabled: !schedule[day].enabled }
    });
  };

  const handleTimeChange = (day: keyof WeeklyScheduleData, field: 'start' | 'end', value: string) => {
    if (applyToAll) {
      const newSchedule = { ...schedule };
      dayLabels.forEach(d => {
        newSchedule[d.key] = { ...newSchedule[d.key], [field]: value };
      });
      onChange(newSchedule);
    } else {
      onChange({
        ...schedule,
        [day]: { ...schedule[day], [field]: value }
      });
    }
  };

  const applyWeekdayPreset = () => {
    onChange({
      monday: { enabled: true, start: '09:00', end: '20:00' },
      tuesday: { enabled: true, start: '09:00', end: '20:00' },
      wednesday: { enabled: true, start: '09:00', end: '20:00' },
      thursday: { enabled: true, start: '09:00', end: '20:00' },
      friday: { enabled: true, start: '09:00', end: '20:00' },
      saturday: { enabled: false, start: '10:00', end: '16:00' },
      sunday: { enabled: false, start: '10:00', end: '16:00' },
    });
  };

  const applyAllDaysPreset = () => {
    onChange({
      monday: { enabled: true, start: '09:00', end: '20:00' },
      tuesday: { enabled: true, start: '09:00', end: '20:00' },
      wednesday: { enabled: true, start: '09:00', end: '20:00' },
      thursday: { enabled: true, start: '09:00', end: '20:00' },
      friday: { enabled: true, start: '09:00', end: '20:00' },
      saturday: { enabled: true, start: '09:00', end: '20:00' },
      sunday: { enabled: true, start: '09:00', end: '20:00' },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#6A8AAF]" />
          <span className="text-sm font-medium text-gray-300">Weekly Call Schedule</span>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={applyWeekdayPreset}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2A3F5F]/50 text-gray-300 
                     border border-[#3D5573] hover:bg-[#3D5573] transition-colors"
          >
            Mon-Fri Only
          </button>
          <button
            type="button"
            onClick={applyAllDaysPreset}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#2A3F5F]/50 text-gray-300 
                     border border-[#3D5573] hover:bg-[#3D5573] transition-colors"
          >
            All Days
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 px-3 py-2 bg-[#2A3F5F]/30 rounded-lg">
        <button
          type="button"
          onClick={() => setApplyToAll(!applyToAll)}
          className="flex items-center gap-2 text-sm text-gray-400 hover:text-gray-300 transition-colors"
        >
          {applyToAll ? (
            <ToggleRight className="w-5 h-5 text-blue-400" />
          ) : (
            <ToggleLeft className="w-5 h-5 text-gray-500" />
          )}
          <span>Apply time changes to all days</span>
        </button>
      </div>

      <div className="space-y-2">
        {dayLabels.map(({ key, short }) => (
          <div 
            key={key}
            className={`flex items-center gap-3 p-3 rounded-xl transition-all duration-200 ${
              schedule[key].enabled 
                ? 'bg-[#2A3F5F]/50 border border-[#3D5573]' 
                : 'bg-[#1A2332]/50 border border-[#2A3F5F]/30'
            }`}
          >
            <button
              type="button"
              onClick={() => handleDayToggle(key)}
              className={`w-16 py-1.5 text-sm font-medium rounded-lg transition-all ${
                schedule[key].enabled
                  ? 'bg-blue-600 text-white'
                  : 'bg-[#2A3F5F] text-gray-400'
              }`}
            >
              {short}
            </button>
            
            {schedule[key].enabled ? (
              <div className="flex items-center gap-2 flex-1">
                <Clock className="w-4 h-4 text-gray-500" />
                <input
                  type="time"
                  value={schedule[key].start}
                  onChange={(e) => handleTimeChange(key, 'start', e.target.value)}
                  className="px-3 py-1.5 bg-[#1A2332] border border-[#3D5573] rounded-lg
                           text-gray-100 text-sm focus:border-[#5B7A9F] focus:outline-none transition-colors"
                />
                <span className="text-gray-500">to</span>
                <input
                  type="time"
                  value={schedule[key].end}
                  onChange={(e) => handleTimeChange(key, 'end', e.target.value)}
                  className="px-3 py-1.5 bg-[#1A2332] border border-[#3D5573] rounded-lg
                           text-gray-100 text-sm focus:border-[#5B7A9F] focus:outline-none transition-colors"
                />
              </div>
            ) : (
              <div className="flex-1 text-sm text-gray-500 italic">
                No calls scheduled
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="text-xs text-gray-500 mt-2">
        Toggle days on/off and set custom hours for each day. Times are in your selected timezone.
      </div>
    </div>
  );
}

export default WeeklyCallSchedule;
