#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import fs from 'fs/promises';
import path from 'path';

// Load environment variables
dotenv.config();

// Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
    console.error('❌ Error: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
    process.exit(1);
}

// Initialize Supabase client with service role key for backend operations
const supabase = createClient(supabaseUrl, serviceRoleKey);

// Organization ID we want to query for
const ORGANIZATION_ID = '80b98dcb-ec22-434e-9c1c-591af92970d2';

/**
 * Get all call transfers for the specified organization and return phone numbers
 */
async function getAllTransferPhoneNumbers() {
    try {
        console.log(`🔍 Querying call transfers for organization: ${ORGANIZATION_ID}`);
        
        // First, get all call_sids from call_transfers table for this organization
        const { data: transfers, error: transfersError } = await supabase
            .from('call_transfers')
            .select('call_sid, transfer_timestamp, agent_id, transfer_status')
            .eq('organization_id', ORGANIZATION_ID)
            .order('transfer_timestamp', { ascending: false });

        if (transfersError) {
            console.error('❌ Error fetching call transfers:', transfersError);
            return;
        }

        if (!transfers || transfers.length === 0) {
            console.log('ℹ️  No call transfers found for this organization.');
            return;
        }

        console.log(`📊 Found ${transfers.length} call transfers`);

        // Extract unique call_sids
        const callSids = [...new Set(transfers.map(t => t.call_sid))];
        console.log(`📞 Unique call SIDs: ${callSids.length}`);

        // Now get phone numbers from calls table for these call_sids
        const phoneNumbers = await getPhoneNumbersForCallSids(callSids);

        // Create a comprehensive report
        const report = {
            organizationId: ORGANIZATION_ID,
            totalTransfers: transfers.length,
            uniqueCallSids: callSids.length,
            phoneNumbers: phoneNumbers,
            transferDetails: transfers.map(transfer => ({
                call_sid: transfer.call_sid,
                phone_number: phoneNumbers.find(p => p.call_sid === transfer.call_sid)?.phone_number || 'Not found',
                transfer_timestamp: transfer.transfer_timestamp,
                agent_id: transfer.agent_id,
                transfer_status: transfer.transfer_status
            }))
        };

        return report;

    } catch (error) {
        console.error('❌ Error in getAllTransferPhoneNumbers:', error);
        throw error;
    }
}

/**
 * Get phone numbers for specific call SIDs
 */
async function getPhoneNumbersForCallSids(callSids) {
    try {
        console.log(`🔍 Looking up phone numbers for ${callSids.length} call SIDs...`);

        // Query calls table for phone numbers
        const { data: calls, error: callsError } = await supabase
            .from('calls')
            .select('call_sid, to_number, status, created_at')
            .in('call_sid', callSids)
            .eq('organization_id', ORGANIZATION_ID);

        if (callsError) {
            console.error('❌ Error fetching calls:', callsError);
            return [];
        }

        console.log(`📞 Found ${calls?.length || 0} matching calls with phone numbers`);

        // Process and clean up phone numbers
        const phoneNumbers = (calls || []).map(call => ({
            call_sid: call.call_sid,
            phone_number: call.to_number,
            status: call.status,
            created_at: call.created_at
        })).filter(call => call.phone_number); // Only include calls with phone numbers

        // Get unique phone numbers
        const uniquePhoneNumbers = [...new Set(phoneNumbers.map(p => p.phone_number))];
        
        console.log(`📋 Unique phone numbers found: ${uniquePhoneNumbers.length}`);
        
        return phoneNumbers;

    } catch (error) {
        console.error('❌ Error in getPhoneNumbersForCallSids:', error);
        return [];
    }
}

/**
 * Query with specific call SIDs (if provided as command line arguments)
 */
async function querySpecificCallSids(providedCallSids) {
    try {
        console.log(`🔍 Querying specific call SIDs: ${providedCallSids.join(', ')}`);
        
        const phoneNumbers = await getPhoneNumbersForCallSids(providedCallSids);
        
        const report = {
            organizationId: ORGANIZATION_ID,
            queriedCallSids: providedCallSids,
            phoneNumbers: phoneNumbers,
            summary: {
                totalProvided: providedCallSids.length,
                foundInDatabase: phoneNumbers.length,
                uniquePhoneNumbers: [...new Set(phoneNumbers.map(p => p.phone_number))].length
            }
        };

        return report;

    } catch (error) {
        console.error('❌ Error in querySpecificCallSids:', error);
        throw error;
    }
}

/**
 * Print results in a user-friendly format
 */
function printResults(report) {
    console.log('\n' + '='.repeat(60));
    console.log('📊 CALL TRANSFER PHONE NUMBERS REPORT');
    console.log('='.repeat(60));
    
    console.log(`🏢 Organization ID: ${report.organizationId}`);
    
    if (report.totalTransfers !== undefined) {
        console.log(`📞 Total Transfers: ${report.totalTransfers}`);
        console.log(`🔗 Unique Call SIDs: ${report.uniqueCallSids}`);
    }
    
    if (report.summary) {
        console.log(`📋 Call SIDs Provided: ${report.summary.totalProvided}`);
        console.log(`✅ Found in Database: ${report.summary.foundInDatabase}`);
        console.log(`📱 Unique Phone Numbers: ${report.summary.uniquePhoneNumbers}`);
    }

    console.log(`\n📱 PHONE NUMBERS (${report.phoneNumbers.length}):`);
    console.log('-'.repeat(40));
    
    if (report.phoneNumbers.length === 0) {
        console.log('No phone numbers found.');
    } else {
        // Get unique phone numbers for the final list
        const uniqueNumbers = [...new Set(report.phoneNumbers.map(p => p.phone_number))];
        uniqueNumbers.forEach((number, index) => {
            console.log(`${index + 1}. ${number}`);
        });

        // Also show detailed mapping if available
        if (report.transferDetails) {
            console.log(`\n📋 DETAILED TRANSFER INFORMATION:`);
            console.log('-'.repeat(60));
            console.log('Call SID'.padEnd(40) + 'Phone Number'.padEnd(20));
            console.log('-'.repeat(60));
            
            report.transferDetails.forEach(detail => {
                const callSid = detail.call_sid.padEnd(40);
                const phoneNumber = (detail.phone_number || 'Not found').padEnd(20);
                console.log(`${callSid}${phoneNumber}`);
            });
        }
    }

    console.log('\n' + '='.repeat(60));
}

/**
 * Main function
 */
async function main() {
    try {
        console.log('🚀 Starting Call Transfer Phone Numbers Query');
        console.log(`⏰ ${new Date().toISOString()}\n`);

        // Check if specific call SIDs were provided as command line arguments
        const args = process.argv.slice(2);
        let report;

        if (args.length > 0) {
            // Query specific call SIDs
            report = await querySpecificCallSids(args);
        } else {
            // Get all transfers for the organization
            report = await getAllTransferPhoneNumbers();
        }

        if (report) {
            printResults(report);
            
            // Save to file
            const filename = `transfer-phone-numbers-${ORGANIZATION_ID}-${new Date().toISOString().split('T')[0]}.json`;
            await fs.writeFile(filename, JSON.stringify(report, null, 2), 'utf8');
            console.log(`💾 Report saved to: ${filename}`);
        }

    } catch (error) {
        console.error('❌ Fatal error:', error);
        process.exit(1);
    }
}

// Handle process termination gracefully
process.on('SIGINT', () => {
    console.log('\n👋 Process interrupted. Exiting...');
    process.exit(0);
});

process.on('SIGTERM', () => {
    console.log('\n👋 Process terminated. Exiting...');
    process.exit(0);
});

// Run the script
main().catch(error => {
    console.error('❌ Fatal error:', error);
    process.exit(1);
});

export { getAllTransferPhoneNumbers, querySpecificCallSids, getPhoneNumbersForCallSids };