import React, { useState, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useLocation, Link, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { Home, Briefcase, Calendar, FileText, Menu, X, Cable as Cannabis, LayoutDashboard, Users, Users2, Star, Bot, Car, Phone, PhoneCall, PhoneIncoming, ChevronDown, ChevronRight, Wrench, MessageSquare, Zap, Settings, Lock, UserCircle2 } from 'lucide-react';
import { useOrganization } from '../lib/context';
import { useAuth } from '../lib/auth';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigationGuard } from '../contexts/WizardNavigationContext';

// Portal Dropdown Component
interface PortalDropdownProps {
  children: React.ReactNode;
  triggerRef: React.RefObject<HTMLElement>;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}

const PortalDropdown: React.FC<PortalDropdownProps> = ({ children, triggerRef, onMouseEnter, onMouseLeave }) => {
  const [position, setPosition] = useState({ top: 0, left: 0 });

  useEffect(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setPosition({
        top: rect.top,
        left: rect.right + 16 // 16px gap from the sidebar
      });
    }
  }, [triggerRef]);

  const portalRoot = document.body;
  if (!portalRoot) return null;

  return ReactDOM.createPortal(
    <motion.div
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.2 }}
      style={{
        position: 'fixed',
        top: position.top,
        left: position.left,
        zIndex: 999999,
        pointerEvents: 'auto'
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {children}
    </motion.div>,
    portalRoot
  );
};

const allNavItems = [
  {
    path: '/dashboard',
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
    path: null,
    label: 'AI Texting',
    icon: MessageSquare,
    description: 'AI-powered SMS campaigns',
    featureKey: null,
    isParent: true,
    comingSoon: true,
    children: [
      {
        path: '/texting/conversations',
        label: 'Conversations',
        icon: MessageSquare,
        description: 'View and reply to texts',
        featureKey: null
      },
      {
        path: '/texting/campaigns',
        label: 'Campaigns',
        icon: Zap,
        description: 'Automated text sequences',
        featureKey: null
      },
      {
        path: '/texting/settings',
        label: 'Settings',
        icon: Settings,
        description: 'Compliance & DNC management',
        featureKey: null
      }
    ]
  },
  // {
  //   path: '/agent',
  //   label: 'Agent',
  //   icon: Bot,
  //   description: 'The World\'s Best AI Assistant',
  //   featureKey: null
  // },
  {
    path: '/employees',
    label: 'Employees',
    icon: Users2,
    description: 'Manage your AI workforce',
    featureKey: 'employees'
  },
  {
    path: '/potential-deals',
    label: 'Potential Deals',
    icon: Briefcase,
    description: 'Review AI-identified opportunities',
    featureKey: null
  },
  {
    path: '/clients',
    label: 'Clients',
    icon: UserCircle2,
    description: 'CRM pipeline for saved opportunities',
    featureKey: null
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
}

export function DashboardNav({ onItemClick }: DashboardNavProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [expandedParents, setExpandedParents] = useState<{ [key: string]: boolean }>({});
  const [hoveredParent, setHoveredParent] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const hoverTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const navLinkRef = useRef<HTMLDivElement>(null);
  
  const { organization, features, featuresLoaded } = useOrganization();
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
    // Only force re-render if organization actually changed, not on every navigation
    // setNavKey(prev => prev + 1);
  }, [organization?.id]);

  // Navigation guard for wizard protection
  const { guardNavigation } = useNavigationGuard();

  // Handle navigation clicks
  const handleNavClick = (path: string, e?: React.MouseEvent) => {
    // Always prevent default to control navigation
    if (e) {
      e.preventDefault();
    }
    
    // Use navigation guard to check if we should block navigation
    guardNavigation(() => {
      // Call the onItemClick callback for mobile sidebar closing
      onItemClick?.();
      navigate(path);
    });
  };

  // Fixed size variant - always use normal size for consistent, stable sizing
  // Container has overflow-auto as safety net if content exceeds space
  const getSizeVariant = () => {
    // Always return normal size - no dynamic shrinking
    return {
      variant: 'normal',
      itemPadding: 'px-4 py-3',
      childPadding: 'px-4 py-2',
      iconSize: 'w-9 h-9',
      childIconSize: 'w-8 h-8',
      iconClass: 'w-5 h-5',
      childIconClass: 'w-3.5 h-3.5',
      gap: 'gap-3',
      showDescriptions: true,
      containerSpacing: 'space-y-1'
    };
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
  const navItems = allNavItems
    .filter(item => {
      // Hide development-only items from non-development orgs
      if (item.isDevelopmentOnly) {
        if (!organization?.is_development_org) {
          return false;
        }
      }
      
      // For feature-gated items, only show if features have been loaded
      // This prevents showing items before API call completes, and prevents hiding them during page transitions
      if (item.featureKey) {
        // Don't show feature-gated items until we know features are loaded
        if (!featuresLoaded) {
          return false;
        }
        // Show if feature is enabled
        return features && features.includes(item.featureKey);
      }
      
      // Show core features (no featureKey) always
      return true;
    });

  // Use fixed size variant for stable, consistent sizing
  const sizeVariant = getSizeVariant();
  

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

  return (
    <div className={`h-full ${sizeVariant.containerSpacing}`}>
      {navItems.map((item, index) => {
        const isActive = item.path ? location.pathname === item.path : false;
        const isParentItem = Boolean(item.isParent && item.children);
        const parentActive = isParentItem ? isParentActive(item.children || []) : false;
        
        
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
                className="relative"
                style={{ 
                  pointerEvents: 'auto',
                  zIndex: 9999,
                  position: 'relative'
                }}
                onMouseEnter={(e) => {
                  e.stopPropagation();
                  if (!isMobile && item.status !== 'locked' && !item.disabled && !item.comingSoon) {
                    // Clear any existing timeout
                    if (hoverTimeoutRef.current) {
                      clearTimeout(hoverTimeoutRef.current);
                      hoverTimeoutRef.current = null;
                    }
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
                      // Prevent interaction if locked, disabled, or coming soon
                      if (item.status === 'locked' || item.disabled || item.comingSoon) {
                        return;
                      }
                      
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
                      if (!isMobile && item.status !== 'locked' && !item.disabled && !item.comingSoon) {
                        // Clear any existing timeout
                        if (hoverTimeoutRef.current) {
                          clearTimeout(hoverTimeoutRef.current);
                          hoverTimeoutRef.current = null;
                        }
                        setHoveredParent(item.label);
                      }
                    }}
                    onMouseLeave={(e) => {
                      e.stopPropagation();
                      if (!isMobile) {
                        // Add a small delay before hiding the dropdown
                        hoverTimeoutRef.current = setTimeout(() => {
                          setHoveredParent(null);
                        }, 200); // 200ms delay
                      }
                    }}
                    ref={item.label === 'AI Calling' ? navLinkRef : undefined}
                    className={`group relative flex items-center ${sizeVariant.gap} ${sizeVariant.itemPadding} rounded-xl
                              transition-all duration-300 ${
                      item.status === 'locked' || item.disabled
                        ? 'text-slate-500 dark:text-slate-500 opacity-60 cursor-not-allowed border border-transparent'
                        : parentActive 
                        ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg shadow-blue-500/25 border border-blue-400/50' 
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/50 hover:border-slate-300 dark:hover:border-slate-600/50 border border-transparent'
                    }`}
                    style={{ pointerEvents: 'auto', zIndex: 10000, position: 'relative' }}
                    title={item.status === 'locked' ? item.lockMessage : undefined}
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
                                  : 'bg-slate-200 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 group-hover:bg-slate-300 dark:group-hover:bg-slate-600/50 group-hover:text-slate-900 dark:group-hover:text-white'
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
                          <Icon className={sizeVariant.iconClass} />
                        </motion.div>
                      ) : (
                        <Icon className={sizeVariant.iconClass} />
                      )}
                    </motion.div>
                    
                    {/* Navigation Text */}
                    <div className="relative z-10 flex-1 -ml-1">
                      <div className={`font-semibold ${parentActive ? 'text-white' : 'text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'} 
                                     transition-colors duration-300 flex items-center gap-2`}>
                        {item.label}
                        {(item.status === 'locked' || item.comingSoon) && (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-slate-200 dark:bg-slate-700/50 text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-slate-600/30">
                            Coming Soon
                          </span>
                        )}
                      </div>
                      {sizeVariant.showDescriptions && (
                        <div className={`text-xs mt-0.5 ${parentActive ? 'text-blue-100' : 'text-slate-500 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-400'} 
                                       transition-colors duration-300 leading-relaxed`}>
                          {item.description}
                        </div>
                      )}
                    </div>

                    {/* Expand/Collapse Icon or Lock Icon */}
                    <motion.div
                      className={`relative z-10 ${
                        item.status === 'locked' || item.disabled || item.comingSoon
                          ? 'text-slate-500 dark:text-slate-500' 
                          : parentActive ? 'text-white' : 'text-slate-600 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white'
                      } transition-colors duration-300`}
                      animate={{ rotate: (item.status !== 'locked' && !item.disabled && !item.comingSoon && shouldShowExpanded) ? 90 : 0 }}
                      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    >
                      {item.status === 'locked' || item.disabled || item.comingSoon ? (
                        <Lock className="w-4 h-4" />
                      ) : (
                        <ChevronRight className="w-4 h-4" />
                      )}
                    </motion.div>

                    {/* Active indicator */}
                    {parentActive && (
                      <motion.div
                        className="absolute right-0 top-3 bottom-3 w-1 bg-white rounded-full shadow-lg"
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
                        
                        const NavElement = child.disabled ? 'div' : Link;
                        const navProps = child.disabled 
                          ? {
                              'aria-disabled': 'true' as const,
                              role: 'button' as const,
                              tabIndex: -1,
                              title: 'Outbound calling is currently disabled'
                            }
                          : {
                              to: child.path,
                              onClick: (e: React.MouseEvent) => {
                                handleNavClick(child.path, e);
                                if (isMobile) {
                                  setExpandedParents(prev => ({ ...prev, [item.label]: false }));
                                }
                              }
                            };
                        
                        return (
                          <motion.div
                            key={child.path}
                            whileHover={child.disabled ? {} : { scale: 1.02, x: 4 }}
                            whileTap={child.disabled ? {} : { scale: 0.98 }}
                            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          >
                            <NavElement
                              {...navProps}
                              className={`${child.disabled ? '' : 'group'} relative flex items-center ${sizeVariant.gap} ${sizeVariant.childPadding} rounded-xl 
                                        transition-all duration-300 overflow-hidden ${
                                child.disabled 
                                  ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-50 border border-transparent'
                                  : isChildActiveState 
                                  ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg shadow-blue-500/25 border border-blue-400/50' 
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/50 hover:border-slate-300 dark:hover:border-slate-600/50 border border-transparent'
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
                                            : 'bg-slate-200 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 group-hover:bg-slate-300 dark:group-hover:bg-slate-600/50 group-hover:text-slate-900 dark:group-hover:text-white'
                                          } transition-all duration-300`}
                                whileHover={{ rotate: isChildActiveState ? 0 : 5 }}
                                transition={{ type: "spring", stiffness: 300 }}
                              >
                                {child.label === 'Inbound' || child.label === 'Outbound' ? (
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
                                ) : item.label === 'AI Texting' ? (
                                  <motion.div
                                    animate={{
                                      boxShadow: [
                                        '0 0 0 rgba(251, 146, 60, 0)',
                                        '0 0 15px rgba(251, 146, 60, 0.6)',
                                        '0 0 0 rgba(251, 146, 60, 0)'
                                      ]
                                    }}
                                    transition={{
                                      duration: 2,
                                      repeat: Infinity,
                                      ease: "easeInOut"
                                    }}
                                    className="rounded-lg"
                                  >
                                    <ChildIcon className={`${sizeVariant.childIconClass} text-orange-400`} />
                                  </motion.div>
                                ) : (
                                  <ChildIcon className={sizeVariant.childIconClass} />
                                )}
                              </motion.div>
                              
                              {/* Child Navigation Text */}
                              <div className="relative z-10 flex-1">
                                <div className={`font-semibold text-sm ${isChildActiveState ? 'text-white' : 'text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'} 
                                               transition-colors duration-300`}>
                                  {child.label}
                                </div>
                                {sizeVariant.showDescriptions && (
                                  <div className={`text-xs ${isChildActiveState ? 'text-blue-100' : 'text-slate-500 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-400'} 
                                                 transition-colors duration-300 leading-relaxed`}>
                                    {child.description}
                                  </div>
                                )}
                              </div>

                              {/* Child Active indicator */}
                              {isChildActiveState && (
                                <motion.div
                                  className="absolute right-0 top-4 bottom-4 w-1 bg-white rounded-full shadow-lg"
                                  initial={{ scaleY: 0 }}
                                  animate={{ scaleY: 1 }}
                                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                                />
                              )}

                              {/* Child Hover shine effect */}
                              {!child.disabled && (
                                <motion.div
                                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                                           rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                                  initial={{ x: '-100%' }}
                                  whileHover={{ x: '100%' }}
                                  transition={{ duration: 0.6, ease: "easeInOut" }}
                                />
                              )}
                            </NavElement>
                          </motion.div>
                        );
                      })}
                    </div>
                  </motion.div>

                  {/* Desktop Portal Sub-menu */}
                  <AnimatePresence>
                    {(!isMobile && hoveredParent === item.label) && (
                      <PortalDropdown
                        triggerRef={navLinkRef}
                        onMouseEnter={() => {
                          if (hoverTimeoutRef.current) {
                            clearTimeout(hoverTimeoutRef.current);
                            hoverTimeoutRef.current = null;
                          }
                        }}
                        onMouseLeave={() => {
                          hoverTimeoutRef.current = setTimeout(() => {
                            setHoveredParent(null);
                          }, 150);
                        }}
                      >
                        <div className="bg-white dark:bg-slate-800/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700/50 
                                      rounded-2xl shadow-2xl py-3 min-w-[280px] overflow-hidden
                                      ring-1 ring-slate-200/50 dark:ring-slate-600/20">
                          
                          {/* Sub-menu items */}
                          <div className="py-2">
                            {item.children?.filter(child =>
                              !child.featureKey || (features && features.includes(child.featureKey))
                            ).map((child) => {
                              const isChildActiveState = isChildActive(child.path);
                              const ChildIcon = child.icon;
                              
                              const DesktopNavElement = child.disabled ? 'div' : Link;
                              const desktopNavProps = child.disabled 
                                ? {
                                    'aria-disabled': 'true' as const,
                                    role: 'button' as const,
                                    tabIndex: -1,
                                    title: 'Outbound calling is currently disabled'
                                  }
                                : {
                                    to: child.path,
                                    onClick: (e: React.MouseEvent) => {
                                      handleNavClick(child.path, e);
                                      setHoveredParent(null);
                                    }
                                  };
                              
                              return (
                                <motion.div
                                  key={child.path}
                                  whileHover={child.disabled ? {} : { x: 4 }}
                                  transition={{ duration: 0.2 }}
                                >
                                  <DesktopNavElement
                                    {...desktopNavProps}
                                    className={`${child.disabled ? '' : 'group'} relative flex items-center ${sizeVariant.gap} ${sizeVariant.childPadding} 
                                              transition-all duration-300 overflow-hidden ${
                                      child.disabled
                                        ? 'text-slate-400 dark:text-slate-600 cursor-not-allowed opacity-50'
                                        : isChildActiveState 
                                        ? 'bg-gradient-to-r from-blue-600/90 to-indigo-600/90 text-white shadow-lg' 
                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/50'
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
                                                  : 'bg-slate-200 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 group-hover:bg-slate-300 dark:group-hover:bg-slate-600/50 group-hover:text-slate-900 dark:group-hover:text-white'
                                                } transition-all duration-300`}
                                      whileHover={{ rotate: isChildActiveState ? 0 : 5 }}
                                      transition={{ type: "spring", stiffness: 300 }}
                                    >
                                      {child.label === 'Inbound' || child.label === 'Outbound' ? (
                                        <div className="relative">
                                          {/* Floating particles around AI Calling icons */}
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
                                      ) : item.label === 'AI Texting' ? (
                                        <div className="relative">
                                          {/* Floating particles around AI Texting icons */}
                                          {Array.from({ length: 4 }).map((_, i) => (
                                            <motion.div
                                              key={i}
                                              className="absolute w-0.5 h-0.5 bg-orange-400/60 rounded-full"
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
                                                '0 0 0 rgba(251, 146, 60, 0)',
                                                '0 0 15px rgba(251, 146, 60, 0.8)',
                                                '0 0 0 rgba(251, 146, 60, 0)'
                                              ]
                                            }}
                                            transition={{
                                              duration: 2,
                                              repeat: Infinity,
                                              ease: "easeInOut"
                                            }}
                                            className="rounded-lg"
                                          >
                                            <ChildIcon className={`${sizeVariant.childIconClass} text-orange-400`} />
                                          </motion.div>
                                        </div>
                                      ) : (
                                        <ChildIcon className={sizeVariant.childIconClass} />
                                      )}
                                    </motion.div>
                                    
                                    {/* Child Navigation Text */}
                                    <div className="relative z-10 flex-1">
                                      <div className={`font-semibold text-sm ${isChildActiveState ? 'text-white' : 'text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'} 
                                                     transition-colors duration-300`}>
                                        {child.label}
                                      </div>
                                      {sizeVariant.showDescriptions && (
                                        <div className={`text-xs ${isChildActiveState ? 'text-blue-100' : 'text-slate-500 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-400'} 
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
                                    {!child.disabled && (
                                      <motion.div
                                        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent 
                                                 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                                        initial={{ x: '-100%' }}
                                        whileHover={{ x: '100%' }}
                                        transition={{ duration: 0.6, ease: "easeInOut" }}
                                      />
                                    )}
                                  </DesktopNavElement>
                                </motion.div>
                              );
                            })}
                          </div>
                        </div>
                      </PortalDropdown>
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
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700/50 hover:border-slate-300 dark:hover:border-slate-600/50 border border-transparent'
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
                                : 'bg-slate-200 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 group-hover:bg-slate-300 dark:group-hover:bg-slate-600/50 group-hover:text-slate-900 dark:group-hover:text-white'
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
                          <Icon className={sizeVariant.iconClass} />
                        </motion.div>
                      </div>
                    ) : (
                      <Icon className={sizeVariant.iconClass} />
                    )}
                  </motion.div>
                  
                  {/* Navigation Text */}
                  <div className="relative z-10 flex-1">
                    <div className={`font-semibold ${isActive ? 'text-white' : 'text-slate-700 dark:text-slate-300 group-hover:text-slate-900 dark:group-hover:text-white'} 
                                   transition-colors duration-300`}>
                      {item.label}
                    </div>
                    {sizeVariant.showDescriptions && (
                      <div className={`text-xs mt-0.5 ${isActive ? 'text-blue-100' : 'text-slate-500 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-400'} 
                                     transition-colors duration-300 leading-relaxed`}>
                        {item.description}
                      </div>
                    )}
                  </div>

                  {/* Active indicator */}
                  {isActive && (
                    <motion.div
                      className="absolute right-0 top-3 bottom-3 w-1 bg-white rounded-full shadow-lg"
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