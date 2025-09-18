import dotenv from 'dotenv';

// Load environment variables FIRST before any other imports
dotenv.config();

import CallTranscriptService from '../src/domains/analytics/services/CallTranscriptService.js';
import OrganizationalAnalyticsService from '../src/domains/analytics/services/OrganizationalAnalyticsService.js';

class TranscriptAnalyticsTest {
    constructor() {
        this.transcriptService = new CallTranscriptService();
        this.analyticsService = new OrganizationalAnalyticsService();
        this.testResults = [];
    }

    /**
     * Log test results
     */
    logResult(testName, success, message, data = null) {
        const result = {
            test: testName,
            success,
            message,
            data,
            timestamp: new Date().toISOString()
        };
        
        this.testResults.push(result);
        
        const status = success ? '✅ PASS' : '❌ FAIL';
        console.log(`${status} - ${testName}: ${message}`);
        
        if (data && typeof data === 'object') {
            console.log(`   Data:`, JSON.stringify(data, null, 2));
        }
    }

    /**
     * Test transcript service functionality
     */
    async testTranscriptService() {
        console.log('\n=== Testing Transcript Service ===');
        
        try {
            // Test 1: Get transcript summary stats
            const testOrgId = '0bc55423-1c53-4e1f-b2b9-a50f5a3562a3'; // Test organization ID
            const dateRange = {
                start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days ago
                end: new Date().toISOString()
            };
            
            const summaryStats = await this.transcriptService.getTranscriptSummaryStats(testOrgId, dateRange);
            
            if (summaryStats && typeof summaryStats.total_calls === 'number') {
                this.logResult(
                    'Transcript Summary Stats',
                    true,
                    `Retrieved stats for ${summaryStats.total_calls} calls`,
                    {
                        total_calls: summaryStats.total_calls,
                        calls_with_transcripts: summaryStats.calls_with_potential_transcripts,
                        coverage_rate: summaryStats.transcript_coverage_rate
                    }
                );
            } else {
                this.logResult(
                    'Transcript Summary Stats',
                    false,
                    'Invalid response format from getTranscriptSummaryStats'
                );
            }

        } catch (error) {
            this.logResult(
                'Transcript Summary Stats',
                false,
                `Error: ${error.message}`
            );
        }

        try {
            // Test 2: Get transcript analytics
            const testOrgId = '0bc55423-1c53-4e1f-b2b9-a50f5a3562a3';
            const dateRange = {
                start: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(), // 7 days ago
                end: new Date().toISOString()
            };
            
            const transcriptAnalytics = await this.transcriptService.getTranscriptAnalytics(testOrgId, dateRange);
            
            if (transcriptAnalytics && transcriptAnalytics.summary) {
                this.logResult(
                    'Transcript Analytics',
                    true,
                    `Analytics generated for ${transcriptAnalytics.summary.total_calls_with_transcripts} calls`,
                    {
                        summary: transcriptAnalytics.summary,
                        campaign_metrics: transcriptAnalytics.campaign_metrics
                    }
                );
            } else {
                this.logResult(
                    'Transcript Analytics',
                    false,
                    'Invalid response format from getTranscriptAnalytics'
                );
            }

        } catch (error) {
            this.logResult(
                'Transcript Analytics',
                false,
                `Error: ${error.message}`
            );
        }

        try {
            // Test 3: Get call transcripts (metadata only)
            const testOrgId = '0bc55423-1c53-4e1f-b2b9-a50f5a3562a3';
            
            const transcripts = await this.transcriptService.getCallTranscripts(testOrgId, {
                page: 1,
                pageSize: 5,
                includeTranscriptContent: false
            });
            
            if (transcripts && transcripts.calls && Array.isArray(transcripts.calls)) {
                this.logResult(
                    'Call Transcripts Metadata',
                    true,
                    `Retrieved ${transcripts.calls.length} call records`,
                    {
                        calls_count: transcripts.calls.length,
                        pagination: transcripts.pagination,
                        first_call: transcripts.calls[0] || null
                    }
                );
            } else {
                this.logResult(
                    'Call Transcripts Metadata',
                    false,
                    'Invalid response format from getCallTranscripts'
                );
            }

        } catch (error) {
            this.logResult(
                'Call Transcripts Metadata',
                false,
                `Error: ${error.message}`
            );
        }
    }

    /**
     * Test integration with organizational analytics
     */
    async testOrganizationalAnalyticsIntegration() {
        console.log('\n=== Testing Organizational Analytics Integration ===');
        
        try {
            const testOrgId = '0bc55423-1c53-4e1f-b2b9-a50f5a3562a3';
            const range = '7days';
            
            const dashboard = await this.analyticsService.getOrganizationAnalyticsDashboard(testOrgId, range);
            
            if (dashboard && dashboard.transcript_analytics) {
                this.logResult(
                    'Organizational Analytics Integration',
                    true,
                    'Transcript analytics successfully integrated into dashboard',
                    {
                        has_transcript_analytics: !!dashboard.transcript_analytics,
                        transcript_summary: dashboard.transcript_analytics.summary,
                        other_sections: Object.keys(dashboard).filter(key => key !== 'transcript_analytics')
                    }
                );
            } else {
                this.logResult(
                    'Organizational Analytics Integration',
                    false,
                    'Transcript analytics not found in dashboard response'
                );
            }

        } catch (error) {
            this.logResult(
                'Organizational Analytics Integration',
                false,
                `Error: ${error.message}`
            );
        }
    }

    /**
     * Test a specific call transcript retrieval
     */
    async testSpecificCallTranscript() {
        console.log('\n=== Testing Specific Call Transcript ===');
        
        try {
            const testOrgId = '0bc55423-1c53-4e1f-b2b9-a50f5a3562a3';
            
            // First get a list of calls to find one with a transcript
            const calls = await this.transcriptService.getCallTranscripts(testOrgId, {
                page: 1,
                pageSize: 5,
                includeTranscriptContent: false
            });
            
            if (calls.calls && calls.calls.length > 0) {
                const testCall = calls.calls[0];
                
                // Try to get the transcript for this call
                const transcriptData = await this.transcriptService.getCallTranscript(
                    testCall.ultravox_call_id, 
                    testOrgId
                );
                
                if (transcriptData) {
                    this.logResult(
                        'Specific Call Transcript',
                        true,
                        `Retrieved transcript data for call ${testCall.call_id}`,
                        {
                            call_id: transcriptData.call_id,
                            has_transcript: transcriptData.has_transcript,
                            transcript_length: transcriptData.transcript_length,
                            has_summary: !!transcriptData.summary,
                            error: transcriptData.error || null
                        }
                    );
                } else {
                    this.logResult(
                        'Specific Call Transcript',
                        false,
                        'No transcript data returned'
                    );
                }
            } else {
                this.logResult(
                    'Specific Call Transcript',
                    false,
                    'No calls found to test transcript retrieval'
                );
            }

        } catch (error) {
            this.logResult(
                'Specific Call Transcript',
                false,
                `Error: ${error.message}`
            );
        }
    }

    /**
     * Run all tests
     */
    async runAllTests() {
        console.log('🧪 Starting Transcript Analytics Tests...');
        console.log(`📅 Test started at: ${new Date().toISOString()}`);
        
        await this.testTranscriptService();
        await this.testOrganizationalAnalyticsIntegration();
        await this.testSpecificCallTranscript();
        
        // Summary
        console.log('\n=== Test Summary ===');
        const passed = this.testResults.filter(r => r.success).length;
        const failed = this.testResults.filter(r => !r.success).length;
        
        console.log(`✅ Passed: ${passed}`);
        console.log(`❌ Failed: ${failed}`);
        console.log(`📊 Total: ${this.testResults.length}`);
        
        if (failed > 0) {
            console.log('\n❌ Failed Tests:');
            this.testResults
                .filter(r => !r.success)
                .forEach(r => console.log(`   - ${r.test}: ${r.message}`));
        }
        
        const overallSuccess = failed === 0 && passed > 0;
        console.log(`\n🎯 Overall Result: ${overallSuccess ? '✅ SUCCESS' : '❌ FAILURE'}`);
        
        return {
            success: overallSuccess,
            passed,
            failed,
            total: this.testResults.length,
            results: this.testResults
        };
    }
}

// Export for potential use in other test files
export default TranscriptAnalyticsTest;

// If running directly
if (import.meta.url === `file://${process.argv[1]}`) {
    const test = new TranscriptAnalyticsTest();
    test.runAllTests()
        .then(result => {
            console.log('\n🏁 Test execution completed');
            process.exit(result.success ? 0 : 1);
        })
        .catch(error => {
            console.error('💥 Test execution failed:', error);
            process.exit(1);
        });
}