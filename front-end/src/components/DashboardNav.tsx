import React, { useState, useRef } from 'react';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { Home, Briefcase, Calendar, FileText, Menu, X, Cable as Cannabis, LayoutDashboard, Users, Star, Bot, Car, Phone, PhoneCall, PhoneIncoming, ChevronDown, ChevronRight, Wrench } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { motion, AnimatePresence } from 'framer-motion';

const allNavItems = [
  {
    path: '/transfers',
    label: 'Dashboard',
    icon: Home,
    description: 'Main dashboard overview',
    featureKey: null
  },
  {
    path: null,
    label: 'AI Calling',
    icon: Phone,
    description: 'AI-based calling solutions',
    featureKey: null,
    isParent: true,
    children: [
      {
        path: '/agentic-calling/outbound',
        label: 'Outbound',
        icon: PhoneCall,
        description: 'Campaign management & dialing',
        featureKey: null
      },
      {
        path: '/agentic-calling/inbound',
        label: 'Inbound',
        icon: PhoneIncoming,
        description: 'AI receptionist management',
        featureKey: null
      }
    ]
  },
  {
    path: '/agent',
    label: 'Agent',
    icon: Bot,
    description: 'The World\'s Best AI Assistant',
    featureKey: null
  },
  {
    path: '/potential-deals',
    label: 'Potential Deals',
    icon: Briefcase,
    description: 'Review AI-identified opportunities',
    featureKey: 'potential_deals'
  },
  {
    path: '/scheduler',
    label: 'Scheduler',
    icon: Calendar,
    description: 'Manage follow-up appointments',
    featureKey: 'scheduler'
  },
  {
    path: '/document-collection',
    label: 'Document Collection',
    icon: FileText,
    description: 'Track required documents',
    featureKey: 'document_collector'
  },
  {
    path: '/dutchie-connect',
    label: 'Dutchie Connect',
    icon: Cannabis,
    description: 'Manage dispensary inventory',
    featureKey: 'dutchie_connect_marijuana_dispensary'
  },
  {
    path: '/loyalty-enrollments',
    label: 'Loyalty',
    icon: Users,
    description: 'Manage loyalty enrollments',
    featureKey: 'loyalty_enrollments_marijuana_dispensary'
  },
  {
    path: '/review-booster',
    label: 'Reviews',
    icon: Star,
    description: 'Manage customer reviews',
    featureKey: 'review_booster_marijuana_dispensary'
  },
  {
    path: '/order-ready-curbside',
    label: 'Curbside',
    icon: Car,
    description: 'Manage curbside pickups',
    featureKey: 'order_ready_curbside_marijuana_dispensary'
  },
  {
    path: '/developer',
    label: 'Developer Tools',
    icon: Wrench,
    description: 'Feature flags & settings',
    featureKey: null,
    isDevelopmentOnly: true
  }
];

interface DashboardNavProps {
  onItemClick?: () => void; // For mobile sidebar closing
  additionalItemsCount?: number; // Count of additional navigation items from layout
}

export function DashboardNav({ onItemClick, additionalItemsCount = 0 }: DashboardNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [navKey, setNavKey] = useState(0);
  const [expandedParents, setExpandedParents] = useState<{ [key: string]: boolean }>({});
  const [hoveredParent, setHoveredParent] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  
  const { organization, features } = useOrganization();
  const { isAdmin } = useAuth();

  // Check if we're on mobile
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Force re-render of navigation when organization changes
  useEffect(() => {
    console.log('[DashboardNav] Organization changed, forcing nav refresh:', {
      organizationId: organization?.id,
      organizationName: organization?.name,
      featuresCount: features?.length,
      currentPath: location.pathname
    });
    // Only force re-render if organization actually changed, not on every navigation
    // setNavKey(prev => prev + 1);
  }, [organization?.id]);

  // Debug navigation clicks
  const handleNavClick = (path: string, e?: React.MouseEvent) => {
    console.log('[DashboardNav] Nav click:', {
      path,
      currentPath: location.pathname,
      organizationId: organization?.id,
      event: e?.type
    });
    
    // Call the onItemClick callback for mobile sidebar closing
    onItemClick?.();
    
    // Force navigation using navigate instead of Link if needed
    if (e) {
      e.preventDefault();
      navigate(path);
    }
  };

  // Dynamic sizing based on number of navigation items
  const getSizeVariant = (itemCount: number) => {
    if (itemCount <= 6) {
      return {
        variant: 'normal',
        itemPadding: 'px-6 py-3', // Reverted to original working values
        childPadding: 'px-6 py-2', // Reverted to original working values
        iconSize: 'w-9 h-9', // Reverted to original working values
        childIconSize: 'w-8 h-8', // Reverted to original working values
        iconClass: 'w-5 h-5', // Reverted to original working values
        childIconClass: 'w-3.5 h-3.5', // Reverted to original working values
        gap: 'gap-4', // Reverted to original working values
        showDescriptions: true,
        containerSpacing: 'space-y-2' // Reverted to original working values
      };
    } else if (itemCount <= 9) {
      return {
        variant: 'compact',
        itemPadding: 'px-5 py-2.5', // Reverted to original working values
        childPadding: 'px-5 py-1.5', // Reverted to original working values
        iconSize: 'w-8 h-8', // Reverted to original working values
        childIconSize: 'w-7 h-7', // Reverted to original working values
        iconClass: 'w-4 h-4', // Same as before
        childIconClass: 'w-3 h-3', // Same as before
        gap: 'gap-3', // Reverted to original working values
        showDescriptions: true,
        containerSpacing: 'space-y-1.5' // Reverted to original working values
      };
    } else {
      return {
        variant: 'dense',
        itemPadding: 'px-3.5 py-1.5', // Slightly reduced from px-4 py-2
        childPadding: 'px-3.5 py-1', // Slightly reduced from px-4 py-1.5
        iconSize: 'w-6 h-6', // Slightly reduced from w-7 h-7
        childIconSize: 'w-5 h-5', // Slightly reduced from w-6 h-6
        iconClass: 'w-4 h-4', // Same as before
        childIconClass: 'w-3 h-3', // Same as before
        gap: 'gap-1.5', // Slightly reduced from gap-2
        showDescriptions: false,
        containerSpacing: 'space-y-0.5' // Slightly reduced from space-y-1
      };
    }
  };

  const toggleParent = (parentLabel: string) => {
    setExpandedParents(prev => ({
      ...prev,
      [parentLabel]: !prev[parentLabel]
    }));
  };

  const isParentActive = (children: any[]) => {
    return children.some(child => 
      location.pathname === child.path
    );
  };

  const isChildActive = (childPath: string) => {
    return location.pathname === childPath;
  };
  // Filter nav items based on enabled features
  const navItems = allNavItems.filter(item => {
    // Hide development-only items from non-development orgs
    if (item.isDevelopmentOnly) {
      console.log('[DashboardNav] Checking Developer tab visibility:', {
        isDevelopmentOnly: item.isDevelopmentOnly,
        organizationName: organization?.name,
        is_development_org: organization?.is_development_org,
        shouldShow: !!organization?.is_development_org
      });
      if (!organization?.is_development_org) {
        return false;
      }
    }
    
    // Show item if it's a core feature (no featureKey) or if its feature is enabled
    const hasFeature = !item.featureKey || (features && features.includes(item.featureKey));
    
    return hasFeature;
  });

  // Get dynamic sizing based on total navigation item count (including layout items)
  const totalItemCount = navItems.length + additionalItemsCount;
  const sizeVariant = getSizeVariant(totalItemCount);
  

  const containerVariants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        duration: 0.6,
        staggerChildren: 0.05
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -20 },
    visible: {
      opacity: 1,
      x: 0,
      transition: {
        duration: 0.4,
        ease: [0.22, 1, 0.36, 1]
      }
    }
  };
  
  console.log('[📝 NAVIGATION ITEMS RENDERING]', {
    totalItems: navItems.length,
    items: navItems.map(item => ({
      label: item.label,
      isParent: Boolean(item.isParent),
      hasChildren: Boolean(item.children),
      childrenCount: item.children?.length || 0,
      path: item.path
    }))
  });

  return (
    <div className={sizeVariant.containerSpacing}>
      {navItems.map((item, index) => {
        const isActive = item.path ? location.pathname === item.path : false;
        const isParentItem = Boolean(item.isParent && item.children);
        const parentActive = isParentItem ? isParentActive(item.children || []) : false;
        
        console.log('[📝 PROCESSING ITEM]', {
          label: item.label,
          isParentItem,
          isParent: Boolean(item.isParent),
          hasChildren: Boolean(item.children),
          childrenCount: item.children?.length || 0
        });
        
        const parentExpanded = expandedParents[item.label] || false;
        const shouldShowExpanded = isMobile ? parentExpanded : (hoveredParent === item.label || parentExpanded);
        const Icon = item.icon;

        
        return (
          <motion.div
            key={item.label}
            variants={itemVariants}
          >
            {isParentItem ? (
              <div
                className="relative border-4 border-red-500 bg-yellow-500/20"
                style={{ 
                  pointerEvents: 'auto',
                  zIndex: 9999,
                  position: 'relative'
                }}
                onMouseEnter={(e) => {
                  e.stopPropagation();
                  console.log('[🔥 MOUSE ENTER WORKING! 🔥]', {
                    itemLabel: item.label,
                    isMobile,
                    isParent: Boolean(item.isParent),
                    hasChildren: Boolean(item.children),
                    childrenData: item.children,
                    mouseEvent: 'ENTER',
                    timestamp: Date.now()
                  });
                  if (!isMobile) {
                    // Clear any existing timeout
                    if (hoverTimeoutRef.current) {
                      clearTimeout(hoverTimeoutRef.current);
                      hoverTimeoutRef.current = null;
                    }
                    console.log('[🔥 SETTING HOVERED PARENT! 🔥]', item.label);
                    setHoveredParent(item.label);
                  }
                }}
                onMouseLeave={(e) => {
                  e.stopPropagation();
                  console.log('[🔥 MOUSE LEAVE WORKING! 🔥]', {
                    itemLabel: item.label,
                    isMobile,
                    mouseEvent: 'LEAVE',
                    timestamp: Date.now()
                  });
                  if (!isMobile) {
                    // Add a small delay before hiding the dropdown
                    hoverTimeoutRef.current = setTimeout(() => {
                      console.log('[🔥 CLEARING HOVERED PARENT! 🔥]', item.label);
                      setHoveredParent(null);
                    }, 200); // 200ms delay
                  }
                }}
              >
                {/* Parent Item */}
                <div>
                  <button
                    onClick={() => {
                      console.log('[🔴 BUTTON CLICKED! 🔴]', {
                        itemLabel: item.label,
                        timestamp: Date.now(),
                        eventType: 'CLICK'
                      });
                      if (isMobile) {
                        toggleParent(item.label);
                      } else {
                        // On desktop, navigate to first available child or do nothing
                        const firstChild = item.children?.find(child => 
                          !child.featureKey || (features && features.includes(child.featureKey))
                        );
                        if (firstChild?.path) {
                          handleNavClick(firstChild.path);
                        }
                      }
                    }}
                    onMouseEnter={(e) => {
                      e.stopPropagation();
                      console.log('[✅ MOUSE ENTER WORKING!]', {
                        itemLabel: item.label,
                        isMobile,
                        willSetHovered: !isMobile
                      });
                      if (!isMobile) {
                        // Clear any existing timeout
                        if (hoverTimeoutRef.current) {
                          clearTimeout(hoverTimeoutRef.current);
                          hoverTimeoutRef.current = null;
                        }
                        console.log('[✅ SETTING HOVERED PARENT TO]', item.label);
                        setHoveredParent(item.label);
                        console.log('[✅ STATE SET - hoveredParent should now be]', item.label);
                      }
                    }}
                    onMouseLeave={(e) => {
                      e.stopPropagation();
                      console.log('[✅ MOUSE LEAVE WORKING!]', {
                        itemLabel: item.label,
                        isMobile
                      });
                      if (!isMobile) {
                        // Add a small delay before hiding the dropdown
                        hoverTimeoutRef.current = setTimeout(() => {
                          console.log('[✅ CLEARING HOVERED PARENT]', item.label);
                          setHoveredParent(null);
                        }, 200); // 200ms delay
                      }
                    }}
                    className={`group relative flex items-center ${sizeVariant.gap} ${sizeVariant.itemPadding} rounded-xl
                              transition-all duration-300 ${
                      parentActive 
                        ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg shadow-blue-500/25 border border-blue-400/50' 
                        : 'text-slate-400 hover:text-white hover:bg-slate-700/50 hover:border-slate-600/50 border border-transparent'
                    } ${item.label === 'AI Calling' ? 'border-8 border-red-500 bg-red-500/50 shadow-2xl shadow-red-500/50' : ''}`}
                    style={{ pointerEvents: 'auto', zIndex: 10000, position: 'relative' }}
                  >
                    {/* Active state background glow */}
                    {parentActive && (
                      <motion.div
                        className="absolute inset-0 bg-gradient-to-r from-blue-500/20 to-indigo-500/20 rounded-xl"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.3 }}
                      />
                    )}

                    {/* Navigation Icon */}
                    <motion.div
                      className={`relative z-10 ${sizeVariant.iconSize} rounded-lg flex items-center justify-center
                                ${parentActive 
                                  ? 'bg-white/20 text-white' 
                                  : 'bg-slate-700/50 text-slate-400 group-hover:bg-slate-600/50 group-hover:text-white'
                                } transition-all duration-300`}
                      whileHover={{ rotate: parentActive ? 0 : 8 }}
                      transition={{ type: "spring", stiffness: 300 }}
                    >
                      {item.label === 'AI Calling' ? (
                        <motion.div
                          animate={{
                            boxShadow: [
                              '0 0 0 rgba(147, 51, 234, 0)',
                              '0 0 20px rgba(147, 51, 234, 0.6)',
                              '0 0 0 rgba(147, 51, 234, 0)'
                            ]
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "easeInOut"
                          }}
                          className="rounded-lg"
                        >
                          <Icon className={`${sizeVariant.iconClass} text-purple-400`} />
                        </motion.div>
                      ) : (
                        <Icon className={sizeVariant.iconClass} />
                      )}
                    </motion.div>
                    
                    {/* Navigation Text */}
                    <div className="relative z-10 flex-1 -ml-1">
                      <div className={`font-semibold ${parentActive ? 'text-white' : 'text-slate-300 group-hover:text-white'} 
                                     transition-colors duration-300`}>
                        {item.label}
                      </div>
                      {sizeVariant.showDescriptions && (
                        <div className={`text-xs mt-0.5 ${parentActive ? 'text-blue-100' : 'text-slate-500 group-hover:text-slate-400'} 
                                       transition-colors duration-300 leading-relaxed`}>
                          {item.description}
                        </div>
                      )}
                    </div>

                    {/* Expand/Collapse Icon */}
                    <motion.div
                      className={`relative z-10 ${parentActive ? 'text-white' : 'text-slate-400 group-hover:text-white'} 
                                 transition-colors duration-300`}
                      animate={{ rotate: shouldShowExpanded ? 90 : 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <ChevronRight className="w-4 h-4" />
                    </motion.div>

                    {/* Active indicator */}
                    {parentActive && (
                      <motion.div
                        className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-white rounded-full shadow-lg"
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                      />
                    )}

                    {/* Hover shine effect */}
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                               rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                      initial={{ x: '-100%' }}
                      whileHover={{ x: '100%' }}
                      transition={{ duration: 0.6, ease: "easeInOut" }}
                    />
                  </button>
                </div>

                {/* Mobile inline expansion */}
                <motion.div
                    initial={false}
                    animate={{
                      height: (isMobile && parentExpanded) ? 'auto' : 0,
                      opacity: (isMobile && parentExpanded) ? 1 : 0
                    }}
                    transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden lg:hidden"
                  >
                    <div className={`pl-4 ${sizeVariant.containerSpacing} mt-1`}>
                      {item.children?.filter(child =>
                        !child.featureKey || (features && features.includes(child.featureKey))
                      ).map((child) => {
                        const isChildActiveState = isChildActive(child.path);
                        const ChildIcon = child.icon;
                        
                        return (
                          <motion.div
                            key={child.path}
                            whileHover={{ scale: 1.02, x: 4 }}
                            whileTap={{ scale: 0.98 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          >
                            <Link
                              to={child.path}
                              onClick={(e) => {
                                handleNavClick(child.path, e);
                                if (isMobile) {
                                  setExpandedParents(prev => ({ ...prev, [item.label]: false }));
                                }
                              }}
                              className={`group relative flex items-center ${sizeVariant.gap} ${sizeVariant.childPadding} rounded-xl 
                                        transition-all duration-300 overflow-hidden ${
                                isChildActiveState 
                                  ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg shadow-blue-500/25 border border-blue-400/50' 
                                  : 'text-slate-400 hover:text-white hover:bg-slate-700/50 hover:border-slate-600/50 border border-transparent'
                              }`}
                            >
                              {/* Active state background glow */}
                              {isChildActiveState && (
                                <motion.div
                                  className="absolute inset-0 bg-gradient-to-r from-blue-500/20 to-indigo-500/20 rounded-xl"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  transition={{ duration: 0.3 }}
                                />
                              )}

                              {/* Child Navigation Icon */}
                              <motion.div
                                className={`relative z-10 ${sizeVariant.childIconSize} rounded-lg flex items-center justify-center
                                          ${isChildActiveState 
                                            ? 'bg-white/20 text-white' 
                                            : 'bg-slate-700/50 text-slate-400 group-hover:bg-slate-600/50 group-hover:text-white'
                                          } transition-all duration-300`}
                                whileHover={{ rotate: isChildActiveState ? 0 : 5 }}
                                transition={{ type: "spring", stiffness: 300 }}
                              >
                                {child.label === 'Inbound' ? (
                                  <motion.div
                                    animate={{
                                      boxShadow: [
                                        '0 0 0 rgba(16, 185, 129, 0)',
                                        '0 0 15px rgba(16, 185, 129, 0.6)',
                                        '0 0 0 rgba(16, 185, 129, 0)'
                                      ]
                                    }}
                                    transition={{
                                      duration: 2,
                                      repeat: Infinity,
                                      ease: "easeInOut"
                                    }}
                                    className="rounded-lg"
                                  >
                                    <ChildIcon className={`${sizeVariant.childIconClass} text-emerald-400`} />
                                  </motion.div>
                                ) : child.label === 'Outbound' ? (
                                  <motion.div
                                    animate={{
                                      boxShadow: [
                                        '0 0 0 rgba(16, 185, 129, 0)',
                                        '0 0 15px rgba(16, 185, 129, 0.6)',
                                        '0 0 0 rgba(16, 185, 129, 0)'
                                      ]
                                    }}
                                    transition={{
                                      duration: 2,
                                      repeat: Infinity,
                                      ease: "easeInOut"
                                    }}
                                    className="rounded-lg"
                                  >
                                    <ChildIcon className={`${sizeVariant.childIconClass} text-emerald-400`} />
                                  </motion.div>
                                ) : (
                                  <ChildIcon className={sizeVariant.childIconClass} />
                                )}
                              </motion.div>
                              
                              {/* Child Navigation Text */}
                              <div className="relative z-10 flex-1">
                                <div className={`font-semibold text-sm ${isChildActiveState ? 'text-white' : 'text-slate-300 group-hover:text-white'} 
                                               transition-colors duration-300`}>
                                  {child.label}
                                </div>
                                {sizeVariant.showDescriptions && (
                                  <div className={`text-xs ${isChildActiveState ? 'text-blue-100' : 'text-slate-500 group-hover:text-slate-400'} 
                                                 transition-colors duration-300 leading-relaxed`}>
                                    {child.description}
                                  </div>
                                )}
                              </div>

                              {/* Child Active indicator */}
                              {isChildActiveState && (
                                <motion.div
                                  className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-white rounded-full shadow-lg"
                                  initial={{ scaleY: 0 }}
                                  animate={{ scaleY: 1 }}
                                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                                />
                              )}

                              {/* Child Hover shine effect */}
                              <motion.div
                                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                                         rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                                initial={{ x: '-100%' }}
                                whileHover={{ x: '100%' }}
                                transition={{ duration: 0.6, ease: "easeInOut" }}
                              />
                            </Link>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>

                  {/* Desktop Floating Sub-menu */}
                  <AnimatePresence>
                    {(() => {
                      // TEMPORARILY FORCE DROPDOWN TO SHOW FOR AI CALLING
                      const shouldShow = item.label === 'AI Calling' ? !isMobile : (!isMobile && hoveredParent === item.label);
                      console.log('[FORCED DROPDOWN DEBUG]', {
                        itemLabel: item.label,
                        isParent: Boolean(item.isParent),
                        hasChildren: Boolean(item.children),
                        childrenCount: item.children?.length || 0,
                        isMobile,
                        hoveredParent,
                        shouldShow,
                        forcedForAICalling: item.label === 'AI Calling',
                        timestamp: new Date().toISOString()
                      });
                      return shouldShow;
                    })() && (
                      <motion.div
                        initial={{ opacity: 0, x: -10, scale: 0.95 }}
                        animate={{ opacity: 1, x: 0, scale: 1 }}
                        exit={{ opacity: 0, x: -10, scale: 0.95 }}
                        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                        className="fixed left-[320px] z-[99999] pointer-events-auto min-w-[280px]"
                        style={{
                          top: '100px',
                          backgroundColor: '#ff0000',
                          border: '5px solid #00ff00',
                          borderRadius: '16px',
                          boxShadow: '0 25px 50px -12px rgba(0, 255, 0, 0.8)',
                          animation: 'bounce 1s infinite'
                        }}
                        onMouseEnter={() => {
                          console.log('[🟢 DROPDOWN MOUSE ENTER]', 'User entered dropdown area');
                          // Clear any pending timeout when mouse enters dropdown
                          if (hoverTimeoutRef.current) {
                            clearTimeout(hoverTimeoutRef.current);
                            hoverTimeoutRef.current = null;
                          }
                        }}
                        onMouseLeave={() => {
                          console.log('[🔴 DROPDOWN MOUSE LEAVE]', 'User left dropdown area');
                          // Set timeout when mouse leaves dropdown
                          hoverTimeoutRef.current = setTimeout(() => {
                            setHoveredParent(null);
                          }, 150);
                        }}
                      >
                        <div className="bg-red-500 backdrop-blur-xl border border-green-400 
                                      rounded-2xl shadow-2xl py-3 min-w-[280px] overflow-hidden
                                      ring-2 ring-green-400/50"
                             style={{
                               background: 'linear-gradient(45deg, #ff0000, #00ff00, #0000ff)',
                               color: '#ffffff',
                               fontSize: '18px',
                               fontWeight: 'bold'
                             }}>
                          {/* MASSIVE OBVIOUS TEXT */}
                          <div style={{
                            fontSize: '48px',
                            fontWeight: 'bold',
                            color: '#ffffff',
                            textAlign: 'center',
                            padding: '50px',
                            textShadow: '2px 2px 4px #000000'
                          }}>
                            🚨 AI CALLING DROPDOWN IS HERE! 🚨
                          </div>
                          
                          {/* Sub-menu items */}
                          <div className="py-2">
                            {item.children?.filter(child =>
                              !child.featureKey || (features && features.includes(child.featureKey))
                            ).map((child) => {
                              const isChildActiveState = isChildActive(child.path);
                              const ChildIcon = child.icon;
                              
                              return (
                                <motion.div
                                  key={child.path}
                                  whileHover={{ x: 4 }}
                                  transition={{ duration: 0.2 }}
                                >
                                  <Link
                                    to={child.path}
                                    onClick={(e) => {
                                      handleNavClick(child.path, e);
                                      setHoveredParent(null);
                                    }}
                                    className={`group relative flex items-center ${sizeVariant.gap} ${sizeVariant.childPadding} 
                                              transition-all duration-300 overflow-hidden ${
                                      isChildActiveState 
                                        ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg' 
                                        : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
                                    }`}
                                  >
                                    {isChildActiveState && (
                                      <motion.div
                                        className="absolute inset-0 bg-gradient-to-r from-blue-500/20 to-indigo-500/20 rounded-xl"
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        transition={{ duration: 0.3 }}
                                      />
                                    )}

                                    {/* Child Navigation Icon */}
                                    <motion.div
                                      className={`relative z-10 ${sizeVariant.childIconSize} rounded-lg flex items-center justify-center
                                                ${isChildActiveState 
                                                  ? 'bg-white/20 text-white' 
                                                  : 'bg-slate-700/50 text-slate-400 group-hover:bg-slate-600/50 group-hover:text-white'
                                                } transition-all duration-300`}
                                      whileHover={{ rotate: isChildActiveState ? 0 : 5 }}
                                      transition={{ type: "spring", stiffness: 300 }}
                                    >
                                      {child.label === 'Inbound' ? (
                                        <div className="relative">
                                          {/* Floating particles around mobile Inbound icon */}
                                          {Array.from({ length: 4 }).map((_, i) => (
                                            <motion.div
                                              key={i}
                                              className="absolute w-0.5 h-0.5 bg-emerald-400/60 rounded-full"
                                              style={{
                                                left: `${50 + Math.cos((i * 90) * Math.PI / 180) * 18}%`,
                                                top: `${50 + Math.sin((i * 90) * Math.PI / 180) * 18}%`,
                                              }}
                                              animate={{
                                                scale: [0, 1, 0],
                                                opacity: [0, 1, 0]
                                              }}
                                              transition={{
                                                duration: 1.5,
                                                repeat: Infinity,
                                                delay: i * 0.4,
                                                ease: "easeInOut"
                                              }}
                                            />
                                          ))}
                                          <motion.div
                                            animate={{
                                              boxShadow: [
                                                '0 0 0 rgba(16, 185, 129, 0)',
                                                '0 0 15px rgba(16, 185, 129, 0.8)',
                                                '0 0 0 rgba(16, 185, 129, 0)'
                                              ]
                                            }}
                                            transition={{
                                              duration: 2,
                                              repeat: Infinity,
                                              ease: "easeInOut"
                                            }}
                                            className="rounded-lg"
                                          >
                                            <ChildIcon className={`${sizeVariant.childIconClass} text-emerald-400`} />
                                          </motion.div>
                                        </div>
                                      ) : child.label === 'Outbound' ? (
                                        <div className="relative">
                                          {/* Floating particles around mobile Outbound icon */}
                                          {Array.from({ length: 4 }).map((_, i) => (
                                            <motion.div
                                              key={i}
                                              className="absolute w-0.5 h-0.5 bg-emerald-400/60 rounded-full"
                                              style={{
                                                left: `${50 + Math.cos((i * 90) * Math.PI / 180) * 18}%`,
                                                top: `${50 + Math.sin((i * 90) * Math.PI / 180) * 18}%`,
                                              }}
                                              animate={{
                                                scale: [0, 1, 0],
                                                opacity: [0, 1, 0]
                                              }}
                                              transition={{
                                                duration: 1.5,
                                                repeat: Infinity,
                                                delay: i * 0.4,
                                                ease: "easeInOut"
                                              }}
                                            />
                                          ))}
                                          <motion.div
                                            animate={{
                                              boxShadow: [
                                                '0 0 0 rgba(16, 185, 129, 0)',
                                                '0 0 15px rgba(16, 185, 129, 0.8)',
                                                '0 0 0 rgba(16, 185, 129, 0)'
                                              ]
                                            }}
                                            transition={{
                                              duration: 2,
                                              repeat: Infinity,
                                              ease: "easeInOut"
                                            }}
                                            className="rounded-lg"
                                          >
                                            <ChildIcon className={`${sizeVariant.childIconClass} text-emerald-400`} />
                                          </motion.div>
                                        </div>
                                      ) : (
                                        <ChildIcon className={sizeVariant.childIconClass} />
                                      )}
                                    </motion.div>
                                    
                                    {/* Child Navigation Text */}
                                    <div className="relative z-10 flex-1">
                                      <div className={`font-semibold text-sm ${isChildActiveState ? 'text-white' : 'text-slate-300 group-hover:text-white'} 
                                                     transition-colors duration-300`}>
                                        {child.label}
                                      </div>
                                      {sizeVariant.showDescriptions && (
                                        <div className={`text-xs ${isChildActiveState ? 'text-blue-100' : 'text-slate-500 group-hover:text-slate-400'} 
                                                       transition-colors duration-300 leading-relaxed`}>
                                          {child.description}
                                        </div>
                                      )}
                                    </div>

                                    {/* Child Active indicator */}
                                    {isChildActiveState && (
                                      <motion.div
                                        className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-4 bg-white rounded-full shadow-lg"
                                        initial={{ scaleY: 0 }}
                                        animate={{ scaleY: 1 }}
                                        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                                      />
                                    )}

                                    {/* Child Hover shine effect */}
                                    <motion.div
                                      className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                                               rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                                      initial={{ x: '-100%' }}
                                      whileHover={{ x: '100%' }}
                                      transition={{ duration: 0.6, ease: "easeInOut" }}
                                    />
                                  </Link>
                                </motion.div>
                              );
                            })}
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
              </div>
            ) : (
              <motion.div
                whileHover={{ scale: 1.02, x: 4 }}
                whileTap={{ scale: 0.98 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
                <Link
                  to={item.path}
                  onClick={(e) => handleNavClick(item.path, e)}
                  className={`group relative flex items-center ${sizeVariant.gap} ${sizeVariant.itemPadding} rounded-xl 
                            transition-all duration-300 overflow-hidden ${
                    isActive 
                      ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg shadow-blue-500/25 border border-blue-400/50' 
                      : 'text-slate-400 hover:text-white hover:bg-slate-700/50 hover:border-slate-600/50 border border-transparent'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      className="absolute inset-0 bg-gradient-to-r from-blue-500/20 to-indigo-500/20 rounded-xl"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.3 }}
                    />
                  )}

                  {/* Navigation Icon */}
                  <motion.div
                    className={`relative z-10 ${sizeVariant.iconSize} rounded-lg flex items-center justify-center
                              ${isActive 
                                ? 'bg-white/20 text-white' 
                                : 'bg-slate-700/50 text-slate-400 group-hover:bg-slate-600/50 group-hover:text-white'
                              } transition-all duration-300`}
                    whileHover={{ rotate: isActive ? 0 : 8, scale: 1.05 }}
                    transition={{ type: "spring", stiffness: 300 }}
                  >
                    {item.label === 'AI Calling' ? (
                      <div className="relative">
                        {/* Floating particles around main Agentic Calling icon */}
                        {Array.from({ length: 6 }).map((_, i) => (
                          <motion.div
                            key={i}
                            className="absolute w-1 h-1 bg-purple-400/60 rounded-full"
                            style={{
                              left: `${50 + Math.cos((i * 60) * Math.PI / 180) * 25}%`,
                              top: `${50 + Math.sin((i * 60) * Math.PI / 180) * 25}%`,
                            }}
                            animate={{
                              scale: [0, 1, 0],
                              opacity: [0, 1, 0],
                              rotate: [0, 360]
                            }}
                            transition={{
                              duration: 2,
                              repeat: Infinity,
                              delay: i * 0.3,
                              ease: "easeInOut"
                            }}
                          />
                        ))}
                        <motion.div
                          animate={{
                            boxShadow: [
                              '0 0 0 rgba(147, 51, 234, 0)',
                              '0 0 20px rgba(147, 51, 234, 0.8)',
                              '0 0 0 rgba(147, 51, 234, 0)'
                            ]
                          }}
                          transition={{
                            duration: 2,
                            repeat: Infinity,
                            ease: "easeInOut"
                          }}
                          className="rounded-lg"
                        >
                          <Icon className={`${sizeVariant.iconClass} text-purple-400`} />
                        </motion.div>
                      </div>
                    ) : (
                      <Icon className={sizeVariant.iconClass} />
                    )}
                  </motion.div>
                  
                  {/* Navigation Text */}
                  <div className="relative z-10 flex-1">
                    <div className={`font-semibold ${isActive ? 'text-white' : 'text-slate-300 group-hover:text-white'} 
                                   transition-colors duration-300`}>
                      {item.label}
                    </div>
                    {sizeVariant.showDescriptions && (
                      <div className={`text-xs mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-500 group-hover:text-slate-400'} 
                                     transition-colors duration-300 leading-relaxed`}>
                        {item.description}
                      </div>
                    )}
                  </div>

                  {/* Active indicator */}
                  {isActive && (
                    <motion.div
                      className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-white rounded-full shadow-lg"
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                    />
                  )}

                  {/* Hover shine effect */}
                  <motion.div
                    className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                             rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    initial={{ x: '-100%' }}
                    whileHover={{ x: '100%' }}
                    transition={{ duration: 0.6, ease: "easeInOut" }}
                  />
                </Link>
              </motion.div>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}