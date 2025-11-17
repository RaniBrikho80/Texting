import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

interface SocketContextValue {
  socket: Socket | null;
  isConnected: boolean;
  emit: (event: string, data?: any) => void;
  on: (event: string, handler: (...args: any[]) => void) => void;
  off: (event: string, handler: (...args: any[]) => void) => void;
  joinOrganization: (organizationId: string) => void;
  leaveOrganization: (organizationId: string) => void;
}

const SocketContext = createContext<SocketContextValue | null>(null);

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return context;
};

interface SocketProviderProps {
  children: React.ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const socketRef = useRef<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const eventHandlersRef = useRef<Map<string, Set<(...args: any[]) => void>>>(new Map());

  const initializeSocket = useCallback(() => {
    const token = localStorage.getItem('jwt_token');
    if (!token) {
      console.log('[SocketContext] No auth token found, skipping socket initialization');
      return;
    }

    const socketUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:6000';
    
    console.log('[SocketContext] Initializing centralized Socket.IO connection');
    
    const socket = io(socketUrl, {
      path: '/api/v1/socket.io/',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
      reconnectionAttempts: 5
    });

    socket.on('connect', () => {
      console.log('[SocketContext] ✅ Socket connected');
      setIsConnected(true);
      
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    });

    socket.on('disconnect', (reason) => {
      console.log('[SocketContext] ⚠️  Socket disconnected:', reason);
      setIsConnected(false);
      
      if (reason === 'io server disconnect') {
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log('[SocketContext] Attempting manual reconnect...');
          socket.connect();
        }, 1000);
      }
    });

    socket.on('connect_error', (error) => {
      console.error('[SocketContext] Connection error:', error);
      setIsConnected(false);
    });

    socketRef.current = socket;
  }, []);

  useEffect(() => {
    initializeSocket();

    return () => {
      console.log('[SocketContext] Cleaning up socket connection');
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      eventHandlersRef.current.clear();
    };
  }, [initializeSocket]);

  const emit = useCallback((event: string, data?: any) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, data);
    } else {
      console.warn(`[SocketContext] Cannot emit "${event}" - socket not connected`);
    }
  }, []);

  const on = useCallback((event: string, handler: (...args: any[]) => void) => {
    if (!socketRef.current) return;
    
    socketRef.current.on(event, handler);
    
    if (!eventHandlersRef.current.has(event)) {
      eventHandlersRef.current.set(event, new Set());
    }
    eventHandlersRef.current.get(event)!.add(handler);
  }, []);

  const off = useCallback((event: string, handler: (...args: any[]) => void) => {
    if (!socketRef.current) return;
    
    socketRef.current.off(event, handler);
    
    const handlers = eventHandlersRef.current.get(event);
    if (handlers) {
      handlers.delete(handler);
      if (handlers.size === 0) {
        eventHandlersRef.current.delete(event);
      }
    }
  }, []);

  const joinOrganization = useCallback((organizationId: string) => {
    if (socketRef.current?.connected) {
      console.log('[SocketContext] Joining organization room:', organizationId);
      socketRef.current.emit('join-organization', { organizationId });
    }
  }, []);

  const leaveOrganization = useCallback((organizationId: string) => {
    if (socketRef.current?.connected) {
      console.log('[SocketContext] Leaving organization room:', organizationId);
      socketRef.current.emit('leave-organization', { organizationId });
    }
  }, []);

  const value: SocketContextValue = {
    socket: socketRef.current,
    isConnected,
    emit,
    on,
    off,
    joinOrganization,
    leaveOrganization
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};
