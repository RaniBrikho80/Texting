import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface AnimatedStatProps {
  value: string | number;
  label: string;
  className?: string;
  valueClassName?: string;
  labelClassName?: string;
}

export function AnimatedStat({ 
  value, 
  label, 
  className = "", 
  valueClassName = "text-3xl font-bold", 
  labelClassName = "text-sm font-medium text-gray-600" 
}: AnimatedStatProps) {
  // Generate a unique key for each value change to trigger animation
  const [key, setKey] = React.useState(0);
  const [displayValue, setDisplayValue] = React.useState(value);
  
  // Check if user prefers reduced motion
  const prefersReducedMotion = 
    typeof window !== 'undefined' 
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches 
      : false;

  useEffect(() => {
    // If value changed, update the key to trigger animation
    if (value !== displayValue) {
      setKey(prevKey => prevKey + 1);
      setDisplayValue(value);
    }
  }, [value]);

  return (
    <div className={`text-center ${className}`}>
      <div className="relative h-12 overflow-hidden">
        <AnimatePresence mode="popLayout">
          {prefersReducedMotion ? (
            // Simple display without animation if reduced motion is preferred
            <div key={key} className={valueClassName}>
              {value}
            </div>
          ) : (
            <motion.div
              key={key}
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -20, opacity: 0 }}
              transition={{ 
                duration: 0.3, 
                ease: [0.22, 1, 0.36, 1] 
              }}
              className={`absolute inset-x-0 ${valueClassName}`}
            >
              {value}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className={labelClassName}>{label}</div>
    </div>
  );
}