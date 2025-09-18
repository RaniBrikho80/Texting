import React, { useState, useEffect } from 'react';
import { Lock, Sparkles } from 'lucide-react';

export function DemoModeOverlay() {
  const [isVisible, setIsVisible] = useState(false);
  const [showSparkle, setShowSparkle] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), 100);
    const sparkleTimer = setTimeout(() => setShowSparkle(true), 800);
    return () => {
      clearTimeout(timer);
      clearTimeout(sparkleTimer);
    };
  }, []);

  return (
    <div className={`absolute inset-0 transition-all duration-1000 ease-out-expo pointer-events-none
                    ${isVisible ? 'opacity-100' : 'opacity-0'}`}>
      {/* Animated background with multiple gradients */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.4),transparent_70%)]" />
      <div className="absolute inset-0 bg-gradient-to-b from-blue-50/10 via-transparent to-indigo-50/10" />
      
      {/* Floating particles */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 20 }).map((_, i) => (
          <div
            key={i}
            className="absolute w-2 h-2 rounded-full bg-blue-200/10
                     animate-[float_8s_ease-in-out_infinite]"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 5}s`,
              transform: `scale(${Math.random() * 2 + 0.5})`
            }}
          />
        ))}
      </div>

      {/* Main content */}
      <div className={`absolute inset-0 flex items-center justify-center
                      transition-all duration-1000 ease-out-expo px-6
                      ${isVisible ? 'scale-100 opacity-100' : 'scale-90 opacity-0'}`}>
        <div className="relative flex flex-col items-center text-center max-w-2xl mx-auto">
          {/* Animated ring */}
          <div className="absolute -inset-4 bg-gradient-to-r from-blue-500 to-indigo-500 rounded-full 
                        opacity-20 blur-xl animate-[pulse_4s_ease-in-out_infinite]" />
          
          {/* Icon container with perfect centering */}
          <div className="relative mb-8 w-full flex items-center justify-center translate-x-12 translate-y-4">
            <div className="w-24 h-24 bg-gradient-to-br from-blue-100 to-indigo-100 
                         rounded-2xl flex items-center justify-center relative
                         shadow-[0_8px_32px_rgba(59,130,246,0.2)]
                         animate-[floatUp_6s_ease-in-out_infinite]">
              <Lock className="w-12 h-12 text-blue-500 opacity-90" />
              
              {/* Animated sparkles with adjusted positioning */}
              {showSparkle && (
                <>
                  <Sparkles className="absolute -top-2 right-0 translate-x-1/2 w-6 h-6 text-yellow-400 
                                   animate-[sparkle_2s_ease-in-out_infinite]" />
                  <Sparkles className="absolute -bottom-1 left-0 -translate-x-1/2 w-5 h-5 text-yellow-400 
                                   animate-[sparkle_2s_ease-in-out_infinite_0.5s]" />
                </>
              )}
            </div>
          </div>
          
          {/* Text content with enhanced typography */}
          <div className="relative">
            <h2 className="text-5xl font-bold mb-6 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-600 
                         bg-clip-text text-transparent animate-[shimmer_6s_linear_infinite]
                         [background-size:200%_100%]">
              Reports are disabled in Demo Mode
            </h2>
            
            <p className="text-lg text-gray-600 mb-8 max-w-xl mx-auto leading-relaxed">
              This feature is available in the full version. Experience comprehensive analytics,
              insights, and detailed reporting capabilities.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}