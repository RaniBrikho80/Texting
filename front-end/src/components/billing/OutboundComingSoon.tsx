import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Megaphone, Sparkles, Mail, ArrowRight, CheckCircle2, AlertCircle, Users, BarChart3, Target, Shield } from 'lucide-react';
import { ServicePreviewResponse } from '../../services/planDetectionApi';
import { usePlanDetection } from '../../hooks/usePlanDetection';

interface OutboundComingSoonProps {
  organizationId: string;
}

export function OutboundComingSoon({ organizationId }: OutboundComingSoonProps) {
  const [email, setEmail] = useState('');
  const [signupStatus, setSignupStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  const { outboundPreview, signupForBeta } = usePlanDetection(organizationId);

  // Mouse tracking for parallax effects
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100
      });
    };

    window.addEventListener('mousemove', handleMouseMove);
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const handleNotificationSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    try {
      setSignupStatus('loading');
      const result = await signupForBeta(email, 'outbound');
      
      if (result.success) {
        setSignupStatus('success');
        setEmail('');
      } else {
        throw new Error(result.message || 'Signup failed');
      }
    } catch (error) {
      console.error('Notification signup failed:', error);
      setSignupStatus('error');
    }
  };

  if (!outboundPreview) {
    return (
      <div className="flex items-center justify-center h-64">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="w-16 h-16 border-4 border-purple-400 border-t-transparent rounded-full"
        />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      className="relative overflow-hidden"
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 20 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-2 h-2 bg-purple-400/20 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.2, 0.8, 0.2],
              scale: [1, 1.5, 1]
            }}
            transition={{
              duration: 4 + Math.random() * 2,
              repeat: Infinity,
              delay: Math.random() * 4,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      <div className="relative z-10 max-w-5xl mx-auto">
        {/* Hero Section */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.8 }}
          className="text-center mb-16"
        >
          <motion.div 
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.4, duration: 0.6, type: "spring", stiffness: 200 }}
            className="relative mx-auto mb-8"
          >
            <div className="w-32 h-32 bg-gradient-to-br from-purple-500 via-indigo-600 to-violet-600 
                         rounded-3xl flex items-center justify-center
                         shadow-[0_20px_60px_rgba(147,51,234,0.4)]
                         hover:shadow-[0_25px_70px_rgba(147,51,234,0.5)]
                         transition-all duration-300">
              <Megaphone className="w-16 h-16 text-slate-900 dark:text-white" />
            </div>
            <motion.div
              animate={{
                scale: [1, 1.2, 1],
                rotate: [0, 10, -10, 0]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                repeatDelay: 3
              }}
              className="absolute -top-4 -right-4 w-12 h-12 bg-gradient-to-r from-cyan-400 to-blue-500 
                       rounded-full flex items-center justify-center shadow-lg"
            >
              <Sparkles className="w-6 h-6 text-white" />
            </motion.div>
          </motion.div>
          
          <h1 className="text-5xl font-bold mb-6 leading-tight"
              style={{
                background: `linear-gradient(135deg, 
                  #a855f7 0%, 
                  #8b5cf6 25%, 
                  #7c3aed 50%, 
                  #6d28d9 75%, 
                  #5b21b6 100%
                )`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
              }}>
            {outboundPreview.service_name}
          </h1>
          <p className="text-xl text-slate-600 dark:text-slate-300 mb-8 max-w-3xl mx-auto leading-relaxed font-light">
            {outboundPreview.description}
          </p>
          
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6, duration: 0.6 }}
            className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-purple-600/20 to-violet-600/20 
                     text-purple-200 rounded-xl border border-purple-400/50 backdrop-blur-sm
                     shadow-lg font-semibold text-lg"
          >
            <motion.div
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
            >
              <Target className="w-6 h-6" />
            </motion.div>
            <span>Expected Launch: {outboundPreview.expected_launch}</span>
          </motion.div>
        </motion.div>

        {/* Features Preview Grid */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8, duration: 0.8 }}
          className="mb-16"
        >
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white text-center mb-12">
            Powerful Features Coming Soon
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {outboundPreview.features.map((feature, index) => {
              const icons = [Users, BarChart3, Target, Shield, Sparkles];
              const colors = [
                'from-blue-500 to-indigo-600',
                'from-emerald-500 to-teal-600',
                'from-purple-500 to-violet-600',
                'from-amber-500 to-orange-600',
                'from-rose-500 to-pink-600'
              ];
              
              const Icon = icons[index % icons.length];
              const color = colors[index % colors.length];
              
              return (
                <motion.div
                  key={feature}
                  initial={{ opacity: 0, y: 20, scale: 0.9 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.2 * index + 1, duration: 0.6 }}
                  whileHover={{ scale: 1.05, y: -5 }}
                  className="billing-surface backdrop-blur-xl rounded-2xl p-8 border admin-border
                           shadow-[0_8px_24px_rgba(0,0,0,0.3)]
                           hover:shadow-[0_12px_32px_rgba(147,51,234,0.3)]
                           hover:admin-border transition-all duration-300 group"
                >
                  <motion.div 
                    className={`w-16 h-16 rounded-2xl bg-gradient-to-r ${color} 
                              flex items-center justify-center mb-6 shadow-lg
                              group-hover:scale-110 transition-transform duration-300`}
                    whileHover={{ rotate: 10 }}
                  >
                    <Icon className="w-8 h-8 text-white" />
                  </motion.div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3 group-hover:text-purple-100 transition-colors">
                    {feature}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed group-hover:text-slate-500 dark:group-hover:text-slate-200 transition-colors">
                    Advanced capabilities designed to optimize your outbound calling operations.
                  </p>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        {/* Beta Signup Section */}
        {outboundPreview.beta_signup_available && (
          <motion.div
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.2, duration: 0.8 }}
            className="billing-surface backdrop-blur-xl 
                     rounded-3xl border admin-border p-12 text-center
                     shadow-[0_20px_60px_rgba(0,0,0,0.4)]"
          >
            <div className="max-w-2xl mx-auto">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ delay: 1.4, type: "spring", stiffness: 200 }}
                className="w-20 h-20 bg-gradient-to-r from-purple-500 to-violet-600 
                         rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-lg"
              >
                <Mail className="w-10 h-10 text-slate-900 dark:text-white" />
              </motion.div>
              
              <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">Get Early Access</h2>
              <p className="text-lg text-slate-600 dark:text-slate-300 mb-8 leading-relaxed">
                Be the first to know when Outbound Campaigns launches. We'll notify you when beta testing begins.
              </p>
              
              <form onSubmit={handleNotificationSignup} className="max-w-md mx-auto">
                <div className="flex gap-4 mb-6">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    required
                    disabled={signupStatus === 'loading'}
                    className="flex-1 px-6 py-4 billing-muted border admin-border rounded-xl
                             text-slate-900 dark:text-white placeholder-slate-400 focus:border-purple-400 focus:outline-none
                             transition-all duration-300 shadow-sm"
                  />
                  <motion.button 
                    type="submit" 
                    disabled={signupStatus === 'loading' || !email}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-purple-600 to-violet-600 
                             text-white rounded-xl hover:from-purple-700 hover:to-violet-700 
                             transition-all duration-200 shadow-lg hover:shadow-xl
                             disabled:opacity-50 disabled:cursor-not-allowed font-semibold"
                  >
                    {signupStatus === 'loading' ? (
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                        className="w-5 h-5 border-2 border-white border-t-transparent rounded-full"
                      />
                    ) : (
                      <>
                        <ArrowRight className="w-5 h-5" />
                        Notify Me
                      </>
                    )}
                  </motion.button>
                </div>
                
                {signupStatus === 'success' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="flex items-center gap-3 p-4 bg-emerald-500/20 border border-emerald-400/50
                             text-emerald-300 rounded-xl"
                  >
                    <CheckCircle2 className="w-5 h-5 flex-shrink-0" />
                    <p>Great! We'll notify you when Outbound Campaigns is available.</p>
                  </motion.div>
                )}
                
                {signupStatus === 'error' && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="flex items-center gap-3 p-4 bg-red-500/20 border border-red-400/50
                             text-red-300 rounded-xl"
                  >
                    <AlertCircle className="w-5 h-5 flex-shrink-0" />
                    <p>Signup failed. Please try again later.</p>
                  </motion.div>
                )}
              </form>
            </div>
          </motion.div>
        )}

        {/* Contact Info */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.4, duration: 0.8 }}
          className="text-center mt-16 p-8 billing-card backdrop-blur-xl rounded-2xl border admin-border"
        >
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
            Have Specific Questions?
          </h3>
          <p className="text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
            Our sales team can provide detailed information about Outbound Campaigns features and pricing.
          </p>
          <motion.button
            whileHover={{ scale: 1.05, y: -2 }}
            whileTap={{ scale: 0.95 }}
            className="inline-flex items-center gap-2 px-8 py-3 bg-white/10 hover:bg-white/20
                     text-white border border-white/20 hover:border-white/30
                     rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                     backdrop-blur-sm font-semibold"
          >
            <Mail className="w-5 h-5" />
            Contact Sales
          </motion.button>
        </motion.div>

        {/* Ambient lighting effects */}
        <motion.div
          className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, #8b5cf6 0%, transparent 70%)`,
            transform: `translate(${mousePosition.x * 0.02}px, ${mousePosition.y * 0.02}px)`
          }}
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.1, 0.3, 0.1]
          }}
          transition={{
            duration: 8,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
      </div>
    </motion.div>
  );
}