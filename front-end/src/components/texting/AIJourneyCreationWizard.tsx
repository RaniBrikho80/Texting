import { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronRight, ChevronLeft, Plus, Trash2, Sparkles } from 'lucide-react';
import TypewriterText from '../TypewriterText';

interface AIJourneyCreationWizardProps {
  onClose: () => void;
  onSuccess: (journey: JourneyFormData) => void;
}

export interface JourneyStep {
  id: string;
  intent: string;
  description: string;
  waitCondition: 'time' | 'reply' | 'no_reply';
  waitDuration: number;
  waitDurationUnit: 'minutes' | 'hours' | 'days';
}

export interface JourneyFormData {
  name: string;
  goal: string;
  brandVoice: 'professional' | 'friendly' | 'casual' | 'formal' | 'empathetic';
  industry: string;
  targetAudience: string;
  steps: JourneyStep[];
}

const BRAND_VOICES = [
  { id: 'professional', label: 'Professional', description: 'Clear, competent, trustworthy', color: 'from-blue-500 to-blue-600' },
  { id: 'friendly', label: 'Friendly', description: 'Warm, approachable, personable', color: 'from-green-500 to-emerald-600' },
  { id: 'casual', label: 'Casual', description: 'Relaxed, conversational, easy-going', color: 'from-purple-500 to-violet-600' },
  { id: 'formal', label: 'Formal', description: 'Respectful, polished, authoritative', color: 'from-slate-500 to-slate-600' },
  { id: 'empathetic', label: 'Empathetic', description: 'Understanding, supportive, caring', color: 'from-pink-500 to-rose-600' },
];

const INTENT_TEMPLATES = [
  { intent: 'initial_outreach', label: 'Initial Outreach', description: 'First contact with the lead' },
  { intent: 'follow_up', label: 'Follow Up', description: 'Check in after no response' },
  { intent: 'value_proposition', label: 'Value Proposition', description: 'Share benefits and value' },
  { intent: 'schedule_call', label: 'Schedule Call', description: 'Book a call or meeting' },
  { intent: 'answer_questions', label: 'Answer Questions', description: 'Address common concerns' },
  { intent: 'urgency', label: 'Create Urgency', description: 'Time-sensitive offer or deadline' },
  { intent: 'social_proof', label: 'Social Proof', description: 'Share testimonials or success stories' },
  { intent: 'final_attempt', label: 'Final Attempt', description: 'Last chance before closing' },
];

const AI_MESSAGES: Record<number, string> = {
  1: "Hey there! I'm excited to help you create an AI-powered SMS journey. Let's start with the basics — tell me about your campaign and what you're hoping to achieve.",
  2: "Great! Now let's give your messages a personality. Choose a voice that matches your brand, and tell me what industry you're in so I can craft the perfect tone.",
  3: "Now for the fun part! Let's design your message sequence. You can add multiple steps, set wait conditions, and I'll generate personalized messages for each one.",
  4: "Perfect! Here's a preview of your journey. I've created some sample messages based on your configuration. Ready to launch?",
};

const PulsingAIAvatar = ({ isActive = false, size = 'md' }: { isActive?: boolean; size?: 'sm' | 'md' }) => {
  const dimensions = size === 'md' ? 'w-10 h-10' : 'w-8 h-8';
  const innerSize = size === 'md' ? 'w-4 h-4' : 'w-3 h-3';
  
  return (
    <div className="relative flex items-center justify-center flex-shrink-0">
      <motion.div
        className={`absolute ${dimensions} rounded-full`}
        style={{
          background: isActive 
            ? 'radial-gradient(circle, rgba(251, 146, 60, 0.4) 0%, transparent 70%)'
            : 'radial-gradient(circle, rgba(251, 146, 60, 0.2) 0%, transparent 70%)'
        }}
        animate={isActive ? {
          scale: [1, 2.2, 1],
          opacity: [0.7, 0, 0.7]
        } : {
          scale: [1, 1.3, 1],
          opacity: [0.4, 0.2, 0.4]
        }}
        transition={{ 
          duration: isActive ? 1.2 : 3, 
          repeat: Infinity, 
          ease: isActive ? 'easeOut' : 'easeInOut' 
        }}
      />
      
      {isActive && (
        <motion.div
          className={`absolute ${dimensions} rounded-full`}
          style={{
            background: 'radial-gradient(circle, rgba(249, 115, 22, 0.25) 0%, transparent 60%)'
          }}
          animate={{
            scale: [1.2, 2.8, 1.2],
            opacity: [0.5, 0, 0.5]
          }}
          transition={{ duration: 1.5, repeat: Infinity, ease: 'easeOut', delay: 0.3 }}
        />
      )}
      
      <motion.div
        className={`${dimensions} rounded-full bg-gradient-to-br from-orange-400 to-orange-600 flex items-center justify-center shadow-lg relative z-10`}
        style={{
          boxShadow: isActive 
            ? '0 0 25px rgba(249, 115, 22, 0.5), 0 0 50px rgba(249, 115, 22, 0.25)'
            : '0 0 12px rgba(249, 115, 22, 0.2), 0 4px 12px rgba(0, 0, 0, 0.3)'
        }}
        animate={isActive ? {
          scale: [1, 1.1, 1],
        } : {
          scale: [1, 1.02, 1],
        }}
        transition={{ 
          duration: isActive ? 1 : 3, 
          repeat: Infinity, 
          ease: 'easeInOut' 
        }}
      >
        <motion.div
          className={`${innerSize} rounded-full bg-orange-200`}
          animate={isActive ? {
            scale: [1, 0.7, 1],
            opacity: [1, 0.6, 1]
          } : {
            scale: [1, 0.9, 1],
            opacity: [1, 0.85, 1]
          }}
          transition={{ 
            duration: isActive ? 1 : 3, 
            repeat: Infinity, 
            ease: 'easeInOut' 
          }}
        />
      </motion.div>
    </div>
  );
};

const AIAssistantBubble = ({ 
  message, 
  isTyping, 
  onTypingComplete 
}: { 
  message: string; 
  isTyping: boolean;
  onTypingComplete?: () => void;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 20, scale: 0.95 }}
    animate={{ opacity: 1, y: 0, scale: 1 }}
    transition={{ duration: 0.4, ease: "easeOut" }}
    className="flex items-start gap-3 mb-6"
  >
    <PulsingAIAvatar isActive={isTyping} size="md" />
    <div className="flex-1 bg-gradient-to-br from-slate-800/90 to-slate-800/70 backdrop-blur-md border border-slate-700/50 rounded-2xl px-5 py-4 shadow-lg">
      <div className="text-sm text-slate-200 leading-relaxed">
        {isTyping ? (
          <TypewriterText 
            text={message} 
            delayPerChar={15}
            onTypingComplete={onTypingComplete}
          />
        ) : (
          message
        )}
      </div>
    </div>
  </motion.div>
);

const ThinkingBubble = () => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -10 }}
    className="flex items-start gap-3 mb-6"
  >
    <PulsingAIAvatar isActive={true} size="md" />
    <div className="bg-slate-800/80 backdrop-blur-md border border-slate-700/50 rounded-2xl px-5 py-4 shadow-lg">
      <div className="flex items-center gap-2">
        {[0, 1, 2].map((i) => (
          <motion.div
            key={i}
            className="w-2 h-2 rounded-full bg-orange-400"
            animate={{ 
              y: [0, -6, 0],
              opacity: [0.5, 1, 0.5]
            }}
            transition={{
              duration: 0.6,
              repeat: Infinity,
              delay: i * 0.15,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>
    </div>
  </motion.div>
);

export function AIJourneyCreationWizard({ onClose, onSuccess }: AIJourneyCreationWizardProps) {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewMessages, setPreviewMessages] = useState<string[]>([]);
  const [isTyping, setIsTyping] = useState(true);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const [formData, setFormData] = useState<JourneyFormData>({
    name: '',
    goal: '',
    brandVoice: 'professional',
    industry: '',
    targetAudience: '',
    steps: [
      {
        id: crypto.randomUUID(),
        intent: 'initial_outreach',
        description: '',
        waitCondition: 'time',
        waitDuration: 0,
        waitDurationUnit: 'minutes',
      },
    ],
  });

  const totalSteps = 4;

  const particles = useMemo(() => 
    Array.from({ length: 20 }).map((_, i) => ({
      id: i,
      left: Math.random() * 100,
      top: Math.random() * 100,
      size: 1 + Math.random() * 2,
      duration: 3 + Math.random() * 2,
      delay: Math.random() * 3,
      opacity: 0.1 + Math.random() * 0.2,
    }))
  , []);

  useEffect(() => {
    setIsTyping(true);
    if (isTransitioning) {
      setIsTransitioning(false);
    }
  }, [currentStep]);

  const canProceed = useMemo(() => {
    switch (currentStep) {
      case 1:
        return formData.name.trim().length > 0 && formData.goal.trim().length >= 3;
      case 2:
        return formData.brandVoice && formData.industry.trim().length > 0;
      case 3:
        return formData.steps.length > 0 && formData.steps.every(s => s.intent);
      case 4:
        return true;
      default:
        return false;
    }
  }, [currentStep, formData]);

  const addStep = () => {
    const newStep: JourneyStep = {
      id: crypto.randomUUID(),
      intent: 'follow_up',
      description: '',
      waitCondition: 'no_reply',
      waitDuration: 1,
      waitDurationUnit: 'days',
    };
    setFormData({ ...formData, steps: [...formData.steps, newStep] });
  };

  const removeStep = (id: string) => {
    if (formData.steps.length > 1) {
      setFormData({ ...formData, steps: formData.steps.filter(s => s.id !== id) });
    }
  };

  const updateStep = (id: string, updates: Partial<JourneyStep>) => {
    setFormData({
      ...formData,
      steps: formData.steps.map(s => s.id === id ? { ...s, ...updates } : s),
    });
  };

  const generatePreview = async () => {
    setPreviewLoading(true);
    await new Promise(resolve => setTimeout(resolve, 1500));
    
    const sampleMessages = formData.steps.map((step, index) => {
      const templates: Record<string, string> = {
        initial_outreach: `Hi {{first_name}}, this is {{agent_name}} from {{company}}. I noticed you were interested in {{product}}. Would you have a few minutes to chat about how we can help?`,
        follow_up: `Hey {{first_name}}, just wanted to follow up on my previous message. I'd love to help you with {{goal}}. Is there a good time to connect?`,
        value_proposition: `{{first_name}}, our clients typically see {{benefit}} within the first month. I think we could help you achieve similar results.`,
        schedule_call: `{{first_name}}, I have some availability this week if you'd like to hop on a quick call. Would tomorrow at 2pm work for you?`,
        answer_questions: `{{first_name}}, I know you might have questions about {{topic}}. I'm happy to address any concerns you have.`,
        urgency: `{{first_name}}, just a heads up - our current offer ends {{deadline}}. I'd hate for you to miss out.`,
        social_proof: `{{first_name}}, we recently helped {{client}} achieve {{result}}. I think we could do the same for you.`,
        final_attempt: `{{first_name}}, I've reached out a few times and haven't heard back. If you're no longer interested, no worries - just let me know.`,
      };
      return templates[step.intent] || `Message ${index + 1}: ${step.intent}`;
    });
    
    setPreviewMessages(sampleMessages);
    setPreviewLoading(false);
  };

  const handleNextStep = async () => {
    if (currentStep < totalSteps) {
      setIsTransitioning(true);
      await new Promise(r => setTimeout(r, 600));
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      if (currentStep === 4) {
        setPreviewMessages([]);
        setPreviewLoading(false);
      }
      setCurrentStep(currentStep - 1);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      onSuccess(formData);
      onClose();
    } catch (error) {
      console.error('Failed to create AI Journey:', error);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-[9999] p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        className="bg-slate-900 border border-slate-700/50 rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col shadow-2xl relative"
      >
        {/* Floating particles */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          {particles.map((particle) => (
            <motion.div
              key={particle.id}
              className="absolute rounded-full bg-orange-400"
              style={{ 
                left: `${particle.left}%`, 
                top: `${particle.top}%`,
                width: particle.size,
                height: particle.size,
                opacity: particle.opacity,
              }}
              animate={{ 
                y: [0, -20, 0], 
                opacity: [particle.opacity * 0.5, particle.opacity, particle.opacity * 0.5],
              }}
              transition={{
                duration: particle.duration,
                repeat: Infinity,
                delay: particle.delay,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>

        {/* Header */}
        <div className="relative flex items-center justify-between p-6 border-b border-slate-700/50 bg-gradient-to-r from-slate-900 via-slate-800/50 to-slate-900">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 rounded-xl flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white">Create AI Journey</h2>
              <p className="text-slate-400 text-sm">Step {currentStep} of {totalSteps}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress bar */}
        <div className="h-1 bg-slate-800">
          <motion.div
            className="h-full bg-gradient-to-r from-orange-500 to-amber-500"
            initial={{ width: 0 }}
            animate={{ width: `${(currentStep / totalSteps) * 100}%` }}
            transition={{ duration: 0.3 }}
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            {isTransitioning ? (
              <ThinkingBubble key="thinking" />
            ) : (
              <>
                {/* AI Assistant Message */}
                <AIAssistantBubble 
                  key={`ai-${currentStep}`}
                  message={AI_MESSAGES[currentStep]}
                  isTyping={isTyping}
                  onTypingComplete={() => setIsTyping(false)}
                />

                {/* Step 1: Goal & Name */}
                {currentStep === 1 && (
                  <motion.div
                    key="step1"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: isTyping ? 0.3 : 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ delay: isTyping ? 0 : 0.2 }}
                    className="space-y-5 ml-13"
                  >
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Journey Name
                      </label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        placeholder="e.g., Mortgage Lead Nurturing"
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/25 transition-all"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        What's your goal?
                      </label>
                      <textarea
                        rows={4}
                        value={formData.goal}
                        onChange={(e) => setFormData({ ...formData, goal: e.target.value })}
                        placeholder="Describe what you want to accomplish. For example: 'Follow up with mortgage leads who submitted an application. The goal is to schedule a call with our loan officer.'"
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/25 transition-all resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Target Audience (optional)
                      </label>
                      <input
                        type="text"
                        value={formData.targetAudience}
                        onChange={(e) => setFormData({ ...formData, targetAudience: e.target.value })}
                        placeholder="e.g., First-time homebuyers, ages 25-40"
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/25 transition-all"
                      />
                    </div>
                  </motion.div>
                )}

                {/* Step 2: Brand Voice & Industry */}
                {currentStep === 2 && (
                  <motion.div
                    key="step2"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: isTyping ? 0.3 : 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ delay: isTyping ? 0 : 0.2 }}
                    className="space-y-6 ml-13"
                  >
                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-3">
                        Brand Voice
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {BRAND_VOICES.map((voice) => (
                          <motion.button
                            key={voice.id}
                            whileHover={{ scale: 1.02 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setFormData({ ...formData, brandVoice: voice.id as any })}
                            className={`p-4 rounded-xl border text-left transition-all ${
                              formData.brandVoice === voice.id
                                ? 'border-orange-500/50 bg-orange-500/10 ring-2 ring-orange-500/25'
                                : 'border-slate-700/50 bg-slate-800/30 hover:border-slate-600 hover:bg-slate-800/50'
                            }`}
                          >
                            <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${voice.color} mb-2`} />
                            <div className="font-medium text-white">{voice.label}</div>
                            <div className="text-xs text-slate-400 mt-1">{voice.description}</div>
                          </motion.button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-slate-300 mb-2">
                        Industry
                      </label>
                      <select
                        value={formData.industry}
                        onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
                        className="w-full px-4 py-3 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-orange-500/50 focus:ring-2 focus:ring-orange-500/25 transition-all"
                      >
                        <option value="">Select your industry...</option>
                        <option value="mortgage">Mortgage & Lending</option>
                        <option value="real_estate">Real Estate</option>
                        <option value="insurance">Insurance</option>
                        <option value="automotive">Automotive</option>
                        <option value="healthcare">Healthcare</option>
                        <option value="legal">Legal Services</option>
                        <option value="home_services">Home Services</option>
                        <option value="financial">Financial Services</option>
                        <option value="education">Education</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                  </motion.div>
                )}

                {/* Step 3: Journey Steps */}
                {currentStep === 3 && (
                  <motion.div
                    key="step3"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: isTyping ? 0.3 : 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ delay: isTyping ? 0 : 0.2 }}
                    className="space-y-4 ml-13"
                  >
                    <div className="space-y-4">
                      {formData.steps.map((step, index) => (
                        <motion.div
                          key={step.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: index * 0.1 }}
                          className="p-5 bg-slate-800/40 border border-slate-700/50 rounded-xl hover:border-slate-600/50 transition-colors"
                        >
                          <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-3">
                              <span className="flex items-center justify-center w-8 h-8 bg-gradient-to-br from-orange-500 to-amber-500 rounded-lg text-white font-semibold text-sm shadow-lg shadow-orange-500/20">
                                {index + 1}
                              </span>
                              <span className="text-white font-medium">Message {index + 1}</span>
                            </div>
                            {formData.steps.length > 1 && (
                              <button
                                onClick={() => removeStep(step.id)}
                                className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-slate-300 mb-2">
                                Intent
                              </label>
                              <select
                                value={step.intent}
                                onChange={(e) => updateStep(step.id, { intent: e.target.value })}
                                className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-orange-500/50 transition-all"
                              >
                                {INTENT_TEMPLATES.map((t) => (
                                  <option key={t.intent} value={t.intent}>
                                    {t.label}
                                  </option>
                                ))}
                              </select>
                              <p className="mt-1 text-xs text-slate-500">
                                {INTENT_TEMPLATES.find(t => t.intent === step.intent)?.description}
                              </p>
                            </div>

                            <div>
                              <label className="block text-sm font-medium text-slate-300 mb-2">
                                Wait Condition
                              </label>
                              <select
                                value={step.waitCondition}
                                onChange={(e) => updateStep(step.id, { waitCondition: e.target.value as any })}
                                className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-orange-500/50 transition-all"
                              >
                                <option value="time">After time delay</option>
                                <option value="no_reply">If no reply after</option>
                                <option value="reply">When they reply</option>
                              </select>
                            </div>

                            {step.waitCondition !== 'reply' && index > 0 && (
                              <div className="md:col-span-2">
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                  Wait Duration
                                </label>
                                <div className="flex gap-3">
                                  <input
                                    type="number"
                                    min="1"
                                    value={step.waitDuration}
                                    onChange={(e) => updateStep(step.id, { waitDuration: parseInt(e.target.value) || 1 })}
                                    className="w-24 px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-orange-500/50 transition-all"
                                  />
                                  <select
                                    value={step.waitDurationUnit}
                                    onChange={(e) => updateStep(step.id, { waitDurationUnit: e.target.value as any })}
                                    className="px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:border-orange-500/50 transition-all"
                                  >
                                    <option value="minutes">Minutes</option>
                                    <option value="hours">Hours</option>
                                    <option value="days">Days</option>
                                  </select>
                                </div>
                              </div>
                            )}

                            <div className="md:col-span-2">
                              <label className="block text-sm font-medium text-slate-300 mb-2">
                                Additional Context (optional)
                              </label>
                              <input
                                type="text"
                                value={step.description}
                                onChange={(e) => updateStep(step.id, { description: e.target.value })}
                                placeholder="Any specific instructions for this step..."
                                className="w-full px-4 py-2.5 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-orange-500/50 transition-all"
                              />
                            </div>
                          </div>
                        </motion.div>
                      ))}
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      onClick={addStep}
                      className="w-full p-4 border-2 border-dashed border-slate-700/50 hover:border-orange-500/50 rounded-xl text-slate-400 hover:text-orange-400 transition-all flex items-center justify-center gap-2 hover:bg-orange-500/5"
                    >
                      <Plus className="w-5 h-5" />
                      Add Another Step
                    </motion.button>
                  </motion.div>
                )}

                {/* Step 4: Preview */}
                {currentStep === 4 && (
                  <motion.div
                    key="step4"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: isTyping ? 0.3 : 1, y: 0 }}
                    exit={{ opacity: 0, y: -20 }}
                    transition={{ delay: isTyping ? 0 : 0.2 }}
                    className="space-y-6 ml-13"
                  >
                    <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-6">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="text-white font-medium">Journey Summary</h4>
                        <span className="px-3 py-1 bg-orange-500/20 text-orange-400 text-xs font-medium rounded-full">
                          {formData.steps.length} Steps
                        </span>
                      </div>
                      
                      <div className="space-y-3 text-sm">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Name</span>
                          <span className="text-white">{formData.name}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Brand Voice</span>
                          <span className="text-white capitalize">{formData.brandVoice}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Industry</span>
                          <span className="text-white capitalize">{formData.industry.replace('_', ' ')}</span>
                        </div>
                      </div>
                    </div>

                    {previewMessages.length === 0 ? (
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={generatePreview}
                        disabled={previewLoading}
                        className="w-full p-4 bg-gradient-to-r from-orange-500/20 to-amber-500/20 border border-orange-500/30 rounded-xl text-orange-400 hover:from-orange-500/30 hover:to-amber-500/30 transition-all flex items-center justify-center gap-2"
                      >
                        {previewLoading ? (
                          <>
                            <motion.div
                              animate={{ rotate: 360 }}
                              transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                              className="w-5 h-5 border-2 border-orange-400 border-t-transparent rounded-full"
                            />
                            Generating Preview...
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-5 h-5" />
                            Generate AI Preview
                          </>
                        )}
                      </motion.button>
                    ) : (
                      <div className="space-y-4">
                        <h4 className="text-white font-medium">Sample Messages</h4>
                        {previewMessages.map((message, index) => (
                          <motion.div
                            key={index}
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.1 }}
                            className="p-4 bg-slate-800/40 border border-slate-700/50 rounded-xl"
                          >
                            <div className="flex items-center gap-2 mb-2">
                              <span className="w-6 h-6 bg-gradient-to-br from-orange-500 to-amber-500 rounded-lg flex items-center justify-center text-white text-xs font-medium">
                                {index + 1}
                              </span>
                              <span className="text-slate-400 text-sm capitalize">
                                {formData.steps[index]?.intent.replace('_', ' ')}
                              </span>
                            </div>
                            <p className="text-white text-sm leading-relaxed">{message}</p>
                          </motion.div>
                        ))}
                        <p className="text-xs text-slate-500 text-center">
                          These are sample templates. Actual messages will be personalized for each lead.
                        </p>
                      </div>
                    )}
                  </motion.div>
                )}
              </>
            )}
          </AnimatePresence>
        </div>

        {/* Footer */}
        <div className="relative p-6 border-t border-slate-700/50 bg-slate-900/80 flex items-center justify-between">
          <button
            onClick={handlePrevStep}
            disabled={currentStep === 1}
            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl transition-colors ${
              currentStep === 1
                ? 'text-slate-600 cursor-not-allowed'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <ChevronLeft className="w-4 h-4" />
            Back
          </button>

          <div className="flex gap-2">
            {Array.from({ length: totalSteps }).map((_, i) => (
              <motion.div
                key={i}
                className={`w-2 h-2 rounded-full transition-colors ${
                  i + 1 === currentStep
                    ? 'bg-orange-500'
                    : i + 1 < currentStep
                    ? 'bg-orange-500/50'
                    : 'bg-slate-700'
                }`}
                animate={i + 1 === currentStep ? { scale: [1, 1.2, 1] } : {}}
                transition={{ duration: 0.5 }}
              />
            ))}
          </div>

          {currentStep < totalSteps ? (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleNextStep}
              disabled={!canProceed || isTransitioning}
              className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-medium transition-all ${
                canProceed && !isTransitioning
                  ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
              }`}
            >
              Continue
              <ChevronRight className="w-4 h-4" />
            </motion.button>
          ) : (
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleSubmit}
              disabled={loading}
              className="flex items-center gap-2 px-6 py-2.5 bg-gradient-to-r from-orange-500 to-amber-500 text-white rounded-xl font-medium shadow-lg shadow-orange-500/25 hover:shadow-orange-500/40"
            >
              {loading ? (
                <>
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                    className="w-4 h-4 border-2 border-white border-t-transparent rounded-full"
                  />
                  Creating...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Create Journey
                </>
              )}
            </motion.button>
          )}
        </div>
      </motion.div>
    </div>,
    document.body
  );
}
