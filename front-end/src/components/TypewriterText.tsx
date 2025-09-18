import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';

interface TypewriterTextProps {
  text: string;
  delayPerChar?: number; // milliseconds per character
  onTypingComplete?: () => void;
  onCharacterTyped?: () => void; // New callback for each character
  className?: string;
}

const TypewriterText: React.FC<TypewriterTextProps> = ({
  text,
  delayPerChar = 8,
  onTypingComplete,
  onCharacterTyped,
  className = ""
}) => {
  const [displayedText, setDisplayedText] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showCursor, setShowCursor] = useState(true);

  // Typewriter effect
  useEffect(() => {
    if (currentIndex < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText((prev) => prev + text[currentIndex]);
        setCurrentIndex((prev) => prev + 1);
        onCharacterTyped?.(); // Trigger callback for each character
      }, delayPerChar);
      return () => clearTimeout(timeout);
    } else {
      // Hide cursor after typing is complete
      setTimeout(() => {
        setShowCursor(false);
        onTypingComplete?.();
      }, 500);
    }
  }, [currentIndex, delayPerChar, text, onTypingComplete]);

  // Reset when text changes
  useEffect(() => {
    setDisplayedText('');
    setCurrentIndex(0);
    setShowCursor(true);
  }, [text]);

  // Blinking cursor animation
  useEffect(() => {
    if (currentIndex < text.length || showCursor) {
      const cursorInterval = setInterval(() => {
        setShowCursor(prev => !prev);
      }, 400); // Faster cursor blinking for more responsive feel
      
      return () => clearInterval(cursorInterval);
    }
  }, [currentIndex, text.length, showCursor]);

  return (
    <span className={className}>
      {displayedText}
      <motion.span
        className="inline-block w-0.5 h-full ml-1"
        style={{
          background: `linear-gradient(135deg, 
            #ffffff 0%, 
            #e0e7ff 25%, 
            #c7d2fe 50%, 
            #a5b4fc 75%, 
            #8b5cf6 100%
          )`
        }}
        animate={{
          opacity: showCursor && (currentIndex < text.length || showCursor) ? [1, 0, 1] : 0
        }}
        transition={{
          duration: 0.53,
          repeat: showCursor && (currentIndex < text.length || showCursor) ? Infinity : 0,
          ease: "easeInOut"
        }}
      />
    </span>
  );
};

export default TypewriterText;