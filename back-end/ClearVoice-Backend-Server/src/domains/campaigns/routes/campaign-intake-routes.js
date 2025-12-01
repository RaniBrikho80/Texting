import express from 'express';
import { campaignIntakeService } from '../services/CampaignIntakeService.js';
import { authenticateToken } from '../../../shared/middleware/auth.js';

const router = express.Router();

async function verifySessionOwnership(sessionId, organizationId) {
  const session = await campaignIntakeService.getSession(sessionId);
  if (!session) {
    return { valid: false, error: 'Session not found', status: 404 };
  }
  if (session.organizationId !== organizationId) {
    return { valid: false, error: 'Access denied', status: 403 };
  }
  return { valid: true, session };
}

router.post('/sessions', authenticateToken, async (req, res) => {
  try {
    const organizationId = req.headers['x-organization-id'];
    const userId = req.user?.id;

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID required' });
    }

    const session = await campaignIntakeService.createSession(organizationId, userId);
    
    res.json({
      success: true,
      session: {
        id: session.id,
        status: session.status
      }
    });
  } catch (error) {
    console.error('[CampaignIntake] Error creating session:', error);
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

    const ownership = await verifySessionOwnership(sessionId, organizationId);
    if (!ownership.valid) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    const session = ownership.session;

    res.json({
      success: true,
      session: {
        id: session.id,
        status: session.status,
        messages: session.messages,
        extractedData: session.extractedData
      }
    });
  } catch (error) {
    console.error('[CampaignIntake] Error fetching session:', error);
    res.status(500).json({ error: 'Failed to fetch session' });
  }
});

router.post('/sessions/:sessionId/message', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { message } = req.body;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID required' });
    }

    if (!message) {
      return res.status(400).json({ error: 'Message is required' });
    }

    const ownership = await verifySessionOwnership(sessionId, organizationId);
    if (!ownership.valid) {
      return res.status(ownership.status).json({ error: ownership.error });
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
      const result = await campaignIntakeService.sendMessage(
        sessionId,
        message,
        (chunk) => {
          sendSSE({
            type: 'chunk',
            content: chunk.content,
            accumulated: chunk.accumulated
          });
        }
      );

      sendSSE({
        type: 'complete',
        content: result.content,
        extractedData: result.extractedData,
        isComplete: result.isComplete
      });

      res.write('data: [DONE]\n\n');
      if (res.flush) res.flush();
      res.end();
    } catch (streamError) {
      console.error('[CampaignIntake] Stream error:', streamError);
      sendSSE({
        type: 'error',
        error: streamError.message
      });
      res.end();
    }
  } catch (error) {
    console.error('[CampaignIntake] Error sending message:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to send message' });
    }
  }
});

router.post('/sessions/:sessionId/complete', authenticateToken, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const { editedTitle } = req.body;
    const organizationId = req.headers['x-organization-id'];

    if (!organizationId) {
      return res.status(400).json({ error: 'Organization ID required' });
    }

    const ownership = await verifySessionOwnership(sessionId, organizationId);
    if (!ownership.valid) {
      return res.status(ownership.status).json({ error: ownership.error });
    }

    const session = ownership.session;

    if (!session.extractedData) {
      return res.status(400).json({ error: 'Session intake not complete' });
    }

    const finalData = {
      ...session.extractedData,
      suggestedTitle: editedTitle || session.extractedData.suggestedTitle
    };

    res.json({
      success: true,
      intakeData: finalData,
      messages: session.messages
    });
  } catch (error) {
    console.error('[CampaignIntake] Error completing session:', error);
    res.status(500).json({ error: 'Failed to complete intake session' });
  }
});

export default router;
