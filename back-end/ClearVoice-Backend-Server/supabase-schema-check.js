#!/usr/bin/env node

// Quick schema checker for Supabase tables
// Usage: node supabase-schema-check.js [table_name]

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function getTableSchema(tableName) {
    try {
        // Get one row to infer columns
        const { data, error } = await supabase
            .from(tableName)
            .select('*')
            .limit(1);
        
        if (error) {
            console.error(`Error fetching ${tableName}:`, error.message);
            return null;
        }
        
        if (data && data.length > 0) {
            const columns = Object.keys(data[0]);
            console.log(`\nTable: ${tableName}`);
            console.log(`Columns (${columns.length}):`);
            columns.forEach(col => {
                const value = data[0][col];
                const type = value === null ? 'null' : typeof value;
                console.log(`  - ${col} (sample: ${JSON.stringify(value)?.substring(0, 50)}...)`);
            });
        } else {
            console.log(`\nTable: ${tableName} (empty - no data to infer schema)`);
        }
        
        return true;
    } catch (e) {
        console.error(`Error:`, e.message);
        return null;
    }
}

async function listAllTables() {
    // Common tables in ClearVoice system
    const commonTables = [
        'organizations',
        'users',
        'user_organizations',
        'phone_numbers',
        'ai_agents',
        'calls',
        'billing_subscriptions',
        'role_templates',
        'feature_flags',
        'developer_settings'
    ];
    
    console.log('Checking common ClearVoice tables...\n');
    
    for (const table of commonTables) {
        await getTableSchema(table);
    }
}

// Main execution
const tableName = process.argv[2];

if (tableName) {
    getTableSchema(tableName);
} else {
    console.log('Checking all common tables. Use: node supabase-schema-check.js <table_name> for specific table.\n');
    listAllTables();
}