import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Bot, PhoneIncoming, Megaphone, ArrowRight, Sparkles, Users, Target, Zap, Phone, MessageSquare, BarChart3, Crown, Shield, CheckCircle2, Building2 } from 'lucide-react';
import { ServiceType } from '../../types/subscription';

interface ServiceTypeSelectorProps {
  onServiceSelect: (service: ServiceType) => void;
  selectedService: ServiceType | null;
}

// TEMPORARILY DISABLED: custom_agents and outbound - only receptionist and enterprise available for now
const services: ServiceType[] = [
  {
    id: 'receptionist',
    name: 'AI Receptionist',
    tagline: 'Never Miss a Call Again',
    description: 'Your 24/7 professional virtual receptionist that handles calls, takes messages, and routes customers intelligently.',
    icon: Bot,
    color: {
      primary: '#3B82F6',
      secondary: '#1D4ED8',
      gradient: 'from-blue-500 to-blue-600',
      bg: 'from-blue-50 to-blue-100/50'
    },
    benefits: [
      '24/7 availability - never miss a call',
      'Professional greeting and call handling',
      'Intelligent call routing and screening',
      'Message taking and appointment scheduling',
      'Seamless transfer to your team'
    ],
    useCases: [
      'Medical practices and clinics',
      'Professional services',
      'Real estate agencies',
      'Small business operations'
    ]
  },
  {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'Custom Solutions for Large Organizations',
    description: 'Tailored AI communication solutions with dedicated support, custom integrations, and enterprise-grade security for organizations with high-volume needs.',
    icon: Building2,
    color: {
      primary: '#F59E0B',
      secondary: '#D97706',
      gradient: 'from-amber-500 to-amber-600',
      bg: 'from-amber-50 to-amber-100/50'
    },
    benefits: [
      'Unlimited calls and usage',
      'Dedicated account manager',
      'Custom AI training and workflows',
      'Enterprise-grade security & compliance',
      'Priority 24/7 support with SLA',
      'On-premise deployment options'
    ],
    useCases: [
      'Large enterprises',
      'High-volume call centers',
      'Multi-location businesses',
      'Regulated industries'
    ],
    isEnterprise: true
  }
];

const containerVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: {
      duration: 0.6,
      staggerChildren: 0.1
    }
  }
};

const cardVariants = {
  initial: { opacity: 0, y: 30, scale: 0.95 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.5,
      ease: [0.22, 1, 0.36, 1]
    }
  },
  hover: {
    y: -8,
    scale: 1.02,
    transition: {
      duration: 0.2,
      ease: [0.22, 1, 0.36, 1]
    }
  }
};

export function ServiceTypeSelector({ onServiceSelect, selectedService }: ServiceTypeSelectorProps) {
  const [hoveredService, setHoveredService] = useState<string | null>(null);

  return (
    <motion.div
      variants={containerVariants}
      initial="initial"
      animate="animate"
      className="space-y-12"
    >
      {/* Hero Section */}
      <div className="text-center space-y-6">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-4"
        >
          <div className="flex items-center justify-center gap-3 mb-6">
            <h1 className="text-3xl font-bold text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">
              Choose Your AI Service
            </h1>
          </div>
          
          <p className="text-xl text-white/90 max-w-3xl mx-auto leading-relaxed drop-shadow-md">
            Select the AI communication service that best fits your business needs. 
            Each service is designed to solve specific challenges and scale with your growth.
          </p>
        </motion.div>

      </div>

      {/* Service Cards - 2 cards centered */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
        {services.map((service, index) => {
          const Icon = service.icon;
          const isHovered = hoveredService === service.id;
          const isEnterpriseCard = (service as any).isEnterprise === true;
          
          return (
            <motion.div
              key={service.id}
              variants={cardVariants}
              whileHover="hover"
              onHoverStart={() => setHoveredService(service.id)}
              onHoverEnd={() => setHoveredService(null)}
              onClick={() => onServiceSelect(service)}
              className={`relative group cursor-pointer ${isEnterpriseCard ? 'md:col-span-2 lg:col-span-1' : ''}`}
            >
              {/* Card Background */}
              <div className={`relative overflow-hidden rounded-3xl 
                            border-2 border-white/30 shadow-2xl hover:shadow-3xl 
                            bg-white/15 backdrop-blur-xl hover:bg-white/20
                            transition-all duration-300 p-8`}>
                
                {/* Animated Background Pattern */}
                <div className="absolute inset-0 opacity-20">
                  <div className={`absolute inset-0 bg-gradient-to-br ${service.color.gradient}`} />
                  {Array.from({ length: 3 }).map((_, i) => (
                    <motion.div
                      key={i}
                      className="absolute rounded-full"
                      style={{
                        background: service.color.primary,
                        width: `${80 + i * 40}px`,
                        height: `${80 + i * 40}px`,
                        right: `-${40 + i * 20}px`,
                        top: `${20 + i * 30}%`,
                      }}
                      animate={isHovered ? {
                        scale: [1, 1.1, 1],
                        opacity: [0.1, 0.2, 0.1]
                      } : {}}
                      transition={{ duration: 2, repeat: Infinity }}
                    />
                  ))}
                </div>

                {/* Content */}
                <div className="relative z-10 space-y-6">
                  {/* Header */}
                  <div className="space-y-4">
                    <motion.div
                      className={`w-16 h-16 rounded-2xl bg-gradient-to-br ${service.color.gradient} 
                               flex items-center justify-center shadow-lg`}
                      whileHover={{ scale: 1.1, rotate: 5 }}
                    >
                      <Icon className="w-8 h-8 text-white" />
                    </motion.div>
                    
                    <div>
                      <h3 className="text-2xl font-bold text-white drop-shadow-lg mb-2">
                        {service.name}
                      </h3>
                      <p className="text-lg font-semibold text-white/90 drop-shadow-md mb-3">
                        {service.tagline}
                      </p>
                      <p className="text-white/80 leading-relaxed drop-shadow-sm">
                        {service.description}
                      </p>
                    </div>
                  </div>

                  {/* Key Benefits */}
                  <div className="space-y-3">
                    <h4 className="font-semibold text-white drop-shadow-md flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-yellow-500" />
                      Key Benefits
                    </h4>
                    <ul className="space-y-2">
                      {service.benefits.slice(0, 3).map((benefit, idx) => (
                        <motion.li
                          key={idx}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: 0.1 * idx + 0.3 }}
                          className="flex items-start gap-3 text-sm text-white/80 drop-shadow-sm"
                        >
                          <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" />
                          <span>{benefit}</span>
                        </motion.li>
                      ))}
                    </ul>
                  </div>

                  {/* CTA */}
                  <motion.div
                    className="pt-4"
                    whileHover={{ scale: 1.02 }}
                  >
                    <div className={`px-6 py-3 text-center rounded-xl font-semibold shadow-lg 
                                  transition-all duration-200 bg-gradient-to-r ${service.color.gradient} text-white hover:shadow-xl`}>
                      {isEnterpriseCard ? (
                        <>
                          <Crown className="w-4 h-4 inline-block mr-2" />
                          <span>Contact Sales</span>
                        </>
                      ) : (
                        <>
                          <span>Choose {service.name}</span>
                          <ArrowRight className="w-4 h-4 inline-block ml-2" />
                        </>
                      )}
                    </div>
                  </motion.div>
                </div>

                {/* Hover Effect Overlay */}
                <motion.div
                  className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent 
                           opacity-0 group-hover:opacity-100 transition-opacity duration-300 rounded-3xl"
                />
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Additional Info Section */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: 0.8 }}
        className="text-center space-y-6 mt-16 relative z-20"
      >
        <div className="bg-white/20 backdrop-blur-xl rounded-2xl border border-white/30 
                      p-8 shadow-lg max-w-3xl mx-auto">
          <h3 className="text-xl font-bold text-white mb-4">
            Not sure which service is right for you?
          </h3>
          <p className="text-white/90 mb-6 leading-relaxed">
            Our AI solutions are designed to work together. Many businesses start with one service 
            and expand to others as they grow. You can always add more services later.
          </p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm max-w-2xl mx-auto">
            <div className="text-center p-4 bg-blue-500/20 backdrop-blur-sm rounded-xl border border-blue-400/30">
              <Phone className="w-6 h-6 text-blue-400 mx-auto mb-2" />
              <div className="font-semibold text-blue-100">AI Receptionist</div>
              <div className="text-blue-200">Perfect for call management</div>
            </div>
            <div className="text-center p-4 bg-amber-500/20 backdrop-blur-sm rounded-xl border border-amber-400/30">
              <Building2 className="w-6 h-6 text-amber-400 mx-auto mb-2" />
              <div className="font-semibold text-amber-100">Enterprise Solutions</div>
              <div className="text-amber-200">Custom high-volume needs</div>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}