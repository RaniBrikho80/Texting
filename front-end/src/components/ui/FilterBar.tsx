import React, { useState, useRef, useEffect } from 'react';
import { Calendar, Filter, Search, X, ChevronDown } from 'lucide-react';
import { Button, ButtonGroup } from './Button';
import { cn } from '../../lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

export interface FilterOption {
  label: string;
  value: string;
  count?: number;
}

export interface FilterBarProps {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  
  dateRange?: { start: Date; end: Date } | null;
  onDateRangeChange?: (range: { start: Date; end: Date } | null) => void;
  datePresets?: FilterOption[];
  
  filters?: Record<string, string | string[]>;
  onFilterChange?: (filters: Record<string, string | string[]>) => void;
  filterDefinitions?: {
    key: string;
    label: string;
    options: FilterOption[];
    multiple?: boolean;
  }[];
  
  onReset?: () => void;
  showActiveCount?: boolean;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  
  dateRange,
  onDateRangeChange,
  datePresets = [
    { label: 'Today', value: 'today' },
    { label: 'Yesterday', value: 'yesterday' },
    { label: 'Last 7 Days', value: '7days' },
    { label: 'Last 30 Days', value: '30days' },
    { label: 'Last 90 Days', value: '90days' },
    { label: 'Custom', value: 'custom' }
  ],
  
  filters = {},
  onFilterChange,
  filterDefinitions = [],
  
  onReset,
  showActiveCount = true,
  className
}) => {
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [activeFilterKey, setActiveFilterKey] = useState<string | null>(null);
  const datePickerRef = useRef<HTMLDivElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  // Count active filters
  const activeFilterCount = Object.values(filters).filter(v => 
    Array.isArray(v) ? v.length > 0 : v
  ).length;
  
  const hasActiveFilters = searchValue || dateRange || activeFilterCount > 0;

  // Click outside handlers
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target as Node)) {
        setShowDatePicker(false);
      }
      if (filterRef.current && !filterRef.current.contains(event.target as Node)) {
        setShowFilters(false);
        setActiveFilterKey(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleDatePreset = (value: string) => {
    if (!onDateRangeChange) return;
    
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    switch (value) {
      case 'today':
        onDateRangeChange({ start: today, end: now });
        break;
      case 'yesterday':
        const yesterday = new Date(today);
        yesterday.setDate(yesterday.getDate() - 1);
        onDateRangeChange({ start: yesterday, end: today });
        break;
      case '7days':
        const week = new Date(today);
        week.setDate(week.getDate() - 7);
        onDateRangeChange({ start: week, end: now });
        break;
      case '30days':
        const month = new Date(today);
        month.setDate(month.getDate() - 30);
        onDateRangeChange({ start: month, end: now });
        break;
      case '90days':
        const quarter = new Date(today);
        quarter.setDate(quarter.getDate() - 90);
        onDateRangeChange({ start: quarter, end: now });
        break;
      case 'custom':
        // Would open a date picker component
        break;
    }
    setShowDatePicker(false);
  };

  const handleFilterSelect = (key: string, value: string, multiple: boolean) => {
    if (!onFilterChange) return;
    
    const currentValue = filters[key];
    let newValue: string | string[];
    
    if (multiple) {
      const currentArray = Array.isArray(currentValue) ? currentValue : [];
      if (currentArray.includes(value)) {
        newValue = currentArray.filter(v => v !== value);
      } else {
        newValue = [...currentArray, value];
      }
    } else {
      newValue = currentValue === value ? '' : value;
      setActiveFilterKey(null);
    }
    
    onFilterChange({
      ...filters,
      [key]: newValue
    });
  };

  const handleReset = () => {
    onSearchChange?.('');
    onDateRangeChange?.(null);
    onFilterChange?.({});
    onReset?.();
  };

  const getDateRangeLabel = () => {
    if (!dateRange) return 'All Time';
    
    const start = dateRange.start;
    const end = dateRange.end;
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    
    // Check for presets
    if (start.toDateString() === today.toDateString() && end.toDateString() === now.toDateString()) {
      return 'Today';
    }
    
    const daysDiff = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    if (daysDiff === 7) return 'Last 7 Days';
    if (daysDiff === 30) return 'Last 30 Days';
    if (daysDiff === 90) return 'Last 90 Days';
    
    // Format custom range
    return `${start.toLocaleDateString()} - ${end.toLocaleDateString()}`;
  };

  return (
    <div className={cn(
      "bg-[var(--bg-2)] border-b border-[var(--border-subtle)] px-4 py-3",
      className
    )}>
      <div className="flex items-center gap-3">
        {/* Search Input */}
        {onSearchChange && (
          <div className="flex-1 max-w-md">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-3)]" />
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={searchValue}
                onChange={(e) => onSearchChange(e.target.value)}
                className="w-full h-10 pl-10 pr-10 bg-[var(--bg-3)] border border-[var(--border-default)] rounded-lg text-[var(--text-1)] placeholder-[var(--text-3)] focus:outline-none focus:border-[var(--brand-primary)] focus:ring-1 focus:ring-[var(--brand-primary)] transition-all"
              />
              {searchValue && (
                <button
                  onClick={() => onSearchChange('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-3)] hover:text-[var(--text-1)] transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Date Range Picker */}
        {onDateRangeChange && (
          <div className="relative" ref={datePickerRef}>
            <Button
              variant="secondary"
              size="md"
              icon={<Calendar className="w-4 h-4" />}
              onClick={() => setShowDatePicker(!showDatePicker)}
            >
              {getDateRangeLabel()}
              <ChevronDown className="w-3 h-3 ml-1" />
            </Button>
            
            <AnimatePresence>
              {showDatePicker && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute top-full mt-2 left-0 bg-[var(--bg-2)] border border-[var(--border-default)] rounded-lg shadow-lg z-50 min-w-[200px]"
                >
                  {datePresets.map((preset) => (
                    <button
                      key={preset.value}
                      onClick={() => handleDatePreset(preset.value)}
                      className={cn(
                        "w-full px-4 py-2 text-left text-sm hover:bg-[var(--bg-3)] transition-colors",
                        "first:rounded-t-lg last:rounded-b-lg",
                        dateRange && getDateRangeLabel() === preset.label && "bg-[var(--brand-primary-subtle)] text-[var(--brand-primary)]"
                      )}
                    >
                      {preset.label}
                      {preset.count !== undefined && (
                        <span className="float-right text-[var(--text-3)]">
                          {preset.count}
                        </span>
                      )}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Advanced Filters */}
        {filterDefinitions.length > 0 && (
          <div className="relative" ref={filterRef}>
            <Button
              variant="secondary"
              size="md"
              icon={<Filter className="w-4 h-4" />}
              onClick={() => setShowFilters(!showFilters)}
            >
              Filters
              {showActiveCount && activeFilterCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 bg-[var(--brand-primary)] text-white text-xs rounded-full">
                  {activeFilterCount}
                </span>
              )}
            </Button>
            
            <AnimatePresence>
              {showFilters && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="absolute top-full mt-2 left-0 bg-[var(--bg-2)] border border-[var(--border-default)] rounded-lg shadow-lg z-50 min-w-[250px] max-h-[400px] overflow-auto"
                >
                  {filterDefinitions.map((filterDef) => (
                    <div key={filterDef.key} className="border-b border-[var(--border-subtle)] last:border-b-0">
                      <button
                        onClick={() => setActiveFilterKey(activeFilterKey === filterDef.key ? null : filterDef.key)}
                        className="w-full px-4 py-3 text-left text-sm font-medium text-[var(--text-1)] hover:bg-[var(--bg-3)] transition-colors flex items-center justify-between"
                      >
                        {filterDef.label}
                        <ChevronDown 
                          className={cn(
                            "w-3 h-3 text-[var(--text-3)] transition-transform",
                            activeFilterKey === filterDef.key && "rotate-180"
                          )}
                        />
                      </button>
                      
                      <AnimatePresence>
                        {activeFilterKey === filterDef.key && (
                          <motion.div
                            initial={{ height: 0 }}
                            animate={{ height: 'auto' }}
                            exit={{ height: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="px-2 pb-2">
                              {filterDef.options.map((option) => {
                                const isSelected = filterDef.multiple
                                  ? Array.isArray(filters[filterDef.key]) && filters[filterDef.key].includes(option.value)
                                  : filters[filterDef.key] === option.value;
                                
                                return (
                                  <button
                                    key={option.value}
                                    onClick={() => handleFilterSelect(filterDef.key, option.value, filterDef.multiple || false)}
                                    className={cn(
                                      "w-full px-3 py-2 text-left text-sm rounded-md transition-colors flex items-center justify-between",
                                      isSelected
                                        ? "bg-[var(--brand-primary-subtle)] text-[var(--brand-primary)]"
                                        : "hover:bg-[var(--bg-3)] text-[var(--text-2)]"
                                    )}
                                  >
                                    <span className="flex items-center gap-2">
                                      {filterDef.multiple && (
                                        <div className={cn(
                                          "w-4 h-4 rounded border transition-colors",
                                          isSelected
                                            ? "bg-[var(--brand-primary)] border-[var(--brand-primary)]"
                                            : "border-[var(--border-default)]"
                                        )}>
                                          {isSelected && (
                                            <svg className="w-3 h-3 text-white" fill="currentColor" viewBox="0 0 20 20">
                                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                                            </svg>
                                          )}
                                        </div>
                                      )}
                                      {option.label}
                                    </span>
                                    {option.count !== undefined && (
                                      <span className="text-[var(--text-3)] text-xs">
                                        {option.count}
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Clear All Button */}
        {hasActiveFilters && (
          <>
            <div className="w-px h-6 bg-[var(--border-default)]" />
            <Button
              variant="tertiary"
              size="md"
              onClick={handleReset}
            >
              Clear All
            </Button>
          </>
        )}
      </div>
    </div>
  );
};