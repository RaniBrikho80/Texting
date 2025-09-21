import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { authenticateToken } from '../../../shared/middleware/auth.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = Router();

// Initialize Supabase client
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Get VIP numbers for a receptionist
router.get('/:organizationId/:receptionistConfigId', authenticateToken, async (req, res) => {
  try {
    const { organizationId, receptionistConfigId } = req.params;
    
    logInfo('VIPNumbers', 'Fetching VIP numbers', { organizationId, receptionistConfigId });
    
    const { data, error } = await supabase
      .from('vip_numbers')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('receptionist_config_id', receptionistConfigId)
      .order('priority', { ascending: false });
    
    if (error) {
      logError('VIPNumbers', 'Error fetching VIP numbers', error);
      return res.status(500).json({ 
        error: 'Failed to fetch VIP numbers',
        details: error.message 
      });
    }
    
    logInfo('VIPNumbers', 'VIP numbers fetched successfully', { count: data?.length || 0 });
    res.json(data || []);
  } catch (error) {
    logError('VIPNumbers', 'Unexpected error fetching VIP numbers', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: error.message 
    });
  }
});

// Create a new VIP number
router.post('/', authenticateToken, async (req, res) => {
  try {
    const vipNumberData = req.body;
    
    logInfo('VIPNumbers', 'Creating VIP number', { 
      phone: vipNumberData.phone_number,
      organizationId: vipNumberData.organization_id 
    });
    
    // Add created_by field
    vipNumberData.created_by = req.user.id;
    
    const { data, error } = await supabase
      .from('vip_numbers')
      .insert([vipNumberData])
      .select()
      .single();
    
    if (error) {
      logError('VIPNumbers', 'Error creating VIP number', error);
      
      // Check for duplicate error
      if (error.code === '23505') { // Unique violation
        return res.status(409).json({ 
          error: 'This phone number is already registered as a VIP for this receptionist',
          details: error.message 
        });
      }
      
      return res.status(500).json({ 
        error: 'Failed to create VIP number',
        details: error.message 
      });
    }
    
    logInfo('VIPNumbers', 'VIP number created successfully', { id: data.id });
    res.status(201).json(data);
  } catch (error) {
    logError('VIPNumbers', 'Unexpected error creating VIP number', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: error.message 
    });
  }
});

// Update a VIP number
router.put('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;
    
    logInfo('VIPNumbers', 'Updating VIP number', { id });
    
    // Remove fields that shouldn't be updated
    delete updateData.id;
    delete updateData.created_at;
    delete updateData.created_by;
    
    const { data, error } = await supabase
      .from('vip_numbers')
      .update(updateData)
      .eq('id', id)
      .select()
      .single();
    
    if (error) {
      logError('VIPNumbers', 'Error updating VIP number', error);
      
      if (error.code === 'PGRST116') { // Row not found
        return res.status(404).json({ 
          error: 'VIP number not found',
          details: error.message 
        });
      }
      
      return res.status(500).json({ 
        error: 'Failed to update VIP number',
        details: error.message 
      });
    }
    
    logInfo('VIPNumbers', 'VIP number updated successfully', { id });
    res.json(data);
  } catch (error) {
    logError('VIPNumbers', 'Unexpected error updating VIP number', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: error.message 
    });
  }
});

// Delete a VIP number
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    
    logInfo('VIPNumbers', 'Deleting VIP number', { id });
    
    const { error } = await supabase
      .from('vip_numbers')
      .delete()
      .eq('id', id);
    
    if (error) {
      logError('VIPNumbers', 'Error deleting VIP number', error);
      
      if (error.code === 'PGRST116') { // Row not found
        return res.status(404).json({ 
          error: 'VIP number not found',
          details: error.message 
        });
      }
      
      return res.status(500).json({ 
        error: 'Failed to delete VIP number',
        details: error.message 
      });
    }
    
    logInfo('VIPNumbers', 'VIP number deleted successfully', { id });
    res.status(204).send();
  } catch (error) {
    logError('VIPNumbers', 'Unexpected error deleting VIP number', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: error.message 
    });
  }
});

// Check if a phone number is VIP for a specific receptionist
router.get('/check/:organizationId/:receptionistConfigId/:phoneNumber', authenticateToken, async (req, res) => {
  try {
    const { organizationId, receptionistConfigId, phoneNumber } = req.params;
    
    logInfo('VIPNumbers', 'Checking VIP status', { 
      organizationId, 
      receptionistConfigId,
      phoneNumber 
    });
    
    const { data, error } = await supabase
      .from('vip_numbers')
      .select('*')
      .eq('organization_id', organizationId)
      .eq('receptionist_config_id', receptionistConfigId)
      .eq('phone_number', phoneNumber)
      .eq('is_active', true)
      .single();
    
    if (error && error.code !== 'PGRST116') { // Ignore "row not found" errors
      logError('VIPNumbers', 'Error checking VIP status', error);
      return res.status(500).json({ 
        error: 'Failed to check VIP status',
        details: error.message 
      });
    }
    
    const isVip = !!data;
    
    logInfo('VIPNumbers', 'VIP status checked', { 
      phoneNumber,
      isVip,
      vipData: data 
    });
    
    res.json({ 
      isVip,
      vipData: data || null 
    });
  } catch (error) {
    logError('VIPNumbers', 'Unexpected error checking VIP status', error);
    res.status(500).json({ 
      error: 'Internal server error',
      details: error.message 
    });
  }
});

export default router;