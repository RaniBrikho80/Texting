import { Router } from 'express';
import { supabase } from '../services/dids.js';  // Assuming supabase client is exported from dids.js

const router = Router();

// Basic API key validation middleware
const validateApiKey = (req, res, next) => {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey || apiKey !== process.env.API_KEY) {
        return res.status(401).json({
            success: false,
            error: 'Invalid or missing API key'
        });
    }
    next();
};

// Apply API key validation to all routes

// Get all required area codes
router.get('/required-area-codes', validateApiKey, async (req, res) => {
    try {
        const { data, error } = await supabase
            .from('required_area_codes')
            .select('*')
            .order('state');

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        console.error('Error fetching required area codes:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Add a new required area code
router.post('/required-area-codes', validateApiKey, async (req, res) => {
    try {
        const { areaCode, state, fallbackAreaCode } = req.body;

        // Validate input
        if (!areaCode || !state) {
            return res.status(400).json({
                success: false,
                error: 'Area code and state are required'
            });
        }

        // Check if area code is valid format
        if (!/^\d{3}$/.test(areaCode)) {
            return res.status(400).json({
                success: false,
                error: 'Area code must be exactly 3 digits'
            });
        }

        // If fallback provided, verify it exists
        if (fallbackAreaCode) {
            const { data: fallbackExists } = await supabase
                .from('required_area_codes')
                .select('area_code')
                .eq('area_code', fallbackAreaCode)
                .single();

            if (!fallbackExists) {
                return res.status(400).json({
                    success: false,
                    error: 'Fallback area code must exist in the system'
                });
            }
        }

        const { data, error } = await supabase
            .from('required_area_codes')
            .upsert({
                area_code: areaCode,
                state,
                fallback_area_code: fallbackAreaCode
            }, {
                onConflict: 'area_code'
            })
            .select()
            .single();

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        console.error('Error adding required area code:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Update a required area code
router.put('/required-area-codes/:areaCode', validateApiKey, async (req, res) => {
    try {
        const { areaCode } = req.params;
        const { state, fallbackAreaCode } = req.body;

        // If fallback provided, verify it exists
        if (fallbackAreaCode) {
            const { data: fallbackExists } = await supabase
                .from('required_area_codes')
                .select('area_code')
                .eq('area_code', fallbackAreaCode)
                .single();

            if (!fallbackExists) {
                return res.status(400).json({
                    success: false,
                    error: 'Fallback area code must exist in the system'
                });
            }
        }

        const { data, error } = await supabase
            .from('required_area_codes')
            .update({
                state,
                fallback_area_code: fallbackAreaCode
            })
            .eq('area_code', areaCode)
            .select()
            .single();

        if (error) throw error;
        if (!data) {
            return res.status(404).json({
                success: false,
                error: 'Area code not found'
            });
        }

        res.json({ success: true, data });
    } catch (error) {
        console.error('Error updating required area code:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Delete a required area code
router.delete('/required-area-codes/:areaCode', validateApiKey, async (req, res) => {
    try {
        const { areaCode } = req.params;

        // Check if this area code is used as a fallback
        const { data: usedAsFallback } = await supabase
            .from('required_area_codes')
            .select('area_code')
            .eq('fallback_area_code', areaCode)
            .limit(1);

        if (usedAsFallback?.length > 0) {
            return res.status(400).json({
                success: false,
                error: 'Cannot delete area code that is used as a fallback'
            });
        }

        const { error } = await supabase
            .from('required_area_codes')
            .delete()
            .eq('area_code', areaCode);

        if (error) throw error;

        res.json({ success: true });
    } catch (error) {
        console.error('Error deleting required area code:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Get coverage report
router.get('/coverage-report', validateApiKey, async (req, res) => {
    try {
        // Get all required area codes
        const { data: requiredCodes, error: requiredError } = await supabase
            .from('required_area_codes')
            .select('*')
            .order('state');

        if (requiredError) throw requiredError;

        // Get all active DIDs
        const { data: activeDIDs, error: didsError } = await supabase
            .from('phone_numbers')
            .select('*')
            .eq('is_active', true);

        if (didsError) throw didsError;

        // Create a map of available area codes
        const availableAreaCodes = new Set(activeDIDs.map(did => did.area_code));
        
        // Analyze coverage
        const coverage = requiredCodes.map(required => {
            const hasDirectDID = availableAreaCodes.has(required.area_code);
            const hasFallbackDID = required.fallback_area_code && availableAreaCodes.has(required.fallback_area_code);
            
            return {
                ...required,
                coverage_status: hasDirectDID ? 'full' : (hasFallbackDID ? 'fallback' : 'missing'),
                fallback_available: hasFallbackDID
            };
        });

        // Generate summary
        const summary = {
            total: coverage.length,
            full_coverage: coverage.filter(c => c.coverage_status === 'full').length,
            fallback_coverage: coverage.filter(c => c.coverage_status === 'fallback').length,
            missing_coverage: coverage.filter(c => c.coverage_status === 'missing').length
        };

        res.json({
            success: true,
            summary,
            coverage
        });
    } catch (error) {
        console.error('Error generating coverage report:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router; 