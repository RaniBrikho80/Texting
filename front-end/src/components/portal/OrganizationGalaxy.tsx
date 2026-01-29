import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Filter, Zap, Building2, TrendingUp, Users, DollarSign, Activity } from 'lucide-react';
import { OrganizationMetrics } from '../../types';

interface OrganizationGalaxyProps {
  organizations: OrganizationMetrics[];
  onOrganizationSelect: (organization: OrganizationMetrics) => void;
  selectedOrganization: OrganizationMetrics | null;
  loading?: boolean;
}

interface StarField {
  id: number;
  x: number;
  y: number;
  size: number;
  opacity: number;
  twinkleDelay: number;
}

const generateStarField = (count: number): StarField[] => {
  return Array.from({ length: count }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    y: Math.random() * 100,
    size: Math.random() * 2 + 1,
    opacity: Math.random() * 0.8 + 0.2,
    twinkleDelay: Math.random() * 5
  }));
};

const getOrganizationColor = (org: OrganizationMetrics): string => {
  const colors = {
    'mortgage': '#6366F1', // Indigo
    'marijuana_dispensary': '#10B981', // Emerald
    'hiring': '#F59E0B', // Amber
    'default': '#8B5CF6' // Purple
  };
  return colors[org.organization_type as keyof typeof colors] || colors.default;
};

const getOrganizationSize = (org: OrganizationMetrics): number => {
  // Size based on MRR - larger organizations get bigger planets
  const baseSize = 40;
  const sizeMultiplier = Math.min(org.monthly_recurring_revenue / 10000, 3);
  return baseSize + (sizeMultiplier * 20);
};

export function OrganizationGalaxy({ 
  organizations, 
  onOrganizationSelect, 
  selectedOrganization,
  loading = false 
}: OrganizationGalaxyProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [hoveredOrg, setHoveredOrg] = useState<string | null>(null);
  const [stars] = useState(() => generateStarField(200));
  const galaxyRef = useRef<HTMLDivElement>(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (galaxyRef.current) {
        const rect = galaxyRef.current.getBoundingClientRect();
        setMousePosition({
          x: (e.clientX - rect.left) / rect.width,
          y: (e.clientY - rect.top) / rect.height
        });
      }
    };

    const galaxy = galaxyRef.current;
    if (galaxy) {
      galaxy.addEventListener('mousemove', handleMouseMove);
      return () => galaxy.removeEventListener('mousemove', handleMouseMove);
    }
  }, []);

  const filteredOrganizations = organizations.filter(org => {
    const matchesSearch = org.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesFilter = filterType === 'all' || org.organization_type === filterType;
    return matchesSearch && matchesFilter;
  });

  // Position organizations in a spiral galaxy pattern
  const positionedOrganizations = filteredOrganizations.map((org, index) => {
    const angle = (index / filteredOrganizations.length) * Math.PI * 4; // Multiple spiral arms
    const radius = 20 + (index / filteredOrganizations.length) * 35; // Spiral outward
    const spiralArm = index % 3; // 3 spiral arms
    const armOffset = (spiralArm * Math.PI * 2) / 3;
    
    return {
      ...org,
      position: {
        x: 50 + Math.cos(angle + armOffset) * radius,
        y: 50 + Math.sin(angle + armOffset) * radius,
        z: 0
      },
      color: getOrganizationColor(org),
      size: getOrganizationSize(org)
    };
  });

  const organizationTypes = ['all', 'mortgage', 'marijuana_dispensary', 'hiring'];

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        duration: 1,
        staggerChildren: 0.1
      }
    }
  };

  const planetVariants = {
    hidden: { 
      scale: 0, 
      opacity: 0,
      rotateY: -180
    },
    visible: {
      scale: 1,
      opacity: 1,
      rotateY: 0,
      transition: {
        type: "spring",
        stiffness: 200,
        damping: 20,
        duration: 0.8
      }
    },
    hover: {
      scale: 1.2,
      z: 50,
      boxShadow: "0 20px 40px rgba(0,0,0,0.3)",
      transition: {
        type: "spring",
        stiffness: 400,
        damping: 10
      }
    }
  };

  if (loading) {
    return (
      <div className="relative h-[800px] bg-gradient-to-b from-slate-900 via-purple-900/20 to-slate-900 rounded-3xl overflow-hidden">
        <div className="absolute inset-0 flex items-center justify-center">
          <motion.div
            animate={{
              rotate: 360,
              scale: [1, 1.1, 1]
            }}
            transition={{
              rotate: { duration: 2, repeat: Infinity, ease: "linear" },
              scale: { duration: 1.5, repeat: Infinity, ease: "easeInOut" }
            }}
            className="w-16 h-16 border-4 border-transparent border-t-cyan-400 border-r-purple-400 rounded-full"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Galaxy Controls */}
      <div className="flex items-center justify-between p-6 surface-card 
                    backdrop-blur-xl rounded-2xl border border-theme">
        <div className="flex items-center gap-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-theme-tertiary" />
            <input
              type="text"
              placeholder="Search organizations across the galaxy..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 py-3 bg-white dark:bg-slate-700/50 border border-theme rounded-xl 
                       text-theme-primary placeholder-slate-400 focus:border-cyan-400 focus:outline-none
                       transition-all duration-300 w-80"
            />
          </div>
          
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="px-4 py-3 bg-white dark:bg-slate-700/50 border border-theme rounded-xl 
                     text-theme-primary focus:border-cyan-400 focus:outline-none
                     transition-all duration-300"
          >
            {organizationTypes.map(type => (
              <option key={type} value={type} className="bg-white dark:bg-slate-700">
                {type === 'all' ? 'All Types' : type.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}
              </option>
            ))}
          </select>
        </div>
        
        <div className="flex items-center gap-3">
          <div className="text-theme-secondary text-sm">
            {filteredOrganizations.length} organization{filteredOrganizations.length !== 1 ? 's' : ''} discovered
          </div>
          <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse shadow-lg shadow-green-400/50" />
        </div>
      </div>

      {/* Galaxy Visualization */}
      <div 
        ref={galaxyRef}
        className="relative h-[800px] bg-gradient-to-b from-slate-900 via-purple-900/20 to-slate-900 
                 rounded-3xl overflow-hidden border border-slate-700/50 shadow-2xl"
        style={{
          background: `
            radial-gradient(ellipse at center, rgba(124, 58, 237, 0.1) 0%, transparent 70%),
            radial-gradient(ellipse at 20% 80%, rgba(59, 130, 246, 0.1) 0%, transparent 50%),
            radial-gradient(ellipse at 80% 20%, rgba(236, 72, 153, 0.1) 0%, transparent 50%),
            linear-gradient(to bottom, #0f172a, #1e293b)
          `
        }}
      >
        {/* Animated Star Field */}
        <div className="absolute inset-0">
          {stars.map((star) => (
            <motion.div
              key={star.id}
              className="absolute w-1 h-1 bg-white rounded-full"
              style={{
                left: `${star.x}%`,
                top: `${star.y}%`,
                width: `${star.size}px`,
                height: `${star.size}px`
              }}
              animate={{
                opacity: [star.opacity, star.opacity * 0.3, star.opacity],
                scale: [1, 1.2, 1]
              }}
              transition={{
                duration: 3 + Math.random() * 2,
                repeat: Infinity,
                delay: star.twinkleDelay,
                ease: "easeInOut"
              }}
            />
          ))}
        </div>

        {/* Nebula Effects */}
        <div className="absolute inset-0 opacity-30">
          <motion.div
            className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(124, 58, 237, 0.3) 0%, transparent 70%)',
              filter: 'blur(60px)'
            }}
            animate={{
              scale: [1, 1.2, 1],
              opacity: [0.3, 0.5, 0.3]
            }}
            transition={{
              duration: 8,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
          
          <motion.div
            className="absolute bottom-1/4 right-1/4 w-80 h-80 rounded-full"
            style={{
              background: 'radial-gradient(circle, rgba(59, 130, 246, 0.25) 0%, transparent 70%)',
              filter: 'blur(50px)'
            }}
            animate={{
              scale: [1.2, 1, 1.2],
              opacity: [0.25, 0.4, 0.25]
            }}
            transition={{
              duration: 10,
              repeat: Infinity,
              ease: "easeInOut"
            }}
          />
        </div>

        {/* Galaxy Center */}
        <motion.div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"
          animate={{
            rotate: 360
          }}
          transition={{
            duration: 60,
            repeat: Infinity,
            ease: "linear"
          }}
        >
          <div className="w-8 h-8 bg-gradient-to-r from-cyan-400 to-purple-500 rounded-full
                        shadow-lg shadow-cyan-400/50 relative">
            <motion.div
              className="absolute inset-0 rounded-full bg-gradient-to-r from-cyan-400 to-purple-500"
              animate={{
                scale: [1, 1.5, 1],
                opacity: [1, 0.5, 1]
              }}
              transition={{
                duration: 2,
                repeat: Infinity,
                ease: "easeInOut"
              }}
            />
          </div>
        </motion.div>

        {/* Organization Planets */}
        <motion.div
          className="absolute inset-0"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          style={{
            transform: `translate(${mousePosition.x * -20}px, ${mousePosition.y * -20}px)`,
            transition: 'transform 2s ease-out'
          }}
        >
          {positionedOrganizations.map((org, index) => (
            <motion.div
              key={org.id}
              className="absolute cursor-pointer group"
              style={{
                left: `${org.position.x}%`,
                top: `${org.position.y}%`,
                transform: 'translate(-50%, -50%)'
              }}
              variants={planetVariants}
              whileHover="hover"
              onHoverStart={() => setHoveredOrg(org.id)}
              onHoverEnd={() => setHoveredOrg(null)}
              onClick={() => onOrganizationSelect(org)}
            >
              {/* Planet Glow */}
              <motion.div
                className="absolute inset-0 rounded-full opacity-50"
                style={{
                  width: `${org.size + 20}px`,
                  height: `${org.size + 20}px`,
                  background: `radial-gradient(circle, ${org.color}40 0%, transparent 70%)`,
                  filter: 'blur(10px)'
                }}
                animate={{
                  scale: hoveredOrg === org.id ? [1, 1.3, 1] : 1,
                  opacity: hoveredOrg === org.id ? [0.5, 0.8, 0.5] : 0.5
                }}
                transition={{
                  duration: 2,
                  repeat: hoveredOrg === org.id ? Infinity : 0,
                  ease: "easeInOut"
                }}
              />

              {/* Planet */}
              <motion.div
                className="relative rounded-full flex items-center justify-center text-white font-bold
                         shadow-2xl border-2 border-white/20 overflow-hidden"
                style={{
                  width: `${org.size}px`,
                  height: `${org.size}px`,
                  background: `
                    radial-gradient(circle at 30% 30%, ${org.color}ff 0%, ${org.color}cc 50%, ${org.color}99 100%),
                    linear-gradient(45deg, ${org.color}aa 0%, ${org.color}dd 100%)
                  `,
                  boxShadow: `
                    inset -10px -10px 20px rgba(0,0,0,0.3),
                    inset 10px 10px 20px rgba(255,255,255,0.1),
                    0 0 30px ${org.color}66
                  `
                }}
                animate={{
                  rotateY: [0, 360],
                }}
                transition={{
                  duration: 20 + index * 2,
                  repeat: Infinity,
                  ease: "linear"
                }}
              >
                {/* Planet Surface Details */}
                <div className="absolute inset-0 rounded-full opacity-30">
                  <div className="absolute top-2 left-3 w-2 h-2 bg-white/40 rounded-full" />
                  <div className="absolute bottom-3 right-2 w-1 h-1 bg-white/30 rounded-full" />
                  <div className="absolute top-1/2 right-1 w-1.5 h-1.5 bg-white/20 rounded-full" />
                </div>

                {/* Organization Icon */}
                <motion.div
                  animate={{
                    rotateY: [360, 0]
                  }}
                  transition={{
                    duration: 20 + index * 2,
                    repeat: Infinity,
                    ease: "linear"
                  }}
                >
                  <Building2 className="w-5 h-5" />
                </motion.div>

                {/* Planet Rings (for larger organizations) */}
                {org.size > 60 && (
                  <motion.div
                    className="absolute inset-0 rounded-full border-2 border-white/20"
                    style={{
                      width: `${org.size + 30}px`,
                      height: `${org.size + 30}px`,
                      left: '-15px',
                      top: '-15px'
                    }}
                    animate={{
                      rotateZ: 360
                    }}
                    transition={{
                      duration: 15,
                      repeat: Infinity,
                      ease: "linear"
                    }}
                  />
                )}
              </motion.div>

              {/* Organization Name Label */}
              <AnimatePresence>
                {hoveredOrg === org.id && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.8 }}
                    className="absolute top-full mt-3 left-1/2 -translate-x-1/2 z-10"
                  >
                    <div className="bg-slate-800/95 backdrop-blur-sm border border-slate-600/50 
                                  rounded-xl px-4 py-3 text-center min-w-max shadow-2xl">
                      <div className="text-white font-medium text-sm">{org.name}</div>
                      <div className="text-slate-400 text-xs mt-1 capitalize">
                        {org.organization_type.replace('_', ' ')}
                      </div>
                      <div className="flex items-center gap-3 mt-2 text-xs">
                        <div className="flex items-center gap-1 text-green-400">
                          <DollarSign className="w-3 h-3" />
                          ${(org.monthly_recurring_revenue / 1000).toFixed(0)}k MRR
                        </div>
                        <div className="flex items-center gap-1 text-blue-400">
                          <Users className="w-3 h-3" />
                          {org.active_users}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Status Indicator */}
              <motion.div
                className="absolute -top-2 -right-2 w-4 h-4 rounded-full border-2 border-slate-800"
                style={{
                  backgroundColor: org.status === 'active' ? '#10B981' : 
                                 org.status === 'suspended' ? '#EF4444' : '#F59E0B'
                }}
                animate={{
                  scale: org.status === 'active' ? [1, 1.2, 1] : 1,
                  opacity: org.status === 'active' ? [1, 0.7, 1] : 0.8
                }}
                transition={{
                  duration: 2,
                  repeat: org.status === 'active' ? Infinity : 0,
                  ease: "easeInOut"
                }}
              />
            </motion.div>
          ))}
        </motion.div>

        {/* Galaxy Info Panel */}
        <div className="absolute bottom-6 left-6 right-6">
          <div className="bg-white/90 dark:bg-slate-800/90 backdrop-blur-xl border border-theme rounded-2xl p-6">
            <div className="grid grid-cols-4 gap-6">
              <div className="text-center">
                <div className="text-2xl font-bold text-theme-primary mb-1">
                  {organizations.length}
                </div>
                <div className="text-theme-secondary text-sm">Total Organizations</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-500 dark:text-green-400 mb-1">
                  {organizations.filter(o => o.status === 'active').length}
                </div>
                <div className="text-theme-secondary text-sm">Active</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-cyan-500 dark:text-cyan-400 mb-1">
                  ${Math.round(organizations.reduce((sum, o) => sum + o.monthly_recurring_revenue, 0) / 1000)}k
                </div>
                <div className="text-theme-secondary text-sm">Total MRR</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-500 dark:text-purple-400 mb-1">
                  {Math.round(organizations.reduce((sum, o) => sum + o.success_rate, 0) / organizations.length)}%
                </div>
                <div className="text-theme-secondary text-sm">Avg Success Rate</div>
              </div>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filteredOrganizations.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center"
            >
              <div className="w-20 h-20 bg-gray-200 dark:bg-slate-700/50 rounded-full flex items-center justify-center mx-auto mb-6
                           border border-theme">
                <Search className="w-10 h-10 text-theme-tertiary" />
              </div>
              <h3 className="text-xl font-bold text-theme-primary mb-2">No Organizations Found</h3>
              <p className="text-theme-secondary max-w-md">
                No organizations match your search criteria. Try adjusting your filters or search terms.
              </p>
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
}