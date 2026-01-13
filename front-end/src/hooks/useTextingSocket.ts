import { useEffect, useCallback, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { supabase } from '../lib/supabase';

export interface SocketTextingMessage {
  id: string;
  conversationId: string;
  direction: string;
  body: string;
  fromPhone: string;
  toPhone: string;
  status: string;
  createdAt: string;
  organizationId?: string;
}

export interface SocketTextingConversation {
  id: string;
  organizationId: string;
  contactPhone: string;
  externalPhone: string;
  contactName?: string;
  status: string;
  classification?: string;
  lastMessageAt?: string;
  messageCount?: number;
  createdAt: string;
  updatedAt: string;
}

interface CampaignProgress {
  sent: number;
  failed: number;
  total: number;
  percentage: string;
}

interface TextingSocketEvents {
  onNewMessage?: (conversationId: string, message: SocketTextingMessage) => void;
  onMessageStatus?: (messageId: string, status: string) => void;
  onConversationUpdated?: (conversation: SocketTextingConversation) => void;
  onNewConversation?: (conversation: SocketTextingConversation) => void;
  onCampaignProgress?: (campaignId: string, progress: CampaignProgress) => void;
  onCampaignStatus?: (campaignId: string, status: string) => void;
}

export function useTextingSocket(events: TextingSocketEvents) {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const eventsRef = useRef(events);

  eventsRef.current = events;

  useEffect(() => {
    const getToken = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) {
        setAccessToken(session.access_token);
      }
    };
    getToken();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccessToken(session?.access_token || null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const connect = useCallback(() => {
    if (!accessToken) return;

    if (socketRef.current?.connected) {
      return;
    }

    const apiUrl = import.meta.env.VITE_API_URL || '';
    const socketUrl = apiUrl.replace('/api/v1', '') || window.location.origin;

    socketRef.current = io(socketUrl, {
      path: '/api/v1/socket.io/',
      auth: {
        token: accessToken
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000
    });

    socketRef.current.on('connect', () => {
      console.log('[TextingSocket] Connected');
      setIsConnected(true);
    });

    socketRef.current.on('disconnect', (reason) => {
      console.log('[TextingSocket] Disconnected:', reason);
      setIsConnected(false);
    });

    socketRef.current.on('reconnect', () => {
      console.log('[TextingSocket] Reconnected');
      setIsConnected(true);
    });

    socketRef.current.on('connect_error', (error) => {
      console.error('[TextingSocket] Connection error:', error.message);
      setIsConnected(false);
    });

    socketRef.current.on('sms:new-message', (data: { conversationId: string; message: SocketTextingMessage }) => {
      console.log('[TextingSocket] New message received:', data);
      eventsRef.current.onNewMessage?.(data.conversationId, data.message);
    });

    socketRef.current.on('sms:message-status', (data: { messageId: string; status: string }) => {
      console.log('[TextingSocket] Message status update:', data);
      eventsRef.current.onMessageStatus?.(data.messageId, data.status);
    });

    socketRef.current.on('sms:conversation-updated', (data: { conversation: SocketTextingConversation }) => {
      console.log('[TextingSocket] Conversation updated:', data);
      eventsRef.current.onConversationUpdated?.(data.conversation);
    });

    socketRef.current.on('sms:new-conversation', (data: { conversation: SocketTextingConversation }) => {
      console.log('[TextingSocket] New conversation:', data);
      eventsRef.current.onNewConversation?.(data.conversation);
    });

    socketRef.current.on('sms:campaign-progress', (data: { campaignId: string; progress: CampaignProgress }) => {
      console.log('[TextingSocket] Campaign progress:', data);
      eventsRef.current.onCampaignProgress?.(data.campaignId, data.progress);
    });

    socketRef.current.on('sms:campaign-status', (data: { campaignId: string; status: string }) => {
      console.log('[TextingSocket] Campaign status:', data);
      eventsRef.current.onCampaignStatus?.(data.campaignId, data.status);
    });

  }, [accessToken]);

  const disconnect = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setIsConnected(false);
    }
  }, []);

  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  return {
    isConnected,
    reconnect: connect
  };
}

export function mapSocketMessageToLocal(socketMsg: SocketTextingMessage): {
  id: string;
  conversation_id: string;
  direction: string;
  body: string;
  from_phone: string;
  to_phone: string;
  status: string;
  delivery_status: string;
  created_at: string;
  queued_at: string;
} {
  return {
    id: socketMsg.id,
    conversation_id: socketMsg.conversationId,
    direction: socketMsg.direction,
    body: socketMsg.body,
    from_phone: socketMsg.fromPhone,
    to_phone: socketMsg.toPhone,
    status: socketMsg.status,
    delivery_status: socketMsg.status,
    created_at: socketMsg.createdAt,
    queued_at: socketMsg.createdAt
  };
}

export function mapSocketConversationToLocal(socketConv: SocketTextingConversation): {
  id: string;
  organization_id: string;
  contact_phone: string;
  external_phone: string;
  contact_name?: string;
  status: string;
  classification?: string;
  last_message_at?: string;
  message_count?: number;
  created_at: string;
  updated_at: string;
} {
  return {
    id: socketConv.id,
    organization_id: socketConv.organizationId,
    contact_phone: socketConv.contactPhone,
    external_phone: socketConv.externalPhone,
    contact_name: socketConv.contactName,
    status: socketConv.status,
    classification: socketConv.classification,
    last_message_at: socketConv.lastMessageAt,
    message_count: socketConv.messageCount,
    created_at: socketConv.createdAt,
    updated_at: socketConv.updatedAt
  };
}
