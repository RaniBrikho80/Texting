import React from 'react';
import { motion } from 'framer-motion';
import { Calendar, ChevronDown } from 'lucide-react';
import { DateRange } from '../../types';

interface DateRangeSelectorProps {
  value: DateRange;
  onChange: (range: DateRange) => void;
}

const dateRangeOptions = [
  { value: 'today' as const, label: 'Today' },
  { value: '7days' as const, label: '7 Days' },
  { value: '30days' as const, label: '30 Days' },
  { value: 'ytd' as const, label: 'Year to Date' }
];

export function DateRangeSelector({ value, onChange }: DateRangeSelectorProps) {
  const [isOpen, setIsOpen] = React.useState(false);
  const selectedOption = dateRangeOptions.find(option => option.value === value);

  return (
    <div className="relative">
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.98 }}
        className="flex items-center gap-3 px-4 py-2 bg-slate-800/50 backdrop-blur-xl 
                 border border-slate-700/50 rounded-xl text-white hover:bg-slate-700/50
                 hover:border-slate-600/50 transition-all duration-200 shadow-lg"
      >
        <Calendar className="w-4 h-4 text-slate-400" />
        <span className="font-medium">{selectedOption?.label}</span>
        <motion.div
          animate={{ rotate: isOpen ? 180 : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ChevronDown className="w-4 h-4 text-slate-400" />
        </motion.div>
      </motion.button>
      
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, y: -10, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10, scale: 0.95 }}
          className="absolute top-full left-0 mt-2 bg-slate-800/95 backdrop-blur-xl 
                   border border-slate-700/50 rounded-xl shadow-2xl py-2 min-w-full z-50"
          onMouseLeave={() => setIsOpen(false)}
        >
          {dateRangeOptions.map((option) => (
            <motion.button
              key={option.value}
              onClick={() => {
                onChange(option.value);
                setIsOpen(false);
              }}
              whileHover={{ x: 4, backgroundColor: 'rgba(71, 85, 105, 0.3)' }}
              className={`w-full text-left px-4 py-2 transition-colors text-sm font-medium
                       ${value === option.value 
                         ? 'text-white bg-slate-700/50' 
                         : 'text-slate-300 hover:text-white'
                       }`}
            >
              {option.label}
            </motion.button>
          ))}
        </motion.div>
      )}
    </div>
  );
}