#!/usr/bin/env node

/**
 * Supabase Database Query Utility
 * 
 * CRITICAL: This is the ONLY way to query the actual database.
 * DO NOT use execute_sql_tool - it connects to the wrong database.
 * 
 * Usage:
 * node back-end/ClearVoice-Backend-Server/scripts/query-supabase.js "SELECT * FROM table_name LIMIT 5"
 * 
 * Examples:
 * - Check if a table exists:
 *   node back-end/ClearVoice-Backend-Server/scripts/query-supabase.js "SELECT * FROM information_schema.tables WHERE table_name = 'calls'"
 * 
 * - Get table schema:
 *   node back-end/ClearVoice-Backend-Server/scripts/query-supabase.js "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name = 'calls'"
 * 
 * - Query actual data:
 *   node back-end/ClearVoice-Backend-Server/scripts/query-supabase.js "SELECT * FROM calls LIMIT 5"
 */

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
    console.error('ERROR: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false
    }
});

async function executeQuery(sql) {
    try {
        console.log('Executing query on ACTUAL Supabase database...');
        console.log('Query:', sql);
        console.log('---');
        
        // Execute raw SQL query
        const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql }).single();
        
        // If the RPC doesn't exist, try direct query using from() for simple SELECT
        if (error && error.message.includes('exec_sql')) {
            // Try to parse table name from simple SELECT queries
            const selectMatch = sql.match(/SELECT\s+.*\s+FROM\s+(\w+)/i);
            if (selectMatch) {
                const tableName = selectMatch[1];
                const limitMatch = sql.match(/LIMIT\s+(\d+)/i);
                const limit = limitMatch ? parseInt(limitMatch[1]) : 100;
                
                console.log(`Falling back to direct table query: ${tableName}`);
                const { data: tableData, error: tableError } = await supabase
                    .from(tableName)
                    .select('*')
                    .limit(limit);
                
                if (tableError) {
                    console.error('Error:', tableError.message);
                    return;
                }
                
                console.log('Results:');
                console.log(JSON.stringify(tableData, null, 2));
                console.log(`\nRows returned: ${tableData.length}`);
                return;
            }
            
            // For schema queries, we need to use a different approach
            if (sql.toLowerCase().includes('information_schema')) {
                console.log('Schema queries must be run directly in Supabase SQL Editor');
                console.log('Please use the Supabase dashboard to check table schemas');
                return;
            }
        }
        
        if (error) {
            console.error('Error executing query:', error.message);
            return;
        }
        
        console.log('Results:');
        console.log(JSON.stringify(data, null, 2));
        
    } catch (err) {
        console.error('Unexpected error:', err.message);
    }
}

// Get SQL query from command line argument
const sql = process.argv[2];

if (!sql) {
    console.log('Usage: node query-supabase.js "YOUR SQL QUERY"');
    console.log('\nExamples:');
    console.log('  node query-supabase.js "SELECT * FROM calls LIMIT 5"');
    console.log('  node query-supabase.js "SELECT COUNT(*) FROM organizations"');
    console.log('\nNOTE: This queries your ACTUAL Supabase database, not a local database.');
    process.exit(1);
}

executeQuery(sql).then(() => process.exit(0));