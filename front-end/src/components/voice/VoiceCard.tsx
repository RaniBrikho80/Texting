import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Check } from 'lucide-react';
import { VoiceWaveform } from './VoiceWaveform';
import { getVoiceAsset } from '../../config/voiceAssets';

export interface Voice {
  id: string;
  voice_id: string;
  name: string;
  gender: 'male' | 'female';
  age: string;
  description: string;
  personality_traits?: {
    traits: string[];
  };
}

interface VoiceCardProps {
  voice: Voice;
  isSelected: boolean;
  isPlaying: boolean;
  onSelect: () => void;
  onPlayToggle: () => void;
}

const VOICE_GRADIENTS = {
  kyle: 'from-blue-500 to-blue-700',
  sophia: 'from-purple-500 to-purple-700',
  ashley: 'from-pink-500 to-pink-700',
  deborah: 'from-violet-500 to-violet-700',
  brittney: 'from-rose-500 to-rose-700',
  josh: 'from-cyan-500 to-cyan-700',
  lauren: 'from-amber-500 to-amber-700',
  michael: 'from-emerald-500 to-emerald-700',
};

const VOICE_COLORS = {
  kyle: { bg: 'bg-blue-500/20', border: 'border-blue-500/50', text: 'text-blue-400', waveform: 'bg-blue-400' },
  sophia: { bg: 'bg-purple-500/20', border: 'border-purple-500/50', text: 'text-purple-400', waveform: 'bg-purple-400' },
  ashley: { bg: 'bg-pink-500/20', border: 'border-pink-500/50', text: 'text-pink-400', waveform: 'bg-pink-400' },
  deborah: { bg: 'bg-violet-500/20', border: 'border-violet-500/50', text: 'text-violet-400', waveform: 'bg-violet-400' },
  brittney: { bg: 'bg-rose-500/20', border: 'border-rose-500/50', text: 'text-rose-400', waveform: 'bg-rose-400' },
  josh: { bg: 'bg-cyan-500/20', border: 'border-cyan-500/50', text: 'text-cyan-400', waveform: 'bg-cyan-400' },
  lauren: { bg: 'bg-amber-500/20', border: 'border-amber-500/50', text: 'text-amber-400', waveform: 'bg-amber-400' },
  michael: { bg: 'bg-emerald-500/20', border: 'border-emerald-500/50', text: 'text-emerald-400', waveform: 'bg-emerald-400' },
};

export const VoiceCard: React.FC<VoiceCardProps> = ({
  voice,
  isSelected,
  isPlaying,
  onSelect,
  onPlayToggle,
}) => {
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const voiceAsset = getVoiceAsset(voice.name);
  const voiceNameKey = voice.name.toLowerCase() as keyof typeof VOICE_GRADIENTS;
  const gradient = VOICE_GRADIENTS[voiceNameKey] || 'from-slate-500 to-slate-700';
  const colors = VOICE_COLORS[voiceNameKey] || VOICE_COLORS.kyle;

  useEffect(() => {
    // Autoplay videos as soon as they're loaded (no hover required)
    if (videoRef.current && videoLoaded) {
      videoRef.current.play().catch(() => {
        console.log('Video autoplay prevented');
      });
    }
  }, [videoLoaded]);

  return (
    <div
      className={`
        group relative overflow-hidden rounded-2xl sm:rounded-3xl h-[200px] sm:h-[380px]
        transition-all duration-500 cursor-pointer
        ${isSelected 
          ? `border-3 ${colors.border} shadow-2xl shadow-${voice.voice_id}-500/30 sm:-translate-y-2` 
          : 'border-2 border-slate-700/50 hover:border-slate-600/50'
        }
        sm:hover:-translate-y-2 hover:shadow-2xl hover:shadow-slate-900/50
      `}
      onClick={onSelect}
    >
      {voiceAsset && !videoError ? (
        <video
          ref={videoRef}
          src={voiceAsset.videoUrl}
          className="absolute inset-0 w-full h-full object-cover"
          loop
          muted
          playsInline
          autoPlay
          preload="auto"
          onLoadedData={() => setVideoLoaded(true)}
          onError={(e) => {
            console.error('[VoiceCard] Video failed to load:', voiceAsset.videoUrl, e);
            setVideoError(true);
          }}
          poster={voiceAsset.thumbnailUrl}
        />
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${gradient}`}>
          <div className="absolute inset-0 opacity-20">
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.1),transparent_50%)]" />
          </div>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

      {isSelected && (
        <div className={`absolute top-2 right-2 sm:top-4 sm:right-4 w-7 h-7 sm:w-10 sm:h-10 rounded-full 
                        ${voice.gender === 'male' ? 'bg-blue-500/90' : 'bg-pink-500/90'}
                        border-2 ${colors.border} flex items-center justify-center
                        animate-scale-in z-10 shadow-lg`}>
          <Check className="w-4 h-4 sm:w-6 sm:h-6 text-white" />
        </div>
      )}

      <div className="relative h-full p-2 sm:p-4 flex flex-col justify-between">
        {/* Gender/Age badge - top left corner */}
        <div className="flex justify-start">
          <div className={`px-1.5 sm:px-2.5 py-0.5 sm:py-1 rounded-full 
                          ${voice.gender === 'male' ? 'bg-blue-500/90' : 'bg-pink-500/90'}
                          border ${colors.border} backdrop-blur-sm shadow-lg`}>
            <span className="text-[8px] sm:text-[10px] font-semibold text-white uppercase tracking-wider">
              {voice.gender} • {voice.age}
            </span>
          </div>
        </div>

        {/* Name and description - positioned at bottom */}
        <div className="mt-auto">
          {isPlaying && (
            <div className="mb-2 sm:mb-4 animate-fade-in">
              <VoiceWaveform isPlaying={isPlaying} color={colors.waveform} />
            </div>
          )}

          <div className="space-y-0.5 sm:space-y-2">
            <h3 className="text-base sm:text-2xl font-bold text-white tracking-tight">
              {voice.name}
            </h3>
            
            <p className="text-[10px] sm:text-xs text-slate-200 leading-relaxed line-clamp-2 hidden sm:block">
              {voice.description}
            </p>
          </div>
        </div>
      </div>

      {/* Play button - positioned in bottom-right */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onPlayToggle();
        }}
        className={`
          absolute bottom-2 right-2 sm:bottom-4 sm:right-4 w-8 h-8 sm:w-12 sm:h-12 rounded-full 
          flex items-center justify-center
          transition-all duration-300 z-10
          ${isPlaying 
            ? `${colors.bg} border-2 ${colors.border} scale-110` 
            : 'bg-white/10 backdrop-blur-md border-2 border-white/20 hover:bg-white/20 hover:scale-110'
          }
        `}
      >
        {isPlaying ? (
          <Pause className="w-4 h-4 sm:w-6 sm:h-6 text-white" />
        ) : (
          <Play className="w-4 h-4 sm:w-6 sm:h-6 text-white ml-0.5" />
        )}
      </button>

      <style>{`
        @keyframes scale-in {
          from {
            transform: scale(0);
            opacity: 0;
          }
          to {
            transform: scale(1);
            opacity: 1;
          }
        }
        @keyframes fade-in {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        .animate-scale-in {
          animation: scale-in 0.3s ease-out;
        }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out;
        }
      `}</style>
    </div>
  );
};
