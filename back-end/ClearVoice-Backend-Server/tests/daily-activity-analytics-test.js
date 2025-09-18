import DailyActivityAnalyticsService from '../src/domains/analytics/services/DailyActivityAnalyticsService.js';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY
);

class DailyActivityAnalyticsTest {
    constructor() {
        this.service = new DailyActivityAnalyticsService();
        this.testResults = {
            passed: 0,
            failed: 0,
            errors: []
        };
    }

    async runAllTests() {
        console.log('\n🧪 DAILY ACTIVITY ANALYTICS SERVICE TESTS');
        console.log('==========================================\n');

        const tests = [
            'testServiceInitialization',
            'testGetAvailableMeasures',
            'testDateRangeValidation',
            'testMeasureTypeValidation',
            'testBasicDailyActivityAnalytics',
            'testDifferentMeasureTypes',
            'testAgentSpecificAnalytics',
            'testDetailedDailyActivity',
            'testActivityTrends',
            'testActivityInsights',
            'testAgentComparison',
            'testExportFunctionality'
        ];

        for (const testName of tests) {
            try {
                console.log(`Running ${testName}...`);
                await this[testName]();
                this.testResults.passed++;
                console.log(`✅ ${testName} passed\n`);
            } catch (error) {
                this.testResults.failed++;
                this.testResults.errors.push({
                    test: testName,
                    error: error.message,
                    stack: error.stack
                });
                console.error(`❌ ${testName} failed:`, error.message);
                console.error('Stack:', error.stack);
                console.log('');
            }
        }

        this.printSummary();
    }

    async testServiceInitialization() {
        // Test that the service initializes correctly
        if (!this.service) {
            throw new Error('Service failed to initialize');
        }

        if (!this.service.supabase) {
            throw new Error('Supabase client not initialized');
        }

        console.log('Service initialized correctly with Supabase client');
    }

    async testGetAvailableMeasures() {
        const measures = this.service.getAvailableMeasures();
        
        if (!Array.isArray(measures)) {
            throw new Error('getAvailableMeasures should return an array');
        }

        const expectedMeasures = ['total_calls', 'answered_calls', 'avg_duration', 'success_rate', 'disposition_breakdown', 'response_time'];
        const actualMeasures = measures.map(m => m.key);
        
        for (const expectedMeasure of expectedMeasures) {
            if (!actualMeasures.includes(expectedMeasure)) {
                throw new Error(`Missing expected measure: ${expectedMeasure}`);
            }
        }

        console.log(`Available measures: ${actualMeasures.join(', ')}`);
        console.log(`All ${expectedMeasures.length} expected measures found`);
    }

    async testDateRangeValidation() {
        // Test valid date range
        const validRange = this.service.validateAndParseDateRange('2024-01-01T00:00:00.000Z', '2024-01-31T23:59:59.999Z');
        if (!validRange.start || !validRange.end) {
            throw new Error('Valid date range should return start and end');
        }

        // Test invalid date range (start after end)
        try {
            this.service.validateAndParseDateRange('2024-01-31T00:00:00.000Z', '2024-01-01T00:00:00.000Z');
            throw new Error('Should have thrown error for invalid date range');
        } catch (error) {
            if (!error.message.includes('Start date must be before end date')) {
                throw new Error('Wrong error message for invalid date range');
            }
        }

        // Test default range (no dates provided)
        const defaultRange = this.service.validateAndParseDateRange();
        if (!defaultRange.start || !defaultRange.end) {
            throw new Error('Default date range should be provided when no dates given');
        }

        console.log('Date range validation working correctly');
    }

    async testMeasureTypeValidation() {
        // Test valid measure
        try {
            this.service.validateMeasureType('total_calls');
            console.log('Valid measure type accepted');
        } catch (error) {
            throw new Error('Valid measure type should not throw error');
        }

        // Test invalid measure
        try {
            this.service.validateMeasureType('invalid_measure');
            throw new Error('Should have thrown error for invalid measure type');
        } catch (error) {
            if (!error.message.includes('Invalid measure type')) {
                throw new Error('Wrong error message for invalid measure type');
            }
        }

        console.log('Measure type validation working correctly');
    }

    async testBasicDailyActivityAnalytics() {
        // Get a test organization ID
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping analytics test');
            return;
        }

        const organizationId = organizations[0].id;

        // Test basic analytics with default parameters
        const analytics = await this.service.getDailyActivityAnalytics(organizationId, {
            startDate: '2024-01-01T00:00:00.000Z',
            endDate: '2024-01-31T23:59:59.999Z'
        });

        if (!analytics.success) {
            throw new Error('Analytics should return success: true');
        }

        if (!analytics.data) {
            throw new Error('Analytics should return data object');
        }

        const requiredFields = ['daily_data', 'summary_metrics', 'comparison_metrics', 'measure_type', 'date_range'];
        for (const field of requiredFields) {
            if (!(field in analytics.data)) {
                throw new Error(`Missing required field: ${field}`);
            }
        }

        console.log(`Basic analytics working - returned ${analytics.data.daily_data.length} daily data points`);
        console.log(`Summary: ${analytics.data.summary_metrics.total_calls} total calls`);
    }

    async testDifferentMeasureTypes() {
        // Get a test organization ID
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping measure types test');
            return;
        }

        const organizationId = organizations[0].id;
        const measures = ['total_calls', 'answered_calls', 'avg_duration', 'success_rate'];

        for (const measure of measures) {
            const analytics = await this.service.getDailyActivityAnalytics(organizationId, {
                startDate: '2024-01-01T00:00:00.000Z',
                endDate: '2024-01-07T23:59:59.999Z',
                measure
            });

            if (analytics.data.measure_type !== measure) {
                throw new Error(`Measure type mismatch: expected ${measure}, got ${analytics.data.measure_type}`);
            }

            if (!Array.isArray(analytics.data.daily_data)) {
                throw new Error(`Daily data should be an array for measure ${measure}`);
            }

            console.log(`✓ Measure '${measure}' working correctly`);
        }

        console.log('All measure types working correctly');
    }

    async testAgentSpecificAnalytics() {
        // Get a test organization and agent
        const { data: agents } = await supabase
            .from('ai_agents')
            .select('agent_id, organization_id')
            .limit(1);

        if (!agents || agents.length === 0) {
            console.log('⚠️ No agents found - skipping agent-specific test');
            return;
        }

        const agent = agents[0];

        const analytics = await this.service.getDailyActivityAnalytics(agent.organization_id, {
            startDate: '2024-01-01T00:00:00.000Z',
            endDate: '2024-01-07T23:59:59.999Z',
            agentId: agent.agent_id
        });

        if (analytics.data.agent_filter !== agent.agent_id) {
            throw new Error('Agent filter should be set in response');
        }

        console.log(`Agent-specific analytics working for agent ${agent.agent_id}`);
    }

    async testDetailedDailyActivity() {
        // Get a test organization
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping detailed daily activity test');
            return;
        }

        const organizationId = organizations[0].id;
        const testDate = '2024-01-15'; // Example date

        const detailedActivity = await this.service.getDetailedDailyActivity(organizationId, testDate);

        const requiredFields = ['date', 'total_calls', 'hourly_breakdown', 'disposition_analysis', 'performance_metrics'];
        for (const field of requiredFields) {
            if (!(field in detailedActivity)) {
                throw new Error(`Missing required field in detailed activity: ${field}`);
            }
        }

        if (!Array.isArray(detailedActivity.hourly_breakdown)) {
            throw new Error('Hourly breakdown should be an array');
        }

        if (detailedActivity.hourly_breakdown.length !== 24) {
            throw new Error('Hourly breakdown should have 24 hours');
        }

        console.log(`Detailed daily activity working for ${testDate}`);
        console.log(`Hourly breakdown: ${detailedActivity.hourly_breakdown.length} hours`);
    }

    async testActivityTrends() {
        // Get a test organization
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping trends test');
            return;
        }

        const organizationId = organizations[0].id;

        const trends = await this.service.getActivityTrends(organizationId, {
            measure: 'total_calls'
        });

        const requiredFields = ['current_week', 'previous_week', 'trend', 'measure_type'];
        for (const field of requiredFields) {
            if (!(field in trends)) {
                throw new Error(`Missing required field in trends: ${field}`);
            }
        }

        if (!trends.trend.direction || !trends.trend.magnitude) {
            throw new Error('Trend should have direction and magnitude');
        }

        console.log(`Activity trends working - direction: ${trends.trend.direction}, magnitude: ${trends.trend.magnitude}`);
    }

    async testActivityInsights() {
        // Get a test organization
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping insights test');
            return;
        }

        const organizationId = organizations[0].id;
        const dateRange = this.service.validateAndParseDateRange('2024-01-01T00:00:00.000Z', '2024-01-31T23:59:59.999Z');

        const insights = await this.service.getActivityInsights(organizationId, dateRange);

        const requiredFields = ['anomalies', 'patterns', 'recommendations'];
        for (const field of requiredFields) {
            if (!(field in insights)) {
                throw new Error(`Missing required field in insights: ${field}`);
            }
        }

        if (!Array.isArray(insights.anomalies) || !Array.isArray(insights.patterns) || !Array.isArray(insights.recommendations)) {
            throw new Error('Insights fields should be arrays');
        }

        console.log(`Activity insights working - found ${insights.anomalies.length} anomalies, ${insights.patterns.length} patterns, ${insights.recommendations.length} recommendations`);
    }

    async testAgentComparison() {
        // Get a test organization and agent
        const { data: agents } = await supabase
            .from('ai_agents')
            .select('agent_id, organization_id')
            .limit(1);

        if (!agents || agents.length === 0) {
            console.log('⚠️ No agents found - skipping agent comparison test');
            return;
        }

        const agent = agents[0];
        const dateRange = this.service.validateAndParseDateRange('2024-01-01T00:00:00.000Z', '2024-01-31T23:59:59.999Z');

        const comparison = await this.service.getAgentComparison(agent.organization_id, dateRange, agent.agent_id, 'total_calls');

        const requiredFields = ['agent_metrics', 'organization_metrics', 'contribution', 'ranking'];
        for (const field of requiredFields) {
            if (!(field in comparison)) {
                throw new Error(`Missing required field in agent comparison: ${field}`);
            }
        }

        console.log(`Agent comparison working - agent rank: ${comparison.ranking.rank}/${comparison.ranking.total_agents}`);
        console.log(`Contribution: ${comparison.contribution.call_volume_percentage}%`);
    }

    async testExportFunctionality() {
        // Get a test organization
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping export test');
            return;
        }

        const organizationId = organizations[0].id;

        const exportData = await this.service.exportDailyActivityData(organizationId, {
            startDate: '2024-01-01T00:00:00.000Z',
            endDate: '2024-01-07T23:59:59.999Z'
        });

        const requiredFields = ['organization_id', 'date_range', 'total_calls', 'daily_breakdown'];
        for (const field of requiredFields) {
            if (!(field in exportData)) {
                throw new Error(`Missing required field in export data: ${field}`);
            }
        }

        if (!Array.isArray(exportData.daily_breakdown)) {
            throw new Error('Daily breakdown should be an array');
        }

        console.log(`Export functionality working - ${exportData.daily_breakdown.length} days exported`);
        console.log(`Total calls in export: ${exportData.total_calls}`);
    }

    async testRealDataSample() {
        console.log('\n📊 TESTING WITH REAL DATA SAMPLE');
        console.log('==================================\n');

        // Get actual call data to verify our analytics work correctly
        const { data: calls } = await supabase
            .from('calls')
            .select('organization_id, created_at, status, duration, disposition, answered_by')
            .not('organization_id', 'is', null)
            .order('created_at', { ascending: false })
            .limit(100);

        if (!calls || calls.length === 0) {
            console.log('⚠️ No call data found - skipping real data test');
            return;
        }

        console.log(`Found ${calls.length} recent calls for testing`);

        // Group calls by organization
        const callsByOrg = {};
        calls.forEach(call => {
            if (!callsByOrg[call.organization_id]) {
                callsByOrg[call.organization_id] = [];
            }
            callsByOrg[call.organization_id].push(call);
        });

        console.log(`Testing with ${Object.keys(callsByOrg).length} organizations`);

        // Test with the organization that has the most calls
        const orgWithMostCalls = Object.entries(callsByOrg)
            .sort(([,a], [,b]) => b.length - a.length)[0];

        if (!orgWithMostCalls) {
            console.log('⚠️ No organization with calls found');
            return;
        }

        const [testOrgId, testOrgCalls] = orgWithMostCalls;
        console.log(`Testing with organization ${testOrgId} (${testOrgCalls.length} calls)`);

        // Get date range for testing based on actual data
        const callDates = testOrgCalls.map(call => new Date(call.created_at));
        const earliestDate = new Date(Math.min(...callDates));
        const latestDate = new Date(Math.max(...callDates));

        const dateRange = {
            start: earliestDate.toISOString(),
            end: latestDate.toISOString()
        };

        console.log(`Date range: ${dateRange.start.split('T')[0]} to ${dateRange.end.split('T')[0]}`);

        // Test different measures with real data
        const measuresToTest = ['total_calls', 'answered_calls', 'avg_duration', 'success_rate'];
        
        for (const measure of measuresToTest) {
            const analytics = await this.service.getDailyActivityAnalytics(testOrgId, {
                startDate: dateRange.start,
                endDate: dateRange.end,
                measure
            });

            console.log(`✓ ${measure}: ${analytics.data.summary_metrics.total_calls} total calls, ${analytics.data.daily_data.length} days of data`);
        }

        console.log('Real data testing completed successfully');
    }

    async testDatabaseQueries() {
        console.log('\n🗃️ TESTING DATABASE QUERIES');
        console.log('============================\n');

        // Test basic call data query
        const { data: organizations } = await supabase
            .from('organizations')
            .select('id')
            .limit(1);

        if (!organizations || organizations.length === 0) {
            console.log('⚠️ No organizations found - skipping database query test');
            return;
        }

        const organizationId = organizations[0].id;
        const dateRange = {
            start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
            end: new Date().toISOString()
        };

        // Test getCallData method
        const callData = await this.service.getCallData(organizationId, dateRange);
        console.log(`✓ getCallData returned ${callData.length} calls`);

        // Test with agent filter
        const { data: agents } = await supabase
            .from('ai_agents')
            .select('agent_id')
            .eq('organization_id', organizationId)
            .limit(1);

        if (agents && agents.length > 0) {
            const agentCallData = await this.service.getCallData(organizationId, dateRange, agents[0].agent_id);
            console.log(`✓ Agent-filtered query returned ${agentCallData.length} calls`);
        }

        console.log('Database queries working correctly');
    }

    async testPerformanceWithLargeDataset() {
        console.log('\n⚡ PERFORMANCE TESTING');
        console.log('====================\n');

        // Get organization with most call data
        const { data: orgCallCounts } = await supabase
            .rpc('select', {
                query: `
                    SELECT organization_id, COUNT(*) as call_count 
                    FROM calls 
                    WHERE organization_id IS NOT NULL 
                    GROUP BY organization_id 
                    ORDER BY call_count DESC 
                    LIMIT 1
                `
            });

        if (!orgCallCounts || orgCallCounts.length === 0) {
            console.log('⚠️ No call data found - skipping performance test');
            return;
        }

        const testOrgId = orgCallCounts[0].organization_id;
        const callCount = orgCallCounts[0].call_count;

        console.log(`Testing performance with organization ${testOrgId} (${callCount} total calls)`);

        // Test with large date range
        const startTime = Date.now();
        const analytics = await this.service.getDailyActivityAnalytics(testOrgId, {
            startDate: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString(), // 90 days
            endDate: new Date().toISOString(),
            measure: 'total_calls'
        });
        const endTime = Date.now();

        const executionTime = endTime - startTime;
        console.log(`✓ Large dataset query completed in ${executionTime}ms`);
        console.log(`✓ Returned ${analytics.data.daily_data.length} days of data`);

        if (executionTime > 10000) { // 10 seconds
            console.warn(`⚠️ Query took ${executionTime}ms - consider optimization`);
        }

        console.log('Performance testing completed');
    }

    printSummary() {
        console.log('\n📋 TEST SUMMARY');
        console.log('===============');
        console.log(`✅ Passed: ${this.testResults.passed}`);
        console.log(`❌ Failed: ${this.testResults.failed}`);
        console.log(`📊 Total: ${this.testResults.passed + this.testResults.failed}`);
        
        if (this.testResults.failed > 0) {
            console.log('\n🚨 FAILED TESTS:');
            this.testResults.errors.forEach(error => {
                console.log(`- ${error.test}: ${error.error}`);
            });
        }

        console.log('\n🎯 ENDPOINTS TO TEST:');
        console.log('===================');
        console.log('GET /api/v1/analytics/daily-activity');
        console.log('GET /api/v1/analytics/daily-activity/measures');
        console.log('GET /api/v1/analytics/daily-activity/trends');
        console.log('GET /api/v1/analytics/daily-activity/date/{date}');
        console.log('GET /api/v1/analytics/daily-activity/insights');
        console.log('GET /api/v1/analytics/daily-activity/agents/{agentId}/comparison');
        console.log('GET /api/v1/analytics/daily-activity/export');
        console.log('GET /api/v1/analytics/daily-activity/agents/{agentId}');
        
        console.log('\n📝 SAMPLE REQUESTS:');
        console.log('==================');
        console.log('# Get daily activity for last 30 days:');
        console.log('curl "http://localhost:6000/api/v1/analytics/daily-activity?measure=total_calls" \\');
        console.log('  -H "Authorization: Bearer YOUR_TOKEN" \\');
        console.log('  -H "X-Organization-ID: YOUR_ORG_ID"');
        
        console.log('\n# Get available measures:');
        console.log('curl "http://localhost:6000/api/v1/analytics/daily-activity/measures" \\');
        console.log('  -H "Authorization: Bearer YOUR_TOKEN" \\');
        console.log('  -H "X-Organization-ID: YOUR_ORG_ID"');
        
        console.log('\n# Get activity trends:');
        console.log('curl "http://localhost:6000/api/v1/analytics/daily-activity/trends?measure=success_rate" \\');
        console.log('  -H "Authorization: Bearer YOUR_TOKEN" \\');
        console.log('  -H "X-Organization-ID: YOUR_ORG_ID"');

        if (this.testResults.failed === 0) {
            console.log('\n🎉 ALL TESTS PASSED! Daily Activity Analytics Service is ready for production.');
        } else {
            console.log('\n⚠️ Some tests failed. Please review and fix issues before deploying.');
        }
    }
}

// Run tests if this file is executed directly
if (process.argv[1] === new URL(import.meta.url).pathname) {
    const tester = new DailyActivityAnalyticsTest();
    
    console.log('🚀 Starting Daily Activity Analytics Service Tests...\n');
    
    try {
        await tester.runAllTests();
        
        // Run additional real data tests
        await tester.testRealDataSample();
        await tester.testDatabaseQueries();
        await tester.testPerformanceWithLargeDataset();
        
    } catch (error) {
        console.error('💥 Critical test error:', error);
        process.exit(1);
    }
    
    // Exit with appropriate code
    process.exit(tester.testResults.failed > 0 ? 1 : 0);
}

export default DailyActivityAnalyticsTest;