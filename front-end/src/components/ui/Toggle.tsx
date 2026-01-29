import { motion } from 'framer-motion';

interface ToggleProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
  label?: string;
  description?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  disabled?: boolean;
}

export function Toggle({ 
  enabled, 
  onChange, 
  label, 
  description,
  size = 'md',
  className = '',
  disabled = false
}: ToggleProps) {
  const sizes = {
    sm: { track: 'w-8 h-4', thumb: 'w-3 h-3', translateX: 16 },
    md: { track: 'w-11 h-6', thumb: 'w-5 h-5', translateX: 20 },
    lg: { track: 'w-14 h-7', thumb: 'w-6 h-6', translateX: 28 }
  };

  const { track, thumb, translateX } = sizes[size];

  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      disabled={disabled}
      onClick={() => !disabled && onChange(!enabled)}
      className={`group flex items-center gap-3 ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'} ${className}`}
    >
      <div
        className={`relative inline-flex ${track} items-center rounded-full transition-colors duration-300 ${
          enabled 
            ? 'bg-gradient-to-r from-indigo-500 to-blue-500 shadow-[0_0_12px_rgba(99,102,241,0.4)]' 
            : 'bg-slate-600'
        }`}
      >
        <motion.div
          animate={{ x: enabled ? translateX : 2 }}
          transition={{
            type: "spring",
            stiffness: 500,
            damping: 30
          }}
          className={`${thumb} rounded-full bg-white shadow-md`}
        />
      </div>
      {(label || description) && (
        <div className="text-left">
          {label && (
            <span className={`block text-sm font-medium ${enabled ? 'text-white' : 'text-slate-300'} transition-colors`}>
              {label}
            </span>
          )}
          {description && (
            <span className="block text-xs text-slate-400 mt-0.5">
              {description}
            </span>
          )}
        </div>
      )}
    </button>
  );
}
