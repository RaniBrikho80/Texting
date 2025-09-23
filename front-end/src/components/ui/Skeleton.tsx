import React from 'react';
import { cn } from '../../lib/utils';

interface SkeletonProps {
  className?: string;
  variant?: 'text' | 'circular' | 'rectangular' | 'rounded';
  width?: string | number;
  height?: string | number;
  animation?: 'pulse' | 'wave' | 'none';
}

export const Skeleton: React.FC<SkeletonProps> = ({
  className,
  variant = 'rectangular',
  width,
  height,
  animation = 'pulse'
}) => {
  const variantClasses = {
    text: 'rounded',
    circular: 'rounded-full',
    rectangular: 'rounded-none',
    rounded: 'rounded-lg'
  };

  const animationClasses = {
    pulse: 'animate-pulse',
    wave: 'skeleton-wave',
    none: ''
  };

  return (
    <div
      className={cn(
        'bg-[var(--bg-3)] relative overflow-hidden',
        variantClasses[variant],
        animationClasses[animation],
        className
      )}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height
      }}
    />
  );
};

// Table skeleton component for consistent table loading states
export const TableSkeleton: React.FC<{ rows?: number; columns?: number }> = ({ 
  rows = 10, 
  columns = 5 
}) => {
  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex border-b border-[var(--border-subtle)] h-11 items-center px-4 bg-[var(--bg-2)]">
        {Array.from({ length: columns }).map((_, i) => (
          <div key={i} className={cn("flex-1", i > 0 && "ml-4")}>
            <Skeleton height={16} width={`${60 + Math.random() * 40}%`} variant="rounded" />
          </div>
        ))}
      </div>
      
      {/* Rows */}
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div 
          key={rowIndex}
          className={cn(
            "flex h-12 items-center px-4 border-b border-[var(--border-subtle)]",
            rowIndex % 2 === 1 && "bg-[var(--table-zebra-bg)]"
          )}
        >
          {Array.from({ length: columns }).map((_, colIndex) => (
            <div key={colIndex} className={cn("flex-1", colIndex > 0 && "ml-4")}>
              <Skeleton 
                height={16} 
                width={`${40 + Math.random() * 60}%`} 
                variant="rounded"
              />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

// Card skeleton for card-based layouts
export const CardSkeleton: React.FC<{ lines?: number }> = ({ lines = 3 }) => {
  return (
    <div className="p-6 bg-[var(--bg-2)] rounded-lg border border-[var(--border-subtle)]">
      <Skeleton height={20} width="60%" variant="rounded" className="mb-4" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton 
          key={i}
          height={16} 
          width={`${70 + Math.random() * 30}%`} 
          variant="rounded"
          className="mb-2"
        />
      ))}
    </div>
  );
};

// Add CSS for wave animation if needed
const style = document.createElement('style');
style.textContent = `
  @keyframes skeleton-wave {
    0% {
      transform: translateX(-100%);
    }
    100% {
      transform: translateX(100%);
    }
  }
  
  .skeleton-wave::after {
    content: "";
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(255, 255, 255, 0.05),
      transparent
    );
    animation: skeleton-wave 1.5s ease-in-out infinite;
  }
`;
document.head.appendChild(style);