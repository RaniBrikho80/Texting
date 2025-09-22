import React from 'react';
import ReactDOM from 'react-dom';

interface PortalProps {
  children: React.ReactNode;
}

export const Portal: React.FC<PortalProps> = ({ children }) => {
  // Render the children directly into document.body, bypassing the current component tree
  return ReactDOM.createPortal(
    children,
    document.body
  );
};