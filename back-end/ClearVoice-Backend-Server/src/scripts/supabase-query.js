#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
    process.exit(1);
}

// Create Supabase client with service role key
const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

// Get SQL query from command line arguments
const query = process.argv.slice(2).join(' ');

if (!query) {
    console.error('Usage: node supabase-query.js "SELECT * FROM roles"');
    process.exit(1);
}

async function executeQuery(sql) {
    try {
        // Use RPC to execute raw SQL
        const { data, error } = await supabase.rpc('execute_sql', { query: sql });
        
        if (error) {
            // If RPC doesn't exist, try direct approach
            console.error('RPC method not available, executing via direct connection...');
            
            // For now, let's use supabase-js built-in methods
            // This is a limitation - we can't run arbitrary SQL through supabase-js
            // We need to use specific table operations
            
            console.error('Direct SQL execution not supported via supabase-js');
            console.error('Please use the Supabase dashboard SQL editor for complex queries');
            console.error('Or we can create specific operations for common tasks');
            return;
        }
        
        console.log('Query executed successfully:');
        console.log(JSON.stringify(data, null, 2));
    } catch (err) {
        console.error('Error executing query:', err.message);
    }
}

// Execute the query
executeQuery(query).then(() => process.exit(0));