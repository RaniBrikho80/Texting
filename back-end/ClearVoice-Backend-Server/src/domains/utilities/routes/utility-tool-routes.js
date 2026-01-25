import express from 'express';

const router = express.Router();

/**
 * GET /api/v1/utilities/tools/get-current-datetime
 * Ultravox tool endpoint - returns current date and time
 * Called by AI agent when it needs to know the current time
 */
router.get('/get-current-datetime', async (req, res) => {
  try {
    const { timezone = 'America/New_York' } = req.query;

    console.log('[UtilityTool] getCurrentDateTime called:', { timezone });

    const now = new Date();
    
    // Format options for human-readable output
    const dateOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: timezone
    };
    
    const timeOptions = {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: timezone,
      timeZoneName: 'short'
    };

    let formattedDate, formattedTime, dayOfWeek, isoString;
    
    try {
      formattedDate = now.toLocaleDateString('en-US', dateOptions);
      formattedTime = now.toLocaleTimeString('en-US', timeOptions);
      dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long', timeZone: timezone });
      
      // Create timezone-aware ISO string
      const tzFormatter = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      });
      const parts = tzFormatter.formatToParts(now);
      const getPart = (type) => parts.find(p => p.type === type)?.value || '';
      isoString = `${getPart('year')}-${getPart('month')}-${getPart('day')}T${getPart('hour')}:${getPart('minute')}:${getPart('second')}`;
    } catch (tzError) {
      console.warn('[UtilityTool] Invalid timezone, falling back to UTC:', tzError.message);
      formattedDate = now.toLocaleDateString('en-US', { ...dateOptions, timeZone: 'UTC' });
      formattedTime = now.toLocaleTimeString('en-US', { ...timeOptions, timeZone: 'UTC' });
      dayOfWeek = now.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
      isoString = now.toISOString();
    }

    // Determine time of day for natural conversation
    const hour = parseInt(now.toLocaleTimeString('en-US', { hour: 'numeric', hour12: false, timeZone: timezone }));
    let timeOfDay;
    if (hour >= 5 && hour < 12) {
      timeOfDay = 'morning';
    } else if (hour >= 12 && hour < 17) {
      timeOfDay = 'afternoon';
    } else if (hour >= 17 && hour < 21) {
      timeOfDay = 'evening';
    } else {
      timeOfDay = 'night';
    }

    const response = {
      success: true,
      current_datetime: isoString,
      formatted_date: formattedDate,
      formatted_time: formattedTime,
      day_of_week: dayOfWeek,
      time_of_day: timeOfDay,
      timezone: timezone,
      unix_timestamp: Math.floor(now.getTime() / 1000),
      natural_reference: `It is currently ${formattedTime} on ${formattedDate}`
    };

    console.log('[UtilityTool] Returning datetime:', response);
    
    return res.status(200).json(response);
    
  } catch (error) {
    console.error('[UtilityTool] getCurrentDateTime error:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to get current date/time',
      message: error.message
    });
  }
});

export default router;
