import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles, Check } from 'lucide-react';
import { VoiceCard, Voice } from './VoiceCard';
import { useVoicePlayer } from '../../hooks/useVoicePlayer';
import { getVoiceAsset } from '../../config/voiceAssets';

interface VoiceSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVoiceId?: string;
  onVoiceSelect: (voice: Voice) => void;
  voices: Voice[];
}

export const VoiceSelectionModal: React.FC<VoiceSelectionModalProps> = ({
  isOpen,
  onClose,
  currentVoiceId,
  onVoiceSelect,
  voices,
}) => {
  const [selectedVoiceId, setSelectedVoiceId] = useState<string | null>(currentVoiceId || null);
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);

  const voicePlayer = useVoicePlayer({
    onEnded: () => setPlayingVoiceId(null),
  });

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      voicePlayer.stop();
      setPlayingVoiceId(null);
    }
  }, [isOpen]);

  const handlePlayToggle = (voice: Voice) => {
    const voiceAsset = getVoiceAsset(voice.voice_id);
    if (!voiceAsset) return;

    if (playingVoiceId === voice.id && voicePlayer.isPlaying) {
      voicePlayer.pause();
      setPlayingVoiceId(null);
    } else {
      if (playingVoiceId && playingVoiceId !== voice.id) {
        voicePlayer.stop();
      }
      setPlayingVoiceId(voice.id);
      voicePlayer.play(voiceAsset.audioSampleUrl);
    }
  };

  const handleConfirm = () => {
    if (!selectedVoiceId) return;
    
    const selectedVoice = voices.find(v => v.id === selectedVoiceId);
    if (selectedVoice) {
      setIsConfirming(true);
      setTimeout(() => {
        onVoiceSelect(selectedVoice);
        onClose();
        setIsConfirming(false);
      }, 600);
    }
  };

  const selectedVoice = voices.find(v => v.id === selectedVoiceId);

  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 animate-fade-in">
      <div
        className="absolute inset-0 bg-black/80 backdrop-blur-md animate-backdrop-in"
        onClick={onClose}
      />

      <div className="relative w-full max-w-7xl max-h-[90vh] overflow-y-auto 
                      bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900
                      rounded-3xl shadow-2xl border border-slate-700/50
                      animate-modal-in">
        
        <div className="sticky top-0 z-10 bg-slate-900/95 backdrop-blur-xl border-b border-slate-700/50 p-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 bg-gradient-to-r from-purple-500 to-indigo-500 
                            rounded-xl flex items-center justify-center shadow-lg">
                <Sparkles className="w-7 h-7 text-white" />
              </div>
              <div>
                <h2 className="text-3xl font-bold text-white tracking-tight">
                  Voice Library
                </h2>
                <p className="text-sm text-slate-400 mt-1">
                  Select the perfect voice for your AI receptionist
                </p>
              </div>
            </div>
            
            <button
              onClick={onClose}
              className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 
                       border border-slate-600 flex items-center justify-center
                       transition-all duration-200 hover:rotate-90"
            >
              <X className="w-5 h-5 text-slate-400" />
            </button>
          </div>
        </div>

        <div className="p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {voices.map((voice, index) => (
              <div
                key={voice.id}
                className="animate-card-in"
                style={{ animationDelay: `${index * 100}ms` }}
              >
                <VoiceCard
                  voice={voice}
                  isSelected={selectedVoiceId === voice.id}
                  isPlaying={playingVoiceId === voice.id && voicePlayer.isPlaying}
                  onSelect={() => setSelectedVoiceId(voice.id)}
                  onPlayToggle={() => handlePlayToggle(voice)}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="sticky bottom-0 bg-slate-900/95 backdrop-blur-xl border-t border-slate-700/50 p-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1">
              {selectedVoice ? (
                <div className="flex items-center gap-4">
                  <div className={`w-12 h-12 rounded-xl ${
                    selectedVoice.gender === 'male' 
                      ? 'bg-gradient-to-br from-blue-500/20 to-blue-600/20 border border-blue-400/30' 
                      : 'bg-gradient-to-br from-pink-500/20 to-pink-600/20 border border-pink-400/30'
                  } flex items-center justify-center`}>
                    <Check className={`w-6 h-6 ${
                      selectedVoice.gender === 'male' ? 'text-blue-400' : 'text-pink-400'
                    }`} />
                  </div>
                  <div>
                    <div className="text-sm text-slate-400">Selected Voice</div>
                    <div className="text-lg font-bold text-white">{selectedVoice.name}</div>
                  </div>
                </div>
              ) : (
                <div className="text-slate-400">
                  Select a voice to continue
                </div>
              )}
            </div>

            <div className="flex gap-3">
              <button
                onClick={onClose}
                className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 
                         text-white font-medium transition-all duration-200
                         border border-slate-600"
              >
                Cancel
              </button>
              
              <button
                onClick={handleConfirm}
                disabled={!selectedVoiceId || isConfirming}
                className={`
                  px-8 py-3 rounded-xl font-medium transition-all duration-200
                  ${selectedVoiceId
                    ? 'bg-gradient-to-r from-blue-500 to-indigo-600 hover:from-blue-600 hover:to-indigo-700 text-white shadow-lg shadow-blue-500/30'
                    : 'bg-slate-700 text-slate-500 cursor-not-allowed'
                  }
                  ${isConfirming ? 'scale-95 opacity-50' : 'scale-100'}
                `}
              >
                {isConfirming ? 'Confirming...' : 'Confirm Selection'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes backdrop-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes modal-in {
          from {
            opacity: 0;
            transform: scale(0.95) translateY(20px);
          }
          to {
            opacity: 1;
            transform: scale(1) translateY(0);
          }
        }
        @keyframes card-in {
          from {
            opacity: 0;
            transform: translateY(20px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fade-in {
          animation: fade-in 0.3s ease-out;
        }
        .animate-backdrop-in {
          animation: backdrop-in 0.3s ease-out;
        }
        .animate-modal-in {
          animation: modal-in 0.4s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .animate-card-in {
          animation: card-in 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          opacity: 0;
        }
      `}</style>
    </div>,
    document.body
  );
};
