import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Crown, Sparkles, ArrowRight, Zap, Users, Target } from 'lucide-react';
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
  const Icon = service?.icon || Crown;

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
          <h1 className="text-4xl md:text-5xl font-bold bg-gradient-to-r from-green-600 via-emerald-600 to-green-600 
                       bg-clip-text text-transparent">
            {isRenewalFlow ? 'Welcome Back to Lojiq AI!' : 'Welcome to Lojiq AI!'}
          </h1>
          <p className="text-white/80 text-lg mt-4 leading-relaxed text-center"
             style={{ textShadow: '0 1px 2px rgba(0,0,0,0.45)' }}>
            {isRenewalFlow 
              ? `Your ${organizationName} subscription has been renewed successfully.`
              : `Your ${organizationName} is now powered by our premium ${service?.name} solution.`
            }
          </p>
        </motion.div>
      </motion.div>

      {/* Subscription Details */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
        className="backdrop-blur-xl bg-white/10 border border-white/15 rounded-2xl shadow-lg
                 p-8 hover:bg-white/15 hover:scale-[1.02] transition-all duration-300"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="text-center space-y-2">
            <div className={`w-12 h-12 mx-auto rounded-xl bg-gradient-to-br ${service?.color.gradient} 
                          flex items-center justify-center shadow-lg`}>
              <Icon className="w-6 h-6 text-white" />
            </div>
            <div className="font-bold text-gray-900">{service?.name}</div>
            <div className="text-sm text-gray-600">{plan?.name} Plan</div>
          </div>
          
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 
                          flex items-center justify-center shadow-lg">
              <Target className="w-6 h-6 text-white" />
            </div>
            <div className="font-bold text-gray-900">
              {plan?.callsIncluded === 0 ? 'Unlimited' : plan?.callsIncluded.toLocaleString()}
            </div>
            <div className="text-sm text-gray-600">Calls per month</div>
          </div>
          
          <div className="text-center space-y-2">
            <div className="w-12 h-12 mx-auto rounded-xl bg-gradient-to-br from-purple-500 to-purple-600 
                          flex items-center justify-center shadow-lg">
              <Users className="w-6 h-6 text-white" />
            </div>
            <div className="font-bold text-gray-900">Admin Access</div>
            <div className="text-sm text-gray-600">Full platform control</div>
          </div>
        </div>
      </motion.div>

      {/* Next Steps */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
        className="backdrop-blur-xl bg-white/10 border border-white/15 rounded-2xl shadow-lg
                 p-8 hover:bg-white/15 hover:scale-[1.02] transition-all duration-300"
      >
        <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
          <Zap className="w-6 h-6 text-blue-600" />
          {isRenewalFlow ? 'You\'re All Set!' : 'What\'s Next?'}
        </h3>
        
        {isRenewalFlow ? (
          <div className="text-center space-y-4">
            <p className="text-gray-600 leading-relaxed">
              Your subscription for <strong>{organizationName}</strong> has been successfully renewed. 
              You can now access all features and continue where you left off.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
            <div className="space-y-2">
              <div className="font-semibold text-gray-900">1. Access Your Dashboard</div>
              <div className="text-sm text-gray-600">
                Configure your {service?.name} settings and preferences
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="font-semibold text-gray-900">2. Setup Integration</div>
              <div className="text-sm text-gray-600">
                Connect your existing systems and phone numbers
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="font-semibold text-gray-900">3. Test Your Service</div>
              <div className="text-sm text-gray-600">
                Make test calls to ensure everything works perfectly
              </div>
            </div>
            
            <div className="space-y-2">
              <div className="font-semibold text-gray-900">4. Go Live</div>
              <div className="text-sm text-gray-600">
                Start receiving the benefits of AI-powered communication
              </div>
            </div>
          </div>
        )}
      </motion.div>

      {/* CTA */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1 }}
      >
        <motion.button
          onClick={onComplete}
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
      </motion.div>

      {/* Support Notice */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.2 }}
        className="text-sm text-gray-500"
      >
        Need help getting started? Our team is here to assist you every step of the way.
        <br />
        Contact us at <a href="mailto:support@lojiq.ai" className="text-blue-600 hover:text-blue-700 font-medium">support@lojiq.ai</a>
      </motion.div>
    </div>
  );
}