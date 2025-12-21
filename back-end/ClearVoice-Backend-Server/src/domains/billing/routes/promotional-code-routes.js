import express from 'express';
import { authenticateToken, requireMasterAdmin } from '../../../shared/middleware/auth.js';
import promotionalCodeService from '../services/PromotionalCodeService.js';

const router = express.Router();

router.post('/validate', async (req, res) => {
  try {
    const { code, serviceType, planTier } = req.body;

    if (!code) {
      return res.status(400).json({ 
        success: false, 
        error: 'Promotional code is required' 
      });
    }

    const result = await promotionalCodeService.validateCode(code, { 
      serviceType, 
      planTier 
    });

    if (result.valid) {
      return res.json({
        success: true,
        valid: true,
        data: {
          id: result.promoCode.id,
          code: result.promoCode.code,
          name: result.promoCode.name,
          description: result.promoCode.description,
          type: result.promoCode.promotionType,
          trial_days: result.promoCode.trialDays,
          discount_percent: result.promoCode.discountPercent,
          discount_amount: null,
          credits_amount: result.promoCode.creditAmountCents
        }
      });
    } else {
      return res.status(400).json({
        success: false,
        valid: false,
        error: result.error
      });
    }
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error validating code:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to validate promotional code' 
    });
  }
});

router.post('/validate-for-user', authenticateToken, async (req, res) => {
  try {
    const { code, serviceType, planTier } = req.body;
    const userId = req.user.id;

    if (!code) {
      return res.status(400).json({ 
        success: false, 
        error: 'Promotional code is required' 
      });
    }

    const result = await promotionalCodeService.validateCode(code, { 
      serviceType, 
      planTier,
      userId
    });

    if (result.valid) {
      return res.json({
        success: true,
        valid: true,
        promoCode: {
          id: result.promoCode.id,
          code: result.promoCode.code,
          name: result.promoCode.name,
          description: result.promoCode.description,
          promotionType: result.promoCode.promotionType,
          trialDays: result.promoCode.trialDays,
          discountPercent: result.promoCode.discountPercent
        }
      });
    } else {
      return res.status(400).json({
        success: false,
        valid: false,
        error: result.error
      });
    }
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error validating code for user:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to validate promotional code' 
    });
  }
});

router.get('/my-redemptions', authenticateToken, async (req, res) => {
  try {
    const userId = req.user.id;
    const redemptions = await promotionalCodeService.getUserRedemptions(userId);

    return res.json({
      success: true,
      redemptions
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error fetching user redemptions:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch redemptions' 
    });
  }
});

router.get('/admin/codes', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { includeInactive = 'false', limit = '100', offset = '0' } = req.query;

    const result = await promotionalCodeService.getAllCodes({
      includeInactive: includeInactive === 'true',
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10)
    });

    return res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error fetching codes:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch promotional codes' 
    });
  }
});

router.post('/admin/codes', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      code,
      name,
      description,
      promotionType = 'trial',
      trialDays = 30,
      discountPercent = 0,
      creditAmountCents = 0,
      applicableServiceTypes = null,
      applicablePlanTiers = null,
      maxRedemptions = null,
      expiresAt = null,
      metadata = {}
    } = req.body;

    if (!code || !name) {
      return res.status(400).json({
        success: false,
        error: 'Code and name are required'
      });
    }

    const newCode = await promotionalCodeService.createCode({
      code,
      name,
      description,
      promotionType,
      trialDays,
      discountPercent,
      creditAmountCents,
      applicableServiceTypes,
      applicablePlanTiers,
      maxRedemptions,
      expiresAt,
      createdBy: userId,
      metadata
    });

    console.log(`[PromotionalCodeRoutes] Master admin ${userId} created promo code: ${code}`);

    return res.status(201).json({
      success: true,
      code: newCode
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error creating code:', error);
    return res.status(400).json({ 
      success: false, 
      error: error.message || 'Failed to create promotional code' 
    });
  }
});

router.post('/admin/codes/generate', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { prefix = 'PROMO' } = req.body;

    const uniqueCode = await promotionalCodeService.generateUniqueCode(prefix);

    return res.json({
      success: true,
      code: uniqueCode
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error generating code:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to generate unique code' 
    });
  }
});

router.get('/admin/codes/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const code = await promotionalCodeService.getCode(id);

    if (!code) {
      return res.status(404).json({
        success: false,
        error: 'Promotional code not found'
      });
    }

    return res.json({
      success: true,
      code
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error fetching code:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch promotional code' 
    });
  }
});

router.put('/admin/codes/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const updatedCode = await promotionalCodeService.updateCode(id, updates);

    console.log(`[PromotionalCodeRoutes] Master admin ${req.user.id} updated promo code: ${updatedCode.code}`);

    return res.json({
      success: true,
      code: updatedCode
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error updating code:', error);
    return res.status(400).json({ 
      success: false, 
      error: error.message || 'Failed to update promotional code' 
    });
  }
});

router.post('/admin/codes/:id/deactivate', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const updatedCode = await promotionalCodeService.deactivateCode(id);

    console.log(`[PromotionalCodeRoutes] Master admin ${req.user.id} deactivated promo code: ${updatedCode.code}`);

    return res.json({
      success: true,
      code: updatedCode,
      message: 'Promotional code deactivated successfully'
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error deactivating code:', error);
    return res.status(400).json({ 
      success: false, 
      error: error.message || 'Failed to deactivate promotional code' 
    });
  }
});

router.post('/admin/codes/:id/activate', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const updatedCode = await promotionalCodeService.activateCode(id);

    console.log(`[PromotionalCodeRoutes] Master admin ${req.user.id} activated promo code: ${updatedCode.code}`);

    return res.json({
      success: true,
      code: updatedCode,
      message: 'Promotional code activated successfully'
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error activating code:', error);
    return res.status(400).json({ 
      success: false, 
      error: error.message || 'Failed to activate promotional code' 
    });
  }
});

router.get('/admin/codes/:id/redemptions', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { limit = '100', offset = '0' } = req.query;

    const result = await promotionalCodeService.getCodeRedemptions(id, {
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10)
    });

    return res.json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error fetching redemptions:', error);
    return res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch redemptions' 
    });
  }
});

router.get('/admin/codes/:id/stats', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const stats = await promotionalCodeService.getCodeStats(id);

    return res.json({
      success: true,
      stats
    });
  } catch (error) {
    console.error('[PromotionalCodeRoutes] Error fetching stats:', error);
    return res.status(500).json({ 
      success: false, 
      error: error.message || 'Failed to fetch promotional code statistics' 
    });
  }
});

export default router;
