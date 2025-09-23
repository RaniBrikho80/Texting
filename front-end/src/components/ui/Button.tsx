import React from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
  children?: React.ReactNode;
  tooltip?: string;
}

const buttonVariants = {
  primary: 'bg-[var(--brand-primary)] text-white hover:bg-[var(--brand-primary-hover)] active:bg-[var(--brand-primary-active)] shadow-sm',
  secondary: 'bg-[var(--bg-2)] text-[var(--text-1)] border border-[var(--border-default)] hover:bg-[var(--bg-3)] active:bg-[var(--bg-4)]',
  tertiary: 'bg-transparent text-[var(--text-2)] hover:bg-[var(--bg-2)] active:bg-[var(--bg-3)]',
  ghost: 'bg-transparent text-[var(--text-2)] hover:text-[var(--text-1)] hover:bg-[var(--brand-primary-subtle)]'
};

const sizeVariants = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-base gap-2.5'
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      icon,
      iconPosition = 'left',
      fullWidth = false,
      className,
      children,
      disabled,
      tooltip,
      ...props
    },
    ref
  ) => {
    const isIconOnly = icon && !children;

    const buttonContent = (
      <>
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <>
            {icon && iconPosition === 'left' && (
              <span className={cn('inline-flex items-center justify-center', isIconOnly ? '' : '-ml-0.5')}>
                {icon}
              </span>
            )}
            {children && <span>{children}</span>}
            {icon && iconPosition === 'right' && !isIconOnly && (
              <span className="inline-flex items-center justify-center -mr-0.5">
                {icon}
              </span>
            )}
          </>
        )}
      </>
    );

    const button = (
      <motion.button
        ref={ref}
        whileHover={{ scale: disabled || loading ? 1 : 1.02 }}
        whileTap={{ scale: disabled || loading ? 1 : 0.98 }}
        transition={{ duration: 0.15 }}
        className={cn(
          // Base styles
          'relative inline-flex items-center justify-center',
          'font-medium rounded-lg transition-all duration-200',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-1)]',
          
          // Variant styles
          buttonVariants[variant],
          
          // Size styles
          sizeVariants[size],
          isIconOnly && 'aspect-square px-0',
          
          // State styles
          (disabled || loading) && 'opacity-50 cursor-not-allowed',
          fullWidth && 'w-full',
          
          className
        )}
        disabled={disabled || loading}
        {...props}
      >
        {buttonContent}
      </motion.button>
    );

    if (tooltip && isIconOnly) {
      return (
        <div className="relative inline-flex group">
          {button}
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-2 py-1 bg-[var(--bg-4)] text-[var(--text-1)] text-xs rounded opacity-0 pointer-events-none group-hover:opacity-100 transition-opacity duration-200 whitespace-nowrap z-50">
            {tooltip}
            <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-[var(--bg-4)]"></div>
          </div>
        </div>
      );
    }

    return button;
  }
);

Button.displayName = 'Button';

// Export button group component for consistent spacing
export const ButtonGroup: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className }) => {
  return (
    <div className={cn('inline-flex items-center gap-2', className)}>
      {children}
    </div>
  );
};