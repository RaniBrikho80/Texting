import { createClient } from '@supabase/supabase-js';
import express from 'express';
import { authenticateToken, requirePermission } from '../../../shared/middleware/auth.js';
import { clearQueueForOrganization } from '../../campaigns/services/autodialer.js';

const router = express.Router();

// Validate required environment variables
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(
    supabaseUrl,
    serviceRoleKey,
    {
        auth: {
            autoRefreshToken: false,
            persistSession: false
        }
    }
);

/**
 * Stores leads in Supabase.
 * @param {string[]} leads - Array of strings formatted as either:
 *   - NEW FORMAT (11 fields): "first_name:last_name:phone_number:email:property_address:city:state:postal_code:credit_score:ssn:annual_income"
 *   - OLD FORMAT (6 fields): "full_name:phone_number:credit_score:email_address:property_address:annual_income"
 * @returns {Promise<object>} - Success or error response.
 */
async function storeLeadsInSupabase(leads, organization_id, campaign_id) {
    try {
        if (!leads) {
            throw new Error('Leads parameter is undefined or null');
        }
        if (!organization_id) {
            throw new Error('organization_id is required for multi-tenancy');
        }

        if (!Array.isArray(leads)) {
            throw new Error(`Expected array, got ${typeof leads}`);
        }

        // First, update calls to remove their lead_id references
        // If campaign_id is provided, only update calls for that campaign
        let updateQuery = supabase
            .from('calls')
            .update({ lead_id: null })
            .not('lead_id', 'is', null)
            .eq('organization_id', organization_id);
        
        if (campaign_id) {
            updateQuery = updateQuery.eq('campaign_id', campaign_id);
        }

        const { error: updateError } = await updateQuery;

        if (updateError) {
            throw new Error(`Failed to update calls: ${updateError.message}`);
        }

        // Clear the autodialer queue before deleting leads to prevent stale references
        try {
            const clearedCount = clearQueueForOrganization(organization_id);
            console.log(`[LEAD_UPLOAD] Cleared ${clearedCount} leads from autodialer queue for organization ${organization_id}`);
        } catch (queueError) {
            console.error(`[LEAD_UPLOAD] Failed to clear autodialer queue for organization ${organization_id}:`, queueError);
            // Don't fail the lead upload if queue clearing fails
        }

        // Now we can safely delete existing leads
        // If campaign_id is provided, only delete leads for that campaign
        let deleteQuery = supabase
            .from('leads')
            .delete()
            .neq('phone_number', '')
            .eq('organization_id', organization_id);
        
        if (campaign_id) {
            deleteQuery = deleteQuery.eq('campaign_id', campaign_id);
        }

        const { error: deleteError } = await deleteQuery;

        if (deleteError) {
            throw new Error(`Failed to clear existing leads: ${deleteError.message}`);
        }

        const formattedLeads = leads.map((lead, index) => {
            if (typeof lead !== 'string') {
                throw new Error(`Lead at index ${index} is not a string: ${JSON.stringify(lead)}`);
            }

            const parts = lead.split(':');
            
            // Support both NEW (11 fields) and OLD (6 fields) formats
            let leadData;
            
            if (parts.length === 11) {
                // NEW FORMAT: first_name:last_name:phone_number:email:property_address:city:state:postal_code:credit_score:ssn:annual_income
                const [first_name, last_name, phone_number, email, property_address, city, state, postal_code, credit_score, ssn, annual_income] = parts;
                
                // Validate phone number
                if (!phone_number || !/^\+?\d+$/.test(phone_number.trim())) {
                    throw new Error(`Invalid phone number at index ${index}: ${phone_number}`);
                }
                
                // Handle credit score
                let parsedCreditScore = null;
                if (credit_score && credit_score !== 'NO_CREDIT') {
                    parsedCreditScore = parseInt(credit_score);
                    if (isNaN(parsedCreditScore)) {
                        throw new Error(`Invalid credit score at index ${index}: ${credit_score}`);
                    }
                }
                
                // Handle annual income
                let parsedAnnualIncome = null;
                if (annual_income && annual_income !== 'NO_INCOME') {
                    parsedAnnualIncome = parseInt(annual_income.replace(/\D/g, ''));
                    if (isNaN(parsedAnnualIncome)) {
                        throw new Error(`Invalid annual income at index ${index}: ${annual_income}`);
                    }
                }
                
                leadData = {
                    first_name: first_name === 'NO_FIRST_NAME' ? null : first_name.trim(),
                    last_name: last_name === 'NO_LAST_NAME' ? null : last_name.trim(),
                    full_name: (first_name && last_name) ? `${first_name.trim()} ${last_name.trim()}` : null,
                    phone_number: phone_number.trim(),
                    email_address: email === 'NO_EMAIL' ? null : email.trim(),
                    property_address: property_address === 'NO_ADDRESS' ? null : property_address.trim(),
                    city: city === 'NO_CITY' ? null : city.trim(),
                    state: state === 'NO_STATE' ? null : state.trim(),
                    postal_code: postal_code === 'NO_POSTAL_CODE' ? null : postal_code.trim(),
                    credit_score: parsedCreditScore,
                    ssn: ssn === 'NO_SSN' ? null : ssn.trim(),
                    annual_income: parsedAnnualIncome
                };
            } else if (parts.length === 6) {
                // OLD FORMAT: full_name:phone_number:credit_score:email_address:property_address:annual_income
                const [full_name, phone_number, credit_score, email_address, property_address, annual_income] = parts;
                
                // Validate phone number
                if (!phone_number || !/^\+?\d+$/.test(phone_number.trim())) {
                    throw new Error(`Invalid phone number at index ${index}: ${phone_number}`);
                }
                
                // Handle credit score
                let parsedCreditScore = null;
                if (credit_score !== 'NO_CREDIT') {
                    parsedCreditScore = parseInt(credit_score);
                    if (isNaN(parsedCreditScore)) {
                        throw new Error(`Invalid credit score at index ${index}: ${credit_score}`);
                    }
                }
                
                // Handle annual income
                let parsedAnnualIncome = null;
                if (annual_income !== 'NO_INCOME') {
                    parsedAnnualIncome = parseInt(annual_income.replace(/\D/g, ''));
                    if (isNaN(parsedAnnualIncome)) {
                        throw new Error(`Invalid annual income at index ${index}: ${annual_income}`);
                    }
                }
                
                // Try to split full_name into first and last (best effort)
                const nameParts = full_name.trim().split(' ');
                const firstName = nameParts[0] || null;
                const lastName = nameParts.slice(1).join(' ') || null;
                
                leadData = {
                    full_name: full_name.trim(),
                    first_name: firstName,
                    last_name: lastName,
                    phone_number: phone_number.trim(),
                    email_address: email_address === 'NO_EMAIL' ? null : email_address.trim(),
                    property_address: property_address === 'NO_ADDRESS' ? null : property_address.trim(),
                    credit_score: parsedCreditScore,
                    annual_income: parsedAnnualIncome,
                    city: null,
                    state: null,
                    postal_code: null,
                    ssn: null
                };
            } else {
                throw new Error(`Invalid lead format at index ${index}. Expected 11 fields (NEW) or 6 fields (OLD), got ${parts.length} fields`);
            }

            return {
                ...leadData,
                created_at: new Date().toISOString(),
                status: 'pending',
                call_duration: null,
                last_call_attempt: null,
                organization_id,
                campaign_id,
                campaign_attempts: 0,
                is_suppressed: false
            };
        });

        // Batch insert leads to avoid timeout with large datasets
        const BATCH_SIZE = 500; // Supabase can handle 500 rows per insert efficiently
        const insertedLeads = [];
        
        for (let i = 0; i < formattedLeads.length; i += BATCH_SIZE) {
            const batch = formattedLeads.slice(i, i + BATCH_SIZE);
            const { data, error } = await supabase
                .from('leads')
                .insert(batch)
                .select();

            if (error) {
                throw new Error(`Supabase insertion failed at batch ${Math.floor(i / BATCH_SIZE) + 1}: ${error.message}`);
            }

            insertedLeads.push(...data);
            
            // Log progress for large uploads
            if (formattedLeads.length > BATCH_SIZE) {
                console.log(`[LEAD_UPLOAD] Progress: ${Math.min(i + BATCH_SIZE, formattedLeads.length)}/${formattedLeads.length} leads inserted`);
            }
        }

        return insertedLeads;
    } catch (error) {
        console.error('Lead storage error:', error.message);
        throw error;
    }
}

/**
 * Stores call information in Supabase.
 * @param {string} callSid - The Twilio Call SID.
 * @param {string} toNumber - The phone number the call was made to.
 * @param {number} duration - Duration of the call in seconds.
 * @returns {Promise<object>} - Success or error response.
 */
async function storeCallInfoInSupabase(callSid, toNumber, duration, organization_id) {
    console.log(`Storing call information for call SID: ${callSid}, to number: ${toNumber}, duration: ${duration}s`);

    if (!organization_id) {
        throw new Error('organization_id is required for org-scoped call storage');
    }

    // Note: Call limit enforcement is handled at call initiation points (autodialer, etc.)
    // Always store call records for accurate billing and audit trails

    const { data, error } = await supabase.from('calls').insert([
        {
            call_sid: callSid,
            to_number: toNumber,
            duration: duration,
            status: 'completed',
            available_for_transfer: false,
            created_at: new Date().toISOString(),
            organization_id
        }
    ]);

    if (error) {
        console.error('Error inserting call information into Supabase:', error);
        throw new Error(error.message);
    }

    console.log('Call information successfully inserted into Supabase:', data);
    return data;
}

// API endpoint to upload leads and store them in Supabase
router.post('/api/v1/upload-leads', authenticateToken, requirePermission('campaigns:manage_leads'), async (req, res) => {
    if (!req.body) {
        return res.status(400).json({ error: 'Request body is required' });
    }

    if (!req.body.leads) {
        return res.status(400).json({ error: 'No leads array found in request body' });
    }

    if (!Array.isArray(req.body.leads)) {
        return res.status(400).json({ error: 'Leads must be an array' });
    }

    // CAMPAIGN-ONLY REQUIREMENT: campaign_id is now mandatory
    if (!req.body.campaign_id) {
        return res.status(400).json({
            error: 'campaign_id is required. All leads must be associated with a campaign.'
        });
    }

    const organization_id = req.organization_id;
    if (!organization_id) {
        return res.status(400).json({ error: 'X-Organization-ID header is required for multi-tenancy' });
    }

    try {
        // Verify that the campaign exists and belongs to this organization
        const { data: campaign, error: campaignError } = await supabase
            .from('campaigns')
            .select('id, name, status')
            .eq('id', req.body.campaign_id)
            .eq('organization_id', organization_id)
            .single();

        if (campaignError || !campaign) {
            return res.status(400).json({
                error: 'Invalid campaign_id. Campaign not found or does not belong to this organization.'
            });
        }

        if (campaign.status !== 'draft') {
            const statusMessage = campaign.status === 'completed' || campaign.status === 'cancelled'
                ? `Cannot upload leads to a ${campaign.status} campaign.`
                : `Cannot upload leads to a ${campaign.status} campaign.`;
            
            return res.status(400).json({
                error: `${statusMessage} Lead uploads are only allowed for campaigns in draft status. Once launched, leads cannot be modified.`
            });
        }

        const data = await storeLeadsInSupabase(req.body.leads, organization_id, req.body.campaign_id);
        res.json({
            success: true,
            inserted: data,
            campaign: {
                id: campaign.id,
                name: campaign.name,
                status: campaign.status
            }
        });
    } catch (error) {
        res.status(500).json({
            error: error.message,
            type: error.name,
            timestamp: new Date().toISOString()
        });
    }
});

// API endpoint to store call information
router.post('/api/v1/store-call', authenticateToken, requirePermission('campaigns:manage_leads'), async (req, res) => {
    const { callSid, toNumber, duration } = req.body;
    const organization_id = req.organization_id;

    if (!callSid || !toNumber || !duration) {
        console.error('Error: Missing parameters (callSid, toNumber, duration)');
        return res.status(400).json({ error: "Missing parameters (callSid, toNumber, duration)" });
    }

    if (!organization_id) {
        console.error('Error: Missing X-Organization-ID header');
        return res.status(400).json({ error: "X-Organization-ID header is required" });
    }

    try {
        console.log('Storing call data...');
        const data = await storeCallInfoInSupabase(callSid, toNumber, duration, organization_id);
        res.json({ success: true, inserted: data });
    } catch (error) {
        console.error('Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// API endpoint to get lead data by phone number
router.get('/api/v1/lead-by-phone/:phoneNumber', authenticateToken, requirePermission('campaigns:read_leads'), async (req, res) => {
    const { phoneNumber } = req.params;
    const organization_id = req.organization_id;

    if (!phoneNumber) {
        return res.status(400).json({ error: "Phone number is required" });
    }

    if (!organization_id) {
        return res.status(400).json({ error: "X-Organization-ID header is required" });
    }

    try {
        // Normalize the phone number - remove all non-digits
        const normalizedNumber = phoneNumber.replace(/\D/g, '');
        
        // Create different possible formats for matching
        const possibleFormats = [
            normalizedNumber,                    // 15868734576
            normalizedNumber.substring(1),       // 5868734576 (without country code)
            `+${normalizedNumber}`,             // +15868734576
            `+1${normalizedNumber}`,            // +15868734576 (ensuring country code)
            `1${normalizedNumber}`              // 15868734576 (with country code)
        ];

        console.log('Attempting to match phone number:', {
            original: phoneNumber,
            normalized: normalizedNumber,
            formats: possibleFormats,
            organization_id
        });

        // Build the OR query for all possible formats, and filter by org
        const { data, error } = await supabase
            .from('leads')
            .select('*')
            .or(possibleFormats.map(format => `phone_number.eq.${format}`).join(','))
            .eq('organization_id', organization_id)
            .maybeSingle();

        if (error) {
            console.error('Error fetching lead:', error);
            return res.status(500).json({ error: error.message });
        }

        if (!data) {
            console.log('No lead found for phone number:', phoneNumber);
            return res.status(404).json({ error: "Lead not found" });
        }

        console.log('Found lead:', {
            full_name: data.full_name,
            phone_number: data.phone_number
        });

        res.json({ success: true, lead: data });
    } catch (error) {
        console.error('Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// API endpoint to get all leads for an organization
router.get('/api/v1/leads', authenticateToken, requirePermission('campaigns:read_leads'), async (req, res) => {
    const organization_id = req.organization_id;

    if (!organization_id) {
        return res.status(400).json({ error: "X-Organization-ID header is required" });
    }

    try {
        const { data, error, count } = await supabase
            .from('leads')
            .select('*', { count: 'exact' })
            .eq('organization_id', organization_id)
            .order('created_at', { ascending: false });

        if (error) {
            console.error('Error fetching leads:', error);
            return res.status(500).json({ error: error.message });
        }

        console.log(`Found ${count} leads for organization ${organization_id}`);
        
        res.json({
            success: true,
            leads: data,
            count: count
        });
    } catch (error) {
        console.error('Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Export the router
export default router;

// Export the storeLeadsInSupabase function for use in other modules
export { storeLeadsInSupabase };

// --- Reporting Implementation ---
export async function getLeadsMetrics(organization_id) {
  try {
    if (!organization_id) {
      throw new Error('organization_id is required for org-scoped metrics');
    }
    // Query the 'leads' table
    // Assuming a 'status' column indicates conversion ('converted', 'deal', etc.)
    const { data, error, count } = await supabase
      .from('leads')
      .select('status', { count: 'exact' })
      .eq('organization_id', organization_id); // Filter by org

    if (error) {
      console.error('Error fetching leads metrics:', error);
      return { processed: 0, converted: 0 };
    }

    const processed = count || 0; // Total leads as 'processed' for now
    let converted = 0;
    const conversionStates = ['converted', 'deal', 'closed_won']; // Define potential conversion statuses

    data.forEach(lead => {
      if (conversionStates.includes(lead.status)) {
        converted++;
      }
    });

    return {
      processed: processed,
      converted: converted
    };

  } catch (err) {
    console.error('Unexpected error calculating leads metrics:', err);
    return { processed: 0, converted: 0 };
  }
}