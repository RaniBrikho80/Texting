#!/usr/bin/env node

const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  }
});

async function executeQuery(query) {
  try {
    const { data, error } = await supabase.rpc('exec_sql', { query_text: query });
    
    if (error) {
      // If RPC doesn't exist, try direct query
      const tableName = extractTableName(query);
      if (tableName) {
        const { data, error } = await supabase.from(tableName).select('*');
        if (error) throw error;
        console.log(JSON.stringify(data, null, 2));
      } else {
        throw new Error('Direct SQL queries require Supabase RPC setup. Use Supabase admin panel for complex queries.');
      }
    } else {
      console.log(JSON.stringify(data, null, 2));
    }
  } catch (error) {
    console.error('Error executing query:', error.message);
    process.exit(1);
  }
}

function extractTableName(query) {
  const match = query.toLowerCase().match(/from\s+(\w+)/);
  return match ? match[1] : null;
}

// Get query from command line argument
const query = process.argv[2];

if (!query) {
  console.log('Usage: node supabase-query.js "SELECT * FROM organizations"');
  process.exit(1);
}

executeQuery(query);