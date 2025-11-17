import express from 'express';
import { logImportant, logError, logInfo } from '../../../shared/logger.js';
import { createClient } from '@supabase/supabase-js';

const router = express.Router();

// Initialize Supabase client with service role for admin operations
const supabaseServiceRole = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

// GET /api/v1/user/profile - Get current user's profile
router.get('/profile', async (req, res) => {
  try {
    const userId = req.user.id;
    
    logInfo(`[UserProfile] Fetching profile for user: ${userId}`);
    
    // Use service role only for reading - RLS would restrict this anyway
    const { data: profile, error: profileError } = await supabaseServiceRole
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    
    if (profileError) {
      logError(`[UserProfile] Error fetching profile:`, profileError);
      return res.status(500).json({ error: 'Failed to fetch profile' });
    }
    
    if (!profile) {
      return res.status(404).json({ error: 'Profile not found' });
    }
    
    // Fetch user preferences if they exist
    const { data: preferences } = await supabaseServiceRole
      .from('user_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    return res.json({
      id: profile.id,
      email: profile.email,
      full_name: profile.full_name,
      phone_number: profile.phone_number,
      timezone: preferences?.timezone || 'America/New_York',
      profile_picture_url: profile.profile_picture_url
    });
    
  } catch (error) {
    logError('[UserProfile] Error in GET /profile:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/v1/user/profile - Update current user's profile
router.put('/profile', async (req, res) => {
  try {
    const userId = req.user.id;
    const { full_name, phone_number, timezone, profile_picture_url } = req.body;
    
    logImportant(`[UserProfile] Updating profile for user: ${userId}`);
    
    // Validate inputs
    if (full_name && (typeof full_name !== 'string' || full_name.length > 200)) {
      return res.status(400).json({ error: 'Invalid full name' });
    }
    
    if (phone_number && (typeof phone_number !== 'string' || phone_number.length > 50)) {
      return res.status(400).json({ error: 'Invalid phone number' });
    }
    
    if (profile_picture_url && (typeof profile_picture_url !== 'string' || !profile_picture_url.startsWith('http'))) {
      return res.status(400).json({ error: 'Invalid profile picture URL' });
    }
    
    // Update profile table
    const { data: updatedProfile, error: profileError } = await supabaseServiceRole
      .from('profiles')
      .update({
        full_name,
        phone_number,
        profile_picture_url,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select()
      .single();
    
    if (profileError) {
      logError(`[UserProfile] Error updating profile:`, profileError);
      return res.status(500).json({ error: 'Failed to update profile' });
    }
    
    // Update or insert user preferences for timezone
    if (timezone) {
      const { error: prefsError } = await supabaseServiceRole
        .from('user_preferences')
        .upsert({
          user_id: userId,
          timezone,
          updated_at: new Date().toISOString()
        }, {
          onConflict: 'user_id'
        });
      
      if (prefsError) {
        logError(`[UserProfile] Error updating preferences:`, prefsError);
      }
    }
    
    logInfo(`[UserProfile] Profile updated successfully for user: ${userId}`);
    return res.json({ success: true, profile: updatedProfile });
    
  } catch (error) {
    logError('[UserProfile] Error in PUT /profile:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/v1/user/change-password - Change user's password
// Note: This uses Supabase Admin API to update password after verification
// The password change is logged via audit trail
router.post('/change-password', async (req, res) => {
  try {
    const userId = req.user.id;
    const { currentPassword, newPassword } = req.body;
    
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current and new passwords are required' });
    }
    
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters' });
    }
    
    logImportant(`[UserProfile] Password change request for user: ${userId}`);
    
    // Get user's email from profile
    const { data: profile, error: profileError } = await supabaseServiceRole
      .from('profiles')
      .select('email')
      .eq('id', userId)
      .single();
    
    if (profileError || !profile) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Use a separate Supabase client to verify the current password
    // This prevents credential leakage by using a fresh client
    const { createClient } = await import('@supabase/supabase-js');
    const verifyClient = createClient(
      process.env.SUPABASE_URL,
      process.env.SUPABASE_ANON_KEY
    );
    
    const { error: signInError } = await verifyClient.auth.signInWithPassword({
      email: profile.email,
      password: currentPassword
    });
    
    if (signInError) {
      logError(`[UserProfile] Current password verification failed for user: ${userId}`);
      return res.status(401).json({ error: 'Current password is incorrect' });
    }
    
    // Update password using admin API
    const { error: updateError } = await supabaseServiceRole.auth.admin.updateUserById(
      userId,
      { password: newPassword }
    );
    
    if (updateError) {
      logError(`[UserProfile] Error updating password:`, updateError);
      return res.status(500).json({ error: 'Failed to update password' });
    }
    
    logImportant(`[UserProfile] Password changed successfully for user: ${userId}`);
    return res.json({ success: true, message: 'Password changed successfully' });
    
  } catch (error) {
    logError('[UserProfile] Error in POST /change-password:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/v1/user/notification-preferences - Get notification preferences
router.get('/notification-preferences', async (req, res) => {
  try {
    const userId = req.user.id;
    
    logInfo(`[UserProfile] Fetching notification preferences for user: ${userId}`);
    
    const { data: preferences, error } = await supabaseServiceRole
      .from('user_notification_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
      logError(`[UserProfile] Error fetching notification preferences:`, error);
      return res.status(500).json({ error: 'Failed to fetch notification preferences' });
    }
    
    // Return default preferences if none exist
    const defaultPreferences = {
      campaign_notifications: true,
      lead_alerts: true,
      call_transfer_notifications: true,
      voicemail_alerts: true,
      sms_reply_notifications: true,
      system_alerts: true,
      delivery_method: 'both',
      frequency: 'realtime'
    };
    
    return res.json(preferences || defaultPreferences);
    
  } catch (error) {
    logError('[UserProfile] Error in GET /notification-preferences:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/v1/user/notification-preferences - Update notification preferences
router.put('/notification-preferences', async (req, res) => {
  try {
    const userId = req.user.id;
    const preferences = req.body;
    
    // Validate delivery_method and frequency
    const validDeliveryMethods = ['email', 'sms', 'both'];
    const validFrequencies = ['realtime', 'hourly', 'daily'];
    
    if (preferences.delivery_method && !validDeliveryMethods.includes(preferences.delivery_method)) {
      return res.status(400).json({ error: 'Invalid delivery method' });
    }
    
    if (preferences.frequency && !validFrequencies.includes(preferences.frequency)) {
      return res.status(400).json({ error: 'Invalid frequency' });
    }
    
    logImportant(`[UserProfile] Updating notification preferences for user: ${userId}`);
    
    const { data, error } = await supabaseServiceRole
      .from('user_notification_preferences')
      .upsert({
        user_id: userId,
        ...preferences,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      })
      .select()
      .single();
    
    if (error) {
      logError(`[UserProfile] Error updating notification preferences:`, error);
      return res.status(500).json({ error: 'Failed to update notification preferences' });
    }
    
    logInfo(`[UserProfile] Notification preferences updated for user: ${userId}`);
    return res.json({ success: true, preferences: data });
    
  } catch (error) {
    logError('[UserProfile] Error in PUT /notification-preferences:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/v1/user/communication-preferences - Get communication preferences
router.get('/communication-preferences', async (req, res) => {
  try {
    const userId = req.user.id;
    
    logInfo(`[UserProfile] Fetching communication preferences for user: ${userId}`);
    
    const { data: preferences, error } = await supabaseServiceRole
      .from('user_communication_preferences')
      .select('*')
      .eq('user_id', userId)
      .single();
    
    if (error && error.code !== 'PGRST116') {
      logError(`[UserProfile] Error fetching communication preferences:`, error);
      return res.status(500).json({ error: 'Failed to fetch communication preferences' });
    }
    
    // Return default preferences if none exist
    const defaultPreferences = {
      language: 'en',
      date_format: 'MM/DD/YYYY',
      time_format: '12h',
      default_caller_id: null
    };
    
    return res.json(preferences || defaultPreferences);
    
  } catch (error) {
    logError('[UserProfile] Error in GET /communication-preferences:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/v1/user/communication-preferences - Update communication preferences
router.put('/communication-preferences', async (req, res) => {
  try {
    const userId = req.user.id;
    const preferences = req.body;
    
    // Validate time_format
    const validTimeFormats = ['12h', '24h'];
    if (preferences.time_format && !validTimeFormats.includes(preferences.time_format)) {
      return res.status(400).json({ error: 'Invalid time format' });
    }
    
    logImportant(`[UserProfile] Updating communication preferences for user: ${userId}`);
    
    const { data, error } = await supabaseServiceRole
      .from('user_communication_preferences')
      .upsert({
        user_id: userId,
        ...preferences,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      })
      .select()
      .single();
    
    if (error) {
      logError(`[UserProfile] Error updating communication preferences:`, error);
      return res.status(500).json({ error: 'Failed to update communication preferences' });
    }
    
    logInfo(`[UserProfile] Communication preferences updated for user: ${userId}`);
    return res.json({ success: true, preferences: data });
    
  } catch (error) {
    logError('[UserProfile] Error in PUT /communication-preferences:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
