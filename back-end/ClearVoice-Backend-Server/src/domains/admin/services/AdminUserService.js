import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

class AdminUserService {
  constructor() {
    // Using module-level supabase client
  }

  async getPromptEngineers({ active = true } = {}) {
    try {
      let query = supabase
        .from('users')
        .select('id, email, full_name, system_role, status, created_at, last_login')
        .in('system_role', ['prompt_engineer', 'master_admin']);

      // Handle active filtering explicitly
      if (active === true) {
        query = query.eq('status', 'active');
      } else if (active === false) {
        query = query.eq('status', 'inactive');
      }
      // If active is undefined, return all users regardless of status

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching assignable engineers:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('Error in getPromptEngineers:', error);
      throw error;
    }
  }

  async getUsersByRole(role, { active = true } = {}) {
    try {
      let query = supabase
        .from('users')
        .select('id, email, full_name, system_role, status, created_at, last_login')
        .eq('system_role', role);

      // Handle active filtering explicitly
      if (active === true) {
        query = query.eq('status', 'active');
      } else if (active === false) {
        query = query.eq('status', 'inactive');
      }
      // If active is undefined, return all users regardless of status

      const { data, error } = await query.order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching users by role:', error);
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('Error in getUsersByRole:', error);
      throw error;
    }
  }

  async updateUserRole(userId, systemRole, updatedByUserId) {
    try {
      // Validate the role
      const validRoles = ['user', 'admin', 'master_admin', 'prompt_engineer'];
      if (!validRoles.includes(systemRole)) {
        throw new Error(`Invalid system role: ${systemRole}. Must be one of: ${validRoles.join(', ')}`);
      }

      const { data, error } = await supabase
        .from('users')
        .update({
          system_role: systemRole,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId)
        .select('id, email, full_name, system_role, status, created_at, last_login')
        .single();

      if (error) {
        console.error('Error updating user role:', error);
        throw error;
      }

      return data;
    } catch (error) {
      console.error('Error in updateUserRole:', error);
      throw error;
    }
  }
}

export default AdminUserService;