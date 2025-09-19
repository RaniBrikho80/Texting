import express from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/authMiddleware.js';
import { logInfo, logWarn, logError } from '../../../shared/logger.js';

const router = express.Router();

// Initialize Supabase client
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
);

/**
 * Middleware to ensure user is in a development organization with proper permissions
 */
const requireDeveloperAccess = async (req, res, next) => {
  try {
    const userId = req.user?.id;
    const { orgId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Check if organization is a development org
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('id, name, is_development_org')
      .eq('id', orgId)
      .single();

    if (orgError || !org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    if (!org.is_development_org) {
      logWarn('[DevRoutes] Access denied - not a development organization', { orgId, userId });
      return res.status(403).json({ error: 'This feature is only available for development organizations' });
    }

    // Check user has master_admin system role or is org admin
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('id, system_role')
      .eq('id', userId)
      .single();

    if (userError || !user) {
      return res.status(401).json({ error: 'User not found' });
    }

    // Allow master admins
    if (user.system_role === 'master_admin') {
      req.isDeveloper = true;
      req.organization = org;
      return next();
    }

    // Check if user is org admin
    const { data: membership } = await supabase
      .from('user_organizations')
      .select('role')
      .eq('user_id', userId)
      .eq('organization_id', orgId)
      .single();

    if (membership && (membership.role === 'admin' || membership.role === 'owner')) {
      req.isDeveloper = true;
      req.organization = org;
      return next();
    }

    logWarn('[DevRoutes] Access denied - insufficient permissions', { orgId, userId, systemRole: user.system_role });
    return res.status(403).json({ error: 'Insufficient permissions for developer tools' });

  } catch (error) {
    logError('[DevRoutes] Error in requireDeveloperAccess middleware:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * @route GET /api/v1/dev/features/:orgId/overrides
 * @description Get all feature overrides for a development organization
 * @access Development Organization Admin/Master Admin only
 */
router.get('/features/:orgId/overrides', authenticateToken, requireDeveloperAccess, async (req, res) => {
  try {
    const { orgId } = req.params;

    const { data: overrides, error } = await supabase
      .from('organization_feature_overrides')
      .select(`
        feature_key,
        enabled,
        overridden_by,
        overridden_at,
        expires_at,
        features (
          feature_key,
          feature_name,
          description
        ),
        users!overridden_by (
          email,
          full_name
        )
      `)
      .eq('organization_id', orgId)
      .order('overridden_at', { ascending: false });

    if (error) {
      logError('[DevRoutes] Error fetching overrides:', error);
      return res.status(500).json({ error: 'Failed to fetch feature overrides' });
    }

    res.json({ overrides: overrides || [] });
  } catch (error) {
    logError('[DevRoutes] Error in GET /features/:orgId/overrides:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @route GET /api/v1/dev/features/:orgId/available
 * @description Get all available features that can be toggled
 * @access Development Organization Admin/Master Admin only
 */
router.get('/features/:orgId/available', authenticateToken, requireDeveloperAccess, async (req, res) => {
  try {
    const { orgId } = req.params;

    // Get organization type
    const { data: org, error: orgError } = await supabase
      .from('organizations')
      .select('organization_type')
      .eq('id', orgId)
      .single();

    if (orgError || !org) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    // Get all features
    const { data: allFeatures, error: featuresError } = await supabase
      .from('features')
      .select('feature_key, feature_name, description')
      .order('feature_name');

    if (featuresError) {
      logError('[DevRoutes] Error fetching features:', featuresError);
      return res.status(500).json({ error: 'Failed to fetch available features' });
    }

    // Get current overrides
    const { data: overrides } = await supabase
      .from('organization_feature_overrides')
      .select('feature_key, enabled')
      .eq('organization_id', orgId);

    // Get base features for organization type
    const { data: baseFeatures } = await supabase
      .from('organization_type_features')
      .select('feature_key')
      .eq('organization_type', org.organization_type)
      .eq('is_enabled', true);

    const baseFeatureKeys = new Set(baseFeatures?.map(f => f.feature_key) || []);
    const overrideMap = new Map((overrides || []).map(o => [o.feature_key, o.enabled]));

    // Build feature list with current state
    const featuresWithState = allFeatures.map(feature => {
      let currentState = baseFeatureKeys.has(feature.feature_key);
      let isOverridden = false;

      if (overrideMap.has(feature.feature_key)) {
        currentState = overrideMap.get(feature.feature_key);
        isOverridden = true;
      }

      return {
        ...feature,
        current_state: currentState,
        is_overridden: isOverridden,
        base_state: baseFeatureKeys.has(feature.feature_key)
      };
    });

    res.json({ 
      features: featuresWithState,
      organization_type: org.organization_type 
    });
  } catch (error) {
    logError('[DevRoutes] Error in GET /features/:orgId/available:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @route PATCH /api/v1/dev/features/:orgId/:featureKey
 * @description Toggle a feature override for a development organization
 * @access Development Organization Admin/Master Admin only
 */
router.patch('/features/:orgId/:featureKey', authenticateToken, requireDeveloperAccess, async (req, res) => {
  try {
    const { orgId, featureKey } = req.params;
    const { enabled, expires_at, reason } = req.body;
    const userId = req.user.id;

    if (typeof enabled !== 'boolean') {
      return res.status(400).json({ error: 'enabled must be a boolean value' });
    }

    // Check if feature exists
    const { data: feature, error: featureError } = await supabase
      .from('features')
      .select('feature_key, feature_name')
      .eq('feature_key', featureKey)
      .single();

    if (featureError || !feature) {
      return res.status(404).json({ error: 'Feature not found' });
    }

    // Check current state
    const { data: existingOverride } = await supabase
      .from('organization_feature_overrides')
      .select('enabled')
      .eq('organization_id', orgId)
      .eq('feature_key', featureKey)
      .single();

    const previousState = existingOverride?.enabled;

    // Upsert the override
    const { data: override, error: overrideError } = await supabase
      .from('organization_feature_overrides')
      .upsert({
        organization_id: orgId,
        feature_key: featureKey,
        enabled,
        overridden_by: userId,
        overridden_at: new Date().toISOString(),
        expires_at: expires_at || null
      }, {
        onConflict: 'organization_id,feature_key'
      })
      .select()
      .single();

    if (overrideError) {
      logError('[DevRoutes] Error setting override:', overrideError);
      return res.status(500).json({ error: 'Failed to set feature override' });
    }

    // Log to audit table
    const { error: auditError } = await supabase
      .from('feature_override_audit')
      .insert({
        organization_id: orgId,
        feature_key: featureKey,
        previous_state: previousState,
        new_state: enabled,
        changed_by: userId,
        reason: reason || `Feature ${enabled ? 'enabled' : 'disabled'} for testing`
      });

    if (auditError) {
      logWarn('[DevRoutes] Failed to log audit:', auditError);
      // Don't fail the request if audit logging fails
    }

    logInfo('[DevRoutes] Feature override updated', {
      orgId,
      featureKey,
      enabled,
      userId,
      expires_at
    });

    res.json({
      success: true,
      feature: feature.feature_name,
      feature_key: featureKey,
      enabled,
      expires_at: expires_at || null,
      message: `Feature "${feature.feature_name}" ${enabled ? 'enabled' : 'disabled'} successfully`
    });

  } catch (error) {
    logError('[DevRoutes] Error in PATCH /features/:orgId/:featureKey:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @route DELETE /api/v1/dev/features/:orgId/:featureKey
 * @description Remove a feature override (revert to default)
 * @access Development Organization Admin/Master Admin only
 */
router.delete('/features/:orgId/:featureKey', authenticateToken, requireDeveloperAccess, async (req, res) => {
  try {
    const { orgId, featureKey } = req.params;
    const userId = req.user.id;

    // Check if override exists
    const { data: existingOverride, error: checkError } = await supabase
      .from('organization_feature_overrides')
      .select('enabled')
      .eq('organization_id', orgId)
      .eq('feature_key', featureKey)
      .single();

    if (checkError || !existingOverride) {
      return res.status(404).json({ error: 'No override found for this feature' });
    }

    // Delete the override
    const { error: deleteError } = await supabase
      .from('organization_feature_overrides')
      .delete()
      .eq('organization_id', orgId)
      .eq('feature_key', featureKey);

    if (deleteError) {
      logError('[DevRoutes] Error deleting override:', deleteError);
      return res.status(500).json({ error: 'Failed to remove feature override' });
    }

    // Log to audit
    const { error: auditError } = await supabase
      .from('feature_override_audit')
      .insert({
        organization_id: orgId,
        feature_key: featureKey,
        previous_state: existingOverride.enabled,
        new_state: null,
        changed_by: userId,
        reason: 'Override removed - reverted to default'
      });

    if (auditError) {
      logWarn('[DevRoutes] Failed to log audit:', auditError);
    }

    logInfo('[DevRoutes] Feature override removed', {
      orgId,
      featureKey,
      userId
    });

    res.json({
      success: true,
      feature_key: featureKey,
      message: 'Feature override removed - using default settings'
    });

  } catch (error) {
    logError('[DevRoutes] Error in DELETE /features/:orgId/:featureKey:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @route DELETE /api/v1/dev/features/:orgId/overrides/all
 * @description Clear all feature overrides for an organization
 * @access Development Organization Admin/Master Admin only
 */
router.delete('/features/:orgId/overrides/all', authenticateToken, requireDeveloperAccess, async (req, res) => {
  try {
    const { orgId } = req.params;
    const userId = req.user.id;

    // Get current overrides for audit
    const { data: currentOverrides } = await supabase
      .from('organization_feature_overrides')
      .select('feature_key, enabled')
      .eq('organization_id', orgId);

    // Delete all overrides
    const { error: deleteError } = await supabase
      .from('organization_feature_overrides')
      .delete()
      .eq('organization_id', orgId);

    if (deleteError) {
      logError('[DevRoutes] Error clearing overrides:', deleteError);
      return res.status(500).json({ error: 'Failed to clear feature overrides' });
    }

    // Log each removal to audit
    if (currentOverrides && currentOverrides.length > 0) {
      const auditEntries = currentOverrides.map(override => ({
        organization_id: orgId,
        feature_key: override.feature_key,
        previous_state: override.enabled,
        new_state: null,
        changed_by: userId,
        reason: 'Bulk clear - all overrides removed'
      }));

      const { error: auditError } = await supabase
        .from('feature_override_audit')
        .insert(auditEntries);

      if (auditError) {
        logWarn('[DevRoutes] Failed to log audit:', auditError);
      }
    }

    logInfo('[DevRoutes] All feature overrides cleared', {
      orgId,
      userId,
      clearedCount: currentOverrides?.length || 0
    });

    res.json({
      success: true,
      cleared_count: currentOverrides?.length || 0,
      message: 'All feature overrides cleared - using default settings'
    });

  } catch (error) {
    logError('[DevRoutes] Error in DELETE /features/:orgId/overrides/all:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @route GET /api/v1/dev/features/:orgId/audit
 * @description Get audit history for feature changes
 * @access Development Organization Admin/Master Admin only
 */
router.get('/features/:orgId/audit', authenticateToken, requireDeveloperAccess, async (req, res) => {
  try {
    const { orgId } = req.params;
    const { limit = 50, offset = 0 } = req.query;

    const { data: auditLogs, error, count } = await supabase
      .from('feature_override_audit')
      .select(`
        *,
        features!feature_key (
          feature_name
        ),
        users!changed_by (
          email,
          full_name
        )
      `, { count: 'exact' })
      .eq('organization_id', orgId)
      .order('changed_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      logError('[DevRoutes] Error fetching audit logs:', error);
      return res.status(500).json({ error: 'Failed to fetch audit logs' });
    }

    res.json({
      audit_logs: auditLogs || [],
      total_count: count || 0,
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

  } catch (error) {
    logError('[DevRoutes] Error in GET /features/:orgId/audit:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;