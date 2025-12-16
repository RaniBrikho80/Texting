import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Volume2, Check, ChevronDown, User, Sparkles } from 'lucide-react';
import { fetchWithAuth } from '../lib/fetchWithAuth';

interface Voice {
  id: string;
  voice_id: string;
  name: string;
  gender: 'male' | 'female';
  age: number;
  description: string;
  language: string;
  personality_traits: {
    traits: string[];
  };
  is_active: boolean;
}

interface VoiceSelectProps {
  value?: {
    voice_id?: string;
    voice_name?: string;
  } | null;
  onChange: (voiceConfig: { voice_id: string; voice_name: string }) => void;
  className?: string;
  disabled?: boolean;
}

export function VoiceSelect({ value, onChange, className = '', disabled = false }: VoiceSelectProps) {
  const [voices, setVoices] = useState<Voice[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedVoiceId = value?.voice_id;
  const selectedVoiceName = value?.voice_name;
  const selectedVoice = voices.find(v => 
    (selectedVoiceId && (v.voice_id === selectedVoiceId || v.id === selectedVoiceId)) ||
    (selectedVoiceName && v.name === selectedVoiceName)
  );

  useEffect(() => {
    loadVoices();
  }, []);

  const loadVoices = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await fetchWithAuth(`${import.meta.env.VITE_API_BASE_URL}/api/v1/telephony/receptionists/voices`);
      
      if (response.ok) {
        const data = await response.json();
        // Backend returns voices array directly, not wrapped in an object
        setVoices(Array.isArray(data) ? data : (data.voices || []));
      } else {
        throw new Error('Failed to load voices');
      }
    } catch (err) {
      console.error('Error loading voices:', err);
      setError('Failed to load voices');
      // Set default voices as fallback
      setVoices([
        {
          id: '237e3a96-3330-4857-a702-2ffb4cea3c52',
          voice_id: 'Conversationalist-English',
          name: 'Kyle',
          gender: 'male',
          age: 35,
          description: 'Professional male voice with clear articulation',
          language: 'en-US',
          personality_traits: { traits: ['professional', 'confident', 'clear'] },
          is_active: true
        },
        {
          id: '2a643d79-bb04-4a9a-9a60-f013d1a83fc7',
          voice_id: 'e5562b04-3d9b-401d-95de-27817ef40083',
          name: 'Sophia',
          gender: 'female',
          age: 23,
          description: 'Friendly female voice with warm tone',
          language: 'en-US',
          personality_traits: { traits: ['friendly', 'warm', 'approachable'] },
          is_active: true
        }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = (voice: Voice) => {
    onChange({
      voice_id: voice.id,  // Use database primary key (id), not Ultravox voice_id
      voice_name: voice.name
    });
    setIsOpen(false);
  };

  if (loading) {
    return (
      <div className={`bg-slate-800/50 rounded-xl border border-slate-700/50 p-4 ${className}`}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-slate-700/50 rounded-lg animate-pulse" />
          <div className="flex-1 space-y-2">
            <div className="h-4 bg-slate-700/50 rounded animate-pulse w-24" />
            <div className="h-3 bg-slate-700/50 rounded animate-pulse w-48" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      {/* Selected Voice Display */}
      <button
        type="button"
        onClick={() => !disabled && setIsOpen(!isOpen)}
        disabled={disabled}
        className={`w-full bg-slate-800/50 hover:bg-slate-800/70 rounded-xl border border-slate-700/50 
                   p-4 transition-all duration-200 text-left group
                   ${disabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-[#6B4EFF]/50'}
                   ${isOpen ? 'border-[#6B4EFF] ring-2 ring-[#6B4EFF]/20' : ''}`}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {/* Voice Avatar */}
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0
                           bg-gradient-to-br ${selectedVoice?.gender === 'male' 
                             ? 'from-blue-500 to-indigo-600' 
                             : 'from-pink-500 to-rose-600'}`}>
              <User className="w-5 h-5 text-white" />
            </div>

            {/* Voice Info */}
            <div className="flex-1 min-w-0">
              {selectedVoice ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-white truncate">{selectedVoice.name}</span>
                    <span className="text-xs text-slate-400">
                      {selectedVoice.gender === 'male' ? '👨' : '👩'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 truncate">{selectedVoice.description}</p>
                </>
              ) : (
                <>
                  <div className="font-medium text-slate-400">Select a voice</div>
                  <p className="text-xs text-slate-500">Choose your AI assistant's voice</p>
                </>
              )}
            </div>
          </div>

          {/* Dropdown Icon */}
          <motion.div
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronDown className="w-5 h-5 text-slate-400" />
          </motion.div>
        </div>
      </button>

      {/* Dropdown Menu */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
            className="absolute z-50 w-full mt-2 bg-slate-800 border border-slate-700 rounded-xl 
                     shadow-2xl overflow-hidden"
          >
            <div className="max-h-96 overflow-y-auto">
              {voices.map((voice) => {
                const isSelected = selectedVoice?.id === voice.id;
                
                return (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() => handleSelect(voice)}
                    className={`w-full p-4 flex items-start gap-3 transition-colors duration-150
                               hover:bg-slate-700/50 text-left group
                               ${isSelected ? 'bg-[#6B4EFF]/10' : ''}`}
                  >
                    {/* Voice Avatar */}
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0
                                   bg-gradient-to-br ${voice.gender === 'male' 
                                     ? 'from-blue-500 to-indigo-600' 
                                     : 'from-pink-500 to-rose-600'}
                                   ${isSelected ? 'ring-2 ring-[#6B4EFF]' : ''}`}>
                      <User className="w-5 h-5 text-white" />
                    </div>

                    {/* Voice Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`font-medium truncate ${isSelected ? 'text-[#6B4EFF]' : 'text-white'}`}>
                          {voice.name}
                        </span>
                        <span className="text-xs text-slate-400">
                          {voice.gender === 'male' ? '👨' : '👩'} Age {voice.age}
                        </span>
                        {isSelected && <Check className="w-4 h-4 text-[#6B4EFF] ml-auto flex-shrink-0" />}
                      </div>
                      
                      <p className="text-xs text-slate-400 mb-2 line-clamp-2">{voice.description}</p>
                      
                      {/* Personality Traits */}
                      {voice.personality_traits?.traits && voice.personality_traits.traits.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {voice.personality_traits.traits.slice(0, 3).map((trait, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 bg-slate-700/50 rounded text-xs text-slate-300"
                            >
                              {trait}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {error && (
              <div className="p-3 bg-red-900/20 border-t border-red-800/30 text-xs text-red-400">
                {error}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Click Outside Handler */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}
    </div>
  );
}
