import { useState } from 'react';
import { motion } from 'framer-motion';
import { Bell } from 'lucide-react';
import { useStaffNotifications } from '../contexts/StaffNotificationContext';
import { StaffNotificationManager } from './StaffNotificationManager';

const bellShakeAnimation = {
  shake: {
    rotate: [0, -15, 15, -15, 15, -10, 10, -5, 5, 0],
    transition: {
      duration: 0.8,
      repeat: Infinity,
      repeatDelay: 2
    }
  },
  idle: {
    rotate: 0
  }
};

export function NotificationBell() {
  const { unreadCount } = useStaffNotifications();
  const [isManagerOpen, setIsManagerOpen] = useState(false);

  const hasUnread = unreadCount > 0;

  return (
    <>
      <motion.button
        onClick={() => setIsManagerOpen(true)}
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.95 }}
        className={`relative p-2.5 rounded-lg border transition-all duration-300 group ${
          hasUnread 
            ? 'bg-amber-500/10 border-amber-500/30 hover:bg-amber-500/20' 
            : 'theme-toggle hover:border-purple-500/30'
        }`}
        aria-label="Staff Notifications"
        title={hasUnread ? `${unreadCount} pending notifications` : 'Staff Notifications'}
      >
        <motion.div
          variants={bellShakeAnimation}
          animate={hasUnread ? 'shake' : 'idle'}
        >
          <Bell className={`w-5 h-5 transition-colors ${
            hasUnread 
              ? 'text-amber-400' 
              : 'text-slate-300 group-hover:text-purple-400'
          }`} />
        </motion.div>
        
        {hasUnread && (
          <motion.span
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center
                     bg-gradient-to-r from-amber-500 to-orange-500 text-white text-[10px] font-bold rounded-full
                     shadow-lg shadow-amber-500/30"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </motion.span>
        )}

        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 px-1.5 py-0.5 
                       bg-emerald-500/90 text-white text-[8px] font-semibold rounded-sm
                       shadow-sm">
          Staff
        </span>
      </motion.button>

      <StaffNotificationManager 
        isOpen={isManagerOpen} 
        onClose={() => setIsManagerOpen(false)} 
      />
    </>
  );
}
