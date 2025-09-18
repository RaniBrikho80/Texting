import React from 'react';
import { motion } from 'framer-motion';

export const LoadingDots: React.FC = () => (
  <div className="flex space-x-1 justify-center items-center p-2">
    {[0, 1, 2].map((index) => (
      <motion.div
        key={index}
        className="w-2 h-2 bg-blue-400 rounded-full"
        animate={{ y: [0, -8, 0] }}
        transition={{
          duration: 0.6,
          repeat: Infinity,
          delay: index * 0.2,
        }}
      />
    ))}
  </div>
);