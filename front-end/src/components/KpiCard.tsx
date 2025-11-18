import React, { useState, useEffect, useRef } from 'react';
import { motion, useSpring, useTransform, useMotionValueEvent } from 'framer-motion';
import { useTheme } from '../contexts/ThemeContext';

interface KpiCardProps {
  label: string;
  value: number;
  suffix?: string;
  decimals?: number;
  className?: string;
  gradient?: string;
  icon?: React.ComponentType<any>;
  onClick?: () => void;
}

export function KpiCard({ 
  label, 
  value, 
  suffix = '', 
  decimals = 0, 
  className = '',
  gradient = 'from-blue-400 to-indigo-400',
  icon: Icon,
  onClick
}: KpiCardProps) {
  const { theme } = useTheme();
  const [prevValue, setPrevValue] = useState(value);
  const [deltaColor, setDeltaColor] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const [shouldAnimate, setShouldAnimate] = useState(true);
  const [currentDisplayValue, setCurrentDisplayValue] = useState('0');

  // Check for reduced motion preference
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setShouldAnimate(!mediaQuery.matches);
    
    const handleChange = () => setShouldAnimate(!mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  // Animated value using Framer Motion spring
  const springValue = useSpring(value, {
    duration: shouldAnimate ? 600 + Math.random() * 300 : 0, // 0.6-0.9s
    bounce: 0.1
  });

  // Update spring when value prop changes
  useEffect(() => {
    if (shouldAnimate) {
      springValue.set(value);
    } else {
      springValue.jump(value);
    }
  }, [value, shouldAnimate, springValue]);
  
  const displayValue = useTransform(springValue, (latest) => {
    if (decimals > 0) {
      return latest.toFixed(decimals);
    }
    return Math.round(latest).toLocaleString();
  });

  // Track the display value for rendering
  useMotionValueEvent(displayValue, "change", (latest) => {
    setCurrentDisplayValue(latest);
  });

  // Initialize display value
  useEffect(() => {
    setCurrentDisplayValue(displayValue.get());
  }, [displayValue]);

  // Handle value changes with delta flash
  useEffect(() => {
    if (value !== prevValue && shouldAnimate) {
      setIsUpdating(true);
      
      // Determine delta color (theme-aware)
      if (value > prevValue) {
        setDeltaColor(theme === 'dark' ? 'text-[#34D399]' : 'text-emerald-700'); // mint/emerald for up
      } else if (value < prevValue) {
        setDeltaColor(theme === 'dark' ? 'text-[#FCA5A5]' : 'text-red-600'); // coral/red for down
      }
      
      // Flash effect duration
      setTimeout(() => {
        setDeltaColor('');
        setIsUpdating(false);
      }, 250);
      
      setPrevValue(value);
    } else if (!shouldAnimate) {
      // Immediate update for reduced motion
      setPrevValue(value);
    }
  }, [value, prevValue, shouldAnimate, theme]);

  // Sheen sweep effect
  useEffect(() => {
    if (!shouldAnimate || !cardRef.current) return;
    
    const interval = setInterval(() => {
      const card = cardRef.current;
      if (card) {
        card.classList.add('sheen-sweep');
        setTimeout(() => {
          card?.classList.remove('sheen-sweep');
        }, 700);
      }
    }, 10000 + Math.random() * 5000); // 10-15s random interval
    
    return () => clearInterval(interval);
  }, [shouldAnimate]);

  const formatDisplayValue = (value: number) => {
    // Special formatting for time values (Avg Handle Time)
    if (label === 'Avg Handle Time') {
      if (!value || isNaN(value)) return '0:00';
      const minutes = Math.floor(value / 60);
      const seconds = value % 60;
      return `${minutes}:${seconds.toString().padStart(2, '0')}`;
    }
    
    // Default formatting
    if (!value || isNaN(value)) return '0';
    if (decimals > 0) {
      return value.toFixed(decimals);
    }
    return Math.round(value).toLocaleString();
  };
  
  // Theme-aware gradient for value text
  const getValueGradient = () => {
    if (theme === 'light') {
      // Darker gradients for light mode (better contrast on white background)
      const lightGradients: Record<string, string> = {
        'from-blue-400 to-indigo-400': 'from-blue-600 to-indigo-700',
        'from-emerald-400 to-emerald-500': 'from-emerald-600 to-green-700',
        'from-purple-400 to-purple-500': 'from-purple-600 to-pink-700',
        'from-amber-400 to-orange-400': 'from-amber-600 to-orange-700',
      };
      return lightGradients[gradient] || 'from-gray-700 to-gray-900';
    }
    return gradient; // Use original gradient for dark mode
  };
  
  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ 
        opacity: 1, 
        y: 0, 
        scale: isUpdating ? [1, 1.02, 1] : 1
      }}
      transition={{ 
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1],
        scale: { duration: 0.18 }
      }}
      whileHover={{ 
        y: -2, 
        transition: { duration: 0.12 }
      }}
      onClick={onClick}
      className={`p-6 backdrop-blur-xl rounded-2xl shadow-sm hover:shadow-lg transition-all duration-200 relative overflow-hidden group ${onClick ? 'cursor-pointer' : ''} ${className}
                ${theme === 'dark' 
                  ? 'bg-slate-800/50 border border-slate-700/50 hover:ring-2 hover:ring-white/20' 
                  : 'bg-white/80 border border-gray-200/70 hover:ring-2 hover:ring-gray-300/50'}`}
    >
      {/* Sheen overlay */}
      <div className="absolute inset-0 opacity-0 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
                     transform -skew-x-12 translate-x-[-100%] sheen-element transition-transform duration-700" />
      </div>

      <div className="relative z-10">
        {Icon && (
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: "spring" }}
            className="mb-4"
          >
            <div className={`w-12 h-12 rounded-xl bg-gradient-to-r ${gradient} 
                          flex items-center justify-center shadow-lg`}>
              <Icon className="w-6 h-6 text-white" />
            </div>
          </motion.div>
        )}
        
        <div className="text-center">
          <motion.span 
            className={`text-3xl font-bold tabular-nums transition-colors duration-250 ${
              deltaColor || `bg-gradient-to-r ${getValueGradient()} bg-clip-text text-transparent`
            }`}
            aria-live="polite"
           aria-label={`${label} updated to ${formatDisplayValue(value)}${suffix}`}
          >
           {currentDisplayValue}
            {suffix}
          </motion.span>
          <div className={`font-medium text-sm mt-1 ${theme === 'dark' ? 'text-slate-200' : 'text-gray-700'}`}>
            {label}
          </div>
        </div>
      </div>
    </motion.div>
  );
}