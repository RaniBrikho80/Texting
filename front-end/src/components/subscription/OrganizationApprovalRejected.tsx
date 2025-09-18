import React from 'react';
import { motion } from 'framer-motion';
import { XCircle, Mail, RefreshCcw, AlertCircle, Sparkles, Phone, MessageSquare } from 'lucide-react';

interface OrganizationApprovalRejectedProps {
  data: {
    organization_name: string;
    rejection_reason: string;
    organization_id: string;
  };
}

export function OrganizationApprovalRejected({ data }: OrganizationApprovalRejectedProps) {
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
              <div className="w-24 h-24 bg-gradient-to-br from-red-500 to-rose-600 
                           rounded-full flex items-center justify-center shadow-lg">
                <XCircle className="w-12 h-12 text-white" />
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
                className="absolute -top-2 -right-2 w-8 h-8 bg-gradient-to-r from-amber-400 to-orange-500 
                         rounded-full flex items-center justify-center shadow-lg"
              >
                <AlertCircle className="w-4 h-4 text-white" />
              </motion.div>
            </motion.div>

            {/* Header */}
            <motion.h1 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4, duration: 0.6 }}
              className="text-4xl font-bold text-white drop-shadow-lg mb-4"
            >
              Organization Approval Required
            </motion.h1>
            
            <motion.p 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="text-white/80 text-lg mb-8 leading-relaxed"
              style={{ textShadow: '0 1px 2px rgba(0,0,0,0.45)' }}
            >
              Your organization "<strong>{data.organization_name}</strong>" requires additional 
              review before we can grant access.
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
                  <span className="text-white/70 font-medium">Status:</span>
                  <span className="inline-flex items-center gap-2 px-3 py-1 bg-red-500/20 text-red-300 
                               border border-red-400/50 rounded-full text-sm font-semibold">
                    <XCircle className="w-4 h-4" />
                    Needs Review
                  </span>
                </div>
                {data.rejection_reason && (
                  <div className="flex flex-col gap-2 pt-4 border-t border-white/10">
                    <span className="text-white/70 font-medium text-left">Details:</span>
                    <div className="text-white/90 text-sm bg-red-500/10 border border-red-400/30 
                                  rounded-lg p-3 text-left">
                      {data.rejection_reason}
                    </div>
                  </div>
                )}
              </div>
            </motion.div>

            {/* Action Buttons */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7, duration: 0.6 }}
              className="flex flex-col sm:flex-row gap-4 justify-center mb-8"
            >
              <motion.a 
                href={`mailto:support@clearvoice.com?subject=Organization Approval - ${encodeURIComponent(data.organization_name)}`}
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
            </motion.div>

            {/* Help Section */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.8, duration: 0.6 }}
              className="backdrop-blur-xl bg-white/10 border border-white/15 rounded-2xl shadow-lg p-6"
            >
              <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
                <Mail className="w-6 h-6 text-blue-400" />
                Need Help?
              </h3>
              
              <p className="text-white/80 mb-4 leading-relaxed">
                Our support team is ready to help you resolve any issues with your 
                organization approval. Please contact us for assistance.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="flex items-center gap-2 p-3 bg-white/5 rounded-lg border border-white/10">
                  <Mail className="w-4 h-4 text-blue-400" />
                  <div>
                    <div className="text-white font-medium">Email</div>
                    <div className="text-white/60">support@clearvoice.com</div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2 p-3 bg-white/5 rounded-lg border border-white/10">
                  <Phone className="w-4 h-4 text-emerald-400" />
                  <div>
                    <div className="text-white font-medium">Phone</div>
                    <div className="text-white/60">1-800-CLEARVOICE</div>
                  </div>
                </div>
                
                <div className="flex items-center gap-2 p-3 bg-white/5 rounded-lg border border-white/10">
                  <MessageSquare className="w-4 h-4 text-purple-400" />
                  <div>
                    <div className="text-white font-medium">Live Chat</div>
                    <div className="text-white/60">9 AM - 5 PM EST</div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}