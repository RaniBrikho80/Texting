import React from 'react';
import { FileText, Bot, Sparkles, CheckCircle2, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';

const features = [
  {
    title: 'AI-Powered Document Collection',
    description: 'Our AI agents proactively reach out to borrowers through voice calls, SMS, and email to collect required documents.',
    icon: Bot,
    gradient: 'from-blue-500 to-indigo-500',
    shadow: 'shadow-[0_0_20px_rgba(59,130,246,0.5)]'
  },
  {
    title: 'Automated Follow-ups',
    description: 'Smart scheduling system ensures timely reminders without overwhelming borrowers.',
    icon: Sparkles,
    gradient: 'from-emerald-500 to-teal-500',
    shadow: 'shadow-[0_0_20px_rgba(16,185,129,0.5)]'
  },
  {
    title: 'Real-time Verification',
    description: 'Documents are instantly verified for completeness and accuracy, reducing processing time.',
    icon: CheckCircle2,
    gradient: 'from-purple-500 to-pink-500',
    shadow: 'shadow-[0_0_20px_rgba(147,51,234,0.5)]'
  }
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      duration: 0.8,
      staggerChildren: 0.1
    }
  }
};

const itemVariants = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

const floatingVariants = {
  animate: {
    y: [0, -8, 0],
    rotate: [0, 2, -2, 0],
    transition: {
      duration: 4,
      repeat: Infinity,
      ease: "easeInOut"
    }
  }
};
export function ComingSoon() {
  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-16 relative"
    >
      {/* Header Section */}
      <motion.div
        variants={itemVariants}
        className="text-center max-w-4xl mx-auto mb-16 relative z-10"
      >
        <motion.div 
          variants={floatingVariants}
          animate="animate"
          className="flex justify-center mb-8"
        >
          <div className="relative">
            <div className="w-32 h-32 bg-slate-800/50 backdrop-blur-xl border border-slate-700/50
                         rounded-3xl flex items-center justify-center
                         shadow-[0_12px_32px_rgba(0,0,0,0.3)]
                         hover:shadow-[0_16px_40px_rgba(0,0,0,0.4)]
                         transition-all duration-300">
              <FileText className="w-16 h-16 text-slate-400" />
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
              className="absolute -top-3 -right-3 w-10 h-10 bg-gradient-to-r from-amber-400 to-orange-500 
                       rounded-full flex items-center justify-center
                       shadow-[0_8px_24px_rgba(245,158,11,0.4)]"
            >
              <Sparkles className="w-6 h-6 text-white" />
            </motion.div>
          </div>
        </motion.div>
        
        <motion.h1 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.8 }}
          className="text-5xl font-bold mb-6 leading-tight"
          style={{
            background: `linear-gradient(135deg, 
              #ffffff 0%, 
              #e0e7ff 25%, 
              #c7d2fe 50%, 
              #a5b4fc 75%, 
              #8b5cf6 100%
            )`,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            backgroundClip: 'text'
          }}
        >
          Document Collection is Getting an AI Upgrade
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.8 }}
          className="text-xl text-slate-300 mb-10 max-w-2xl mx-auto leading-relaxed font-light"
        >
          Prepare to fire your loan processors. We are completely automating document collection.
        </motion.p>
        
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.4, duration: 0.6, type: "spring", stiffness: 200 }}
          whileHover={{ scale: 1.05, y: -5 }}
          whileTap={{ scale: 0.95 }}
          className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 
                   text-white rounded-xl shadow-[0_8px_24px_rgba(59,130,246,0.25)]
                   hover:shadow-[0_12px_32px_rgba(59,130,246,0.35)]
                   transform hover:-translate-y-1 transition-all duration-300 font-semibold text-lg
                   border border-blue-400/30"
        >
          <motion.div
            animate={{ rotate: [0, 360] }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          >
            <Bot className="w-6 h-6" />
          </motion.div>
          <span>Coming Very Soon</span>
        </motion.div>
      </motion.div>

      {/* Features Grid */}
      <motion.div 
        variants={itemVariants}
        className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-6xl mx-auto relative z-10"
      >
        {features.map((feature, index) => (
          <motion.div
            key={feature.title}
            variants={itemVariants}
            whileHover={{ y: -8, scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="bg-slate-800/50 backdrop-blur-xl rounded-3xl border border-slate-700/50 p-8
                     shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                     hover:shadow-[0_12px_32px_rgba(0,0,0,0.4)]
                     hover:border-slate-600/50 transition-all duration-300 group relative overflow-hidden"
          >
            {/* Card glow effect */}
            <div className="absolute inset-0 bg-gradient-to-br from-white/5 via-transparent to-transparent 
                          opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-3xl" />
            
            <div className="relative z-10">
              <motion.div 
                className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${feature.gradient}
                           flex items-center justify-center mb-6 ${feature.shadow}
                           group-hover:scale-110 transition-transform duration-300`}
                whileHover={{ rotate: 10 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <feature.icon className="w-8 h-8 text-white" />
              </motion.div>
              <h3 className="text-xl font-bold text-white mb-4 group-hover:text-blue-100 transition-colors duration-300">
                {feature.title}
              </h3>
              <p className="text-slate-300 leading-relaxed group-hover:text-slate-200 transition-colors duration-300">
                {feature.description}
              </p>
            </div>
            
            {/* Shimmer effect */}
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-transparent via-white/8 to-transparent 
                       rounded-3xl opacity-0 pointer-events-none"
              animate={{
                x: ['-100%', '100%'],
                opacity: [0, 0.6, 0]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                repeatDelay: 8,
                ease: "easeInOut"
              }}
            />
          </motion.div>
        ))}
      </motion.div>

      {/* Bottom Section */}
      <motion.div
        variants={itemVariants}
        className="mt-20 text-center max-w-3xl mx-auto relative z-10"
      >
        <motion.h2 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.6 }}
          className="text-3xl font-bold text-white mb-6"
        >
          Replacing Manual Document Collection
        </motion.h2>
        <motion.p 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7, duration: 0.6 }}
          className="text-slate-300 mb-10 leading-relaxed text-lg"
        >
          Our AI system will handle the entire document collection process, from initial outreach 
          to final verification, eliminating the need for manual follow-ups and reducing processing 
          time from weeks to days.
        </motion.p>
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.6 }}
          className="flex flex-col items-center gap-6"
        >
          <div className="flex items-center gap-6 text-lg">
            <span className="text-slate-400 font-medium">Manual Process</span>
            <motion.div
              animate={{ x: [0, 10, 0] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            >
              <ArrowRight className="w-6 h-6 text-slate-500" />
            </motion.div>
            <span className="text-cyan-400 font-bold">AI-Powered Automation</span>
          </div>
          
          <div className="w-full max-w-md h-4 bg-slate-700/50 rounded-full overflow-hidden shadow-inner border border-slate-600/50">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: '85%' }}
              transition={{ duration: 2.5, ease: 'easeOut', delay: 1 }}
              className="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-500 rounded-full
                       shadow-[0_0_12px_rgba(59,130,246,0.6)] relative overflow-hidden"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-white/20 to-transparent rounded-full"></div>
          </div>
          
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 2, duration: 0.6 }}
            className="flex items-center gap-3"
          >
            <motion.div
              animate={{ opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="w-3 h-3 bg-cyan-400 rounded-full shadow-lg shadow-cyan-400/50"
            />
            <span className="text-slate-400 font-medium">Development Progress: 85%</span>
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}