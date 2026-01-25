import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Mail, Phone, ArrowRight, Sparkles } from 'lucide-react';

interface EnterprisePendingScreenProps {
  onBackToHome?: () => void;
}

export function EnterprisePendingScreen({ onBackToHome }: EnterprisePendingScreenProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-[600px] flex items-center justify-center"
    >
      <div className="max-w-2xl mx-auto text-center space-y-8">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 200, delay: 0.2 }}
          className="relative"
        >
          <div className="w-24 h-24 mx-auto rounded-full bg-gradient-to-br from-amber-500 to-amber-600 
                       flex items-center justify-center shadow-2xl">
            <CheckCircle2 className="w-12 h-12 text-white" />
          </div>
          <motion.div
            className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-green-500 flex items-center justify-center"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.5 }}
          >
            <Sparkles className="w-4 h-4 text-white" />
          </motion.div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="space-y-4"
        >
          <h1 className="text-4xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
            Thank You for Your Interest!
          </h1>
          <p className="text-xl text-white/80 max-w-xl mx-auto leading-relaxed">
            We've received your enterprise inquiry and our team is excited to learn more about your needs.
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-white/10 backdrop-blur-xl rounded-2xl border border-white/20 p-8 space-y-6"
        >
          <h2 className="text-xl font-semibold text-white flex items-center justify-center gap-2">
            <Clock className="w-5 h-5 text-amber-400" />
            What Happens Next?
          </h2>
          
          <div className="grid gap-4 text-left">
            <div className="flex items-start gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-amber-600 dark:text-amber-400 font-bold">1</span>
              </div>
              <div>
                <h3 className="font-semibold text-white">Review & Analysis</h3>
                <p className="text-white/70 text-sm">
                  Our enterprise team will review your requirements and prepare a custom proposal.
                </p>
              </div>
            </div>
            
            <div className="flex items-start gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-amber-600 dark:text-amber-400 font-bold">2</span>
              </div>
              <div>
                <h3 className="font-semibold text-white">Personalized Outreach</h3>
                <p className="text-white/70 text-sm">
                  A dedicated account manager will contact you within 24-48 business hours.
                </p>
              </div>
            </div>
            
            <div className="flex items-start gap-4 p-4 rounded-xl bg-white/5 border border-white/10">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-500/20 flex items-center justify-center flex-shrink-0">
                <span className="text-amber-600 dark:text-amber-400 font-bold">3</span>
              </div>
              <div>
                <h3 className="font-semibold text-white">Custom Demo & Proposal</h3>
                <p className="text-white/70 text-sm">
                  We'll schedule a demo tailored to your use case and present pricing options.
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          className="flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <div className="flex items-center gap-2 text-white/70">
            <Mail className="w-4 h-4" />
            <span className="text-sm">enterprise@lojiq.ai</span>
          </div>
          <div className="hidden sm:block w-1 h-1 rounded-full bg-white/30" />
          <div className="flex items-center gap-2 text-white/70">
            <Phone className="w-4 h-4" />
            <span className="text-sm">+1 (888) LOJIQ-AI</span>
          </div>
        </motion.div>

        {onBackToHome && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
          >
            <button
              onClick={onBackToHome}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl 
                       bg-white/10 hover:bg-white/20 border border-white/20 
                       text-white font-medium transition-all"
            >
              Return to Home
              <ArrowRight className="w-4 h-4" />
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
