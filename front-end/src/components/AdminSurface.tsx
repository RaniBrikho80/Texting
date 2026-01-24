import React from 'react';

interface AdminSurfaceProps {
  children: React.ReactNode;
  className?: string;
}

export function AdminSurface({ children, className = '' }: AdminSurfaceProps) {
  return (
    <div className={`admin-surface min-h-screen p-3 sm:p-4 lg:p-8 ${className}`}>
      {children}
    </div>
  );
}
