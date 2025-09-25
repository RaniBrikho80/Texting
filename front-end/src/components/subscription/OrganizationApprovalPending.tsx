import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Clock, RefreshCcw, Mail, CheckCircle2, LogOut } from 'lucide-react';
import { useAuth } from '../../lib/auth';

interface OrganizationApprovalPendingProps {
  data: {
    organization_name: string;
    submitted_at: string;
    organization_id: string;
  };
}

export function OrganizationApprovalPending({ data }: OrganizationApprovalPendingProps) {
  const [timeElapsed, setTimeElapsed] = useState<string>('');
  const { signOut } = useAuth();

  const handleSignOut = async () => {
    try {
      await signOut();
      // User will be redirected to login page by the auth provider
    } catch (error) {
      console.error('Sign out error:', error);
      // Even if there's an error, try to redirect to login
      window.location.href = '/login';
    }
  };

  useEffect(() => {
    const updateTimeElapsed = () => {
      const submitted = new Date(data.submitted_at);
      const now = new Date();
      const diffInHours = Math.floor((now.getTime() - submitted.getTime()) / (1000 * 60 * 60));
      
      if (diffInHours < 1) {
        setTimeElapsed('Less than an hour ago');
      } else if (diffInHours < 24) {
        setTimeElapsed(`${diffInHours} hour${diffInHours !== 1 ? 's' : ''} ago`);
      } else {
        const days = Math.floor(diffInHours / 24);
        setTimeElapsed(`${days} day${days !== 1 ? 's' : ''} ago`);
      }
    };

    updateTimeElapsed();
    const interval = setInterval(updateTimeElapsed, 60000); // Update every minute
    
    return () => clearInterval(interval);
  }, [data.submitted_at]);

  return (
    <div className="min-h-screen relative overflow-hidden"
         style={{
           background: `
             radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
             linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
             radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
             radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
           `
         }}>
      
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden">
        {Array.from({ length: 30 }).map((_, i) => (
          <motion.div
            key={i}
            className="absolute w-1 h-1 bg-white/10 rounded-full"
            style={{
              left: `${Math.random() * 100}%`,
              top: `${Math.random() * 100}%`
            }}
            animate={{
              y: [0, -30, 0],
              opacity: [0.1, 0.6, 0.1],
              scale: [1, 2, 1]
            }}
            transition={{
              duration: 6 + Math.random() * 4,
              repeat: Infinity,
              delay: Math.random() * 8,
              ease: "easeInOut"
            }}
          />
        ))}
      </div>

      <div className="relative z-10 flex items-center justify-center min-h-screen p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="max-w-2xl w-full"
        >
          {/* Main Card */}
          <div className="backdrop-blur-xl bg-white/10 border border-white/15 rounded-2xl shadow-lg p-10 text-center">
            {/* Icon */}
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.3, type: "spring", stiffness: 200 }}
              className="relative mx-auto mb-8"
            >
             <div className="w-24 h-24 bg-gradient-to-br from-amber-500 to-orange-600 
                          rounded-full flex items-center justify-center shadow-lg mx-auto">
                <Clock className="w-12 h-12 text-white" />
              </div>
            </motion.div>

            {/* Header */}
            <motion.h1 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.6 }}
              className="text-4xl font-bold text-white drop-shadow-lg mb-4"
            >
              Organization Under Review
            </motion.h1>
            
            <motion.p 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="text-white/80 text-lg mb-8 leading-relaxed"
              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.45)' }}
            >
              Your organization "<strong>{data.organization_name}</strong>" has been submitted for review. 
              We'll notify you once it's approved and you can access your dashboard.
            </motion.p>

            {/* Details Card */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.6, duration: 0.6 }}
              className="backdrop-blur-xl bg-white/10 border border-white/15 rounded-2xl shadow-lg p-6 mb-8"
            >
              <div className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-white/70 font-medium">Organization:</span>
                  <span className="text-white font-semibold">{data.organization_name}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/70 font-medium">Submitted:</span>
                  <span className="text-white font-semibold">{timeElapsed}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-white/70 font-medium">Status:</span>
                  <span className="inline-flex items-center gap-2 px-3 py-1 bg-amber-500/20 text-amber-300 
                               border border-amber-400/50 rounded-full text-sm font-semibold">
                    <motion.div
                      animate={{ scale: [1, 1.2, 1] }}
                      transition={{ duration: 2, repeat: Infinity }}
                      className="w-2 h-2 bg-amber-400 rounded-full"
                    />
                    Pending Review
                  </span>
                </div>
              </div>
            </motion.div>

            {/* Action Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6 }}
              className="flex flex-col sm:flex-row gap-4 justify-center mb-8"
            >
              <motion.button 
                onClick={() => window.location.reload()} 
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 px-6 py-3 backdrop-blur-xl bg-white/10 
                         border border-white/15 text-white hover:bg-white/15 hover:scale-[1.02] 
                         rounded-xl transition-all duration-200 font-semibold"
              >
                <RefreshCcw className="w-5 h-5" />
                Check Status
              </motion.button>
              
              <motion.a 
                href="mailto:support@clearvoice.com?subject=Organization Approval - Review Status"
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 
                         text-white rounded-xl hover:from-blue-700 hover:to-indigo-700 
                         transition-all duration-200 shadow-lg hover:shadow-xl font-semibold"
              >
                <Mail className="w-5 h-5" />
                Contact Support
              </motion.a>

              <motion.button 
                onClick={handleSignOut} 
                whileHover={{ scale: 1.05, y: -2 }}
                whileTap={{ scale: 0.95 }}
                className="flex items-center gap-2 px-6 py-3 backdrop-blur-xl bg-red-600/20 
                         border border-red-500/30 text-red-300 hover:bg-red-600/30 hover:scale-[1.02] 
                         rounded-xl transition-all duration-200 font-semibold"
              >
                <LogOut className="w-5 h-5" />
                Sign Out
              </motion.button>
            </motion.div>

            {/* Timeline */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8, duration: 0.6 }}
              className="backdrop-blur-xl bg-white/10 border border-white/15 rounded-2xl shadow-lg p-6"
            >
              <h3 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
                <CheckCircle2 className="w-6 h-6 text-blue-400" />
                What happens next?
              </h3>
              
              <div className="space-y-4 text-left">
                {[
                  'Our team reviews your organization details',
                  'We verify your business information',
                  'You receive email notification of approval',
                  'Full dashboard access is granted'
                ].map((step, index) => (
                  <motion.div
                    key={index}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.9 + index * 0.1, duration: 0.4 }}
                    className="flex items-center gap-4"
                  >
                    <div className="w-8 h-8 bg-gradient-to-r from-blue-500 to-indigo-600 
                                 rounded-full flex items-center justify-center text-white 
                                 font-bold text-sm shadow-lg">
                      {index + 1}
                    </div>
                    <span className="text-white/90 font-medium">{step}</span>
                  </motion.div>
                ))}
              </div>
              
              <motion.p 
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.4, duration: 0.6 }}
                className="text-white/60 text-sm mt-6 text-center italic"
              >
                This process typically takes less than 24 hours.
              </motion.p>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}