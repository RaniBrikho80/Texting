import express from 'express';
const router = express.Router();
import { authenticateToken, requireMasterAdmin } from '../src/shared/middleware/auth.js';
import { supabase } from '../src/shared/config/supabase.js';

// Get system-wide metrics for master admin dashboard
router.get('/system-metrics', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    // Get organizations count
    const { data: organizations, error: orgError } = await supabase
      .from('organizations')
      .select('id, status, created_at');
    
    if (orgError) throw orgError;

    // Get users count
    const { data: users, error: userError } = await supabase
      .from('users')
      .select('id, last_login');
    
    if (userError) throw userError;

    // Get calls count (mock data for now)
    const totalCalls = Math.floor(Math.random() * 50000) + 10000;
    const callsToday = Math.floor(Math.random() * 500) + 100;

    // Calculate active organizations (logged in within 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const activeOrgs = organizations?.filter(org => 
      org.status === 'active'
    ).length || 0;

    // Calculate active users (logged in today)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const activeUsers = users?.filter(user => 
      user.last_login && new Date(user.last_login) >= today
    ).length || 0;

    // Calculate revenue (mock data for now)
    const monthlyRecurringRevenue = organizations?.length ? organizations.length * 799 : 0;
    const totalRevenue = monthlyRecurringRevenue * 12;

    res.json({
      totalOrganizations: organizations?.length || 0,
      activeOrganizations: activeOrgs,
      totalUsers: users?.length || 0,
      activeUsers: activeUsers,
      totalCalls: totalCalls,
      callsToday: callsToday,
      totalRevenue: totalRevenue,
      monthlyRecurringRevenue: monthlyRecurringRevenue,
      serverStatus: 'healthy',
      databaseStatus: 'healthy',
      apiResponseTime: Math.floor(Math.random() * 50) + 20,
      errorRate: Math.random() * 2
    });
  } catch (error) {
    console.error('Error fetching system metrics:', error);
    res.status(500).json({ error: 'Failed to fetch system metrics' });
  }
});

// Get all organizations with detailed info
router.get('/organizations', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { data: organizations, error } = await supabase
      .from('organizations')
      .select(`
        *,
        users!owner_id(email, name)
      `)
      .order('created_at', { ascending: false });

    if (error) throw error;

    // Add mock data for demonstration
    const enhancedOrgs = (organizations || []).map(org => ({
      ...org,
      status: org.status || 'active',
      plan: org.plan || 'professional',
      users: Math.floor(Math.random() * 50) + 5,
      calls: Math.floor(Math.random() * 5000) + 100,
      revenue: Math.floor(Math.random() * 10000) + 500,
      owner_email: org.users?.email || 'admin@example.com',
      bypass_payment: org.bypass_payment || false
    }));

    res.json(enhancedOrgs);
  } catch (error) {
    console.error('Error fetching organizations:', error);
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }
});

// Create organization with master admin overrides
router.post('/organizations/create-with-override', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const {
      name,
      industry,
      description,
      organizationType,
      ownerEmail,
      ownerName,
      phoneNumber,
      website,
      plan,
      bypassPayment,
      customLimits,
      adminNotes
    } = req.body;

    // First check if organization with this name already exists
    const { data: existing } = await supabase
      .from('organizations')
      .select('id')
      .eq('name', name)
      .single();

    if (existing) {
      return res.status(400).json({ error: 'Organization with this name already exists' });
    }

    // Create user account for the owner if doesn't exist
    let ownerId;
    const { data: existingUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', ownerEmail)
      .single();

    if (existingUser) {
      ownerId = existingUser.id;
    } else {
      // Create new user
      const { data: newUser, error: userError } = await supabase
        .from('users')
        .insert({
          email: ownerEmail,
          name: ownerName,
          phone: phoneNumber,
          system_role: 'organization_admin'
        })
        .select()
        .single();

      if (userError) throw userError;
      ownerId = newUser.id;
    }

    // Create the organization
    const { data: newOrg, error: orgError } = await supabase
      .from('organizations')
      .insert({
        name,
        industry,
        description,
        type: organizationType,
        owner_id: ownerId,
        website,
        plan,
        bypass_payment: bypassPayment,
        custom_limits: customLimits,
        master_admin_notes: adminNotes,
        status: 'active',
        created_by_master_admin: req.user.id
      })
      .select()
      .single();

    if (orgError) throw orgError;

    // Create organization membership for the owner
    await supabase
      .from('organization_members')
      .insert({
        organization_id: newOrg.id,
        user_id: ownerId,
        role: 'admin'
      });

    res.json(newOrg);
  } catch (error) {
    console.error('Error creating organization:', error);
    res.status(500).json({ error: 'Failed to create organization' });
  }
});

// Update organization status
router.put('/organizations/:id/status', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const { data, error } = await supabase
      .from('organizations')
      .update({ 
        status,
        updated_at: new Date().toISOString(),
        updated_by_master_admin: req.user.id
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    // Log the action
    await supabase
      .from('admin_audit_log')
      .insert({
        admin_user_id: req.user.id,
        action_type: 'update_status',
        target_type: 'organization',
        target_id: id,
        changes: { status },
        ip_address: req.ip
      });

    res.json(data);
  } catch (error) {
    console.error('Error updating organization status:', error);
    res.status(500).json({ error: 'Failed to update organization status' });
  }
});

// Delete organization (soft delete)
router.delete('/organizations/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    // Soft delete by setting status to 'deleted'
    const { error } = await supabase
      .from('organizations')
      .update({ 
        status: 'deleted',
        deleted_at: new Date().toISOString(),
        deleted_by: req.user.id
      })
      .eq('id', id);

    if (error) throw error;

    // Log the action
    await supabase
      .from('admin_audit_log')
      .insert({
        admin_user_id: req.user.id,
        action_type: 'delete',
        target_type: 'organization',
        target_id: id,
        ip_address: req.ip
      });

    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting organization:', error);
    res.status(500).json({ error: 'Failed to delete organization' });
  }
});

// Get organization details with all related data
router.get('/organizations/:id', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    const { data: org, error } = await supabase
      .from('organizations')
      .select(`
        *,
        users!owner_id(email, name, phone),
        organization_members(
          user_id,
          role,
          users(email, name)
        )
      `)
      .eq('id', id)
      .single();

    if (error) throw error;

    // Add mock statistics
    const enhancedOrg = {
      ...org,
      statistics: {
        totalCalls: Math.floor(Math.random() * 10000) + 1000,
        totalMinutes: Math.floor(Math.random() * 50000) + 5000,
        activeAgents: Math.floor(Math.random() * 10) + 1,
        monthlySpend: Math.floor(Math.random() * 5000) + 500
      }
    };

    res.json(enhancedOrg);
  } catch (error) {
    console.error('Error fetching organization details:', error);
    res.status(500).json({ error: 'Failed to fetch organization details' });
  }
});

// Update organization settings
router.put('/organizations/:id/settings', authenticateToken, requireMasterAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const { data, error } = await supabase
      .from('organizations')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
        updated_by_master_admin: req.user.id
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    // Log the action
    await supabase
      .from('admin_audit_log')
      .insert({
        admin_user_id: req.user.id,
        action_type: 'update_settings',
        target_type: 'organization',
        target_id: id,
        changes: updates,
        ip_address: req.ip
      });

    res.json(data);
  } catch (error) {
    console.error('Error updating organization settings:', error);
    res.status(500).json({ error: 'Failed to update organization settings' });
  }
});

export default router;