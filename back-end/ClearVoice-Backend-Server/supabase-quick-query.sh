#!/bin/bash

# Quick Supabase query script for verifying database schema and data
# Usage: ./supabase-quick-query.sh <table_name> [columns]
# Examples:
#   ./supabase-quick-query.sh organizations  # Shows all columns from organizations
#   ./supabase-quick-query.sh users "id, email, full_name"  # Shows specific columns

cd "$(dirname "$0")"

if [ -z "$1" ]; then
    echo "Usage: $0 <table_name> [columns]"
    echo "Examples:"
    echo "  $0 organizations"
    echo "  $0 users \"id, email, full_name\""
    echo "  $0 phone_numbers \"*\" 5  # Limit to 5 results"
    exit 1
fi

TABLE=$1
COLUMNS=${2:-"*"}
LIMIT=${3:-10}

node -e "
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const supabase = createClient(
    process.env.SUPABASE_URL, 
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

(async () => {
    try {
        const { data, error } = await supabase
            .from('$TABLE')
            .select('$COLUMNS')
            .limit($LIMIT);
        
        if (error) {
            console.error('Error:', error.message);
            process.exit(1);
        }
        
        console.log(JSON.stringify(data, null, 2));
    } catch (e) {
        console.error('Error:', e.message);
        process.exit(1);
    }
})();
"