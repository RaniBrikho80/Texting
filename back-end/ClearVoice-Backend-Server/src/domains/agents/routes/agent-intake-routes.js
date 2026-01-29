import express from 'express';
import { agentIntakeService } from '../services/AgentIntakeService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';

const router = express.Router();

router.post('/start', authenticateToken, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];
    const userId = req.user?.id;
    const { agent_type, organization_name } = req.body;

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID required' });
    }

    const session = await agentIntakeService.createSession(
      organizationId, 
      userId, 
      agent_type || 'receptionist',
      organization_name || ''
    );
    
    res.json({
      success: true,
      session_id: session.id,
      initial_message: session.initial_message,
      status: session.status
    });
  } catch (error) {
    console.error('[AgentIntake] Error creating session:', error);
    res.status(500).json({ error: 'Failed to create intake session' });
  }
});

router.get('/sessions/:sessionId', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID required' });
    }

    const session = await agentIntakeService.getSession(sessionId);
    
    if (!session) {
      return res.status(404).json({ error: 'Session not found' });
    }

    if (session.organizationId !== organizationId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json({
      success: true,
      session: {
        id: session.id,
        status: session.status,
        agent_type: session.agentType,
        messages: session.messages,
        extracted_data: session.extractedData
      }
    });
  } catch (error) {
    console.error('[AgentIntake] Error fetching session:', error);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

router.post('/message', authenticateToken, async (req, res) => {
  try {
    const { session_id, message, agent_type } = req.body;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID required' });
    }

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, no-transform, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (res.socket) {
      res.socket.setNoDelay(true);
      res.socket.setTimeout(0);
    }

    res.flushHeaders();

    const sendSSE = (data) => {
      const payload = `data: ${JSON.stringify(data)}\n\n`;
      res.write(payload);
      if (typeof res.flush === 'function') {
        res.flush();
      }
    };

    sendSSE({ type: 'connected', padding: ' '.repeat(2048) });

    try {
      const result = await agentIntakeService.sendMessage(
        session_id,
        message,
        agent_type,
        (chunk) => {
          if (chunk.type === 'content') {
            sendSSE({
              type: 'content',
              content: chunk.content,
              accumulated: chunk.accumulated
            });
          } else if (chunk.type === 'tool_complete') {
            sendSSE({
              type: 'complete',
              content: '',
              isComplete: true,
              extractedData: chunk.extractedData
            });
          }
        }
      );

      if (!result.isComplete) {
        sendSSE({
          type: 'complete',
          content: result.response,
          isComplete: result.isComplete,
          extractedData: result.extractedData
        });
      }

      sendSSE({ type: 'done' });
      res.write('data: [DONE]\n\n');
      res.end();
    } catch (error) {
      console.error('[AgentIntake] Error processing message:', error);
      sendSSE({ type: 'error', message: 'Failed to process message' });
      res.end();
    }
  } catch (error) {
    console.error('[AgentIntake] Error in message handler:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to process message' });
    }
  }
});

export default router;
