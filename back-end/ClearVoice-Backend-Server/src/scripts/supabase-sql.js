#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables from the backend directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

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

// Get SQL query from command line arguments or stdin
const query = process.argv.slice(2).join(' ');

if (!query) {
    console.error('Usage: node supabase-sql.js "SELECT * FROM roles"');
    process.exit(1);
}

async function executeQuery(sql) {
    try {
        // Handle different types of queries
        const lowerQuery = sql.toLowerCase().trim();
        
        if (lowerQuery.startsWith('drop table')) {
            // Extract table name from DROP TABLE statement
            const match = sql.match(/drop\s+table\s+(?:if\s+exists\s+)?(\w+)/i);
            if (match) {
                const tableName = match[1];
                console.log(`Attempting to drop table: ${tableName}`);
                
                // Check if table exists
                const { data: tables } = await supabase
                    .from('information_schema.tables')
                    .select('table_name')
                    .eq('table_schema', 'public')
                    .eq('table_name', tableName);
                
                if (!tables || tables.length === 0) {
                    console.log(`Table ${tableName} does not exist`);
                    return;
                }
                
                // Since we can't run DROP directly through supabase-js,
                // we need to use a different approach
                console.log(`Table ${tableName} exists but cannot be dropped via supabase-js client`);
                console.log('Please use the Supabase dashboard SQL editor to run:');
                console.log(sql);
            }
        } else if (lowerQuery.startsWith('select')) {
            // For SELECT queries, parse and execute
            console.log('Executing SELECT query...');
            
            // Try to extract table name from simple SELECT
            const tableMatch = sql.match(/from\s+(\w+)/i);
            if (tableMatch) {
                const tableName = tableMatch[1];
                
                // Special handling for common queries
                if (sql.includes('role_templates')) {
                    // Check if role_templates table exists
                    const { data, error } = await supabase
                        .from('roles')
                        .select('*')
                        .eq('is_system_template', true);
                    
                    if (!error) {
                        console.log('Role templates (from roles table):');
                        console.log(JSON.stringify(data, null, 2));
                    } else {
                        console.log('Error:', error.message);
                    }
                } else if (tableName === 'roles') {
                    // Handle roles table query
                    const { data, error } = await supabase
                        .from('roles')
                        .select('*');
                    
                    if (!error) {
                        console.log('Roles:');
                        console.log(JSON.stringify(data, null, 2));
                    } else {
                        console.log('Error:', error.message);
                    }
                }
            }
        } else {
            console.log('Query type not supported via supabase-js client.');
            console.log('Please use the Supabase dashboard SQL editor for:');
            console.log(sql);
        }
    } catch (err) {
        console.error('Error:', err.message);
    }
}

// Execute the query
executeQuery(query).then(() => process.exit(0));