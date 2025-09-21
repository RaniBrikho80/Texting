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
        
        // First try to use the Supabase query builder for better compatibility
        // Handle different SQL query types
        const cleanedSql = sql.trim();
        
        // Try to parse as SELECT query
        const selectMatch = cleanedSql.match(/^SELECT\s+(.*?)\s+FROM\s+([`"]?)(\w+)\2(.*)$/is);
        
        if (selectMatch) {
            const columns = selectMatch[1].trim();
            const tableName = selectMatch[3];
            const remainder = selectMatch[4] || '';
            
            console.log(`Querying table: ${tableName}`);
            
            try {
                // Start with base query
                let query = supabase.from(tableName);
                
                // Handle column selection
                if (columns === '*' || columns.toLowerCase() === 'count(*)') {
                    query = query.select('*', { count: columns.toLowerCase() === 'count(*)' ? 'exact' : undefined });
                } else {
                    // Parse specific columns (removing any AS aliases for simplicity)
                    const columnList = columns.split(',').map(c => c.trim().split(/\s+AS\s+/i)[0]);
                    query = query.select(columnList.join(','));
                }
                
                // Parse WHERE conditions with better support
                const whereMatch = remainder.match(/WHERE\s+(.*?)(?:GROUP\s+BY|ORDER\s+BY|LIMIT|$)/is);
                if (whereMatch) {
                    const whereClause = whereMatch[1].trim();
                    
                    // Split by AND/OR (simplified - only handles AND for now)
                    const conditions = whereClause.split(/\s+AND\s+/i);
                    for (const condition of conditions) {
                        // Handle different operators
                        const eqMatch = condition.match(/(\w+)\s*=\s*['"]?([^'"]+)['"]?/);
                        const neqMatch = condition.match(/(\w+)\s*(?:<>|!=)\s*['"]?([^'"]+)['"]?/);
                        const gtMatch = condition.match(/(\w+)\s*>\s*['"]?([^'"]+)['"]?/);
                        const ltMatch = condition.match(/(\w+)\s*<\s*['"]?([^'"]+)['"]?/);
                        const gteMatch = condition.match(/(\w+)\s*>=\s*['"]?([^'"]+)['"]?/);
                        const lteMatch = condition.match(/(\w+)\s*<=\s*['"]?([^'"]+)['"]?/);
                        const ilikeMatch = condition.match(/(\w+)\s+ILIKE\s+['"]([^'"]+)['"]/i);
                        const likeMatch = condition.match(/(\w+)\s+LIKE\s+['"]([^'"]+)['"]/i);
                        const isNullMatch = condition.match(/(\w+)\s+IS\s+NULL/i);
                        const isNotNullMatch = condition.match(/(\w+)\s+IS\s+NOT\s+NULL/i);
                        const inMatch = condition.match(/(\w+)\s+IN\s*\(([^)]+)\)/i);
                        
                        if (eqMatch) {
                            const [, column, value] = eqMatch;
                            const cleanValue = value.replace(/^['"]|['"]$/g, '');
                            query = query.eq(column, cleanValue === 'true' ? true : cleanValue === 'false' ? false : cleanValue);
                        } else if (neqMatch) {
                            const [, column, value] = neqMatch;
                            const cleanValue = value.replace(/^['"]|['"]$/g, '');
                            query = query.neq(column, cleanValue);
                        } else if (gtMatch) {
                            const [, column, value] = gtMatch;
                            const cleanValue = value.replace(/^['"]|['"]$/g, '');
                            query = query.gt(column, cleanValue);
                        } else if (ltMatch) {
                            const [, column, value] = ltMatch;
                            const cleanValue = value.replace(/^['"]|['"]$/g, '');
                            query = query.lt(column, cleanValue);
                        } else if (gteMatch) {
                            const [, column, value] = gteMatch;
                            const cleanValue = value.replace(/^['"]|['"]$/g, '');
                            query = query.gte(column, cleanValue);
                        } else if (lteMatch) {
                            const [, column, value] = lteMatch;
                            const cleanValue = value.replace(/^['"]|['"]$/g, '');
                            query = query.lte(column, cleanValue);
                        } else if (ilikeMatch) {
                            const [, column, pattern] = ilikeMatch;
                            query = query.ilike(column, pattern);
                        } else if (likeMatch) {
                            const [, column, pattern] = likeMatch;
                            query = query.like(column, pattern);
                        } else if (isNullMatch) {
                            const [, column] = isNullMatch;
                            query = query.is(column, null);
                        } else if (isNotNullMatch) {
                            const [, column] = isNotNullMatch;
                            query = query.not(column, 'is', null);
                        } else if (inMatch) {
                            const [, column, values] = inMatch;
                            const valueList = values.split(',').map(v => v.trim().replace(/^['"]|['"]$/g, ''));
                            query = query.in(column, valueList);
                        }
                    }
                }
                
                // Parse ORDER BY
                const orderMatch = remainder.match(/ORDER\s+BY\s+(\w+)(?:\s+(ASC|DESC))?/i);
                if (orderMatch) {
                    const [, column, direction] = orderMatch;
                    query = query.order(column, { ascending: direction !== 'DESC' });
                }
                
                // Parse LIMIT
                const limitMatch = remainder.match(/LIMIT\s+(\d+)/i);
                if (limitMatch) {
                    const limit = parseInt(limitMatch[1]);
                    query = query.limit(limit);
                } else if (!columns.toLowerCase().includes('count')) {
                    // Default limit to prevent loading too much data (except for count queries)
                    query = query.limit(100);
                }
                
                // Parse OFFSET
                const offsetMatch = remainder.match(/OFFSET\s+(\d+)/i);
                if (offsetMatch) {
                    const offset = parseInt(offsetMatch[1]);
                    query = query.range(offset, offset + 99); // Range includes offset
                }
                
                const { data: tableData, error: tableError, count } = await query;
                
                if (tableError) {
                    console.error('Error executing query:', tableError.message);
                    console.error('Details:', tableError.details);
                    console.error('Hint:', tableError.hint);
                    return;
                }
                
                // Handle COUNT(*) queries
                if (columns.toLowerCase() === 'count(*)') {
                    console.log('Results:');
                    console.log(JSON.stringify([{ count: count !== null ? count : 0 }], null, 2));
                    console.log(`\nCount: ${count !== null ? count : 0}`);
                    return;
                }
                
                console.log('Results:');
                console.log(JSON.stringify(tableData, null, 2));
                console.log(`\nRows returned: ${tableData ? tableData.length : 0}`);
                return;
                
            } catch (queryError) {
                console.error('Error building query:', queryError.message);
                console.log('Attempting raw RPC fallback...');
            }
        }
        
        // For INSERT, UPDATE, DELETE, or complex queries, try RPC (if available)
        // Note: This requires a custom RPC function to be set up in Supabase
        try {
            const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql });
            
            if (error) {
                if (error.message.includes('exec_sql') || error.message.includes('function') || error.message.includes('does not exist')) {
                    console.error('Error: The exec_sql RPC function is not available.');
                    console.error('For INSERT/UPDATE/DELETE operations, please use the Supabase dashboard or create appropriate API endpoints.');
                    console.error('This script is primarily for SELECT queries.');
                } else {
                    console.error('Error executing query:', error.message);
                    console.error('Details:', error.details);
                    console.error('Hint:', error.hint);
                }
                return;
            }
            
            console.log('Results:');
            console.log(JSON.stringify(data, null, 2));
            
        } catch (rpcError) {
            console.error('Error: Could not execute query.');
            console.error('This script supports SELECT queries. For other operations, use the Supabase dashboard.');
            console.error('Original error:', rpcError.message);
        }
        
    } catch (err) {
        console.error('Unexpected error:', err.message);
        console.error('Stack trace:', err.stack);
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