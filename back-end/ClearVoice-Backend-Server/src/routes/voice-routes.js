import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../shared/middleware/auth.js';

const router = express.Router();

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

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
