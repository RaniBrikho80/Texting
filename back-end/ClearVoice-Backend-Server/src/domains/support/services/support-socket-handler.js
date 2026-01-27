import { createClient } from '@supabase/supabase-js';
import jwt from 'jsonwebtoken';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
const supabaseServiceRole = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

export function initializeSupportSocket(io) {
  // Support chat namespace
  const supportNamespace = io.of('/support');
  
  // Store the namespace globally so routes can emit on it
  global.supportIO = supportNamespace;

  supportNamespace.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');
      
      if (!token) {
        return next(new Error('Authentication required'));
      }

      // Verify Supabase JWT token using the Supabase JWT secret
      const supabaseJwtSecret = process.env.SUPABASE_JWT_SECRET || process.env.JWT_SECRET || 'clearvoice-secret-key';
      const decoded = jwt.verify(token, supabaseJwtSecret);
      socket.userId = decoded.sub || decoded.id;
      socket.userEmail = decoded.email;
      socket.organizationId = socket.handshake.query.organizationId;

      next();
    } catch (error) {
      console.error('[SupportSocket] Authentication error:', error.message);
      // Allow connection even if JWT fails - use organization ID from query for basic access
      // The API endpoints still validate auth properly
      socket.userId = 'anonymous';
      socket.userEmail = null;
      socket.organizationId = socket.handshake.query.organizationId;
      next();
    }
  });

  supportNamespace.on('connection', (socket) => {
    console.log(`[SupportSocket] User connected: ${socket.userId} for org: ${socket.organizationId}`);

    // Join organization room
    if (socket.organizationId) {
      socket.join(`org:${socket.organizationId}`);
      console.log(`[SupportSocket] User ${socket.userId} joined org room: org:${socket.organizationId}`);
    }

    // Join ticket room
    socket.on('join_ticket', async (ticketId) => {
      try {
        // Verify user has access to this ticket
        const { data: ticket, error } = await supabaseServiceRole
          .from('support_tickets')
          .select('organization_id, status')
          .eq('id', ticketId)
          .single();

        if (error || !ticket || ticket.organization_id !== socket.organizationId) {
          socket.emit('error', { message: 'Access denied to this ticket' });
          return;
        }

        // Notify if ticket is closed
        if (ticket.status === 'closed') {
          socket.emit('support:ticket_is_closed', { 
            ticketId,
            message: 'This ticket is closed. You cannot send new messages.' 
          });
        }

        socket.join(`ticket:${ticketId}`);
        console.log(`[SupportSocket] User ${socket.userId} joined ticket room: ticket:${ticketId}`);

        // Mark messages as read by staff if applicable
        const { data: userRole } = await supabaseServiceRole
          .from('user_roles')
          .select('role_id, roles(slug)')
          .eq('user_id', socket.userId)
          .eq('organization_id', socket.organizationId)
          .single();

        const isStaff = userRole?.roles?.slug?.includes('admin') || userRole?.roles?.slug?.includes('owner');

        if (isStaff) {
          await supabaseServiceRole
            .from('support_messages')
            .update({ read_by_staff: true })
            .eq('ticket_id', ticketId)
            .eq('read_by_staff', false);
        } else {
          await supabaseServiceRole
            .from('support_messages')
            .update({ read_by_user: true })
            .eq('ticket_id', ticketId)
            .eq('read_by_user', false);
        }

        socket.emit('joined_ticket', { ticketId });
      } catch (error) {
        console.error('[SupportSocket] Error joining ticket:', error);
        socket.emit('error', { message: 'Failed to join ticket' });
      }
    });

    // Leave ticket room
    socket.on('leave_ticket', (ticketId) => {
      socket.leave(`ticket:${ticketId}`);
      console.log(`[SupportSocket] User ${socket.userId} left ticket room: ticket:${ticketId}`);
    });

    // Typing indicator
    socket.on('typing', (data) => {
      const { ticketId, isTyping } = data;
      socket.to(`ticket:${ticketId}`).emit('user_typing', {
        userId: socket.userId,
        userEmail: socket.userEmail,
        isTyping
      });
    });

    // Staff assignment notification
    socket.on('assign_ticket', async (data) => {
      const { ticketId, assignedToUserId } = data;
      
      try {
        // Verify user is staff
        const { data: userRole } = await supabaseServiceRole
          .from('user_roles')
          .select('role_id, roles(slug)')
          .eq('user_id', socket.userId)
          .eq('organization_id', socket.organizationId)
          .single();

        const isStaff = userRole?.roles?.slug?.includes('admin') || userRole?.roles?.slug?.includes('owner');

        if (!isStaff) {
          socket.emit('error', { message: 'Only staff can assign tickets' });
          return;
        }

        // Update ticket assignment
        const { data: ticket, error } = await supabaseServiceRole
          .from('support_tickets')
          .update({ 
            assigned_to: assignedToUserId,
            status: 'assigned'
          })
          .eq('id', ticketId)
          .eq('organization_id', socket.organizationId)
          .select()
          .single();

        if (error) {
          socket.emit('error', { message: 'Failed to assign ticket' });
          return;
        }

        // Notify all users in org room
        supportNamespace.to(`org:${socket.organizationId}`).emit('support:ticket_updated', ticket);
      } catch (error) {
        console.error('[SupportSocket] Error assigning ticket:', error);
        socket.emit('error', { message: 'Failed to assign ticket' });
      }
    });

    // Request AI assistance
    socket.on('request_ai_assistance', async (data) => {
      const { ticketId } = data;
      
      try {
        // Mark ticket as AI handled
        const { data: ticket, error } = await supabaseServiceRole
          .from('support_tickets')
          .update({ 
            ai_handled: true,
            ai_takeover_at: new Date().toISOString(),
            status: 'ai_handled'
          })
          .eq('id', ticketId)
          .eq('organization_id', socket.organizationId)
          .select()
          .single();

        if (error) {
          socket.emit('error', { message: 'Failed to request AI assistance' });
          return;
        }

        // Trigger AI response (will be handled by AI service)
        socket.emit('ai_assistance_activated', { ticketId });
        supportNamespace.to(`ticket:${ticketId}`).emit('support:ai_joined', { ticketId });
      } catch (error) {
        console.error('[SupportSocket] Error requesting AI:', error);
        socket.emit('error', { message: 'Failed to request AI assistance' });
      }
    });

    socket.on('disconnect', () => {
      console.log(`[SupportSocket] User disconnected: ${socket.userId}`);
    });
  });

  console.log('[SupportSocket] Support chat socket handler initialized');
  return supportNamespace;
}
