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
};

const VOICE_COLORS = {
  kyle: { bg: 'bg-blue-500/20', border: 'border-blue-500/50', text: 'text-blue-400', waveform: 'bg-blue-400' },
  sophia: { bg: 'bg-purple-500/20', border: 'border-purple-500/50', text: 'text-purple-400', waveform: 'bg-purple-400' },
  ashley: { bg: 'bg-pink-500/20', border: 'border-pink-500/50', text: 'text-pink-400', waveform: 'bg-pink-400' },
  deborah: { bg: 'bg-violet-500/20', border: 'border-violet-500/50', text: 'text-violet-400', waveform: 'bg-violet-400' },
};

export const VoiceCard: React.FC<VoiceCardProps> = ({
  voice,
  isSelected,
  isPlaying,
  onSelect,
  onPlayToggle,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  const voiceAsset = getVoiceAsset(voice.voice_id);
  // Use voice name (not voice_id UUID) to look up colors and gradients
  const voiceNameKey = voice.name.toLowerCase() as keyof typeof VOICE_GRADIENTS;
  const gradient = VOICE_GRADIENTS[voiceNameKey] || 'from-slate-500 to-slate-700';
  const colors = VOICE_COLORS[voiceNameKey] || VOICE_COLORS.kyle;

  useEffect(() => {
    if (videoRef.current && isHovered && videoLoaded) {
      videoRef.current.play().catch(() => {
        console.log('Video autoplay prevented');
      });
    } else if (videoRef.current && !isHovered) {
      videoRef.current.pause();
    }
  }, [isHovered, videoLoaded]);

  const traits = voice.personality_traits?.traits || [];
  const displayTraits = traits.slice(0, 3);

  return (
    <div
      className={`
        group relative overflow-hidden rounded-3xl h-[500px]
        transition-all duration-500 cursor-pointer
        ${isSelected 
          ? `border-3 ${colors.border} shadow-2xl shadow-${voice.voice_id}-500/30 -translate-y-2` 
          : 'border-2 border-slate-700/50 hover:border-slate-600/50'
        }
        hover:-translate-y-2 hover:shadow-2xl hover:shadow-slate-900/50
      `}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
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
          onLoadedData={() => setVideoLoaded(true)}
          onError={() => setVideoError(true)}
          poster={voiceAsset.thumbnailUrl}
        />
      ) : (
        <div className={`absolute inset-0 bg-gradient-to-br ${gradient}`}>
          <div className="absolute inset-0 opacity-20">
            <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.1),transparent_50%)]" />
          </div>
        </div>
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent" />

      {isSelected && (
        <div className={`absolute top-4 right-4 w-10 h-10 rounded-full ${colors.bg} 
                        border-2 ${colors.border} flex items-center justify-center
                        animate-scale-in z-10`}>
          <Check className={`w-6 h-6 ${colors.text}`} />
        </div>
      )}

      <div className="relative h-full p-6 flex flex-col justify-between">
        <div className="flex justify-between items-start">
          <div className={`px-3 py-1.5 rounded-full ${colors.bg} border ${colors.border} backdrop-blur-sm`}>
            <span className={`text-xs font-medium ${colors.text} uppercase tracking-wider`}>
              {voice.gender} • {voice.age}
            </span>
          </div>
        </div>

        <div>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlayToggle();
            }}
            className={`
              w-16 h-16 rounded-full flex items-center justify-center mb-6
              transition-all duration-300 mx-auto
              ${isPlaying 
                ? `${colors.bg} border-2 ${colors.border} scale-110` 
                : 'bg-white/10 backdrop-blur-md border-2 border-white/20 hover:bg-white/20'
              }
              ${isHovered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}
            `}
          >
            {isPlaying ? (
              <Pause className="w-8 h-8 text-white" />
            ) : (
              <Play className="w-8 h-8 text-white ml-1" />
            )}
          </button>

          {isPlaying && (
            <div className="mb-6 animate-fade-in">
              <VoiceWaveform isPlaying={isPlaying} color={colors.waveform} />
            </div>
          )}

          <div className="space-y-3">
            <h3 className="text-3xl font-bold text-white tracking-tight">
              {voice.name}
            </h3>
            
            <p className="text-sm text-slate-300 leading-relaxed line-clamp-2">
              {voice.description}
            </p>

            {displayTraits.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {displayTraits.map((trait) => (
                  <span
                    key={trait}
                    className={`
                      px-2 py-1 rounded-full text-xs font-medium
                      ${colors.bg} ${colors.text} border ${colors.border}
                      backdrop-blur-sm uppercase tracking-wide
                    `}
                  >
                    {trait}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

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
