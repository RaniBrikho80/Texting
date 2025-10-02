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

  async createPromptEngineer({ email, full_name, password }) {
    try {
      // Validate input
      if (!email || !full_name || !password) {
        throw new Error('Email, full name, and password are required');
      }

      if (password.length < 6) {
        throw new Error('Password must be at least 6 characters long');
      }

      // Check if user with this email already exists
      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('email', email)
        .single();

      if (existingUser) {
        throw new Error('A user with this email already exists');
      }

      // Create user in Supabase Auth using admin API
      const { data: authData, error: authError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true, // Auto-confirm the email
        user_metadata: {
          full_name
        }
      });

      if (authError) {
        console.error('Error creating auth user:', authError);
        throw new Error(`Failed to create auth user: ${authError.message}`);
      }

      // Update the user record with system role
      const { data: userData, error: updateError } = await supabase
        .from('users')
        .update({
          full_name,
          system_role: 'prompt_engineer',
          status: 'active'
        })
        .eq('id', authData.user.id)
        .select('id, email, full_name, system_role, status, created_at')
        .single();

      if (updateError) {
        console.error('Error updating user record:', updateError);
        // Attempt to clean up the auth user
        await supabase.auth.admin.deleteUser(authData.user.id);
        throw new Error(`Failed to update user record: ${updateError.message}`);
      }

      return userData;
    } catch (error) {
      console.error('Error in createPromptEngineer:', error);
      throw error;
    }
  }
}

export default AdminUserService;