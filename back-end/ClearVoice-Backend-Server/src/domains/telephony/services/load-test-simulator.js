/**
 * Campaign Load Test Simulator
 * 
 * Simulates high-volume campaign calling without making real Twilio/Ultravox API calls.
 * Generates realistic call lifecycle events and metrics for testing system performance.
 */

import { v4 as uuidv4 } from 'uuid';
import { EventEmitter } from 'events';
import {
    emitCallStarted,
    emitCallUpdated,
    emitCallEnded,
    emitStatsRefresh
} from './campaign-monitor-socket.js';

class LoadTestSimulator extends EventEmitter {
    constructor() {
        super();
        this.activeTests = new Map();
        this.testOrganizations = new Map();
        this.testCampaigns = new Map();
        this.activeCalls = new Map();
        this.metrics = {
            totalCallsSimulated: 0,
            totalCallsActive: 0,
            callsPerSecond: 0,
            startedAt: null,
            lastSecondCalls: 0,
            lastSecondTimestamp: null
        };

        // Safety controls
        this.MAX_CONCURRENT_CALLS = 500;
        this.MAX_CALLS_PER_SECOND = 100;
        this.emergencyStopTriggered = false;
    }

    /**
     * Start a load test simulation
     * @param {Object} config - Test configuration
     * @param {number} config.numCampaigns - Number of campaigns to simulate
     * @param {number} config.callsPerSecond - Calls per second per campaign
     * @param {number} config.durationMinutes - How long to run the test
     * @param {number} config.successRate - Percentage of calls that should succeed (0-100)
     * @param {Object} config.callDuration - Min and max call duration in seconds
     * @returns {string} Test ID
     */
    startTest(config) {
        const testId = uuidv4();
        const {
            numCampaigns = 1,
            callsPerSecond = 1,
            durationMinutes = 5,
            successRate = 80,
            callDuration = { min: 30, max: 180 }
        } = config;

        console.log(`[LoadTest] Starting test ${testId}:`, {
            numCampaigns,
            callsPerSecond,
            durationMinutes,
            successRate,
            callDuration
        });

        // Create test organizations and campaigns
        const organizations = this.createTestOrganizations(testId, numCampaigns);
        const campaigns = this.createTestCampaigns(testId, organizations, callsPerSecond);

        const test = {
            id: testId,
            config,
            organizations,
            campaigns,
            startedAt: new Date(),
            status: 'running',
            callsGenerated: 0,
            callsCompleted: 0,
            intervals: []
        };

        this.activeTests.set(testId, test);
        this.metrics.startedAt = test.startedAt;
        this.metrics.lastSecondTimestamp = Date.now();

        // Start generating calls for each campaign
        campaigns.forEach(campaign => {
            this.startCampaignSimulation(testId, campaign, config);
        });

        // Auto-stop after duration
        const stopTimeout = setTimeout(() => {
            this.stopTest(testId);
        }, durationMinutes * 60 * 1000);

        test.intervals.push(stopTimeout);

        // Start metrics tracking
        const metricsInterval = setInterval(() => {
            this.updateMetrics();
        }, 1000);
        test.intervals.push(metricsInterval);

        this.emit('test:started', {
            testId,
            config,
            organizations: organizations.length,
            campaigns: campaigns.length
        });

        return testId;
    }

    /**
     * Stop a running load test
     * @param {string} testId - Test ID to stop
     */
    stopTest(testId) {
        const test = this.activeTests.get(testId);
        if (!test) {
            console.warn(`[LoadTest] Test ${testId} not found`);
            return;
        }

        console.log(`[LoadTest] Stopping test ${testId}`);

        // Clear all intervals and timeouts (NodeJS.Timeout objects)
        test.intervals.forEach(handle => {
            if (handle) {
                clearInterval(handle);
                clearTimeout(handle);
            }
        });

        // End all active calls for this test
        this.activeCalls.forEach((call, callSid) => {
            if (call.testId === testId) {
                this.endCall(callSid, 'completed');
            }
        });

        test.status = 'stopped';
        test.endedAt = new Date();

        this.emit('test:stopped', {
            testId,
            duration: (test.endedAt - test.startedAt) / 1000,
            callsGenerated: test.callsGenerated,
            callsCompleted: test.callsCompleted
        });

        // Clean up test data
        setTimeout(() => {
            this.cleanupTest(testId);
        }, 5000);
    }

    /**
     * Create test organizations
     */
    createTestOrganizations(testId, count) {
        const organizations = [];

        for (let i = 0; i < count; i++) {
            const orgId = `test-org-${testId}-${i}`;
            const org = {
                id: orgId,
                name: `Load Test Org ${i + 1}`,
                testId,
                isTestData: true,
                createdAt: new Date()
            };

            this.testOrganizations.set(orgId, org);
            organizations.push(org);
        }

        return organizations;
    }

    /**
     * Create test campaigns for organizations
     */
    createTestCampaigns(testId, organizations, callsPerSecond) {
        const campaigns = [];

        organizations.forEach((org, index) => {
            const campaignId = `test-campaign-${testId}-${index}`;
            const campaign = {
                id: campaignId,
                organization_id: org.id,
                name: `Load Test Campaign ${index + 1}`,
                status: 'active',
                testId,
                isTestData: true,
                callsPerSecond,
                activeCalls: 0,
                totalCalls: 0,
                createdAt: new Date()
            };

            this.testCampaigns.set(campaignId, campaign);
            campaigns.push(campaign);
        });

        return campaigns;
    }

    /**
     * Start simulating calls for a campaign
     */
    startCampaignSimulation(testId, campaign, config) {
        const test = this.activeTests.get(testId);
        if (!test) return;

        // Calculate interval between calls (in milliseconds)
        const intervalMs = 1000 / campaign.callsPerSecond;

        const generateCall = () => {
            if (test.status !== 'running') return;

            // Safety check: max concurrent calls
            if (this.metrics.totalCallsActive >= this.MAX_CONCURRENT_CALLS) {
                console.warn(`[LoadTest] Max concurrent calls limit reached (${this.MAX_CONCURRENT_CALLS}). Pausing call generation.`);
                return;
            }

            // Safety check: emergency stop
            if (this.emergencyStopTriggered) {
                console.warn('[LoadTest] Emergency stop triggered. Stopping test.');
                this.stopTest(testId);
                return;
            }

            // Generate a simulated call
            const callSid = `CA${uuidv4().replace(/-/g, '')}`;
            const call = {
                callSid,
                testId,
                campaign_id: campaign.id,
                organization_id: campaign.organization_id,
                to: `+1555${Math.floor(Math.random() * 10000000).toString().padStart(7, '0')}`,
                from: `+1555${Math.floor(Math.random() * 10000000).toString().padStart(7, '0')}`,
                status: 'queued',
                isTestData: true,
                createdAt: new Date(),
                willSucceed: Math.random() * 100 < config.successRate,
                duration: Math.floor(
                    Math.random() * (config.callDuration.max - config.callDuration.min) +
                    config.callDuration.min
                )
            };

            this.activeCalls.set(callSid, call);
            campaign.activeCalls++;
            campaign.totalCalls++;
            test.callsGenerated++;
            this.metrics.totalCallsSimulated++;
            this.metrics.totalCallsActive++;
            this.metrics.lastSecondCalls++;

            // Emit call started event to EventEmitter (internal)
            this.emit('call:started', {
                testId,
                callSid,
                campaign_id: campaign.id,
                organization_id: campaign.organization_id,
                phone_number: call.to,
                timestamp: new Date()
            });

            // Emit to Socket.io for Live Campaign Monitor
            emitCallStarted(callSid, campaign.organization_id, {
                to: call.to,
                from: call.from,
                lead_name: `Test Lead ${Math.floor(Math.random() * 10000)}`,
                campaign_id: campaign.id,
                status: 'queued',
                created_at: call.createdAt
            });

            // Simulate call lifecycle
            this.simulateCallLifecycle(call, campaign, test);
        };

        // Start generating calls at the specified rate
        const callInterval = setInterval(generateCall, intervalMs);
        test.intervals.push(callInterval);
    }

    /**
     * Simulate the lifecycle of a single call
     */
    simulateCallLifecycle(call, campaign, test) {
        // Transition: queued -> initiated (0-500ms)
        setTimeout(() => {
            if (test.status !== 'running') return;
            this.updateCallStatus(call, 'initiated');
        }, Math.random() * 500);

        // Transition: initiated -> ringing (500-1500ms)
        setTimeout(() => {
            if (test.status !== 'running') return;
            this.updateCallStatus(call, 'ringing');
        }, 500 + Math.random() * 1000);

        // Transition: ringing -> answered/no-answer (2-5 seconds)
        setTimeout(() => {
            if (test.status !== 'running') return;

            if (call.willSucceed) {
                this.updateCallStatus(call, 'in-progress');

                // Call ends after duration
                setTimeout(() => {
                    if (test.status !== 'running') return;
                    this.endCall(call.callSid, 'completed');
                }, call.duration * 1000);
            } else {
                this.endCall(call.callSid, 'no-answer');
            }
        }, 2000 + Math.random() * 3000);
    }

    /**
     * Update call status and emit event
     */
    updateCallStatus(call, newStatus) {
        call.status = newStatus;
        call.updatedAt = new Date();

        // Emit internal event
        this.emit('call:updated', {
            testId: call.testId,
            callSid: call.callSid,
            campaign_id: call.campaign_id,
            organization_id: call.organization_id,
            status: newStatus,
            timestamp: new Date()
        });

        // Emit to Socket.io for Live Campaign Monitor
        emitCallUpdated(call.callSid, call.organization_id, {
            status: newStatus,
            duration: Math.floor((Date.now() - new Date(call.createdAt).getTime()) / 1000)
        });
    }

    /**
     * End a call and emit completion event
     */
    endCall(callSid, endStatus) {
        const call = this.activeCalls.get(callSid);
        if (!call) return;

        const campaign = this.testCampaigns.get(call.campaign_id);
        const test = this.activeTests.get(call.testId);

        call.status = endStatus;
        call.endedAt = new Date();

        if (campaign) {
            campaign.activeCalls--;
        }

        if (test) {
            test.callsCompleted++;
        }

        this.metrics.totalCallsActive--;

        // Emit internal event
        this.emit('call:ended', {
            testId: call.testId,
            callSid: call.callSid,
            campaign_id: call.campaign_id,
            organization_id: call.organization_id,
            status: endStatus,
            duration: call.duration,
            timestamp: new Date()
        });

        // Emit to Socket.io for Live Campaign Monitor
        emitCallEnded(call.callSid, call.organization_id, {
            status: endStatus,
            duration: call.duration,
            ended_at: call.endedAt
        });

        // Remove from active calls
        this.activeCalls.delete(callSid);
    }

    /**
     * Update metrics every second
     */
    updateMetrics() {
        const now = Date.now();
        const elapsed = (now - this.metrics.lastSecondTimestamp) / 1000;

        this.metrics.callsPerSecond = this.metrics.lastSecondCalls / elapsed;
        this.metrics.lastSecondCalls = 0;
        this.metrics.lastSecondTimestamp = now;

        const metrics = this.getMetrics();

        // Emit internal metrics update
        this.emit('metrics:updated', metrics);

        // Emit to Socket.io for Live Campaign Monitor (every 5 seconds to reduce noise)
        if (now % 5000 < 1000) {
            emitStatsRefresh({
                total_active_calls: metrics.totalCallsActive,
                calls_per_second: metrics.callsPerSecond,
                active_campaigns: metrics.activeCampaigns,
                is_load_test: true,
                campaigns: metrics.campaigns
            });
        }
    }

    /**
     * Get current test metrics
     */
    getMetrics() {
        const activeTests = Array.from(this.activeTests.values()).filter(t => t.status === 'running');
        
        return {
            totalCallsSimulated: this.metrics.totalCallsSimulated,
            totalCallsActive: this.metrics.totalCallsActive,
            callsPerSecond: Math.round(this.metrics.callsPerSecond * 100) / 100,
            activeTests: activeTests.length,
            activeCampaigns: Array.from(this.testCampaigns.values()).filter(c => c.activeCalls > 0).length,
            uptime: this.metrics.startedAt ? (Date.now() - this.metrics.startedAt) / 1000 : 0,
            campaigns: Array.from(this.testCampaigns.values()).map(c => ({
                id: c.id,
                name: c.name,
                organization_id: c.organization_id,
                activeCalls: c.activeCalls,
                totalCalls: c.totalCalls
            }))
        };
    }

    /**
     * Get test status
     */
    getTestStatus(testId) {
        const test = this.activeTests.get(testId);
        if (!test) return null;

        return {
            id: test.id,
            status: test.status,
            config: test.config,
            startedAt: test.startedAt,
            endedAt: test.endedAt,
            callsGenerated: test.callsGenerated,
            callsCompleted: test.callsCompleted,
            organizations: test.organizations.length,
            campaigns: test.campaigns.length
        };
    }

    /**
     * Clean up test data
     */
    cleanupTest(testId) {
        console.log(`[LoadTest] Cleaning up test ${testId}`);

        // Remove test organizations
        for (const [orgId, org] of this.testOrganizations) {
            if (org.testId === testId) {
                this.testOrganizations.delete(orgId);
            }
        }

        // Remove test campaigns
        for (const [campaignId, campaign] of this.testCampaigns) {
            if (campaign.testId === testId) {
                this.testCampaigns.delete(campaignId);
            }
        }

        // Remove test from active tests
        this.activeTests.delete(testId);

        this.emit('test:cleaned', { testId });
    }

    /**
     * Get all active tests
     */
    getActiveTests() {
        return Array.from(this.activeTests.values()).map(test => ({
            id: test.id,
            status: test.status,
            config: test.config,
            startedAt: test.startedAt,
            callsGenerated: test.callsGenerated,
            callsCompleted: test.callsCompleted
        }));
    }

    /**
     * Stop all tests
     */
    stopAllTests() {
        const testIds = Array.from(this.activeTests.keys());
        testIds.forEach(testId => this.stopTest(testId));
    }

    /**
     * Emergency stop - immediately halt all tests and cleanup
     */
    emergencyStop() {
        console.warn('[LoadTest] EMERGENCY STOP TRIGGERED');
        this.emergencyStopTriggered = true;

        // Stop all tests immediately
        this.stopAllTests();

        // Force cleanup of all test data
        setTimeout(() => {
            this.forceCleanupAll();
            this.emergencyStopTriggered = false;
        }, 1000);

        this.emit('emergency:stopped', {
            timestamp: new Date(),
            callsActive: this.metrics.totalCallsActive
        });
    }

    /**
     * Force cleanup of all test data
     */
    forceCleanupAll() {
        console.log('[LoadTest] Force cleaning up all test data');

        // Clear all active calls
        this.activeCalls.clear();

        // Clear all test data
        this.testOrganizations.clear();
        this.testCampaigns.clear();
        this.activeTests.clear();

        // Reset metrics
        this.metrics = {
            totalCallsSimulated: 0,
            totalCallsActive: 0,
            callsPerSecond: 0,
            startedAt: null,
            lastSecondCalls: 0,
            lastSecondTimestamp: null
        };

        this.emit('cleanup:completed', {
            timestamp: new Date()
        });

        console.log('[LoadTest] All test data cleared');
    }

    /**
     * Get system health status
     */
    getHealthStatus() {
        const activeCallsPercent = (this.metrics.totalCallsActive / this.MAX_CONCURRENT_CALLS) * 100;
        const callRatePercent = (this.metrics.callsPerSecond / this.MAX_CALLS_PER_SECOND) * 100;

        let status = 'healthy';
        if (activeCallsPercent > 80 || callRatePercent > 80) {
            status = 'warning';
        }
        if (activeCallsPercent > 95 || callRatePercent > 95) {
            status = 'critical';
        }

        return {
            status,
            activeCallsPercent: Math.round(activeCallsPercent),
            callRatePercent: Math.round(callRatePercent),
            limits: {
                maxConcurrentCalls: this.MAX_CONCURRENT_CALLS,
                maxCallsPerSecond: this.MAX_CALLS_PER_SECOND
            }
        };
    }
}

// Create singleton instance
const loadTestSimulator = new LoadTestSimulator();

export default loadTestSimulator;
