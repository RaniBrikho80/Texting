import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AIAvatar } from './AIAvatar';

interface ChatInitializerProps {
  onComplete: () => void;
}

export const ChatInitializer: React.FC<ChatInitializerProps> = ({ onComplete }) => {
  const [stage, setStage] = useState(0);
  
  const stages = [
    "🤖 Initializing AI Escalation Specialist...",
    "📚 Loading industry knowledge base...", 
    "🧠 Preparing conversation framework...",
    "✨ Ready to create your escalation rules!"
  ];

  useEffect(() => {
    const timer = setTimeout(() => {
      if (stage < stages.length - 1) {
        setStage(stage + 1);
      } else {
        setTimeout(onComplete, 1000);
      }
    }, 800);

    return () => clearTimeout(timer);
  }, [stage, onComplete]);

  return (
    <motion.div 
      className="flex flex-col items-center justify-center h-80 space-y-6 p-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <AIAvatar size="lg" isActive={true} />
      
      <div className="text-center space-y-4">
        <AnimatePresence mode="wait">
          {stages.slice(0, stage + 1).map((message, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ delay: index * 0.1 }}
              className={`text-sm ${index === stage ? 'text-blue-400 font-medium' : 'text-slate-400'}`}
            >
              {message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Progress indicator */}
      <div className="flex space-x-2">
        {stages.map((_, index) => (
          <motion.div
            key={index}
            className={`w-2 h-2 rounded-full ${index <= stage ? 'bg-blue-500' : 'bg-slate-600'}`}
            animate={index <= stage ? { scale: [1, 1.2, 1] } : {}}
            transition={{ duration: 0.5 }}
          />
        ))}
      </div>
    </motion.div>
  );
};