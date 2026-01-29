import { motion } from 'framer-motion';
import { User } from 'lucide-react';

interface CreateReceptionistData {
  name: string;
  voiceId: string;
  prompt: string;
  greetingVariations: string[];
  transferSettings: {
    transferTimeout: number;
    voicemailEnabled: boolean;
  };
  businessHours: {
    [key: string]: {
      open?: string;
      close?: string;
      closed: boolean;
    };
  };
  useIndustryDefaults: boolean;
}

interface IndustryDefaults {
  defaultPrompt: string;
  defaultVoiceId: string;
  greetingVariations: string[];
}

interface PersonalityStepProps {
  formData: CreateReceptionistData;
  industryDefaults: IndustryDefaults | null;
  organization: any;
  onChange: (updates: Partial<CreateReceptionistData>) => void;
  onEnterPress?: () => void;
}

export function PersonalityStep({ 
  formData, 
  onChange,
  onEnterPress
}: PersonalityStepProps) {

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="flex flex-col items-center justify-center min-h-[40vh] sm:min-h-[50vh] space-y-4 sm:space-y-8 px-4 sm:px-0"
    >
      {/* Header - Compact on mobile */}
      <motion.div variants={itemVariants} className="text-center space-y-2 sm:space-y-4">
        <div className="w-10 h-10 sm:w-16 sm:h-16 bg-gradient-to-br from-blue-500 to-indigo-600 
                     rounded-lg sm:rounded-2xl flex items-center justify-center mx-auto shadow-lg">
          <User className="w-5 h-5 sm:w-8 sm:h-8 text-white" />
        </div>
        <div>
          <h2 className="text-lg sm:text-2xl font-bold text-white mb-1">
            Name Your Receptionist
          </h2>
          <p className="text-xs sm:text-base text-blue-100/80 max-w-2xl mx-auto leading-relaxed font-light">
            Give your AI receptionist a friendly name that your team will recognize.
          </p>
        </div>
      </motion.div>

      {/* Receptionist Name - Full width on mobile */}
      <motion.div variants={itemVariants} className="w-full max-w-md mx-auto space-y-2 sm:space-y-3">
        <label className="block text-xs sm:text-sm font-semibold text-slate-300">
          <User className="w-3 h-3 sm:w-4 sm:h-4 inline mr-1 sm:mr-2" />
          Receptionist Name
        </label>
        <input
          type="text"
          value={formData.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && formData.name.trim() && onEnterPress) {
              e.preventDefault();
              onEnterPress();
            }
          }}
          placeholder="e.g., Sarah, Alex, Main Receptionist"
          className="w-full px-4 py-3 sm:px-6 sm:py-4 border-2 border-slate-600/50 rounded-lg sm:rounded-xl 
                   focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500
                   transition-all duration-200 text-sm sm:text-lg font-medium text-center
                   bg-slate-700/50 text-white placeholder-slate-400 backdrop-blur-sm"
        />
        <p className="text-[10px] sm:text-sm text-slate-400 text-center">
          Choose a friendly name that your team will recognize
        </p>
      </motion.div>
    </motion.div>
  );
}