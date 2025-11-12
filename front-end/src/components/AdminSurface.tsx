import React, { useEffect } from 'react';

interface AdminSurfaceProps {
  children: React.ReactNode;
  className?: string;
}

export function AdminSurface({ children, className = '' }: AdminSurfaceProps) {
  useEffect(() => {
    const theme = document.documentElement.getAttribute('data-theme');
    console.log('[AdminSurface] Mounted with theme:', theme);
    console.log('[AdminSurface] Body background:', window.getComputedStyle(document.body).backgroundColor);
  }, []);

  return (
    <div className={`admin-surface min-h-screen p-6 lg:p-8 ${className}`}>
      {children}
    </div>
  );
}
