import { motion } from 'framer-motion';
import { Sparkles } from 'lucide-react';

interface AgentHologramProps {
  gender: 'male' | 'female';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  animated?: boolean;
}

export function AgentHologram({ gender, size = 'md', animated = true }: AgentHologramProps) {
  const baseColor = gender === 'male' ? 'from-blue-500 to-cyan-400' : 'from-pink-500 to-purple-400';
  const borderColor = gender === 'male' ? 'border-blue-400/30' : 'border-pink-400/30';
  
  const sizeClasses = {
    sm: { container: 'w-16 h-16', figure: 'w-10 h-10', glow: 'blur-sm' },
    md: { container: 'w-24 h-24', figure: 'w-14 h-14', glow: 'blur-md' },
    lg: { container: 'w-32 h-32', figure: 'w-20 h-20', glow: 'blur-lg' },
    xl: { container: 'w-44 h-44', figure: 'w-28 h-28', glow: 'blur-xl' }
  };

  const sizes = sizeClasses[size];

  return (
    <div className="relative">
      {/* Outer glow ring - pulsing */}
      {animated && (
        <motion.div
          className={`absolute inset-0 ${sizes.container} rounded-full bg-gradient-to-r ${baseColor} ${sizes.glow} opacity-20`}
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.2, 0.3, 0.2],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
      )}

      {/* Holographic container */}
      <div className={`relative ${sizes.container} rounded-full flex items-center justify-center`}>
        {/* Rotating border ring */}
        {animated && (
          <motion.div
            className={`absolute inset-0 rounded-full border-2 ${borderColor}`}
            animate={{ rotate: 360 }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "linear"
            }}
            style={{
              background: `conic-gradient(from 0deg, transparent 0deg, ${gender === 'male' ? 'rgba(59, 130, 246, 0.3)' : 'rgba(236, 72, 153, 0.3)'} 90deg, transparent 180deg)`
            }}
          />
        )}

        {/* Glass morphism background */}
        <div className={`absolute inset-0 rounded-full bg-slate-800/40 backdrop-blur-xl border ${borderColor}`} />

        {/* Main holographic figure */}
        <motion.div
          className={`relative z-10 ${sizes.figure} flex items-center justify-center`}
          animate={animated ? {
            y: [-2, 2, -2],
          } : {}}
          transition={{
            duration: 3,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        >
          {/* AI Agent Icon - Stylized human silhouette */}
          <svg
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="w-full h-full"
          >
            {/* Head with circuit pattern */}
            <motion.circle
              cx="12"
              cy="7"
              r="4"
              className={`stroke-current text-transparent fill-gradient-to-br ${baseColor}`}
              strokeWidth="0.5"
              animate={animated ? {
                opacity: [0.6, 1, 0.6],
              } : {}}
              transition={{
                duration: 2,
                repeat: Infinity,
              }}
            />
            <defs>
              <linearGradient id={`gradient-${gender}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={gender === 'male' ? '#3B82F6' : '#EC4899'} />
                <stop offset="100%" stopColor={gender === 'male' ? '#06B6D4' : '#A855F7'} />
              </linearGradient>
            </defs>
            <circle
              cx="12"
              cy="7"
              r="4"
              fill={`url(#gradient-${gender})`}
              opacity="0.8"
            />

            {/* Body with tech lines */}
            <motion.path
              d="M12 11c-3 0-5 2-5 5v5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-5c0-3-2-5-5-5z"
              fill={`url(#gradient-${gender})`}
              opacity="0.7"
              animate={animated ? {
                opacity: [0.5, 0.9, 0.5],
              } : {}}
              transition={{
                duration: 2.5,
                repeat: Infinity,
              }}
            />

            {/* AI Circuit lines */}
            <motion.path
              d="M10 14h4M9 17h6"
              className={`stroke-current ${gender === 'male' ? 'text-cyan-300' : 'text-pink-300'}`}
              strokeWidth="0.5"
              opacity="0.6"
              strokeLinecap="round"
              animate={animated ? {
                pathLength: [0, 1, 0],
                opacity: [0.3, 0.8, 0.3],
              } : {}}
              transition={{
                duration: 3,
                repeat: Infinity,
                ease: "linear"
              }}
            />
          </svg>

          {/* Sparkle effect */}
          {animated && (
            <motion.div
              className={`absolute -top-1 -right-1 ${gender === 'male' ? 'text-blue-400' : 'text-pink-400'}`}
              animate={{
                rotate: [0, 180, 360],
                scale: [0.8, 1.2, 0.8],
              }}
              transition={{
                duration: 4,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            >
              <Sparkles className="w-3 h-3" />
            </motion.div>
          )}
        </motion.div>

        {/* Inner glow */}
        <div className={`absolute inset-4 rounded-full bg-gradient-to-br ${baseColor} ${sizes.glow} opacity-30`} />

        {/* Scan line effect */}
        {animated && (
          <motion.div
            className="absolute inset-0 rounded-full overflow-hidden"
            initial={{ y: -sizes.container }}
          >
            <motion.div
              className={`w-full h-1 bg-gradient-to-r ${baseColor} blur-sm opacity-50`}
              animate={{
                y: [0, parseInt(sizes.container.split('-')[1]) * 4, 0],
              }}
              transition={{
                duration: 3,
                repeat: Infinity,
                ease: "linear"
              }}
            />
          </motion.div>
        )}

        {/* Hexagonal grid overlay */}
        <div className="absolute inset-0 rounded-full overflow-hidden opacity-20">
          <svg className="w-full h-full" viewBox="0 0 100 100">
            <pattern id={`hexagons-${gender}`} x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
              <path
                d="M10 0l5 3v6l-5 3-5-3V3z"
                fill="none"
                stroke={gender === 'male' ? '#3B82F6' : '#EC4899'}
                strokeWidth="0.5"
              />
            </pattern>
            <rect width="100" height="100" fill={`url(#hexagons-${gender})`} />
          </svg>
        </div>
      </div>
    </div>
  );
}
