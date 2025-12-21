import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

class PromotionalCodeService {
  constructor() {
    this.defaultTrialDays = 30;
  }

  async validateCode(code, options = {}) {
    const { serviceType = null, planTier = null, userId = null } = options;

    if (!code) {
      return { valid: false, error: 'Promotional code is required' };
    }

    const normalizedCode = code.trim().toUpperCase();

    const { data: promoCode, error: fetchError } = await supabase
      .from('promotional_codes')
      .select('*')
      .ilike('code', normalizedCode)
      .single();

    if (fetchError || !promoCode) {
      console.log(`[PromotionalCodeService] Code not found: ${normalizedCode}`);
      return { valid: false, error: 'Invalid promotional code' };
    }

    if (!promoCode.is_active) {
      return { valid: false, error: 'This promotional code is no longer active' };
    }

    if (promoCode.expires_at && new Date(promoCode.expires_at) < new Date()) {
      return { valid: false, error: 'This promotional code has expired' };
    }

    if (promoCode.max_redemptions !== null && promoCode.times_redeemed >= promoCode.max_redemptions) {
      return { valid: false, error: 'This promotional code has reached its maximum redemptions' };
    }

    if (promoCode.applicable_service_types && promoCode.applicable_service_types.length > 0) {
      if (serviceType && !promoCode.applicable_service_types.includes(serviceType)) {
        return { 
          valid: false, 
          error: `This promotional code is not valid for ${serviceType} service` 
        };
      }
    }

    if (promoCode.applicable_plan_tiers && promoCode.applicable_plan_tiers.length > 0) {
      if (planTier && !promoCode.applicable_plan_tiers.includes(planTier)) {
        return { 
          valid: false, 
          error: `This promotional code is not valid for ${planTier} tier plans` 
        };
      }
    }

    if (userId) {
      const { data: existingRedemption } = await supabase
        .from('promotional_code_redemptions')
        .select('id')
        .eq('user_id', userId)
        .eq('promotional_code_id', promoCode.id)
        .single();

      if (existingRedemption) {
        return { valid: false, error: 'You have already redeemed this promotional code' };
      }
    }

    console.log(`[PromotionalCodeService] Code validated successfully: ${normalizedCode}`);

    return {
      valid: true,
      promoCode: {
        id: promoCode.id,
        code: promoCode.code,
        name: promoCode.name,
        description: promoCode.description,
        promotionType: promoCode.promotion_type,
        trialDays: promoCode.trial_days,
        discountPercent: promoCode.discount_percent,
        creditAmountCents: promoCode.credit_amount_cents,
        applicableServiceTypes: promoCode.applicable_service_types,
        applicablePlanTiers: promoCode.applicable_plan_tiers
      }
    };
  }

  async redeemCode(code, { userId, organizationId, subscriptionId = null, stripeSubscriptionId = null, ipAddress = null }) {
    if (!code || !userId || !organizationId) {
      throw new Error('Code, userId, and organizationId are required');
    }

    const validation = await this.validateCode(code, { userId });
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const promoCode = validation.promoCode;
    let promotionEndsAt = null;
    let benefitApplied = {};

    if (promoCode.promotionType === 'trial') {
      promotionEndsAt = new Date();
      promotionEndsAt.setDate(promotionEndsAt.getDate() + (promoCode.trialDays || this.defaultTrialDays));
      
      benefitApplied = {
        type: 'trial',
        trial_days: promoCode.trialDays || this.defaultTrialDays,
        trial_end_date: promotionEndsAt.toISOString()
      };
    } else if (promoCode.promotionType === 'discount') {
      benefitApplied = {
        type: 'discount',
        discount_percent: promoCode.discountPercent
      };
    } else if (promoCode.promotionType === 'credits') {
      benefitApplied = {
        type: 'credits',
        credit_amount_cents: promoCode.creditAmountCents
      };
    }

    const { data: redemption, error: insertError } = await supabase
      .from('promotional_code_redemptions')
      .insert({
        promotional_code_id: promoCode.id,
        user_id: userId,
        organization_id: organizationId,
        subscription_id: subscriptionId,
        code_used: promoCode.code,
        benefit_applied: benefitApplied,
        promotion_ends_at: promotionEndsAt?.toISOString() || null,
        status: 'active',
        stripe_subscription_id: stripeSubscriptionId,
        ip_address: ipAddress
      })
      .select('*')
      .single();

    if (insertError) {
      console.error('[PromotionalCodeService] Error redeeming code:', insertError);
      throw new Error('Failed to redeem promotional code');
    }

    console.log(`[PromotionalCodeService] Code redeemed successfully: ${promoCode.code} by user ${userId}`);

    return {
      success: true,
      redemption: {
        id: redemption.id,
        code: promoCode.code,
        benefitApplied,
        promotionEndsAt,
        status: redemption.status
      },
      promoCode
    };
  }

  async createCode({ 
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
    createdBy,
    metadata = {}
  }) {
    const normalizedCode = code.trim().toUpperCase();

    const { data: existing } = await supabase
      .from('promotional_codes')
      .select('id')
      .ilike('code', normalizedCode)
      .single();

    if (existing) {
      throw new Error('A promotional code with this code already exists');
    }

    const { data: newCode, error: insertError } = await supabase
      .from('promotional_codes')
      .insert({
        code: normalizedCode,
        name,
        description,
        promotion_type: promotionType,
        trial_days: trialDays,
        discount_percent: discountPercent,
        credit_amount_cents: creditAmountCents,
        applicable_service_types: applicableServiceTypes,
        applicable_plan_tiers: applicablePlanTiers,
        max_redemptions: maxRedemptions,
        expires_at: expiresAt,
        is_active: true,
        created_by: createdBy,
        metadata
      })
      .select('*')
      .single();

    if (insertError) {
      console.error('[PromotionalCodeService] Error creating code:', insertError);
      throw new Error(`Failed to create promotional code: ${insertError.message}`);
    }

    console.log(`[PromotionalCodeService] Created promotional code: ${normalizedCode}`);

    return this.formatPromoCode(newCode);
  }

  async updateCode(codeId, updates) {
    const allowedFields = [
      'name', 'description', 'is_active', 'max_redemptions', 'expires_at',
      'applicable_service_types', 'applicable_plan_tiers', 'metadata'
    ];

    const updateData = {};
    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        updateData[field] = updates[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      throw new Error('No valid fields to update');
    }

    const { data: updatedCode, error: updateError } = await supabase
      .from('promotional_codes')
      .update(updateData)
      .eq('id', codeId)
      .select('*')
      .single();

    if (updateError) {
      console.error('[PromotionalCodeService] Error updating code:', updateError);
      throw new Error(`Failed to update promotional code: ${updateError.message}`);
    }

    console.log(`[PromotionalCodeService] Updated promotional code: ${updatedCode.code}`);

    return this.formatPromoCode(updatedCode);
  }

  async deactivateCode(codeId) {
    return this.updateCode(codeId, { is_active: false });
  }

  async activateCode(codeId) {
    return this.updateCode(codeId, { is_active: true });
  }

  async getCode(codeId) {
    const { data, error } = await supabase
      .from('promotional_codes')
      .select('*')
      .eq('id', codeId)
      .single();

    if (error || !data) {
      return null;
    }

    return this.formatPromoCode(data);
  }

  async getAllCodes({ includeInactive = false, limit = 100, offset = 0 } = {}) {
    let query = supabase
      .from('promotional_codes')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (!includeInactive) {
      query = query.eq('is_active', true);
    }

    const { data, error, count } = await query;

    if (error) {
      console.error('[PromotionalCodeService] Error fetching codes:', error);
      throw new Error('Failed to fetch promotional codes');
    }

    return {
      codes: data.map(c => this.formatPromoCode(c)),
      total: count,
      limit,
      offset
    };
  }

  async getCodeRedemptions(codeId, { limit = 100, offset = 0 } = {}) {
    const { data, error, count } = await supabase
      .from('promotional_code_redemptions')
      .select(`
        *,
        organizations(id, name),
        promotional_codes(code, name)
      `, { count: 'exact' })
      .eq('promotional_code_id', codeId)
      .order('redeemed_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      console.error('[PromotionalCodeService] Error fetching redemptions:', error);
      throw new Error('Failed to fetch redemptions');
    }

    return {
      redemptions: data,
      total: count,
      limit,
      offset
    };
  }

  async getUserRedemptions(userId) {
    const { data, error } = await supabase
      .from('promotional_code_redemptions')
      .select(`
        *,
        promotional_codes(code, name, promotion_type)
      `)
      .eq('user_id', userId)
      .order('redeemed_at', { ascending: false });

    if (error) {
      console.error('[PromotionalCodeService] Error fetching user redemptions:', error);
      throw new Error('Failed to fetch user redemptions');
    }

    return data;
  }

  async getCodeStats(codeId) {
    const { data: code, error: codeError } = await supabase
      .from('promotional_codes')
      .select('*')
      .eq('id', codeId)
      .single();

    if (codeError || !code) {
      throw new Error('Promotional code not found');
    }

    const { data: redemptions, error: redemptionsError } = await supabase
      .from('promotional_code_redemptions')
      .select('status, redeemed_at')
      .eq('promotional_code_id', codeId);

    if (redemptionsError) {
      throw new Error('Failed to fetch redemption statistics');
    }

    const stats = {
      code: this.formatPromoCode(code),
      totalRedemptions: redemptions.length,
      activeRedemptions: redemptions.filter(r => r.status === 'active').length,
      expiredRedemptions: redemptions.filter(r => r.status === 'expired').length,
      convertedRedemptions: redemptions.filter(r => r.status === 'converted').length,
      redemptionsRemaining: code.max_redemptions 
        ? code.max_redemptions - redemptions.length 
        : 'unlimited'
    };

    return stats;
  }

  async generateUniqueCode(prefix = 'PROMO') {
    const characters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      let code = prefix;
      for (let i = 0; i < 6; i++) {
        code += characters.charAt(Math.floor(Math.random() * characters.length));
      }

      const { data } = await supabase
        .from('promotional_codes')
        .select('id')
        .ilike('code', code)
        .single();

      if (!data) {
        return code;
      }

      attempts++;
    }

    throw new Error('Failed to generate unique promotional code');
  }

  formatPromoCode(dbCode) {
    return {
      id: dbCode.id,
      code: dbCode.code,
      name: dbCode.name,
      description: dbCode.description,
      promotionType: dbCode.promotion_type,
      trialDays: dbCode.trial_days,
      discountPercent: dbCode.discount_percent,
      creditAmountCents: dbCode.credit_amount_cents,
      applicableServiceTypes: dbCode.applicable_service_types,
      applicablePlanTiers: dbCode.applicable_plan_tiers,
      maxRedemptions: dbCode.max_redemptions,
      timesRedeemed: dbCode.times_redeemed,
      expiresAt: dbCode.expires_at,
      isActive: dbCode.is_active,
      createdBy: dbCode.created_by,
      metadata: dbCode.metadata,
      createdAt: dbCode.created_at,
      updatedAt: dbCode.updated_at
    };
  }
}

export default new PromotionalCodeService();
