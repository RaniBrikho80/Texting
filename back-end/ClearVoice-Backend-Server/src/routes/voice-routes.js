const express = require('express');
const router = express.Router();
const { supabase } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');

router.get('/voices', authenticate, async (req, res) => {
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

module.exports = router;
