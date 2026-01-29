import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Bot, Sparkles, Mail, ArrowRight, CheckCircle2, AlertCircle, Zap, Settings, Brain, Code, Globe } from 'lucide-react';
import { usePlanDetection } from '../../hooks/usePlanDetection';

interface CustomAgentsComingSoonProps {
  organizationId: string;
}

export function CustomAgentsComingSoon({ organizationId }: CustomAgentsComingSoonProps) {
  const [email, setEmail] = useState('');
  const [signupStatus, setSignupStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  const { customAgentsPreview, signupForBeta } = usePlanDetection(organizationId);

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
      const result = await signupForBeta(email, 'custom-agents');
      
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

  if (!customAgentsPreview) {
    return (
      <div className="flex items-center justify-center h-64">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="w-16 h-16 border-4 border-emerald-400 border-t-transparent rounded-full"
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
        {Array.from({ length: 25 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-2 h-2 bg-emerald-400/20 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
            animate={{
              y: [0, -40, 0],
              opacity: [0.2, 0.8, 0.2],
              scale: [1, 1.8, 1]
            }}
            transition={{
              duration: 5 + Math.random() * 3,
              repeat: Infinity,
              delay: Math.random() * 5,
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
            <div className="w-32 h-32 bg-gradient-to-br from-emerald-500 via-teal-600 to-green-600 
                         rounded-3xl flex items-center justify-center
                         shadow-[0_20px_60px_rgba(16,185,129,0.4)]
                         hover:shadow-[0_25px_70px_rgba(16,185,129,0.5)]
                         transition-all duration-300">
              <Bot className="w-16 h-16 text-white" />
            </div>
            <motion.div
              animate={{
                scale: [1, 1.2, 1],
                rotate: [0, 15, -15, 0]
              }}
              transition={{
                duration: 3,
                repeat: Infinity,
                repeatDelay: 2
              }}
              className="absolute -top-4 -right-4 w-12 h-12 bg-gradient-to-r from-cyan-400 to-emerald-500 
                       rounded-full flex items-center justify-center shadow-lg"
            >
              <Brain className="w-6 h-6 text-white" />
            </motion.div>
          </motion.div>
          
          <h1 className="text-5xl font-bold mb-6 leading-tight"
              style={{
                background: `linear-gradient(135deg, 
                  #10b981 0%, 
                  #059669 25%, 
                  #047857 50%, 
                  #065f46 75%, 
                  #064e3b 100%
                )`,
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
                backgroundClip: 'text'
              }}>
            {customAgentsPreview.service_name}
          </h1>
          <p className="text-xl text-slate-600 dark:text-slate-300 mb-8 max-w-3xl mx-auto leading-relaxed font-light">
            {customAgentsPreview.description}
          </p>
          
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6, duration: 0.6 }}
            className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-emerald-600/20 to-teal-600/20 
                     text-emerald-200 rounded-xl border border-emerald-400/50 backdrop-blur-sm
                     shadow-lg font-semibold text-lg"
          >
            <motion.div
              animate={{ rotate: [0, 360] }}
              transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
            >
              <Zap className="w-6 h-6" />
            </motion.div>
            <span>Expected Launch: {customAgentsPreview.expected_launch}</span>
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
            Custom AI Agent Capabilities
          </h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {customAgentsPreview.features.map((feature, index) => {
              const icons = [Brain, Code, Settings, Globe, Zap];
              const colors = [
                'from-emerald-500 to-teal-600',
                'from-cyan-500 to-blue-600',
                'from-indigo-500 to-purple-600',
                'from-violet-500 to-fuchsia-600',
                'from-green-500 to-emerald-600'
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
                           hover:shadow-[0_12px_32px_rgba(16,185,129,0.3)]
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
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3 group-hover:text-emerald-100 transition-colors">
                    {feature}
                  </h3>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed group-hover:text-slate-500 dark:group-hover:text-slate-200 transition-colors">
                    Tailored AI solutions designed for your specific business requirements and workflows.
                  </p>
                </motion.div>
              );
            })}
          </div>
        </motion.div>

        {/* Beta Signup Section */}
        {customAgentsPreview.beta_signup_available && (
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
                className="w-20 h-20 bg-gradient-to-r from-emerald-500 to-teal-600 
                         rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-lg"
              >
                <Mail className="w-10 h-10 text-white" />
              </motion.div>
              
              <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">Join the Beta Program</h2>
              <p className="text-lg text-slate-600 dark:text-slate-300 mb-8 leading-relaxed">
                Get exclusive early access to Custom AI Agents and help shape the future of AI automation.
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
                             text-slate-900 dark:text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none
                             transition-all duration-300 shadow-sm"
                  />
                  <motion.button 
                    type="submit" 
                    disabled={signupStatus === 'loading' || !email}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                    className="flex items-center gap-2 px-8 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 
                             text-white rounded-xl hover:from-emerald-700 hover:to-teal-700 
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
                        Join Beta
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
                    <p>Excellent! We'll contact you when Custom Agents beta begins.</p>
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

        {/* Custom Development CTA */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.4, duration: 0.8 }}
          className="grid grid-cols-1 md:grid-cols-2 gap-8 mt-16"
        >
          <div className="text-center p-8 billing-card backdrop-blur-xl rounded-2xl border admin-border">
            <div className="w-16 h-16 bg-gradient-to-r from-purple-500 to-violet-600 
                         rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg">
              <Brain className="w-8 h-8 text-white" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
              Need Something Custom Now?
            </h3>
            <p className="text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
              Our team can build custom AI solutions tailored to your specific needs.
            </p>
            <motion.button
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-purple-600 to-violet-600
                       text-white rounded-xl hover:from-purple-700 hover:to-violet-700
                       transition-all duration-200 shadow-lg hover:shadow-xl font-semibold"
            >
              <Code className="w-5 h-5" />
              Request Custom Development
            </motion.button>
          </div>

          <div className="text-center p-8 billing-card backdrop-blur-xl rounded-2xl border admin-border">
            <div className="w-16 h-16 bg-gradient-to-r from-blue-500 to-indigo-600 
                         rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg">
              <Mail className="w-8 h-8 text-white" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
              Questions About Custom Agents?
            </h3>
            <p className="text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">
              Learn more about how Custom Agents can transform your business operations.
            </p>
            <motion.button
              whileHover={{ scale: 1.05, y: -2 }}
              whileTap={{ scale: 0.95 }}
              className="inline-flex items-center gap-2 px-6 py-3 bg-white/10 hover:bg-white/20
                       text-white border border-white/20 hover:border-white/30
                       rounded-xl transition-all duration-200 shadow-lg hover:shadow-xl
                       backdrop-blur-sm font-semibold"
            >
              <Mail className="w-5 h-5" />
              Contact Sales
            </motion.button>
          </div>
        </motion.div>

        {/* Ambient lighting effects */}
        <motion.div
          className="absolute top-1/4 right-1/4 w-96 h-96 rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, #10b981 0%, transparent 70%)`,
            transform: `translate(${mousePosition.x * -0.02}px, ${mousePosition.y * 0.02}px)`
          }}
          animate={{
            scale: [1.2, 1, 1.2],
            opacity: [0.1, 0.3, 0.1]
          }}
          transition={{
            duration: 10,
            repeat: Infinity,
            ease: "easeInOut"
          }}
        />
      </div>
    </motion.div>
  );
}