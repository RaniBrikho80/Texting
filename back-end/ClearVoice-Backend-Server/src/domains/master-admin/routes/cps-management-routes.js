import express from 'express';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import { requireMasterAdmin } from '../../../shared/middleware/auth.js';
import { logInfo, logError } from '../../../../logger.js';
import twilioCPSService from '../services/TwilioCPSService.js';

dotenv.config();

const router = express.Router();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

router.get('/organizations', requireMasterAdmin, async (req, res) => {
    try {
        const { data: organizations, error } = await supabase
            .from('organizations')
            .select(`
                id,
                name,
                twilio_cps_limit,
                cps_verified_with_twilio,
                cps_billing_enabled,
                cps_last_updated_at,
                autodialer_dial_rate,
                autodialer_is_active,
                autodialer_max_concurrent_calls
            `)
            .order('name');

        if (error) {
            logError('CPSManagement', 'Failed to fetch organizations', { error });
            return res.status(500).json({ error: 'Failed to fetch organizations' });
        }

        const { data: pricingTiers } = await supabase
            .from('cps_pricing_tiers')
            .select('*')
            .eq('is_active', true)
            .order('min_cps');

        const orgsWithPricing = organizations.map(org => {
            const cpsLimit = org.twilio_cps_limit || 1;
            const tier = pricingTiers?.find(t => cpsLimit >= t.min_cps && cpsLimit <= t.max_cps);
            return {
                ...org,
                twilio_cps_limit: cpsLimit,
                cps_tier: tier ? {
                    id: tier.id,
                    description: tier.description,
                    monthly_rate_cents: tier.monthly_rate_cents
                } : null
            };
        });

        logInfo('CPSManagement', 'Fetched CPS settings for organizations', { 
            count: organizations.length 
        });

        res.json({
            success: true,
            organizations: orgsWithPricing,
            pricing_tiers: pricingTiers || []
        });

    } catch (error) {
        logError('CPSManagement', 'Error fetching CPS settings', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/organizations/:organizationId', requireMasterAdmin, async (req, res) => {
    try {
        const { organizationId } = req.params;

        const { data: organization, error } = await supabase
            .from('organizations')
            .select(`
                id,
                name,
                twilio_cps_limit,
                cps_verified_with_twilio,
                cps_billing_enabled,
                cps_last_updated_at,
                cps_last_updated_by,
                autodialer_dial_rate,
                autodialer_is_active,
                autodialer_max_concurrent_calls
            `)
            .eq('id', organizationId)
            .single();

        if (error || !organization) {
            return res.status(404).json({ error: 'Organization not found' });
        }

        const { data: auditLog } = await supabase
            .from('cps_audit_log')
            .select(`
                id,
                previous_cps,
                new_cps,
                change_reason,
                verified_with_twilio,
                created_at,
                changed_by
            `)
            .eq('organization_id', organizationId)
            .order('created_at', { ascending: false })
            .limit(10);

        const { data: billingRecords } = await supabase
            .from('cps_billing_records')
            .select('*')
            .eq('organization_id', organizationId)
            .order('billing_period_start', { ascending: false })
            .limit(12);

        res.json({
            success: true,
            organization,
            audit_log: auditLog || [],
            billing_records: billingRecords || []
        });

    } catch (error) {
        logError('CPSManagement', 'Error fetching organization CPS details', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/organizations/:organizationId', requireMasterAdmin, async (req, res) => {
    try {
        const { organizationId } = req.params;
        const { 
            twilio_cps_limit, 
            cps_verified_with_twilio, 
            cps_billing_enabled,
            change_reason 
        } = req.body;
        const userId = req.user?.id;

        if (twilio_cps_limit !== undefined) {
            if (!Number.isInteger(twilio_cps_limit) || twilio_cps_limit < 1 || twilio_cps_limit > 100) {
                return res.status(400).json({ error: 'CPS limit must be an integer between 1 and 100' });
            }
        }

        const { data: currentOrg, error: fetchError } = await supabase
            .from('organizations')
            .select('twilio_cps_limit, name')
            .eq('id', organizationId)
            .single();

        if (fetchError || !currentOrg) {
            return res.status(404).json({ error: 'Organization not found' });
        }

        const previousCps = currentOrg.twilio_cps_limit || 1;

        const updateData = {
            cps_last_updated_at: new Date().toISOString()
        };

        if (userId) {
            updateData.cps_last_updated_by = userId;
        }

        if (twilio_cps_limit !== undefined) {
            updateData.twilio_cps_limit = twilio_cps_limit;
            // Note: We don't modify autodialer_dial_rate here.
            // CPS limit acts as a ceiling - the autodialer enforces this when setDialingRate is called.
            // This allows orgs to have dial rates lower than their CPS limit if desired.
        }

        if (cps_verified_with_twilio !== undefined) {
            updateData.cps_verified_with_twilio = cps_verified_with_twilio;
        }

        if (cps_billing_enabled !== undefined) {
            updateData.cps_billing_enabled = cps_billing_enabled;
        }

        const { error: updateError } = await supabase
            .from('organizations')
            .update(updateData)
            .eq('id', organizationId);

        if (updateError) {
            logError('CPSManagement', 'Failed to update CPS settings', { error: updateError });
            return res.status(500).json({ error: 'Failed to update CPS settings' });
        }

        if (twilio_cps_limit !== undefined && twilio_cps_limit !== previousCps) {
            await supabase
                .from('cps_audit_log')
                .insert({
                    organization_id: organizationId,
                    previous_cps: previousCps,
                    new_cps: twilio_cps_limit,
                    changed_by: userId,
                    change_reason: change_reason || 'CPS limit updated by admin',
                    verified_with_twilio: cps_verified_with_twilio || false
                });
        }

        logInfo('CPSManagement', 'CPS settings updated', {
            organizationId,
            organizationName: currentOrg.name,
            previousCps,
            newCps: twilio_cps_limit,
            updatedBy: userId
        });

        res.json({
            success: true,
            message: 'CPS settings updated successfully',
            previous_cps: previousCps,
            new_cps: twilio_cps_limit || previousCps
        });

    } catch (error) {
        logError('CPSManagement', 'Error updating CPS settings', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/pricing-tiers', requireMasterAdmin, async (req, res) => {
    try {
        const { data: tiers, error } = await supabase
            .from('cps_pricing_tiers')
            .select('*')
            .order('min_cps');

        if (error) {
            logError('CPSManagement', 'Failed to fetch pricing tiers', { error });
            return res.status(500).json({ error: 'Failed to fetch pricing tiers' });
        }

        res.json({
            success: true,
            pricing_tiers: tiers || []
        });

    } catch (error) {
        logError('CPSManagement', 'Error fetching pricing tiers', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.put('/pricing-tiers/:tierId', requireMasterAdmin, async (req, res) => {
    try {
        const { tierId } = req.params;
        const { monthly_rate_cents, description, is_active } = req.body;

        const updateData = {};
        if (monthly_rate_cents !== undefined) {
            if (!Number.isInteger(monthly_rate_cents) || monthly_rate_cents < 0) {
                return res.status(400).json({ error: 'Monthly rate must be a non-negative integer (cents)' });
            }
            updateData.monthly_rate_cents = monthly_rate_cents;
        }
        if (description !== undefined) updateData.description = description;
        if (is_active !== undefined) updateData.is_active = is_active;
        updateData.updated_at = new Date().toISOString();

        const { error } = await supabase
            .from('cps_pricing_tiers')
            .update(updateData)
            .eq('id', tierId);

        if (error) {
            logError('CPSManagement', 'Failed to update pricing tier', { error });
            return res.status(500).json({ error: 'Failed to update pricing tier' });
        }

        logInfo('CPSManagement', 'Pricing tier updated', { tierId, updateData });

        res.json({
            success: true,
            message: 'Pricing tier updated successfully'
        });

    } catch (error) {
        logError('CPSManagement', 'Error updating pricing tier', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/pricing-tiers', requireMasterAdmin, async (req, res) => {
    try {
        const { min_cps, max_cps, monthly_rate_cents, description } = req.body;

        if (!Number.isInteger(min_cps) || !Number.isInteger(max_cps) || min_cps > max_cps) {
            return res.status(400).json({ error: 'Invalid CPS range' });
        }

        if (!Number.isInteger(monthly_rate_cents) || monthly_rate_cents < 0) {
            return res.status(400).json({ error: 'Monthly rate must be a non-negative integer (cents)' });
        }

        const { data, error } = await supabase
            .from('cps_pricing_tiers')
            .insert({
                min_cps,
                max_cps,
                monthly_rate_cents,
                description: description || `${min_cps}-${max_cps} CPS`
            })
            .select()
            .single();

        if (error) {
            logError('CPSManagement', 'Failed to create pricing tier', { error });
            return res.status(500).json({ error: 'Failed to create pricing tier' });
        }

        logInfo('CPSManagement', 'Pricing tier created', { tier: data });

        res.json({
            success: true,
            pricing_tier: data
        });

    } catch (error) {
        logError('CPSManagement', 'Error creating pricing tier', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/sync-all-from-twilio', requireMasterAdmin, async (req, res) => {
    try {
        logInfo('CPSManagement', 'Starting bulk CPS sync from Twilio');
        
        const result = await twilioCPSService.syncAllOrganizationsCPS();
        
        if (!result.success) {
            return res.status(500).json({ error: result.error });
        }

        logInfo('CPSManagement', 'Bulk CPS sync completed', result.results);

        res.json({
            success: true,
            message: `Synced ${result.results.synced} of ${result.results.total} organizations`,
            results: result.results
        });

    } catch (error) {
        logError('CPSManagement', 'Error syncing CPS from Twilio', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.get('/organizations/:organizationId/twilio-cps', requireMasterAdmin, async (req, res) => {
    try {
        const { organizationId } = req.params;
        
        const result = await twilioCPSService.getCPSLimitFromTwilio(organizationId);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        res.json({
            success: true,
            cps_limit: result.cpsLimit,
            account_sid: result.accountSid,
            account_status: result.accountStatus,
            friendly_name: result.friendlyName
        });

    } catch (error) {
        logError('CPSManagement', 'Error fetching CPS from Twilio', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/organizations/:organizationId/push-cps-to-twilio', requireMasterAdmin, async (req, res) => {
    try {
        const { organizationId } = req.params;
        const { cps_limit, reason } = req.body;
        const userId = req.user?.id;

        if (!cps_limit || !Number.isInteger(cps_limit) || cps_limit < 1 || cps_limit > 100) {
            return res.status(400).json({ error: 'CPS limit must be an integer between 1 and 100' });
        }

        const result = await twilioCPSService.pushCPSToTwilio(organizationId, cps_limit, userId, reason);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        logInfo('CPSManagement', 'CPS pushed to Twilio', {
            organizationId,
            previousCps: result.previousCps,
            newCps: result.newCps
        });

        res.json({
            success: true,
            message: 'CPS limit pushed to Twilio successfully',
            previous_cps: result.previousCps,
            new_cps: result.newCps
        });

    } catch (error) {
        logError('CPSManagement', 'Error pushing CPS to Twilio', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

router.post('/organizations/:organizationId/sync-from-twilio', requireMasterAdmin, async (req, res) => {
    try {
        const { organizationId } = req.params;
        
        const result = await twilioCPSService.getCPSLimitFromTwilio(organizationId);
        
        if (!result.success) {
            return res.status(400).json({ error: result.error });
        }

        const { data: currentOrg } = await supabase
            .from('organizations')
            .select('twilio_cps_limit')
            .eq('id', organizationId)
            .single();

        const previousCps = currentOrg?.twilio_cps_limit || 1;

        if (result.cpsLimit !== previousCps) {
            await supabase
                .from('organizations')
                .update({ 
                    twilio_cps_limit: result.cpsLimit,
                    cps_verified_with_twilio: true,
                    cps_last_updated_at: new Date().toISOString()
                })
                .eq('id', organizationId);

            await supabase.from('cps_audit_log').insert({
                organization_id: organizationId,
                previous_cps: previousCps,
                new_cps: result.cpsLimit,
                change_reason: 'Synced from Twilio sub-account',
                verified_with_twilio: true
            });
        } else {
            await supabase
                .from('organizations')
                .update({ 
                    cps_verified_with_twilio: true,
                    cps_last_updated_at: new Date().toISOString()
                })
                .eq('id', organizationId);
        }

        logInfo('CPSManagement', 'Synced CPS from Twilio for org', {
            organizationId,
            previousCps,
            currentCps: result.cpsLimit
        });

        res.json({
            success: true,
            message: 'CPS synced from Twilio successfully',
            previous_cps: previousCps,
            current_cps: result.cpsLimit,
            changed: result.cpsLimit !== previousCps
        });

    } catch (error) {
        logError('CPSManagement', 'Error syncing CPS from Twilio', { error: error.message });
        res.status(500).json({ error: 'Internal server error' });
    }
});

export default router;
