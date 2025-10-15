import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { AIReceptionists } from '../components/AIReceptionists';
import { useOrganization } from '../lib/context';

export function InboundCallingPage() {
  const { organization } = useOrganization();
  const navigate = useNavigate();
  const location = useLocation();
  const openCreateModal = location.state?.openCreateModal;

  // Clear navigation state after reading it to prevent reopening on refresh
  // Wait for organization to be ready before processing
  useEffect(() => {
    if (openCreateModal && organization?.id) {
      navigate(location.pathname, { replace: true });
    }
  }, [openCreateModal, navigate, location.pathname, organization]);
  // Animation variants
  const pageVariants = {
    initial: { 
      opacity: 0,
      x: 20,
      scale: 0.98
    },
    animate: { 
      opacity: 1,
      x: 0,
      scale: 1,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1],
        staggerChildren: 0.1
      }
    },
    exit: {
      opacity: 0,
      x: -20,
      scale: 0.98,
      transition: {
        duration: 0.3,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };

  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="min-h-screen relative overflow-hidden"
      style={{
        background: `
          radial-gradient(ellipse at 30% 20%, rgba(99, 102, 241, 0.15) 0%, transparent 50%),
          linear-gradient(135deg, #0f172a 0%, #1e293b 25%, #334155 50%, #1e293b 75%, #0f172a 100%),
          radial-gradient(ellipse at 70% 80%, rgba(139, 92, 246, 0.1) 0%, transparent 50%),
          radial-gradient(ellipse at 20% 60%, rgba(59, 130, 246, 0.1) 0%, transparent 50%)
        `
      }}
    >
      {/* Floating particles background */}
      <div className="absolute inset-0 overflow-hidden z-0">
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

      <DashboardLayout>
        <div className="px-4 sm:px-6 lg:px-8 relative z-10">
          <AIReceptionists openCreateModal={openCreateModal} />
        </div>
      </DashboardLayout>
    </motion.div>
  );
}

