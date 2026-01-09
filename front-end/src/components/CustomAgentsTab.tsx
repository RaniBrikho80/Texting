import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Bot,
  Zap,
  Crown,
  ArrowRight,
  CheckCircle2,
  Users,
  Headphones,
  MessageSquare,
  Shield,
  TrendingUp,
  Star,
  Plus,
  Loader2,
  RefreshCcw
} from 'lucide-react';
import { useOrganization } from '../lib/context';
import axios from '../lib/axiosConfig';
import { ReceptionistCreationWizard } from './ReceptionistCreationWizard';

interface CustomAgent {
  id: string;
  name: string;
  agent_type: string;
  status: string;
  configuration_status: string;
  created_at: string;
  total_calls: number;
  phone_number?: string;
}

export function CustomAgentsTab() {
  const { organization } = useOrganization();
  const [customAgents, setCustomAgents] = useState<CustomAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);
  const [mousePosition, setMousePosition] = useState({ x: 50, y: 50 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      setMousePosition({
        x: (e.clientX / window.innerWidth) * 100,
        y: (e.clientY / window.innerHeight) * 100,
      });
    };
    window.addEventListener("mousemove", handleMouseMove);
    return () => window.removeEventListener("mousemove", handleMouseMove);
  }, []);

  useEffect(() => {
    if (organization?.id) {
      fetchCustomAgents();
    }
  }, [organization?.id]);

  const fetchCustomAgents = async () => {
    if (!organization?.id) return;
    
    try {
      setLoading(true);
      const token = localStorage.getItem('jwt_token');
      const response = await axios.get('/api/v1/ai-agents', {
        params: { agent_type: 'custom' },
        headers: {
          Authorization: `Bearer ${token}`,
          'X-Organization-ID': organization.id
        }
      });
      
      if (response.data.status === 'success') {
        setCustomAgents(response.data.agents || []);
      }
    } catch (error) {
      console.error('Error fetching custom agents:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleStartWizard = () => {
    setShowWizard(true);
  };

  const handleWizardSuccess = (_agent: any) => {
    setShowWizard(false);
    fetchCustomAgents();
  };

  const benefits = [
    {
      icon: Bot,
      title: 'Specialized Training',
      description: 'AI trained specifically for your industry and use case',
      gradient: 'from-violet-500 to-purple-600'
    },
    {
      icon: MessageSquare,
      title: 'Custom Personality',
      description: 'Unique voice and conversation style that matches your brand',
      gradient: 'from-blue-500 to-cyan-600'
    },
    {
      icon: Shield,
      title: 'Advanced Scenarios',
      description: 'Handle complex situations with intelligent escalation',
      gradient: 'from-emerald-500 to-teal-600'
    },
    {
      icon: TrendingUp,
      title: 'Continuous Optimization',
      description: 'Our team fine-tunes your agent based on real call data',
      gradient: 'from-amber-500 to-orange-600'
    }
  ];

  const useCases = [
    { name: 'Customer Service', icon: Headphones, description: 'Handle support inquiries with empathy' },
    { name: 'Technical Support', icon: Zap, description: 'Guide users through complex troubleshooting' },
    { name: 'Appointment Booking', icon: Users, description: 'Smart scheduling with calendar integration' },
    { name: 'Order Processing', icon: CheckCircle2, description: 'Take orders and answer product questions' }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-amber-500 animate-spin" />
      </div>
    );
  }

  return (
    <>
      <div 
        className="min-h-screen relative"
        style={{
          background: `radial-gradient(ellipse at ${mousePosition.x}% ${mousePosition.y}%, rgba(245, 158, 11, 0.08) 0%, transparent 50%)`
        }}
      >
        {/* Hero Section - Always visible */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-gradient-to-br from-slate-800/80 via-slate-800/60 to-amber-900/20 backdrop-blur-xl 
                   rounded-3xl border border-amber-500/20 p-8 sm:p-12 mb-8 relative overflow-hidden"
        >
          {/* Animated gradient orbs */}
          <motion.div
            className="absolute -top-20 -right-20 w-80 h-80 rounded-full opacity-30 blur-3xl"
            style={{ background: 'radial-gradient(circle, #f59e0b 0%, transparent 70%)' }}
            animate={{ scale: [1, 1.2, 1], opacity: [0.2, 0.4, 0.2] }}
            transition={{ duration: 6, repeat: Infinity }}
          />
          <motion.div
            className="absolute -bottom-20 -left-20 w-60 h-60 rounded-full opacity-20 blur-3xl"
            style={{ background: 'radial-gradient(circle, #ea580c 0%, transparent 70%)' }}
            animate={{ scale: [1.2, 1, 1.2], opacity: [0.15, 0.3, 0.15] }}
            transition={{ duration: 8, repeat: Infinity }}
          />

          <div className="relative z-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-4">
                <motion.div
                  animate={{ rotate: [0, 5, -5, 0] }}
                  transition={{ duration: 4, repeat: Infinity }}
                  className="w-16 h-16 bg-gradient-to-br from-amber-500 to-orange-600 rounded-2xl 
                           flex items-center justify-center shadow-lg shadow-amber-500/25"
                >
                  <Sparkles className="w-8 h-8 text-white" />
                </motion.div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-3xl sm:text-4xl font-bold text-white">Custom AI Agents</h2>
                    <span className="flex items-center gap-1 px-2 py-1 bg-gradient-to-r from-amber-500/20 to-orange-500/20 
                                   border border-amber-500/30 rounded-full text-amber-400 text-xs font-bold uppercase">
                      <Crown className="w-3 h-3" />
                      Pro
                    </span>
                  </div>
                  <p className="text-amber-200/60 text-sm mt-1">Tailored AI experiences built for your unique needs</p>
                </div>
              </div>

              <p className="text-lg text-slate-300 mb-6 max-w-xl leading-relaxed">
                Go beyond standard receptionists. Our team works with you to create <span className="text-amber-400 font-semibold">custom-trained AI agents</span> that 
                understand your business inside and out, handling specialized conversations with the expertise of your best employees.
              </p>

              <div className="flex flex-wrap gap-3">
                <motion.button
                  onClick={handleStartWizard}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="group flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-emerald-500 to-green-600 
                           hover:from-emerald-400 hover:to-green-500 text-white rounded-xl font-bold text-lg
                           shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 transition-all duration-300"
                >
                  <Plus className="w-5 h-5" />
                  Create Custom Agent
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </motion.button>
                
                {customAgents.length > 0 && (
                  <motion.button
                    onClick={fetchCustomAgents}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="flex items-center gap-2 px-6 py-4 bg-slate-700/50 hover:bg-slate-600/50 
                             text-slate-300 hover:text-white border border-slate-600/50 rounded-xl font-medium
                             transition-all duration-200"
                  >
                    <RefreshCcw className="w-4 h-4" />
                    Refresh
                  </motion.button>
                )}
              </div>
            </div>

            {/* Stats or testimonial */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 }}
              className="bg-slate-900/50 backdrop-blur-sm rounded-2xl p-6 border border-amber-500/20 min-w-[280px]"
            >
              <div className="flex items-center gap-2 mb-4">
                {[1, 2, 3, 4, 5].map((star) => (
                  <Star key={star} className="w-5 h-5 text-amber-400 fill-amber-400" />
                ))}
              </div>
              <p className="text-slate-300 text-sm italic mb-4">
                "Our custom agent handles technical support calls better than most of our junior staff. 
                The AI understands our product inside and out."
              </p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-gradient-to-br from-amber-500 to-orange-600 rounded-full flex items-center justify-center">
                  <span className="text-white font-bold text-sm">JM</span>
                </div>
                <div>
                  <p className="text-white font-medium text-sm">James Mitchell</p>
                  <p className="text-slate-400 text-xs">CTO, TechFlow Solutions</p>
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>

        {/* Existing Custom Agents List */}
        {customAgents.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="mb-8"
          >
            <h3 className="text-xl font-bold text-white mb-4 flex items-center gap-2">
              <Bot className="w-5 h-5 text-amber-400" />
              Your Custom Agents
            </h3>
            <div className="grid gap-4">
              {customAgents.map((agent, index) => (
                <motion.div
                  key={agent.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.1 }}
                  className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6
                           hover:border-amber-500/30 transition-all duration-300"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl 
                                    flex items-center justify-center">
                        <Sparkles className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h4 className="text-white font-semibold">{agent.name}</h4>
                        <p className="text-slate-400 text-sm">
                          {agent.phone_number || 'No phone assigned'} • {agent.total_calls || 0} calls
                        </p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                      agent.configuration_status === 'approved' 
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : agent.configuration_status === 'pending_review'
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        : 'bg-slate-600/50 text-slate-400 border border-slate-500/30'
                    }`}>
                      {agent.configuration_status === 'approved' ? 'Live' : 
                       agent.configuration_status === 'pending_review' ? 'In Review' : 'Draft'}
                    </span>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}

        {/* Benefits Grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="mb-8"
        >
          <h3 className="text-xl font-bold text-white mb-6 text-center">Why Choose Custom Agents?</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {benefits.map((benefit, index) => (
              <motion.div
                key={benefit.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 + index * 0.1 }}
                whileHover={{ y: -5, scale: 1.02 }}
                className="bg-slate-800/50 backdrop-blur-xl rounded-2xl border border-slate-700/50 p-6
                         hover:border-amber-500/30 transition-all duration-300 group"
              >
                <div className={`w-12 h-12 bg-gradient-to-br ${benefit.gradient} rounded-xl 
                              flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <benefit.icon className="w-6 h-6 text-white" />
                </div>
                <h4 className="text-white font-semibold mb-2">{benefit.title}</h4>
                <p className="text-slate-400 text-sm">{benefit.description}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Use Cases */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-slate-800/30 backdrop-blur-xl rounded-3xl border border-slate-700/50 p-8"
        >
          <h3 className="text-xl font-bold text-white mb-6 text-center">Popular Use Cases</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {useCases.map((useCase, index) => (
              <motion.div
                key={useCase.name}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.6 + index * 0.1 }}
                className="flex items-center gap-3 p-4 bg-slate-700/30 rounded-xl border border-slate-600/30
                         hover:border-emerald-500/30 hover:bg-slate-700/50 transition-all duration-200 cursor-pointer"
                onClick={handleStartWizard}
              >
                <div className="w-10 h-10 bg-emerald-500/10 rounded-lg flex items-center justify-center">
                  <useCase.icon className="w-5 h-5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-white font-medium text-sm">{useCase.name}</p>
                  <p className="text-slate-400 text-xs">{useCase.description}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Bottom CTA */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="mt-8 text-center"
          >
            <p className="text-slate-400 mb-4">
              Ready to create an AI agent that truly understands your business?
            </p>
            <motion.button
              onClick={handleStartWizard}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex items-center gap-2 px-8 py-3 bg-gradient-to-r from-emerald-500 to-green-600 
                       text-white rounded-xl font-semibold shadow-lg shadow-emerald-500/25 
                       hover:shadow-emerald-500/40 transition-all duration-300"
            >
              <Sparkles className="w-5 h-5" />
              Start Building Your Custom Agent
            </motion.button>
          </motion.div>
        </motion.div>
      </div>

      {/* Custom Agent Creation Wizard */}
      <AnimatePresence>
        {showWizard && organization && (
          <ReceptionistCreationWizard
            organization={organization}
            agentType="custom"
            onClose={() => setShowWizard(false)}
            onSuccess={handleWizardSuccess}
          />
        )}
      </AnimatePresence>
    </>
  );
}
