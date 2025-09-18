import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Pause, Star, User, Sparkles, Volume2, Check, CheckCircle2, Search, Filter, Users, Mic, Zap, ChevronRight, UserCircle } from 'lucide-react';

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

interface VoiceSelectionStepProps {
  voices: Voice[];
  selectedVoiceId: string;
  onSelect: (voiceId: string) => void;
  industryRecommended?: string;
}

// Audio wave visualization component
const AudioWaveform = ({ isPlaying, voice }: { isPlaying: boolean, voice: Voice }) => {
  const bars = 24;
  
  return (
    <div className="flex items-center justify-center gap-1 h-8 px-3">
      {Array.from({ length: bars }).map((_, i) => {
        const delay = i * 0.05;
        const heightVariation = voice.gender === 'female' 
          ? Math.sin(i * 0.4) * 0.3 + 0.7  // Higher frequency for female voices
          : Math.sin(i * 0.2) * 0.4 + 0.6;  // Lower frequency for male voices
        
        return (
          <motion.div
            key={i}
            className="w-1 rounded-full bg-gradient-to-t from-[#6B4EFF] to-[#9333EA] shadow-sm"
            style={{ 
              minHeight: '4px',
              backgroundColor: isPlaying ? undefined : '#6B4EFF40'
            }}
            animate={isPlaying ? {
              scaleY: [1, heightVariation * 2, 1],
              opacity: [0.6, 1, 0.6]
            } : {
              scaleY: 0.3,
              opacity: 0.4
            }}
            transition={{
              duration: 0.8 + Math.random() * 0.4,
              repeat: isPlaying ? Infinity : 0,
              delay: delay,
              ease: "easeInOut"
            }}
          />
        );
      })}
    </div>
  );
};

// Enhanced Avatar component
const VoiceAvatar = ({ voice, isSelected, isHovered }: { 
  voice: Voice, 
  isSelected: boolean, 
  isHovered: boolean 
}) => {
  const avatarColor = voice.gender === 'male' 
    ? 'from-blue-500 to-indigo-600' 
    : 'from-pink-500 to-rose-600';
  
  const ringColor = voice.gender === 'male'
    ? 'ring-blue-400/30'
    : 'ring-pink-400/30';

  return (
    <div className="relative">
      <motion.div
        className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${avatarColor} 
                   flex items-center justify-center shadow-lg relative overflow-hidden
                   ${isSelected ? `ring-4 ring-[#6B4EFF]/50 shadow-[0_0_32px_rgba(107,78,255,0.4)]` : ''}
                   ${isHovered ? `ring-2 ${ringColor}` : ''}`}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        animate={isSelected ? {
          scale: [1, 1.05, 1],
          boxShadow: [
            '0 0 0 rgba(107, 78, 255, 0)',
            '0 0 32px rgba(107, 78, 255, 0.4)',
            '0 0 0 rgba(107, 78, 255, 0)'
          ]
        } : {}}
        transition={{
          duration: 2,
          repeat: isSelected ? Infinity : 0,
          ease: "easeInOut"
        }}
      >
        {/* Subtle animated gradient overlay */}
        <motion.div
          className="absolute inset-0 bg-gradient-to-br from-white/20 via-white/10 to-transparent rounded-2xl"
          animate={{
            opacity: [0.3, 0.6, 0.3]
          }}
          transition={{
            duration: 3,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
        
        <UserCircle className="w-10 h-10 text-white relative z-10" />
        
        {/* Selection indicator */}
        {isSelected && (
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 20 }}
            className="absolute -top-1 -right-1 w-6 h-6 bg-gradient-to-r from-[#6B4EFF] to-[#9333EA] 
                     rounded-full flex items-center justify-center shadow-lg border-2 border-slate-800"
          >
            <Check className="w-3 h-3 text-white" />
          </motion.div>
        )}
      </motion.div>
      
      {/* Pulsing ring for selected state */}
      {isSelected && (
        <motion.div
          className="absolute inset-0 rounded-2xl border-2 border-[#6B4EFF]/50"
          animate={{
            scale: [1, 1.1, 1],
            opacity: [0.5, 1, 0.5]
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
      )}
    </div>
  );
};

export function VoiceSelectionStep({ 
  voices, 
  selectedVoiceId, 
  onSelect,
  industryRecommended 
}: VoiceSelectionStepProps) {
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [hoveredVoice, setHoveredVoice] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  
  // Audio context for visual feedback
  const audioContextRef = useRef<AudioContext | null>(null);
  const [audioSupported, setAudioSupported] = useState(false);

  useEffect(() => {
    // Check for audio support
    if (typeof window !== 'undefined' && window.AudioContext) {
      setAudioSupported(true);
    }
  }, []);

  const playVoicePreview = async (voice: Voice) => {
    if (previewingVoice === voice.id) {
      setPreviewingVoice(null);
      return;
    }
    
    setPreviewingVoice(voice.id);
    
    // Simulate voice preview with realistic duration
    const previewDuration = 2500 + Math.random() * 1500; // 2.5-4 seconds
    setTimeout(() => {
      setPreviewingVoice(null);
    }, previewDuration);
  };

  // Filter voices based on search and filters
  const filteredVoices = voices.filter(voice => {
    const matchesSearch = voice.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         voice.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         voice.personality_traits.traits.some(trait => 
                           trait.toLowerCase().includes(searchQuery.toLowerCase())
                         );
    const matchesGender = genderFilter === 'all' || voice.gender === genderFilter;
    return matchesSearch && matchesGender;
  });

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        duration: 0.6
      }
    }
  };

  const cardVariants = {
    hidden: { opacity: 0, y: 20, scale: 0.95 },
    visible: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  const headerVariants = {
    hidden: { opacity: 0, y: -20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] }
    }
  };

  const searchVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { 
      opacity: 1, 
      y: 0,
      transition: { duration: 0.5, delay: 0.2, ease: [0.22, 1, 0.36, 1] }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="space-y-8 max-w-6xl mx-auto"
    >
      {/* Enhanced Header */}
      <motion.div 
        variants={headerVariants}
        className="text-center space-y-6"
      >
        <div className="relative inline-block">
          <motion.div 
            className="w-20 h-20 bg-gradient-to-br from-[#6B4EFF] to-[#9333EA] 
                     rounded-3xl flex items-center justify-center mx-auto shadow-2xl
                     border-4 border-slate-700/50"
            animate={{
              boxShadow: [
                '0 0 0 rgba(107, 78, 255, 0)',
                '0 0 40px rgba(107, 78, 255, 0.4)',
                '0 0 0 rgba(107, 78, 255, 0)'
              ]
            }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          >
            <Volume2 className="w-10 h-10 text-white" />
          </motion.div>
          
          {/* Floating accent particles */}
          {Array.from({ length: 6 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 rounded-full bg-[#6B4EFF]/40"
              style={{
                left: `${50 + Math.cos((i * 60) * Math.PI / 180) * 60}%`,
                top: `${50 + Math.sin((i * 60) * Math.PI / 180) * 60}%`,
              }}
              animate={{
                scale: [0, 1, 0],
                opacity: [0, 1, 0],
                rotate: [0, 360]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                delay: i * 0.3,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>
        
        <div className="space-y-4">
          <motion.h2 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.6 }}
            className="text-4xl font-bold leading-tight"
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
            Choose Your AI Voice
          </motion.h2>
          <motion.p 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 0.6 }}
            className="text-lg text-blue-100/80 max-w-3xl mx-auto leading-relaxed font-light"
          >
            Select the perfect voice that represents your brand. Each voice has been professionally 
            optimized for clarity, natural conversation flow, and customer engagement.
          </motion.p>
        </div>
      </motion.div>

      {/* Enhanced Search & Filter Section */}
      <motion.div 
        variants={searchVariants}
        className="bg-slate-800/40 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6
                 shadow-[0_8px_32px_rgba(0,0,0,0.3)] hover:shadow-[0_12px_40px_rgba(107,78,255,0.2)]
                 transition-all duration-300"
      >
        <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <div className="absolute inset-0 bg-gradient-to-r from-[#6B4EFF]/20 to-[#9333EA]/20 
                          rounded-xl blur-sm opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
            <div className="relative bg-slate-700/50 backdrop-blur-sm rounded-xl border border-slate-600/50 
                          hover:border-[#6B4EFF]/50 focus-within:border-[#6B4EFF] focus-within:ring-4 
                          focus-within:ring-[#6B4EFF]/20 transition-all duration-300 group">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 
                               group-focus-within:text-[#6B4EFF] transition-colors duration-200" />
              <input
                type="text"
                placeholder="Search voices by name, traits, or style..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 bg-transparent text-white placeholder-slate-400 
                         focus:outline-none font-medium"
                aria-label="Search voices"
              />
            </div>
          </div>

          {/* Filter Controls */}
          <div className="flex items-center gap-4">
            <motion.button
              onClick={() => setShowFilters(!showFilters)}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all duration-200 
                       font-medium border ${showFilters 
                         ? 'bg-[#6B4EFF]/20 border-[#6B4EFF]/50 text-[#6B4EFF]' 
                         : 'bg-slate-700/50 border-slate-600/50 text-slate-300 hover:text-white hover:border-slate-500/50'
                       }`}
              aria-expanded={showFilters}
              aria-controls="voice-filters"
            >
              <Filter className="w-4 h-4" />
              Filters
            </motion.button>

            {/* Gender Filter Pills */}
            <div className="flex items-center gap-2">
              {[
                { key: 'all', label: 'All Voices', count: voices.length },
                { key: 'male', label: 'Male', count: voices.filter(v => v.gender === 'male').length },
                { key: 'female', label: 'Female', count: voices.filter(v => v.gender === 'female').length }
              ].map((filter) => (
                <motion.button
                  key={filter.key}
                  onClick={() => setGenderFilter(filter.key as any)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className={`px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 
                           border relative overflow-hidden ${
                    genderFilter === filter.key
                      ? 'bg-[#6B4EFF]/20 border-[#6B4EFF]/50 text-[#6B4EFF] shadow-lg'
                      : 'bg-slate-700/30 border-slate-600/50 text-slate-400 hover:text-white hover:border-slate-500/50'
                  }`}
                  aria-pressed={genderFilter === filter.key}
                >
                  <span>{filter.label}</span>
                  <span className="ml-2 text-xs opacity-75">({filter.count})</span>
                  
                  {/* Selection glow effect */}
                  {genderFilter === filter.key && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-[#6B4EFF]/30 to-[#9333EA]/30 rounded-xl"
                      animate={{
                        opacity: [0.3, 0.6, 0.3]
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                    />
                  )}
                </motion.button>
              ))}
            </div>
          </div>
        </div>

        {/* Results Summary */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-4 flex items-center justify-between text-sm"
        >
          <div className="flex items-center gap-2 text-slate-400">
            <Users className="w-4 h-4" />
            <span>
              {filteredVoices.length} {filteredVoices.length === 1 ? 'voice' : 'voices'} available
            </span>
          </div>
          
          {selectedVoiceId && (
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-center gap-2 text-[#6B4EFF] font-medium"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{voices.find(v => v.id === selectedVoiceId)?.name} selected</span>
            </motion.div>
          )}
        </motion.div>
      </motion.div>

      {/* Enhanced Voice Grid */}
      <motion.div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <AnimatePresence>
          {filteredVoices.map((voice, index) => {
            const isSelected = selectedVoiceId === voice.id;
            const isPreviewing = previewingVoice === voice.id;
            const isHovered = hoveredVoice === voice.id;
            
            return (
              <motion.div
                key={voice.id}
                variants={cardVariants}
                initial="hidden"
                animate="visible"
                exit={{ opacity: 0, scale: 0.9, y: -20 }}
                transition={{ delay: index * 0.1 }}
                layoutId={voice.id}
                onHoverStart={() => setHoveredVoice(voice.id)}
                onHoverEnd={() => setHoveredVoice(null)}
                onClick={() => onSelect(voice.id)}
                className={`relative group cursor-pointer rounded-3xl border-2 overflow-hidden
                         transition-all duration-500 ${
                  isSelected 
                    ? 'border-[#6B4EFF] bg-gradient-to-br from-[#6B4EFF]/10 via-slate-800/50 to-slate-800/30 shadow-2xl shadow-[#6B4EFF]/20' 
                    : 'border-slate-700/50 hover:border-slate-600/50 bg-slate-800/40 shadow-lg hover:shadow-xl'
                }`}
                style={{
                  backdropFilter: 'blur(16px)',
                  boxShadow: isSelected 
                    ? '0 0 0 1px rgba(107, 78, 255, 0.2), 0 25px 50px -12px rgba(107, 78, 255, 0.25)' 
                    : undefined
                }}
                whileHover={{ 
                  y: -8, 
                  scale: 1.02,
                  transition: { duration: 0.3, ease: [0.22, 1, 0.36, 1] }
                }}
                whileTap={{ scale: 0.98 }}
              >
                {/* Animated background gradient */}
                <motion.div
                  className="absolute inset-0 bg-gradient-to-br from-slate-700/20 via-[#6B4EFF]/5 to-slate-800/20 
                           opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-3xl"
                />
                
                {/* Selection glow effect */}
                {isSelected && (
                  <>
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-br from-[#6B4EFF]/20 via-[#9333EA]/10 to-transparent rounded-3xl"
                      animate={{
                        opacity: [0.3, 0.6, 0.3]
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        ease: "easeInOut"
                      }}
                    />
                    
                    {/* Animated border glow */}
                    <div className="absolute inset-0 rounded-3xl">
                      <motion.div
                        className="absolute inset-0 rounded-3xl border-2 border-[#6B4EFF]/60"
                        animate={{
                          scale: [1, 1.02, 1],
                          opacity: [0.6, 1, 0.6]
                        }}
                        transition={{
                          duration: 2,
                          repeat: Infinity,
                          ease: "easeInOut"
                        }}
                      />
                    </div>
                  </>
                )}

                <div className="relative z-10 p-8">
                  {/* Voice Header */}
                  <div className="flex items-start justify-between mb-6">
                    <div className="flex items-center gap-4">
                      <VoiceAvatar 
                        voice={voice} 
                        isSelected={isSelected} 
                        isHovered={isHovered} 
                      />
                      
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <motion.h3 
                            className="text-2xl font-bold text-white group-hover:text-blue-100 
                                     transition-colors duration-300"
                            animate={isSelected ? {
                              textShadow: [
                                '0 0 0 rgba(107, 78, 255, 0)',
                                '0 0 20px rgba(107, 78, 255, 0.6)',
                                '0 0 0 rgba(107, 78, 255, 0)'
                              ]
                            } : {}}
                            transition={{ duration: 2, repeat: isSelected ? Infinity : 0 }}
                          >
                            {voice.name}
                          </motion.h3>
                          
                          {/* Age & Gender Badge */}
                          <div className="flex items-center gap-2">
                            <span className="px-3 py-1 bg-slate-700/50 border border-slate-600/50 
                                          rounded-full text-xs font-medium text-slate-300">
                              {voice.gender === 'male' ? '👨' : '👩'} Age {voice.age}
                            </span>
                          </div>
                        </div>
                        
                        <motion.p 
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ delay: 0.5 + index * 0.1 }}
                          className="text-slate-300 leading-relaxed font-light max-w-sm"
                        >
                          {voice.description}
                        </motion.p>
                      </div>
                    </div>

                    {/* Voice Quality Indicator */}
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => (
                          <motion.div
                            key={i}
                            initial={{ opacity: 0, scale: 0 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 0.6 + i * 0.05 }}
                          >
                            <Star className="w-4 h-4 text-[#6B4EFF] fill-current" />
                          </motion.div>
                        ))}
                      </div>
                      <span className="text-xs text-slate-400 font-medium">Premium Quality</span>
                    </div>
                  </div>

                  {/* Personality Traits */}
                  <div className="mb-6">
                    <h4 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#6B4EFF]" />
                      Personality Traits
                    </h4>
                    <div className="flex flex-wrap gap-2">
                      {voice.personality_traits.traits.map((trait, traitIndex) => (
                        <motion.span
                          key={trait}
                          initial={{ opacity: 0, scale: 0.8, y: 10 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          transition={{ 
                            delay: 0.7 + traitIndex * 0.1,
                            duration: 0.4,
                            ease: [0.22, 1, 0.36, 1]
                          }}
                          whileHover={{ scale: 1.05, y: -2 }}
                          className={`inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium 
                                   border transition-all duration-200 ${
                            isSelected
                              ? 'bg-[#6B4EFF]/20 border-[#6B4EFF]/40 text-[#6B4EFF] shadow-lg'
                              : 'bg-slate-700/40 border-slate-600/40 text-slate-300 hover:text-white hover:border-slate-500/50'
                          }`}
                        >
                          <div className={`w-2 h-2 rounded-full mr-2 ${
                            isSelected ? 'bg-[#6B4EFF]' : 'bg-slate-500'
                          }`} />
                          {trait}
                        </motion.span>
                      ))}
                    </div>
                  </div>

                  {/* Audio Waveform Preview */}
                  <div className="mb-6">
                    <div className="bg-slate-700/30 backdrop-blur-sm rounded-xl border border-slate-600/30 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-medium text-slate-300 flex items-center gap-2">
                          <Mic className="w-4 h-4 text-[#6B4EFF]" />
                          Voice Preview
                        </span>
                        {isPreviewing && (
                          <motion.span 
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ duration: 1, repeat: Infinity }}
                            className="text-xs text-[#6B4EFF] font-medium flex items-center gap-1"
                          >
                            <div className="w-2 h-2 bg-[#6B4EFF] rounded-full animate-pulse" />
                            Playing
                          </motion.span>
                        )}
                      </div>
                      <AudioWaveform isPlaying={isPreviewing} voice={voice} />
                    </div>
                  </div>

                  {/* Enhanced Preview Button */}
                  <motion.button
                    onClick={(e) => {
                      e.stopPropagation();
                      playVoicePreview(voice);
                    }}
                    disabled={isPreviewing}
                    whileHover={{ scale: 1.02, y: -2 }}
                    whileTap={{ scale: 0.98 }}
                    className={`w-full flex items-center justify-center gap-3 px-6 py-4 rounded-xl 
                             font-semibold text-base transition-all duration-300 relative overflow-hidden
                             ${isPreviewing 
                               ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-lg' 
                               : isSelected
                                 ? 'bg-gradient-to-r from-[#6B4EFF] to-[#9333EA] text-white shadow-lg hover:shadow-xl'
                                 : 'bg-slate-700/50 text-slate-300 hover:text-white border border-slate-600/50 hover:border-[#6B4EFF]/50 hover:bg-slate-600/50'
                             }`}
                    aria-label={`Preview ${voice.name} voice`}
                  >
                    {/* Button shimmer effect */}
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent"
                      animate={{
                        x: ['-100%', '100%']
                      }}
                      transition={{
                        duration: 2,
                        repeat: Infinity,
                        repeatDelay: 3,
                        ease: "easeInOut"
                      }}
                    />
                    
                    <div className="relative z-10 flex items-center gap-3">
                      {isPreviewing ? (
                        <>
                          <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                            className="w-5 h-5"
                          >
                            <Volume2 className="w-5 h-5" />
                          </motion.div>
                          <span>Playing Sample...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-5 h-5" />
                          <span>Preview Voice</span>
                        </>
                      )}
                    </div>
                  </motion.button>
                </div>

                {/* Hover glow effect */}
                <motion.div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                           rounded-3xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                  animate={{
                    x: ['-100%', '100%']
                  }}
                  transition={{
                    duration: 3,
                    repeat: Infinity,
                    repeatDelay: 2,
                    ease: "easeInOut"
                  }}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </motion.div>

      {/* No Results State */}
      {filteredVoices.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center py-12"
        >
          <div className="w-16 h-16 bg-slate-700/50 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Search className="w-8 h-8 text-slate-400" />
          </div>
          <h3 className="text-xl font-semibold text-white mb-2">No voices found</h3>
          <p className="text-slate-400 mb-4">Try adjusting your search terms or filters</p>
          <button
            onClick={() => {
              setSearchQuery('');
              setGenderFilter('all');
            }}
            className="px-4 py-2 bg-[#6B4EFF]/20 text-[#6B4EFF] rounded-lg hover:bg-[#6B4EFF]/30 
                     transition-colors font-medium"
          >
            Clear Filters
          </button>
        </motion.div>
      )}

      {/* Selection Confirmation */}
      <AnimatePresence>
        {selectedVoiceId && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 200, damping: 25 }}
            className="bg-gradient-to-r from-emerald-500/20 via-[#6B4EFF]/20 to-blue-500/20 
                     backdrop-blur-xl rounded-2xl border border-emerald-400/50 p-6 relative overflow-hidden"
          >
            {/* Animated background */}
            <motion.div
              className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-[#6B4EFF]/10 rounded-2xl"
              animate={{
                backgroundPosition: ['0% 50%', '100% 50%', '0% 50%']
              }}
              style={{ backgroundSize: '200% 200%' }}
              transition={{
                duration: 4,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            />
            
            <div className="relative z-10 flex items-center gap-4">
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 300, damping: 20 }}
                className="w-12 h-12 bg-gradient-to-r from-emerald-500 to-[#6B4EFF] rounded-xl 
                         flex items-center justify-center shadow-lg"
              >
                <CheckCircle2 className="w-6 h-6 text-white" />
              </motion.div>
              
              <div className="flex-1">
                <h4 className="text-lg font-bold text-white flex items-center gap-2">
                  Voice Selected
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                  >
                    <Zap className="w-5 h-5 text-[#6B4EFF]" />
                  </motion.div>
                </h4>
                <p className="text-slate-300 font-medium">
                  <span className="text-[#6B4EFF]">{voices.find(v => v.id === selectedVoiceId)?.name}</span> will be your AI receptionist's voice
                </p>
              </div>

              <motion.div
                whileHover={{ scale: 1.1, rotate: 15 }}
                className="w-10 h-10 bg-gradient-to-r from-[#6B4EFF]/20 to-[#9333EA]/20 
                         rounded-lg flex items-center justify-center border border-[#6B4EFF]/40"
              >
                <ChevronRight className="w-5 h-5 text-[#6B4EFF]" />
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}