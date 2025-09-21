#!/usr/bin/env node

/**
 * List all tables in Supabase database
 * 
 * This script lists all tables available in the database
 * to provide complete context for development.
 * 
 * Usage:
 * node back-end/ClearVoice-Backend-Server/scripts/list-all-tables.js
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

async function listAllTables() {
    console.log('================================================================================');
    console.log('                    SUPABASE DATABASE - ALL TABLES');
    console.log('================================================================================\n');
    
    // Known tables in the Lojiq system based on codebase analysis
    const knownTables = [
        'organizations',
        'users',
        'user_organizations',
        'roles',
        'permissions',
        'role_permissions',
        'user_roles',
        'industry_templates',
        'default_prompts',
        'organization_prompts',
        'ai_agents',
        'agent_configs',
        'receptionist_configs',
        'voices',
        'calls',
        'call_logs',
        'call_transcripts',
        'call_analytics',
        'voicemails',
        'voicemail_transcripts',
        'campaigns',
        'campaign_leads',
        'campaign_results',
        'campaign_analytics',
        'leads',
        'lead_notes',
        'lead_activities',
        'phone_numbers',
        'dids',
        'did_assignments',
        'phone_book',
        'phone_book_entries',
        'phone_book_categories',
        'transfer_rules',
        'transfer_logs',
        'billing_plans',
        'subscriptions',
        'subscription_items',
        'subscription_usage',
        'invoices',
        'payment_methods',
        'transactions',
        'usage_logs',
        'metering_events',
        'notifications',
        'notification_preferences',
        'notification_logs',
        'webhooks',
        'webhook_logs',
        'integrations',
        'integration_configs',
        'twilio_accounts',
        'twilio_configs',
        'ultravox_sessions',
        'time_based_routing',
        'business_hours',
        'holiday_schedules',
        'escalations',
        'escalation_logs',
        'chat_sessions',
        'chat_messages',
        'tasks',
        'scheduled_calls',
        'audit_logs',
        'system_logs',
        'feature_flags',
        'organization_features',
        'api_keys',
        'api_usage',
        'role_templates',
        'permission_templates',
        'prompt_templates',
        'sms_messages',
        'email_logs',
        'reports',
        'analytics_daily',
        'analytics_hourly',
        'do_not_call_list',
        'blacklist',
        'whitelist',
        'vip_numbers',
        'emergency_contacts',
        'workflow_templates',
        'automation_rules',
        'trigger_events',
        'action_logs'
    ];
    
    console.log('📊 CHECKING TABLES...\n');
    
    const existingTables = [];
    const missingTables = [];
    const tableInfo = {};
    
    for (const table of knownTables) {
        try {
            // Try to query the table to see if it exists
            const { count, error } = await supabase
                .from(table)
                .select('*', { count: 'exact', head: true });
            
            if (!error) {
                existingTables.push(table);
                tableInfo[table] = {
                    rowCount: count || 0,
                    exists: true
                };
                console.log(`✅ ${table.padEnd(30)} - ${count || 0} rows`);
            } else {
                missingTables.push(table);
                console.log(`❌ ${table.padEnd(30)} - Table not found`);
            }
        } catch (e) {
            missingTables.push(table);
            console.log(`❌ ${table.padEnd(30)} - Error accessing table`);
        }
    }
    
    console.log('\n================================================================================\n');
    console.log('📈 SUMMARY:\n');
    console.log(`Total tables checked: ${knownTables.length}`);
    console.log(`Existing tables: ${existingTables.length}`);
    console.log(`Missing tables: ${missingTables.length}`);
    
    console.log('\n📋 EXISTING TABLES WITH DATA:\n');
    const tablesWithData = existingTables.filter(t => tableInfo[t].rowCount > 0);
    for (const table of tablesWithData) {
        console.log(`  - ${table}: ${tableInfo[table].rowCount} rows`);
    }
    
    console.log('\n📭 EMPTY TABLES:\n');
    const emptyTables = existingTables.filter(t => tableInfo[t].rowCount === 0);
    for (const table of emptyTables) {
        console.log(`  - ${table}`);
    }
    
    // Now let's get detailed schema for key tables
    console.log('\n================================================================================\n');
    console.log('📊 KEY TABLE SCHEMAS:\n');
    
    const keyTables = ['ai_agents', 'voicemails', 'calls', 'organizations', 'users', 'receptionist_configs'];
    
    for (const table of keyTables) {
        if (existingTables.includes(table)) {
            console.log(`\n▶️  ${table.toUpperCase()}`);
            console.log('─'.repeat(50));
            
            try {
                const { data } = await supabase
                    .from(table)
                    .select('*')
                    .limit(1);
                
                if (data && data.length > 0) {
                    const columns = Object.keys(data[0]);
                    console.log('Columns:');
                    for (const col of columns) {
                        const value = data[0][col];
                        const type = value === null ? 'null' : typeof value;
                        console.log(`  - ${col} (${type})`);
                    }
                } else {
                    console.log('  (No data to infer schema)');
                }
            } catch (e) {
                console.log('  (Error reading schema)');
            }
        }
    }
    
    console.log('\n================================================================================\n');
    console.log('✅ Table scan complete!\n');
    
    return {
        existing: existingTables,
        missing: missingTables,
        tableInfo
    };
}

// Run the scanner
console.log('Scanning Supabase tables...\n');
listAllTables().then((result) => {
    console.log('\n📝 Table List for Development:\n');
    console.log('Use these table names in your queries:');
    console.log(result.existing.map(t => `  - ${t}`).join('\n'));
    process.exit(0);
}).catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
});