import React from 'react';
import { motion } from 'framer-motion';
import { Megaphone, Sparkles } from 'lucide-react';

interface SectionHeaderProps {
  title: string;
  subtitle: string;
  icon?: React.ComponentType<any>;
}

export function SectionHeader({ title, subtitle, icon: Icon = Megaphone }: SectionHeaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="w-full rounded-2xl bg-gradient-to-r from-[rgba(107,78,255,0.25)] to-[rgba(64,170,255,0.18)] 
                 border border-white/10 px-5 md:px-8 py-4 md:py-5 
                 shadow-[0_8px_24px_rgba(107,78,255,0.15)]
                 hover:shadow-[0_12px_32px_rgba(107,78,255,0.2)]
                 transition-all duration-200 backdrop-blur-sm"
    >
      <div className="flex items-center gap-4">
        <motion.div 
          initial={{ scale: 0, rotate: -180 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ delay: 0.2, duration: 0.5, type: "spring", stiffness: 200, damping: 15 }}
          className="relative"
        >
          <div className="w-12 h-12 md:w-14 md:h-14 bg-gradient-to-br from-purple-500 to-indigo-600 
                       rounded-2xl flex items-center justify-center 
                       shadow-[0_8px_20px_rgba(107,78,255,0.3)]
                       hover:shadow-[0_12px_24px_rgba(107,78,255,0.4)]
                       transition-all duration-300">
            <Icon className="w-6 h-6 md:w-7 md:h-7 text-white" />
          </div>
          <motion.div
            animate={{
              scale: [1, 1.2, 1],
              rotate: [0, 10, -10, 0]
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              repeatDelay: 3
            }}
            className="absolute -top-1 -right-1 w-5 h-5 md:w-6 md:h-6 bg-gradient-to-r from-cyan-400 to-blue-500 
                     rounded-full flex items-center justify-center shadow-lg"
          >
            <Sparkles className="w-2.5 h-2.5 md:w-3 md:h-3 text-white" />
          </motion.div>
        </motion.div>
        
        <div>
          <motion.h1 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3, duration: 0.4 }}
            className="text-2xl md:text-3xl font-semibold tracking-[-0.01em] text-white leading-tight"
          >
            {title}
          </motion.h1>
          <motion.p 
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4, duration: 0.4 }}
            className="text-sm md:text-base text-white/70 mt-1 leading-relaxed"
          >
            {subtitle}
          </motion.p>
        </div>
      </div>
    </motion.div>
  );
}