import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Crown, Sparkles, ArrowRight, Zap, Phone, Settings } from 'lucide-react';
import { ServiceType, SubscriptionPlan } from '../../types/subscription';

interface OnboardingSuccessProps {
  service: ServiceType | null;
  plan: SubscriptionPlan | null;
  organizationName: string;
  isRenewalFlow?: boolean;
  onComplete: () => void;
}

export function OnboardingSuccess({ 
  service, 
  plan, 
  organizationName, 
  isRenewalFlow = false,
  onComplete 
}: OnboardingSuccessProps) {
  const navigate = useNavigate();
  const Icon = service?.icon || Crown;
  
  const isReceptionist = service?.id === 'receptionist' || plan?.id?.includes('receptionist');
  
  const serviceName = service?.name || plan?.name?.split(' ')[0] || 'AI';
  
  const handleSetupReceptionist = () => {
    localStorage.setItem('lojiq_first_time_setup', 'true');
    localStorage.setItem('lojiq_setup_service', 'receptionist');
    navigate('/ai-calling/inbound');
  };
  
  const handleGoToDashboard = () => {
    onComplete();
  };

  return (
    <div className="max-w-3xl mx-auto text-center space-y-12">
      {/* Success Animation */}
      <motion.div
        initial={{ opacity: 0, scale: 0.5 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ 
          type: "spring", 
          stiffness: 200, 
          damping: 15,
          duration: 0.8 
        }}
        className="space-y-8"
      >
        {/* Animated Success Icon */}
        <div className="relative flex justify-center">
          <motion.div
            className="w-32 h-32 bg-gradient-to-r from-green-500 to-emerald-600 
                     rounded-full flex items-center justify-center shadow-2xl"
            animate={{
              scale: [1, 1.05, 1],
              rotate: [0, 5, -5, 0]
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          >
            <CheckCircle2 className="w-16 h-16 text-white" />
          </motion.div>
          
          {/* Sparkle Effects */}
          {Array.from({ length: 6 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute"
              style={{
                left: `${50 + Math.cos((i * 60) * Math.PI / 180) * 80}%`,
                top: `${50 + Math.sin((i * 60) * Math.PI / 180) * 80}%`,
              }}
              animate={{
                scale: [0, 1, 0],
                rotate: [0, 180, 360],
                opacity: [0, 1, 0]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                delay: i * 0.3,
                ease: "easeInOut"
              }}
            >
              <Sparkles className="w-6 h-6 text-yellow-400" />
            </motion.div>
          ))}
        </div>

        {/* Success Message */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="text-4xl md:text-5xl font-bold text-white drop-shadow-lg text-center">
          <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-green-400 via-emerald-400 to-green-400 
                       bg-clip-text text-transparent drop-shadow-lg">
            {isRenewalFlow ? 'Welcome Back to Lojiq AI!' : 'Welcome to Lojiq AI!'}
          </h1>
          <p className="text-white text-lg mt-4 leading-relaxed text-center font-medium"
             style={{ textShadow: '0 2px 4px rgba(0,0,0,0.6)' }}>
            {isRenewalFlow 
              ? `Your ${organizationName} subscription has been renewed successfully.`
              : `Your ${organizationName} is now powered by our premium ${serviceName} solution.`
            }
          </p>
        </motion.div>
      </motion.div>

      {/* Subscription Details */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="backdrop-blur-xl bg-slate-900/60 border border-white/20 rounded-2xl shadow-2xl
                 p-8 hover:bg-slate-900/70 hover:scale-[1.01] transition-all duration-300"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center space-y-3">
            <div className={`w-14 h-14 mx-auto rounded-xl bg-gradient-to-br ${service?.color?.gradient || 'from-indigo-500 to-purple-600'} 
                          flex items-center justify-center shadow-lg shadow-indigo-500/30`}>
              <Icon className="w-7 h-7 text-white" />
            </div>
            <div className="font-bold text-white text-lg">{serviceName}</div>
            <div className="text-sm text-white/70">{plan?.name || 'Professional'} Plan</div>
          </div>
          
          <div className="text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-xl bg-gradient-to-br from-blue-500 to-cyan-500 
                          flex items-center justify-center shadow-lg shadow-blue-500/30">
              <Phone className="w-7 h-7 text-white" />
            </div>
            <div className="font-bold text-white text-lg">
              {plan?.callsIncluded === 0 ? 'Unlimited' : plan?.callsIncluded?.toLocaleString() || 'Unlimited'}
            </div>
            <div className="text-sm text-white/70">Calls per month</div>
          </div>
          
          <div className="text-center space-y-3">
            <div className="w-14 h-14 mx-auto rounded-xl bg-gradient-to-br from-purple-500 to-pink-500 
                          flex items-center justify-center shadow-lg shadow-purple-500/30">
              <Crown className="w-7 h-7 text-white" />
            </div>
            <div className="font-bold text-white text-lg">Admin Access</div>
            <div className="text-sm text-white/70">Full platform control</div>
          </div>
        </div>
      </motion.div>

      {/* Next Steps */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
        className="backdrop-blur-xl bg-slate-900/60 border border-white/20 rounded-2xl shadow-2xl
                 p-8 hover:bg-slate-900/70 hover:scale-[1.01] transition-all duration-300"
      >
        <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center">
            <Zap className="w-5 h-5 text-white" />
          </div>
          {isRenewalFlow ? 'You\'re All Set!' : 'What\'s Next?'}
        </h3>
        
        {isRenewalFlow ? (
          <div className="text-center space-y-4">
            <p className="text-white/80 leading-relaxed">
              Your subscription for <strong className="text-white">{organizationName}</strong> has been successfully renewed. 
              You can now access all features and continue where you left off.
            </p>
          </div>
        ) : isReceptionist ? (
          <div className="space-y-6">
            <p className="text-white/80 leading-relaxed text-center">
              Your AI Receptionist is ready to be configured! We'll guide you through setting up your 
              virtual receptionist to handle calls professionally.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/5 border border-white/15">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center flex-shrink-0 shadow-lg">
                  <span className="text-white font-bold text-sm">1</span>
                </div>
                <div>
                  <div className="font-semibold text-white text-sm">Phone Number Ready</div>
                  <div className="text-xs text-white/60">Auto-provisioned for you</div>
                </div>
              </div>
              
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/5 border border-white/15">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center flex-shrink-0 shadow-lg">
                  <span className="text-white font-bold text-sm">2</span>
                </div>
                <div>
                  <div className="font-semibold text-white text-sm">Configure Greetings</div>
                  <div className="text-xs text-white/60">Personalize your AI voice</div>
                </div>
              </div>
              
              <div className="flex items-start gap-3 p-4 rounded-xl bg-white/5 border border-white/15">
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-400 to-pink-500 flex items-center justify-center flex-shrink-0 shadow-lg">
                  <span className="text-white font-bold text-sm">3</span>
                </div>
                <div>
                  <div className="font-semibold text-white text-sm">Go Live</div>
                  <div className="text-xs text-white/60">Start receiving calls</div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
            <div className="space-y-2 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center text-xs text-white font-bold">1</span>
                Access Your Dashboard
              </div>
              <div className="text-sm text-white/70 ml-8">
                Configure your settings and preferences
              </div>
            </div>
            
            <div className="space-y-2 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center text-xs text-white font-bold">2</span>
                Setup Integration
              </div>
              <div className="text-sm text-white/70 ml-8">
                Connect your existing systems and phone numbers
              </div>
            </div>
            
            <div className="space-y-2 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-purple-400 to-pink-500 flex items-center justify-center text-xs text-white font-bold">3</span>
                Test Your Service
              </div>
              <div className="text-sm text-white/70 ml-8">
                Make test calls to ensure everything works perfectly
              </div>
            </div>
            
            <div className="space-y-2 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="font-semibold text-white flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-xs text-white font-bold">4</span>
                Go Live
              </div>
              <div className="text-sm text-white/70 ml-8">
                Start receiving the benefits of AI-powered communication
              </div>
            </div>
          </div>
        )}
      </motion.div>

      {/* CTA Buttons */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1 }}
        className="space-y-4"
      >
        {isReceptionist && !isRenewalFlow ? (
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <motion.button
              onClick={handleSetupReceptionist}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center gap-3 
                       px-8 py-4 bg-gradient-to-r from-green-600 to-emerald-600 
                       text-white rounded-xl font-bold text-lg shadow-xl hover:shadow-2xl
                       hover:from-green-700 hover:to-emerald-700 transition-all duration-200"
            >
              <Phone className="w-6 h-6" />
              <span>Set Up Your AI Receptionist</span>
              <ArrowRight className="w-5 h-5" />
            </motion.button>
            
            <motion.button
              onClick={handleGoToDashboard}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="flex items-center justify-center gap-3 
                       px-6 py-4 bg-white/10 border border-white/20 
                       text-white rounded-xl font-semibold text-base
                       hover:bg-white/20 transition-all duration-200"
            >
              <Settings className="w-5 h-5" />
              <span>Go to Dashboard</span>
            </motion.button>
          </div>
        ) : (
          <motion.button
            onClick={handleGoToDashboard}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="w-full max-w-md mx-auto flex items-center justify-center gap-3 
                     px-8 py-4 bg-gradient-to-r from-blue-600 to-indigo-600 
                     text-white rounded-xl font-bold text-lg shadow-xl hover:shadow-2xl
                     hover:from-blue-700 hover:to-indigo-700 transition-all duration-200"
          >
            <span>Access Your Dashboard</span>
            <ArrowRight className="w-6 h-6" />
          </motion.button>
        )}
      </motion.div>

      {/* Support Notice */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
        className="text-sm text-white/60"
      >
        Need help getting started? Our team is here to assist you every step of the way.
        <br />
        Contact us at <a href="mailto:support@lojiq.ai" className="text-blue-400 hover:text-blue-300 font-medium">support@lojiq.ai</a>
      </motion.div>
    </div>
  );
}