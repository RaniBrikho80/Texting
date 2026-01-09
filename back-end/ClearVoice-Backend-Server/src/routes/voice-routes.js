import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../shared/middleware/auth.js';
import VoicePreviewService from '../domains/telephony/services/VoicePreviewService.js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/**
 * @route POST /api/v1/voices/:voiceId/preview
 * @desc Generate a voice preview audio sample using Ultravox API
 * @access Protected - Requires authentication
 */
router.post('/voices/:voiceId/preview', authenticateToken, async (req, res) => {
  try {
    const { voiceId } = req.params;
    const { text } = req.body;

    if (!voiceId) {
      return res.status(400).json({
        success: false,
        message: 'Voice ID is required'
      });
    }

    // First, get the Ultravox voice_id from the database
    const { data: voice, error: voiceError } = await supabase
      .from('voices')
      .select('voice_id, name')
      .eq('voice_id', voiceId)
      .eq('is_active', true)
      .single();

    // If not found by voice_id, try by database id
    let ultravoxVoiceId = voiceId;
    if (voiceError || !voice) {
      const { data: voiceById } = await supabase
        .from('voices')
        .select('voice_id, name')
        .eq('id', voiceId)
        .eq('is_active', true)
        .single();
      
      if (voiceById) {
        ultravoxVoiceId = voiceById.voice_id;
      }
    } else {
      ultravoxVoiceId = voice.voice_id;
    }

    console.log(`[VoiceRoutes] Generating preview for voice: ${ultravoxVoiceId}`);

    const result = await VoicePreviewService.generateVoicePreview(
      ultravoxVoiceId,
      text || "Hello! I'm here to help you today. How can I assist you?"
    );

    if (!result.success) {
      return res.status(500).json({
        success: false,
        message: result.error || 'Failed to generate voice preview'
      });
    }

    // Set appropriate headers and send audio
    res.set('Content-Type', result.contentType || 'audio/wav');
    res.set('Content-Length', result.audio.length);
    res.set('Cache-Control', 'public, max-age=86400'); // Cache for 24 hours
    return res.send(result.audio);

  } catch (error) {
    console.error('[VoiceRoutes] Error generating voice preview:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

router.get('/voices', authenticateToken, async (req, res) => {
  try {
    const { data: voices, error } = await supabase
      .from('voices')
      .select('*')
      .eq('is_active', true)
      .order('name');

    if (error) {
      console.error('[VoiceRoutes] Error fetching voices:', error);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch voices',
        error: error.message
      });
    }

    return res.status(200).json({
      success: true,
      data: voices
    });
  } catch (error) {
    console.error('[VoiceRoutes] Unexpected error:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
});

export default router;
