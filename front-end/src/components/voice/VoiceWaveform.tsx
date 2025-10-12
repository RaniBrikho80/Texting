import React from 'react';

interface VoiceWaveformProps {
  isPlaying: boolean;
  className?: string;
  color?: string;
}

export const VoiceWaveform: React.FC<VoiceWaveformProps> = ({ 
  isPlaying, 
  className = '',
  color = 'bg-blue-400'
}) => {
  const bars = [3, 8, 5, 9, 4, 7, 6, 8, 3, 5];

  return (
    <div className={`flex items-center justify-center gap-1 ${className}`}>
      {bars.map((height, index) => (
        <div
          key={index}
          className={`w-1 rounded-full transition-all duration-300 ${color}`}
          style={{
            height: isPlaying ? `${height * 4}px` : '12px',
            animation: isPlaying 
              ? `waveform ${0.5 + (index * 0.1)}s ease-in-out infinite alternate`
              : 'none',
          }}
        />
      ))}
      <style>{`
        @keyframes waveform {
          0% { transform: scaleY(0.5); }
          100% { transform: scaleY(1.2); }
        }
      `}</style>
    </div>
  );
};
