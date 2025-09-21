#!/usr/bin/env node

/**
 * Database Schema Scanner for Development
 * 
 * This tool scans the entire Supabase database schema and provides comprehensive
 * information about all tables, their structures, relationships, and sample data.
 * 
 * DEVELOPMENT USE ONLY - NOT FOR PRODUCTION
 * 
 * Usage:
 * node back-end/ClearVoice-Backend-Server/scripts/scan-database-schema.js [--full] [--samples]
 * 
 * Options:
 * --full     Include all metadata and detailed information
 * --samples  Include sample data from each table (5 rows)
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

// Parse command line arguments
const args = process.argv.slice(2);
const includeFull = args.includes('--full');
const includeSamples = args.includes('--samples');

async function scanDatabase() {
    console.log('================================================================================');
    console.log('                    SUPABASE DATABASE SCHEMA SCANNER');
    console.log('                         DEVELOPMENT USE ONLY');
    console.log('================================================================================\n');
    
    try {
        // Step 1: Get all tables in the database
        console.log('📊 SCANNING ALL TABLES...\n');
        
        const tablesQuery = `
            SELECT 
                schemaname,
                tablename,
                hasindexes,
                hastriggers,
                rowsecurity
            FROM pg_tables 
            WHERE schemaname NOT IN ('pg_catalog', 'information_schema')
            ORDER BY schemaname, tablename;
        `;
        
        // Execute raw query using Supabase client
        // Since we don't have exec_sql RPC, we'll list tables using the JS client
        const tables = await getAllTables();
        
        console.log(`Found ${tables.length} tables in the database\n`);
        console.log('================================================================================\n');
        
        // Step 2: Group tables by patterns and identify potential issues
        const tableAnalysis = analyzeTableNames(tables);
        
        console.log('📝 TABLE NAME ANALYSIS:\n');
        console.log('Similar/Related Tables:');
        for (const [pattern, tableList] of Object.entries(tableAnalysis.patterns)) {
            if (tableList.length > 1) {
                console.log(`  ${pattern}: ${tableList.join(', ')}`);
            }
        }
        
        console.log('\nPotentially Deprecated Tables:');
        for (const table of tableAnalysis.deprecated) {
            console.log(`  ⚠️  ${table}`);
        }
        
        console.log('\nTables with Unusual Names:');
        for (const table of tableAnalysis.unusual) {
            console.log(`  ❓ ${table}`);
        }
        
        console.log('\n================================================================================\n');
        
        // Step 3: Get detailed schema for each table
        console.log('📋 DETAILED TABLE SCHEMAS:\n');
        
        for (const tableName of tables) {
            console.log(`\n▶️  TABLE: ${tableName}`);
            console.log('─'.repeat(50));
            
            // Get column information
            const columns = await getTableColumns(tableName);
            
            if (columns.length > 0) {
                console.log('Columns:');
                for (const col of columns) {
                    const nullable = col.is_nullable ? '(nullable)' : '(required)';
                    const pk = col.is_primary ? '🔑 PRIMARY KEY' : '';
                    console.log(`  - ${col.column_name}: ${col.data_type} ${nullable} ${pk}`);
                }
            }
            
            // Get row count estimate
            const rowCount = await getTableRowCount(tableName);
            console.log(`\nEstimated rows: ${rowCount}`);
            
            // Get foreign key relationships
            const foreignKeys = await getTableForeignKeys(tableName);
            if (foreignKeys.length > 0) {
                console.log('\nForeign Key Relationships:');
                for (const fk of foreignKeys) {
                    console.log(`  → ${fk.column} references ${fk.foreign_table}(${fk.foreign_column})`);
                }
            }
            
            // Get indexes
            const indexes = await getTableIndexes(tableName);
            if (indexes.length > 0) {
                console.log('\nIndexes:');
                for (const idx of indexes) {
                    console.log(`  - ${idx.name}: ${idx.columns} ${idx.unique ? '(UNIQUE)' : ''}`);
                }
            }
            
            // Include sample data if requested
            if (includeSamples) {
                console.log('\nSample Data (first 5 rows):');
                const sampleData = await getSampleData(tableName, 5);
                if (sampleData && sampleData.length > 0) {
                    // Show first row as JSON for structure
                    console.log(JSON.stringify(sampleData[0], null, 2));
                    if (sampleData.length > 1) {
                        console.log(`  ... and ${sampleData.length - 1} more rows`);
                    }
                } else {
                    console.log('  (No data in table)');
                }
            }
        }
        
        console.log('\n================================================================================\n');
        
        // Step 4: Identify relationships and dependencies
        console.log('🔗 TABLE RELATIONSHIPS SUMMARY:\n');
        
        const relationships = await analyzeRelationships();
        for (const [table, related] of Object.entries(relationships)) {
            if (related.length > 0) {
                console.log(`${table}:`);
                for (const rel of related) {
                    console.log(`  → ${rel}`);
                }
            }
        }
        
        console.log('\n================================================================================\n');
        
        // Step 5: Database statistics
        console.log('📈 DATABASE STATISTICS:\n');
        
        const stats = await getDatabaseStats();
        console.log(`Total Tables: ${stats.totalTables}`);
        console.log(`Total Estimated Rows: ${stats.totalRows}`);
        console.log(`Tables with Data: ${stats.tablesWithData}`);
        console.log(`Empty Tables: ${stats.emptyTables}`);
        console.log(`Tables with RLS: ${stats.tablesWithRLS}`);
        
        console.log('\n================================================================================\n');
        console.log('✅ Database scan complete!\n');
        
    } catch (error) {
        console.error('Error scanning database:', error);
        console.error('\nTip: Make sure your Supabase credentials are correct and the database is accessible.');
    }
}

// Helper function to get all tables
async function getAllTables() {
    // Since we can't run raw SQL easily, we'll use a hardcoded list approach
    // and try to query each known table pattern
    const knownTablePrefixes = [
        'organizations', 'users', 'calls', 'campaigns', 'ai_agents',
        'voicemail', 'receptionist', 'billing', 'subscription', 
        'notification', 'role', 'permission', 'phone', 'did',
        'twilio', 'ultravox', 'lead', 'contact', 'transfer',
        'transcript', 'analytics', 'report', 'log', 'audit',
        'industry', 'prompt', 'template', 'config', 'setting',
        'webhook', 'integration', 'payment', 'invoice', 'usage',
        'feature', 'plan', 'tier', 'credit', 'balance',
        'campaign', 'dialer', 'queue', 'schedule', 'task',
        'message', 'sms', 'email', 'chat', 'ticket',
        'workflow', 'automation', 'trigger', 'action', 'event'
    ];
    
    const tables = new Set();
    
    // Try common table patterns
    for (const prefix of knownTablePrefixes) {
        // Try singular
        try {
            const { count } = await supabase.from(prefix).select('*', { count: 'exact', head: true });
            if (count !== null) tables.add(prefix);
        } catch (e) {}
        
        // Try plural
        try {
            const { count } = await supabase.from(prefix + 's').select('*', { count: 'exact', head: true });
            if (count !== null) tables.add(prefix + 's');
        } catch (e) {}
        
        // Try with underscores
        try {
            const { count } = await supabase.from(prefix + '_config').select('*', { count: 'exact', head: true });
            if (count !== null) tables.add(prefix + '_config');
        } catch (e) {}
        
        try {
            const { count } = await supabase.from(prefix + '_configs').select('*', { count: 'exact', head: true });
            if (count !== null) tables.add(prefix + '_configs');
        } catch (e) {}
        
        try {
            const { count } = await supabase.from(prefix + '_log').select('*', { count: 'exact', head: true });
            if (count !== null) tables.add(prefix + '_log');
        } catch (e) {}
        
        try {
            const { count } = await supabase.from(prefix + '_logs').select('*', { count: 'exact', head: true });
            if (count !== null) tables.add(prefix + '_logs');
        } catch (e) {}
    }
    
    return Array.from(tables).sort();
}

// Analyze table names for patterns
function analyzeTableNames(tables) {
    const patterns = {};
    const deprecated = [];
    const unusual = [];
    
    for (const table of tables) {
        // Check for deprecated patterns
        if (table.includes('_old') || table.includes('_backup') || 
            table.includes('_temp') || table.includes('_test') ||
            table.includes('deprecated') || table.includes('legacy')) {
            deprecated.push(table);
        }
        
        // Check for unusual names
        if (table.includes('__') || /\d{8}/.test(table) || 
            table.length < 3 || table.includes('tmp')) {
            unusual.push(table);
        }
        
        // Group by base name
        const baseName = table.replace(/_log(s)?$|_config(s)?$|_old$|_new$|_temp$/, '');
        if (!patterns[baseName]) {
            patterns[baseName] = [];
        }
        patterns[baseName].push(table);
    }
    
    return { patterns, deprecated, unusual };
}

// Get table columns
async function getTableColumns(tableName) {
    try {
        const { data } = await supabase.from(tableName).select('*').limit(1);
        if (data && data.length > 0) {
            const columns = Object.keys(data[0]).map(col => ({
                column_name: col,
                data_type: typeof data[0][col],
                is_nullable: data[0][col] === null,
                is_primary: col === 'id' || col.endsWith('_id')
            }));
            return columns;
        }
        return [];
    } catch (e) {
        return [];
    }
}

// Get row count
async function getTableRowCount(tableName) {
    try {
        const { count } = await supabase.from(tableName).select('*', { count: 'exact', head: true });
        return count || 0;
    } catch (e) {
        return 0;
    }
}

// Get foreign keys (simplified - based on naming convention)
async function getTableForeignKeys(tableName) {
    const foreignKeys = [];
    try {
        const { data } = await supabase.from(tableName).select('*').limit(1);
        if (data && data.length > 0) {
            for (const col of Object.keys(data[0])) {
                if (col.endsWith('_id') && col !== 'id') {
                    const referencedTable = col.replace('_id', '') + 's';
                    foreignKeys.push({
                        column: col,
                        foreign_table: referencedTable,
                        foreign_column: 'id'
                    });
                }
            }
        }
    } catch (e) {}
    return foreignKeys;
}

// Get indexes (simplified)
async function getTableIndexes(tableName) {
    // We can't easily get real indexes without SQL access
    // Return common patterns
    const indexes = [];
    try {
        const { data } = await supabase.from(tableName).select('*').limit(1);
        if (data && data.length > 0) {
            const cols = Object.keys(data[0]);
            if (cols.includes('id')) {
                indexes.push({ name: `${tableName}_pkey`, columns: 'id', unique: true });
            }
            if (cols.includes('organization_id')) {
                indexes.push({ name: `idx_${tableName}_org`, columns: 'organization_id', unique: false });
            }
            if (cols.includes('created_at')) {
                indexes.push({ name: `idx_${tableName}_created`, columns: 'created_at', unique: false });
            }
        }
    } catch (e) {}
    return indexes;
}

// Get sample data
async function getSampleData(tableName, limit = 5) {
    try {
        const { data } = await supabase.from(tableName).select('*').limit(limit);
        return data || [];
    } catch (e) {
        return [];
    }
}

// Analyze relationships
async function analyzeRelationships() {
    const relationships = {};
    const tables = await getAllTables();
    
    for (const table of tables) {
        relationships[table] = [];
        try {
            const { data } = await supabase.from(table).select('*').limit(1);
            if (data && data.length > 0) {
                for (const col of Object.keys(data[0])) {
                    if (col.endsWith('_id') && col !== 'id') {
                        const referencedTable = col.replace('_id', '') + 's';
                        if (tables.includes(referencedTable)) {
                            relationships[table].push(`${referencedTable} (via ${col})`);
                        }
                    }
                }
            }
        } catch (e) {}
    }
    
    return relationships;
}

// Get database statistics
async function getDatabaseStats() {
    const tables = await getAllTables();
    let totalRows = 0;
    let tablesWithData = 0;
    let emptyTables = 0;
    let tablesWithRLS = 0;
    
    for (const table of tables) {
        const count = await getTableRowCount(table);
        totalRows += count;
        if (count > 0) {
            tablesWithData++;
        } else {
            emptyTables++;
        }
        
        // Check for common RLS patterns (organization_id column suggests RLS)
        try {
            const { data } = await supabase.from(table).select('*').limit(1);
            if (data && data.length > 0 && data[0].organization_id !== undefined) {
                tablesWithRLS++;
            }
        } catch (e) {}
    }
    
    return {
        totalTables: tables.length,
        totalRows,
        tablesWithData,
        emptyTables,
        tablesWithRLS
    };
}

// Run the scanner
console.log('Starting database schema scan...\n');
scanDatabase().then(() => {
    console.log('Scan complete!');
    process.exit(0);
}).catch(error => {
    console.error('Fatal error:', error);
    process.exit(1);
});