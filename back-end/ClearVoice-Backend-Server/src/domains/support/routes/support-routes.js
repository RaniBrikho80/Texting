import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import {
  sendNewTicketEmailNotification,
  sendNewTicketSMSNotification,
  sendNewMessageNotification
} from '../services/notification-service.js';
import staffNotificationService from '../../notifications/services/StaffNotificationService.js';
import AISupportChatService from '../services/AISupportChatService.js';

const router = express.Router();

// Initialize Supabase clients
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY);
const supabaseServiceRole = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

// Create a new support ticket
router.post('/tickets', authenticateToken, async (req, res) => {
  try {
    const { subject, category, priority, message } = req.body;
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Get user info
    const { data: userData, error: userError } = await supabase
      .from('auth.users')
      .select('email, raw_user_meta_data')
      .eq('id', userId)
      .single();

    const userEmail = userData?.email || req.user.email;
    const userName = userData?.raw_user_meta_data?.full_name || userData?.raw_user_meta_data?.name || userEmail;

    // Check if support settings exist for this org, create if not
    const { data: settings, error: settingsError } = await supabase
      .from('support_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    if (settingsError && settingsError.code === 'PGRST116') {
      // Create default settings
      await supabaseServiceRole
        .from('support_settings')
        .insert({
          organization_id: organizationId
        });
    }

    // Create the ticket (use service role to bypass RLS)
    const { data: ticket, error: ticketError } = await supabaseServiceRole
      .from('support_tickets')
      .insert({
        organization_id: organizationId,
        user_id: userId,
        user_email: userEmail,
        user_name: userName,
        subject: subject || 'Support Request',
        category: category || 'general',
        priority: priority || 'medium',
        status: 'open'
      })
      .select()
      .single();

    if (ticketError) {
      console.error('[SupportRoutes] Error creating ticket:', ticketError);
      return res.status(500).json({ error: 'Failed to create ticket' });
    }

    // Create the first message (use service role to bypass RLS)
    if (message) {
      const { error: messageError } = await supabaseServiceRole
        .from('support_messages')
        .insert({
          ticket_id: ticket.id,
          sender_type: 'user',
          sender_id: userId,
          sender_name: userName,
          sender_email: userEmail,
          message_text: message
        });

      if (messageError) {
        console.error('[SupportRoutes] Error creating message:', messageError);
      }
    }

    // Emit socket event for new ticket
    if (global.io) {
      global.io.to(`org:${organizationId}`).emit('support:new_ticket', {
        ticket,
        message
      });
    }

    // Send notifications (non-blocking)
    Promise.all([
      sendNewTicketEmailNotification(ticket, organizationId),
      sendNewTicketSMSNotification(ticket, organizationId)
    ]).catch(err => console.error('[SupportRoutes] Notification error:', err));

    // Get organization name for staff notification
    const { data: orgData } = await supabaseServiceRole
      .from('organizations')
      .select('name')
      .eq('id', organizationId)
      .single();

    // Send staff notification (non-blocking)
    staffNotificationService.notifySupportTicket({
      ticketId: ticket.id,
      organizationId,
      organizationName: orgData?.name || 'Unknown Organization',
      userId: userId,
      userName,
      userEmail,
      subject: ticket.subject,
      priority: ticket.priority
    }).catch(err => console.error('[SupportRoutes] Staff notification error:', err));

    // Send AI welcome message and initial response (non-blocking after res.json)
    res.json({ ticket });

    // Generate AI response after sending the response
    setImmediate(async () => {
      try {
        // Get all messages for context (just the initial message)
        const { data: allMessages } = await supabaseServiceRole
          .from('support_messages')
          .select('*')
          .eq('ticket_id', ticket.id)
          .order('created_at', { ascending: true });

        if (allMessages && allMessages.length > 0) {
          const aiResponse = await AISupportChatService.generateResponse(
            ticket.id,
            allMessages,
            orgData?.name || 'lojiq AI'
          );

          // Save AI message
          const aiMessageData = await AISupportChatService.saveAIMessage(ticket.id, aiResponse.message);

          // Emit AI message via socket
          if (aiMessageData && global.io) {
            global.io.to(`ticket:${ticket.id}`).emit('support:new_message', aiMessageData);
          }
        }
      } catch (aiError) {
        console.error('[SupportRoutes] AI initial response error:', aiError);
      }
    });
  } catch (error) {
    console.error('[SupportRoutes] Error in POST /tickets:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get ticket statistics for staff dashboard
router.get('/tickets/stats', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];

    const countByStatus = async (status) => {
      let query = supabaseServiceRole
        .from('support_tickets')
        .select('*', { count: 'exact', head: true });
      
      if (organizationId && organizationId !== 'all') {
        query = query.eq('organization_id', organizationId);
      }
      
      if (status) {
        query = query.eq('status', status);
      }
      
      const { count, error } = await query;
      if (error) throw error;
      return count || 0;
    };

    const [total, open, assigned, ai_handled, resolved, closed] = await Promise.all([
      countByStatus(null),
      countByStatus('open'),
      countByStatus('assigned'),
      countByStatus('ai_handled'),
      countByStatus('resolved'),
      countByStatus('closed')
    ]);

    res.json({ stats: { total, open, assigned, ai_handled, resolved, closed } });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets/stats:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Assign ticket to staff member
router.patch('/tickets/:ticketId/assign', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { assigned_to } = req.body;
    const organizationId = req.headers['x-organization-id'];

    const { data: ticket, error } = await supabaseServiceRole
      .from('support_tickets')
      .update({
        assigned_to,
        assigned_at: new Date().toISOString(),
        status: assigned_to ? 'assigned' : 'open'
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error assigning ticket:', error);
      return res.status(500).json({ error: 'Failed to assign ticket' });
    }

    if (global.io && organizationId) {
      global.io.to(`org:${organizationId}`).emit('support:ticket_updated', ticket);
    }

    res.json({ ticket });
  } catch (error) {
    console.error('[SupportRoutes] Error in PATCH /tickets/:ticketId/assign:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Bulk update tickets
router.post('/tickets/bulk-update', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { ticketIds, updates } = req.body;

    if (!ticketIds || !Array.isArray(ticketIds) || ticketIds.length === 0) {
      return res.status(400).json({ error: 'Ticket IDs required' });
    }

    const { data: tickets, error } = await supabaseServiceRole
      .from('support_tickets')
      .update(updates)
      .in('id', ticketIds)
      .select();

    if (error) {
      console.error('[SupportRoutes] Error bulk updating tickets:', error);
      return res.status(500).json({ error: 'Failed to update tickets' });
    }

    res.json({ tickets, updated: tickets?.length || 0 });
  } catch (error) {
    console.error('[SupportRoutes] Error in POST /tickets/bulk-update:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get internal notes for a ticket
router.get('/tickets/:ticketId/notes', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { ticketId } = req.params;

    const { data: notes, error } = await supabaseServiceRole
      .from('support_ticket_notes')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: false });

    if (error && error.code !== 'PGRST116') {
      console.error('[SupportRoutes] Error fetching notes:', error);
      return res.status(500).json({ error: 'Failed to fetch notes' });
    }

    res.json({ notes: notes || [] });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets/:ticketId/notes:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Add internal note to ticket
router.post('/tickets/:ticketId/notes', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { note_text } = req.body;
    const userId = req.user.id;

    if (!note_text?.trim()) {
      return res.status(400).json({ error: 'Note text required' });
    }

    const { data: note, error } = await supabaseServiceRole
      .from('support_ticket_notes')
      .insert({
        ticket_id: ticketId,
        staff_id: userId,
        staff_email: req.user.email,
        note_text: note_text.trim()
      })
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error creating note:', error);
      return res.status(500).json({ error: 'Failed to create note' });
    }

    res.json({ note });
  } catch (error) {
    console.error('[SupportRoutes] Error in POST /tickets/:ticketId/notes:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get canned responses
router.get('/canned-responses', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { data: responses, error } = await supabaseServiceRole
      .from('support_canned_responses')
      .select('*')
      .order('title', { ascending: true });

    if (error && error.code !== 'PGRST116') {
      console.error('[SupportRoutes] Error fetching canned responses:', error);
      return res.status(500).json({ error: 'Failed to fetch canned responses' });
    }

    res.json({ responses: responses || [] });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /canned-responses:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Create canned response
router.post('/canned-responses', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { title, body, category } = req.body;
    const userId = req.user.id;

    if (!title?.trim() || !body?.trim()) {
      return res.status(400).json({ error: 'Title and body required' });
    }

    const { data: response, error } = await supabaseServiceRole
      .from('support_canned_responses')
      .insert({
        title: title.trim(),
        body: body.trim(),
        category: category || 'general',
        created_by: userId
      })
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error creating canned response:', error);
      return res.status(500).json({ error: 'Failed to create canned response' });
    }

    res.json({ response });
  } catch (error) {
    console.error('[SupportRoutes] Error in POST /canned-responses:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Delete canned response
router.delete('/canned-responses/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const { error } = await supabaseServiceRole
      .from('support_canned_responses')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('[SupportRoutes] Error deleting canned response:', error);
      return res.status(500).json({ error: 'Failed to delete canned response' });
    }

    res.json({ success: true });
  } catch (error) {
    console.error('[SupportRoutes] Error in DELETE /canned-responses/:id:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get staff members for assignment dropdown
router.get('/staff', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { data: masterAdmins, error: maError } = await supabaseServiceRole
      .from('master_admins')
      .select('user_id, email');

    const { data: promptEngineers, error: peError } = await supabaseServiceRole
      .from('prompt_engineers')
      .select('user_id, email');

    if (maError || peError) {
      console.error('[SupportRoutes] Error fetching staff:', maError || peError);
      return res.status(500).json({ error: 'Failed to fetch staff' });
    }

    const staffMap = new Map();
    
    (masterAdmins || []).forEach(m => {
      if (m.user_id && m.email) {
        staffMap.set(m.user_id, { id: m.user_id, email: m.email, name: m.email.split('@')[0] });
      }
    });
    
    (promptEngineers || []).forEach(p => {
      if (p.user_id && p.email && !staffMap.has(p.user_id)) {
        staffMap.set(p.user_id, { id: p.user_id, email: p.email, name: p.email.split('@')[0] });
      }
    });

    const staff = Array.from(staffMap.values());
    res.json({ staff });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /staff:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get tickets for organization (or all organizations if no header provided)
// SECURITY: Only master admins can view tickets (Staff Support Portal)
router.get('/tickets', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];
    const { status, assigned_to } = req.query;

    let query = supabaseServiceRole
      .from('support_tickets')
      .select(`
        *,
        messages:support_messages(count)
      `);

    // If organization ID is provided, filter by it
    // Otherwise, fetch tickets across all organizations
    if (organizationId) {
      query = query.eq('organization_id', organizationId);
    }

    query = query.order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    if (assigned_to) {
      query = query.eq('assigned_to', assigned_to);
    }

    const { data: tickets, error } = await query;

    if (error) {
      console.error('[SupportRoutes] Error fetching tickets:', error);
      return res.status(500).json({ error: 'Failed to fetch tickets' });
    }

    res.json({ tickets });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's active or recently closed ticket
// IMPORTANT: This route must be defined before /tickets/:ticketId to avoid route conflicts
router.get('/tickets/active', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Check for active ticket (open, assigned, or ai_handled)
    let { data: ticket, error } = await supabaseServiceRole
      .from('support_tickets')
      .select('*')
      .eq('user_id', userId)
      .eq('organization_id', organizationId)
      .in('status', ['open', 'assigned', 'ai_handled'])
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[SupportRoutes] Error fetching active ticket:', error);
      return res.status(500).json({ error: 'Failed to fetch active ticket' });
    }

    // If no active ticket, check for recently closed ticket that hasn't shown reopen prompt
    if (!ticket) {
      const { data: closedTicket, error: closedError } = await supabaseServiceRole
        .from('support_tickets')
        .select('*')
        .eq('user_id', userId)
        .eq('organization_id', organizationId)
        .eq('status', 'closed')
        .eq('reopen_prompt_shown', false)
        .order('closed_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (closedError) {
        console.error('[SupportRoutes] Error fetching closed ticket:', closedError);
        return res.status(500).json({ error: 'Failed to fetch closed ticket' });
      }

      if (closedTicket) {
        ticket = closedTicket;
      }
    }

    res.json({ ticket: ticket || null });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets/active:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user's ticket history (for ticket history panel)
router.get('/tickets/history', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Validate organization membership
    const { data: membership, error: membershipError } = await supabaseServiceRole
      .from('organization_users')
      .select('id')
      .eq('user_id', userId)
      .eq('organization_id', organizationId)
      .single();

    if (membershipError || !membership) {
      return res.status(403).json({ error: 'Not a member of this organization' });
    }

    // Get all tickets for this user in this organization
    const { data: tickets, error } = await supabaseServiceRole
      .from('support_tickets')
      .select('id, subject, status, category, priority, created_at, closed_at, ai_handled, ai_summary')
      .eq('user_id', userId)
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      console.error('[SupportRoutes] Error fetching ticket history:', error);
      return res.status(500).json({ error: 'Failed to fetch ticket history' });
    }

    res.json({ tickets: tickets || [] });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets/history:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get single ticket with messages
// SECURITY: Only master admins can view ticket details (Staff Support Portal)
router.get('/tickets/:ticketId', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const organizationId = req.headers['x-organization-id'];

    const { data: ticket, error: ticketError } = await supabaseServiceRole
      .from('support_tickets')
      .select('*')
      .eq('id', ticketId)
      .eq('organization_id', organizationId)
      .single();

    if (ticketError) {
      console.error('[SupportRoutes] Error fetching ticket:', ticketError);
      return res.status(500).json({ error: 'Failed to fetch ticket' });
    }

    const { data: messages, error: messagesError } = await supabaseServiceRole
      .from('support_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });

    if (messagesError) {
      console.error('[SupportRoutes] Error fetching messages:', messagesError);
      return res.status(500).json({ error: 'Failed to fetch messages' });
    }

    res.json({ ticket, messages });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets/:ticketId:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update ticket
// SECURITY: Only master admins can update tickets (Staff Support Portal)
router.patch('/tickets/:ticketId', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const organizationId = req.headers['x-organization-id'];
    const updates = req.body;

    const { data: ticket, error } = await supabaseServiceRole
      .from('support_tickets')
      .update(updates)
      .eq('id', ticketId)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error updating ticket:', error);
      return res.status(500).json({ error: 'Failed to update ticket' });
    }

    // Emit socket event for ticket update
    if (global.io) {
      global.io.to(`org:${organizationId}`).emit('support:ticket_updated', ticket);
    }

    res.json({ ticket });
  } catch (error) {
    console.error('[SupportRoutes] Error in PATCH /tickets/:ticketId:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get messages for a specific ticket
router.get('/tickets/:ticketId/messages', authenticateToken, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Verify user owns this ticket or is staff
    const { data: ticket, error: ticketError } = await supabaseServiceRole
      .from('support_tickets')
      .select('user_id, organization_id')
      .eq('id', ticketId)
      .single();

    if (ticketError || !ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    // Check if user owns ticket or is staff
    const { data: userRole } = await supabase
      .from('user_roles')
      .select('role_id, roles(slug)')
      .eq('user_id', userId)
      .eq('organization_id', organizationId)
      .single();

    const isStaff = userRole?.roles?.slug?.includes('admin') || userRole?.roles?.slug?.includes('owner');

    if (ticket.user_id !== userId && !isStaff) {
      return res.status(403).json({ error: 'Access denied' });
    }

    if (ticket.organization_id !== organizationId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Fetch messages
    const { data: messages, error: messagesError } = await supabaseServiceRole
      .from('support_messages')
      .select('*')
      .eq('ticket_id', ticketId)
      .order('created_at', { ascending: true });

    if (messagesError) {
      console.error('[SupportRoutes] Error fetching messages:', messagesError);
      return res.status(500).json({ error: 'Failed to fetch messages' });
    }

    res.json({ messages });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /tickets/:ticketId/messages:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Close a ticket
router.put('/tickets/:ticketId/close', authenticateToken, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { allowReopen = true, reason = '' } = req.body;
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Verify ticket exists and user has access
    const { data: existingTicket, error: ticketError } = await supabaseServiceRole
      .from('support_tickets')
      .select('user_id, status')
      .eq('id', ticketId)
      .eq('organization_id', organizationId)
      .single();

    if (ticketError || !existingTicket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    // Check if user is staff or owner of ticket
    const { data: userRole } = await supabase
      .from('user_roles')
      .select('role_id, roles(slug)')
      .eq('user_id', userId)
      .eq('organization_id', organizationId)
      .single();

    const isStaff = userRole?.roles?.slug?.includes('admin') || userRole?.roles?.slug?.includes('owner');
    const isOwner = existingTicket.user_id === userId;

    if (!isStaff && !isOwner) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Update ticket to closed
    const { data: ticket, error } = await supabaseServiceRole
      .from('support_tickets')
      .update({
        status: 'closed',
        closed_at: new Date().toISOString(),
        closed_by: userId,
        closed_by_type: isStaff ? 'staff' : 'user',
        closure_reason: reason,
        allow_reopen: isStaff ? allowReopen : true, // Only staff can restrict reopening
        resolved_at: isOwner ? new Date().toISOString() : null // If user closes, mark as resolved
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error closing ticket:', error);
      return res.status(500).json({ error: 'Failed to close ticket' });
    }

    // Emit socket event for ticket closure
    if (global.io) {
      global.io.to(`ticket:${ticketId}`).emit('support:ticket_closed', {
        ticketId,
        closedBy: isStaff ? 'staff' : 'user',
        allowReopen
      });
      global.io.to(`org:${organizationId}`).emit('support:ticket_updated', ticket);
    }

    res.json({ ticket });
  } catch (error) {
    console.error('[SupportRoutes] Error in PUT /tickets/:ticketId/close:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Reopen a ticket
router.put('/tickets/:ticketId/reopen', authenticateToken, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Verify ticket exists and user has access
    const { data: existingTicket, error: ticketError } = await supabaseServiceRole
      .from('support_tickets')
      .select('user_id, status, allow_reopen')
      .eq('id', ticketId)
      .eq('organization_id', organizationId)
      .single();

    if (ticketError || !existingTicket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    // Check if ticket is closed
    if (existingTicket.status !== 'closed') {
      return res.status(400).json({ error: 'Ticket is not closed' });
    }

    // Check if user owns the ticket
    if (existingTicket.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Check if reopening is allowed
    if (!existingTicket.allow_reopen) {
      return res.status(403).json({ error: 'This ticket cannot be reopened. Please create a new ticket.' });
    }

    // Reopen the ticket
    const { data: ticket, error } = await supabaseServiceRole
      .from('support_tickets')
      .update({
        status: 'open',
        reopened_at: new Date().toISOString(),
        reopen_prompt_shown: true,
        closed_at: null,
        closed_by: null,
        closed_by_type: null
      })
      .eq('id', ticketId)
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error reopening ticket:', error);
      return res.status(500).json({ error: 'Failed to reopen ticket' });
    }

    // Emit socket event for ticket reopening
    if (global.io) {
      global.io.to(`ticket:${ticketId}`).emit('support:ticket_reopened', { ticketId });
      global.io.to(`org:${organizationId}`).emit('support:ticket_updated', ticket);
    }

    res.json({ ticket });
  } catch (error) {
    console.error('[SupportRoutes] Error in PUT /tickets/:ticketId/reopen:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Mark reopen prompt as shown
router.put('/tickets/:ticketId/mark-prompt-shown', authenticateToken, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    // Verify user owns this ticket
    const { data: existingTicket } = await supabaseServiceRole
      .from('support_tickets')
      .select('user_id')
      .eq('id', ticketId)
      .eq('organization_id', organizationId)
      .single();

    if (!existingTicket || existingTicket.user_id !== userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Mark prompt as shown
    const { data: ticket, error } = await supabaseServiceRole
      .from('support_tickets')
      .update({ reopen_prompt_shown: true })
      .eq('id', ticketId)
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error marking prompt shown:', error);
      return res.status(500).json({ error: 'Failed to update ticket' });
    }

    res.json({ ticket });
  } catch (error) {
    console.error('[SupportRoutes] Error in PUT /tickets/:ticketId/mark-prompt-shown:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Send a message
router.post('/tickets/:ticketId/messages', authenticateToken, async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { message } = req.body;
    const userId = req.user.id;
    const organizationId = req.headers['x-organization-id'];

    // Check if ticket is closed
    const { data: ticketStatus } = await supabaseServiceRole
      .from('support_tickets')
      .select('status')
      .eq('id', ticketId)
      .single();

    if (ticketStatus?.status === 'closed') {
      return res.status(400).json({ error: 'Cannot send messages to a closed ticket' });
    }

    // Get user info
    const { data: userData } = await supabase
      .from('auth.users')
      .select('email, raw_user_meta_data')
      .eq('id', userId)
      .single();

    const userEmail = userData?.email || req.user.email;
    const userName = userData?.raw_user_meta_data?.full_name || userData?.raw_user_meta_data?.name || userEmail;

    // Determine sender type (check if user is staff)
    const { data: userRole } = await supabase
      .from('user_roles')
      .select('role_id, roles(slug)')
      .eq('user_id', userId)
      .eq('organization_id', organizationId)
      .single();

    const isStaff = userRole?.roles?.slug?.includes('admin') || userRole?.roles?.slug?.includes('owner');
    const senderType = isStaff ? 'staff' : 'user';

    const { data: messageData, error } = await supabaseServiceRole
      .from('support_messages')
      .insert({
        ticket_id: ticketId,
        sender_type: senderType,
        sender_id: userId,
        sender_name: userName,
        sender_email: userEmail,
        message_text: message
      })
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error creating message:', error);
      return res.status(500).json({ error: 'Failed to send message' });
    }

    // Update ticket's first_response_at if this is first staff response
    if (senderType === 'staff') {
      const { data: ticket } = await supabaseServiceRole
        .from('support_tickets')
        .select('first_response_at')
        .eq('id', ticketId)
        .single();

      if (!ticket?.first_response_at) {
        await supabaseServiceRole
          .from('support_tickets')
          .update({ first_response_at: new Date().toISOString() })
          .eq('id', ticketId);
      }
    }

    // Emit socket event for new message
    if (global.io) {
      global.io.to(`ticket:${ticketId}`).emit('support:new_message', messageData);
      global.io.to(`org:${organizationId}`).emit('support:message_notification', {
        ticketId,
        message: messageData
      });
    }

    // Get ticket details for notification
    const { data: ticketDetails } = await supabaseServiceRole
      .from('support_tickets')
      .select('*')
      .eq('id', ticketId)
      .single();

    // Send notification (non-blocking)
    if (ticketDetails) {
      sendNewMessageNotification(messageData, ticketDetails, organizationId)
        .catch(err => console.error('[SupportRoutes] Message notification error:', err));
    }

    // Return response immediately so user isn't blocked by AI latency
    res.json({ message: messageData });

    // Generate AI response for user messages (truly non-blocking via setImmediate)
    if (senderType === 'user') {
      console.log('[SupportRoutes] Starting AI response generation for ticket:', ticketId);
      setImmediate(async () => {
        try {
          console.log('[SupportRoutes] AI setImmediate executing for ticket:', ticketId);
          // Get all messages for context
          const { data: allMessages } = await supabaseServiceRole
            .from('support_messages')
            .select('*')
            .eq('ticket_id', ticketId)
            .order('created_at', { ascending: true });

          // Get organization name for personalization
          const { data: orgData } = await supabaseServiceRole
            .from('organizations')
            .select('name')
            .eq('id', organizationId)
            .single();

          console.log('[SupportRoutes] Calling AISupportChatService.generateResponse for ticket:', ticketId);
          const aiResponse = await AISupportChatService.generateResponse(
            ticketId,
            allMessages || [],
            orgData?.name || 'lojiq AI'
          );
          console.log('[SupportRoutes] AI response received:', aiResponse?.message?.substring(0, 50) + '...');

          // Save AI message
          const aiMessageData = await AISupportChatService.saveAIMessage(ticketId, aiResponse.message);
          console.log('[SupportRoutes] AI message saved:', aiMessageData?.id);

          // Emit AI message via socket (use supportIO namespace for /support connected clients)
          const socketIO = global.supportIO || global.io;
          if (aiMessageData && socketIO) {
            console.log('[SupportRoutes] Emitting support:new_message to ticket room:', `ticket:${ticketId}`, 'using supportIO:', !!global.supportIO);
            socketIO.to(`ticket:${ticketId}`).emit('support:new_message', aiMessageData);
            console.log('[SupportRoutes] Socket emit completed');
          } else {
            console.log('[SupportRoutes] Socket emit skipped - aiMessageData:', !!aiMessageData, 'socketIO:', !!socketIO);
          }

          // If AI determined a ticket should be created/updated with summary
          if (aiResponse.shouldCreateTicket && aiResponse.ticketData) {
            await AISupportChatService.updateTicketWithAISummary(ticketId, aiResponse.ticketData);
            
            // Notify staff that this ticket needs human review
            if (global.io) {
              global.io.to(`org:${organizationId}`).emit('support:needs_human_review', {
                ticketId,
                summary: aiResponse.ticketData.summary
              });
            }
          }
        } catch (aiError) {
          console.error('[SupportRoutes] AI response error (non-fatal):', aiError);
          // Don't fail - AI failures are logged but don't affect user experience
        }
      });
    }
  } catch (error) {
    console.error('[SupportRoutes] Error in POST /tickets/:ticketId/messages:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get support settings
// SECURITY: Only master admins can view support settings (Staff Support Portal)
router.get('/settings', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    let { data: settings, error } = await supabaseServiceRole
      .from('support_settings')
      .select('*')
      .eq('organization_id', organizationId)
      .single();

    // Create default settings if they don't exist
    if (error && error.code === 'PGRST116') {
      const { data: newSettings, error: createError } = await supabaseServiceRole
        .from('support_settings')
        .insert({ organization_id: organizationId })
        .select()
        .single();

      if (createError) {
        console.error('[SupportRoutes] Error creating settings:', createError);
        return res.status(500).json({ error: 'Failed to create settings' });
      }

      settings = newSettings;
    } else if (error) {
      console.error('[SupportRoutes] Error fetching settings:', error);
      return res.status(500).json({ error: 'Failed to fetch settings' });
    }

    res.json({ settings });
  } catch (error) {
    console.error('[SupportRoutes] Error in GET /settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update support settings
// SECURITY: Only master admins can update support settings (Staff Support Portal)
router.patch('/settings', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];
    const updates = req.body;

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID is required' });
    }

    const { data: settings, error } = await supabaseServiceRole
      .from('support_settings')
      .update(updates)
      .eq('organization_id', organizationId)
      .select()
      .single();

    if (error) {
      console.error('[SupportRoutes] Error updating settings:', error);
      return res.status(500).json({ error: 'Failed to update settings' });
    }

    res.json({ settings });
  } catch (error) {
    console.error('[SupportRoutes] Error in PATCH /settings:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
