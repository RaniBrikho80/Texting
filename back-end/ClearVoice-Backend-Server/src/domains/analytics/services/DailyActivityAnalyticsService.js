import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logWarn } from '../../../shared/logger.js';

class DailyActivityAnalyticsService {
    constructor() {
        try {
            this.supabase = createClient(
                process.env.SUPABASE_URL || 'https://dummy.supabase.co',
                process.env.SUPABASE_SERVICE_ROLE_KEY || 'dummy-key',
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } catch (error) {
            console.warn('DailyActivityAnalyticsService: Failed to create Supabase client:', error.message);
            this.supabase = null;
        }
    }

    /**
     * Get daily activity analytics with adjustable measures
     * @param {string} organizationId - Organization UUID
     * @param {Object} options - Query options
     * @param {string} options.startDate - Start date (ISO string)
     * @param {string} options.endDate - End date (ISO string)  
     * @param {string} options.measure - Measure type (total_calls, answered_calls, avg_duration, success_rate, disposition_breakdown, response_time)
     * @param {string} options.agentId - Optional agent ID filter
     * @returns {Object} Daily activity analytics data
     */
    async getDailyActivityAnalytics(organizationId, options = {}) {
        try {
            const {
                startDate,
                endDate,
                measure = 'total_calls',
                agentId = null
            } = options;

            logInfo('DailyActivityAnalytics', `Getting daily activity analytics for org ${organizationId}`, {
                measure,
                dateRange: { startDate, endDate },
                agentId
            });

            // Validate date range
            const dateRange = this.validateAndParseDateRange(startDate, endDate);
            
            // Validate measure type
            this.validateMeasureType(measure);

            // Get call data with proper filters
            const callData = await this.getCallData(organizationId, dateRange, agentId);
            
            // Generate daily aggregated data based on measure
            const dailyData = await this.generateDailyAggregation(callData, measure, dateRange);
            
            // Get summary metrics
            const summaryMetrics = this.calculateSummaryMetrics(callData, measure);
            
            // Get comparison metrics (vs previous period)
            const comparisonMetrics = await this.getComparisonMetrics(organizationId, dateRange, measure, agentId);

            return {
                success: true,
                data: {
                    daily_data: dailyData,
                    summary_metrics: summaryMetrics,
                    comparison_metrics: comparisonMetrics,
                    measure_type: measure,
                    date_range: dateRange,
                    agent_filter: agentId,
                    generated_at: new Date().toISOString()
                }
            };

        } catch (error) {
            logError('DailyActivityAnalytics', 'Error getting daily activity analytics:', error);
            throw error;
        }
    }

    /**
     * Get all available measures for the frontend dropdown
     * @returns {Array} Available measure types with metadata
     */
    getAvailableMeasures() {
        return [
            {
                key: 'total_calls',
                label: 'Total Calls',
                description: 'Total number of calls per day',
                unit: 'calls',
                chartType: 'line'
            },
            {
                key: 'answered_calls',
                label: 'Answered Calls',
                description: 'Calls answered vs missed per day',
                unit: 'calls',
                chartType: 'area'
            },
            {
                key: 'avg_duration',
                label: 'Average Duration',
                description: 'Average call duration per day',
                unit: 'seconds',
                chartType: 'line'
            },
            {
                key: 'success_rate',
                label: 'Success Rate',
                description: 'Percentage of successful calls per day',
                unit: 'percentage',
                chartType: 'line'
            },
            {
                key: 'disposition_breakdown',
                label: 'Disposition Breakdown',
                description: 'Call disposition distribution per day',
                unit: 'calls',
                chartType: 'stacked_bar'
            },
            {
                key: 'response_time',
                label: 'Response Time',
                description: 'Average time to answer calls per day',
                unit: 'seconds',
                chartType: 'line'
            }
        ];
    }

    /**
     * Validate and parse date range
     * @param {string} startDate - Start date ISO string
     * @param {string} endDate - End date ISO string
     * @returns {Object} Parsed date range
     */
    validateAndParseDateRange(startDate, endDate) {
        const now = new Date();
        let start, end;

        if (startDate && endDate) {
            start = new Date(startDate);
            end = new Date(endDate);
            
            if (isNaN(start.getTime()) || isNaN(end.getTime())) {
                throw new Error('Invalid date format. Use ISO 8601 format.');
            }
            
            if (start > end) {
                throw new Error('Start date must be before end date');
            }
            
            if (end > now) {
                end = now;
            }
        } else {
            // Default to last 30 days
            end = now;
            start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        }

        return {
            start: start.toISOString(),
            end: end.toISOString()
        };
    }

    /**
     * Validate measure type
     * @param {string} measure - Measure type to validate
     */
    validateMeasureType(measure) {
        const validMeasures = ['total_calls', 'answered_calls', 'avg_duration', 'success_rate', 'disposition_breakdown', 'response_time'];
        if (!validMeasures.includes(measure)) {
            throw new Error(`Invalid measure type. Must be one of: ${validMeasures.join(', ')}`);
        }
    }

    /**
     * Get call data with filters
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range object
     * @param {string} agentId - Optional agent ID filter
     * @returns {Array} Call data
     */
    async getCallData(organizationId, dateRange, agentId = null) {
        try {
            let query = this.supabase
                .from('calls')
                .select(`
                    id, call_sid, duration, status, created_at, ended_at,
                    answered_by, transfer_status, campaign_id, disposition,
                    to_number, ultravox_call_id, transfer_notes,
                    campaign_success, campaign_confidence, machine_detection_duration,
                    transferred_at, transfer_mode, transfer_number
                `)
                .eq('organization_id', organizationId)
                .gte('created_at', dateRange.start)
                .lte('created_at', dateRange.end)
                .order('created_at', { ascending: true });

            // Add agent filter if specified
            if (agentId) {
                // Get agent details to filter by phone number
                const { data: agent, error: agentError } = await this.supabase
                    .from('legacy_ai_agents')
                    .select('phone_number')
                    .eq('agent_id', agentId)
                    .eq('organization_id', organizationId)
                    .single();

                if (agentError || !agent) {
                    throw new Error('Agent not found or does not belong to organization');
                }

                query = query.eq('to_number', agent.phone_number);
            }

            const { data: calls, error } = await query;

            if (error) {
                throw error;
            }

            return calls || [];
        } catch (error) {
            logError('DailyActivityAnalytics', 'Error fetching call data:', error);
            throw error;
        }
    }

    /**
     * Generate daily aggregation based on measure type
     * @param {Array} calls - Call data
     * @param {string} measure - Measure type
     * @param {Object} dateRange - Date range
     * @returns {Array} Daily aggregated data
     */
    async generateDailyAggregation(calls, measure, dateRange) {
        // Create date buckets for the entire range
        const dateMap = this.createDateBuckets(dateRange);
        
        // Group calls by date
        const callsByDate = this.groupCallsByDate(calls);
        
        // Calculate metrics for each date based on measure type
        const dailyData = [];
        
        for (const [dateKey, dateCalls] of Object.entries(dateMap)) {
            const callsForDate = callsByDate[dateKey] || [];
            const dayData = { date: dateKey, calls_count: callsForDate.length };
            
            switch (measure) {
                case 'total_calls':
                    dayData.value = callsForDate.length;
                    dayData.label = 'Total Calls';
                    break;
                    
                case 'answered_calls':
                    const answeredCalls = this.getAnsweredCalls(callsForDate);
                    const missedCalls = callsForDate.length - answeredCalls.length;
                    dayData.value = answeredCalls.length;
                    dayData.answered = answeredCalls.length;
                    dayData.missed = missedCalls;
                    dayData.label = 'Answered Calls';
                    break;
                    
                case 'avg_duration':
                    dayData.value = this.calculateAverageDuration(callsForDate);
                    dayData.total_duration = this.calculateTotalDuration(callsForDate);
                    dayData.label = 'Avg Duration (seconds)';
                    break;
                    
                case 'success_rate':
                    const successRate = this.calculateDailySuccessRate(callsForDate);
                    dayData.value = successRate;
                    dayData.successful_calls = this.getSuccessfulCalls(callsForDate).length;
                    dayData.label = 'Success Rate (%)';
                    break;
                    
                case 'disposition_breakdown':
                    dayData.value = this.calculateDispositionBreakdown(callsForDate);
                    dayData.label = 'Disposition Breakdown';
                    break;
                    
                case 'response_time':
                    dayData.value = this.calculateAverageResponseTime(callsForDate);
                    dayData.label = 'Avg Response Time (seconds)';
                    break;
                    
                default:
                    dayData.value = callsForDate.length;
                    dayData.label = 'Total Calls';
            }
            
            dailyData.push(dayData);
        }
        
        return dailyData.sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    /**
     * Create date buckets for entire range
     * @param {Object} dateRange - Date range
     * @returns {Object} Date buckets
     */
    createDateBuckets(dateRange) {
        const buckets = {};
        const start = new Date(dateRange.start);
        const end = new Date(dateRange.end);
        
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
            const dateKey = d.toISOString().split('T')[0];
            buckets[dateKey] = [];
        }
        
        return buckets;
    }

    /**
     * Group calls by date
     * @param {Array} calls - Call data
     * @returns {Object} Calls grouped by date
     */
    groupCallsByDate(calls) {
        const groups = {};
        
        calls.forEach(call => {
            const date = new Date(call.created_at).toISOString().split('T')[0];
            if (!groups[date]) {
                groups[date] = [];
            }
            groups[date].push(call);
        });
        
        return groups;
    }

    /**
     * Get answered calls (not machine or missed)
     * @param {Array} calls - Calls for a specific day
     * @returns {Array} Answered calls
     */
    getAnsweredCalls(calls) {
        return calls.filter(call => 
            call.answered_by && 
            call.answered_by !== 'machine' && 
            call.status !== 'missed' &&
            call.duration > 0
        );
    }

    /**
     * Get successful calls (completed with reasonable duration)
     * @param {Array} calls - Calls for a specific day
     * @returns {Array} Successful calls
     */
    getSuccessfulCalls(calls) {
        return calls.filter(call => 
            call.status === 'completed' && 
            call.duration > 30 && // At least 30 seconds
            call.answered_by && 
            call.answered_by !== 'machine'
        );
    }

    /**
     * Calculate average duration for a day
     * @param {Array} calls - Calls for a specific day
     * @returns {number} Average duration in seconds
     */
    calculateAverageDuration(calls) {
        const validCalls = calls.filter(call => call.duration > 0);
        if (validCalls.length === 0) return 0;
        
        const totalDuration = validCalls.reduce((sum, call) => sum + call.duration, 0);
        return Math.round(totalDuration / validCalls.length);
    }

    /**
     * Calculate total duration for a day
     * @param {Array} calls - Calls for a specific day
     * @returns {number} Total duration in seconds
     */
    calculateTotalDuration(calls) {
        return calls.reduce((sum, call) => sum + (call.duration || 0), 0);
    }

    /**
     * Calculate daily success rate
     * @param {Array} calls - Calls for a specific day
     * @returns {number} Success rate percentage
     */
    calculateDailySuccessRate(calls) {
        if (calls.length === 0) return 0;
        
        const successfulCalls = this.getSuccessfulCalls(calls);
        return Math.round((successfulCalls.length / calls.length) * 100 * 10) / 10;
    }

    /**
     * Calculate disposition breakdown for a day
     * @param {Array} calls - Calls for a specific day
     * @returns {Object} Disposition breakdown
     */
    calculateDispositionBreakdown(calls) {
        const breakdown = {};
        
        calls.forEach(call => {
            const disposition = call.disposition || 'unknown';
            breakdown[disposition] = (breakdown[disposition] || 0) + 1;
        });
        
        return breakdown;
    }

    /**
     * Calculate average response time (time from creation to answer)
     * @param {Array} calls - Calls for a specific day
     * @returns {number} Average response time in seconds
     */
    calculateAverageResponseTime(calls) {
        const answeredCalls = calls.filter(call => 
            call.answered_by && 
            call.answered_by !== 'machine' && 
            call.machine_detection_duration
        );
        
        if (answeredCalls.length === 0) return 0;
        
        const totalResponseTime = answeredCalls.reduce((sum, call) => {
            return sum + (call.machine_detection_duration || 0);
        }, 0);
        
        return Math.round(totalResponseTime / answeredCalls.length);
    }

    /**
     * Calculate summary metrics for the entire period
     * @param {Array} calls - All calls in the period
     * @param {string} measure - Measure type
     * @returns {Object} Summary metrics
     */
    calculateSummaryMetrics(calls, measure) {
        const totalCalls = calls.length;
        const answeredCalls = this.getAnsweredCalls(calls);
        const successfulCalls = this.getSuccessfulCalls(calls);
        const transferredCalls = calls.filter(call => call.transfer_status === 'completed');
        
        const summary = {
            total_calls: totalCalls,
            answered_calls: answeredCalls.length,
            missed_calls: totalCalls - answeredCalls.length,
            successful_calls: successfulCalls.length,
            transferred_calls: transferredCalls.length,
            answer_rate: totalCalls > 0 ? Math.round((answeredCalls.length / totalCalls) * 100 * 10) / 10 : 0,
            success_rate: totalCalls > 0 ? Math.round((successfulCalls.length / totalCalls) * 100 * 10) / 10 : 0,
            transfer_rate: successfulCalls.length > 0 ? Math.round((transferredCalls.length / successfulCalls.length) * 100 * 10) / 10 : 0
        };

        // Add measure-specific summary
        switch (measure) {
            case 'avg_duration':
                summary.avg_duration = this.calculateAverageDuration(calls);
                summary.total_duration = this.calculateTotalDuration(calls);
                summary.median_duration = this.calculateMedianDuration(calls);
                break;
                
            case 'disposition_breakdown':
                summary.disposition_totals = this.calculateDispositionBreakdown(calls);
                break;
                
            case 'response_time':
                summary.avg_response_time = this.calculateAverageResponseTime(calls);
                summary.fastest_response = this.calculateFastestResponse(calls);
                summary.slowest_response = this.calculateSlowestResponse(calls);
                break;
        }

        return summary;
    }

    /**
     * Get comparison metrics vs previous period
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Current date range
     * @param {string} measure - Measure type
     * @param {string} agentId - Optional agent ID
     * @returns {Object} Comparison metrics
     */
    async getComparisonMetrics(organizationId, dateRange, measure, agentId = null) {
        try {
            // Calculate previous period range
            const currentStart = new Date(dateRange.start);
            const currentEnd = new Date(dateRange.end);
            const periodDuration = currentEnd - currentStart;
            
            const previousStart = new Date(currentStart.getTime() - periodDuration);
            const previousEnd = new Date(currentStart.getTime() - 1); // End just before current period
            
            const previousDateRange = {
                start: previousStart.toISOString(),
                end: previousEnd.toISOString()
            };

            // Get previous period data
            const previousCalls = await this.getCallData(organizationId, previousDateRange, agentId);
            const previousSummary = this.calculateSummaryMetrics(previousCalls, measure);
            const currentSummary = this.calculateSummaryMetrics(await this.getCallData(organizationId, dateRange, agentId), measure);

            // Calculate changes
            const changes = this.calculateChanges(currentSummary, previousSummary, measure);

            return {
                previous_period: {
                    date_range: previousDateRange,
                    summary: previousSummary
                },
                current_period: {
                    date_range: dateRange,
                    summary: currentSummary
                },
                changes: changes
            };
        } catch (error) {
            logWarn('DailyActivityAnalytics', 'Could not calculate comparison metrics:', error);
            return null;
        }
    }

    /**
     * Calculate changes between periods
     * @param {Object} current - Current period summary
     * @param {Object} previous - Previous period summary
     * @param {string} measure - Measure type
     * @returns {Object} Change calculations
     */
    calculateChanges(current, previous, measure) {
        const changes = {};
        
        const calculatePercentChange = (currentVal, previousVal) => {
            if (previousVal === 0) return currentVal > 0 ? 100 : 0;
            return Math.round(((currentVal - previousVal) / previousVal) * 100 * 10) / 10;
        };

        changes.total_calls = {
            absolute: current.total_calls - previous.total_calls,
            percentage: calculatePercentChange(current.total_calls, previous.total_calls)
        };

        changes.answered_calls = {
            absolute: current.answered_calls - previous.answered_calls,
            percentage: calculatePercentChange(current.answered_calls, previous.answered_calls)
        };

        changes.success_rate = {
            absolute: Math.round((current.success_rate - previous.success_rate) * 10) / 10,
            percentage: calculatePercentChange(current.success_rate, previous.success_rate)
        };

        // Add measure-specific changes
        switch (measure) {
            case 'avg_duration':
                changes.avg_duration = {
                    absolute: current.avg_duration - previous.avg_duration,
                    percentage: calculatePercentChange(current.avg_duration, previous.avg_duration)
                };
                break;
                
            case 'response_time':
                changes.avg_response_time = {
                    absolute: current.avg_response_time - previous.avg_response_time,
                    percentage: calculatePercentChange(current.avg_response_time, previous.avg_response_time)
                };
                break;
        }

        return changes;
    }

    /**
     * Calculate median duration
     * @param {Array} calls - Call data
     * @returns {number} Median duration in seconds
     */
    calculateMedianDuration(calls) {
        const durations = calls.filter(call => call.duration > 0).map(call => call.duration);
        if (durations.length === 0) return 0;
        
        durations.sort((a, b) => a - b);
        const mid = Math.floor(durations.length / 2);
        
        return durations.length % 2 !== 0 
            ? durations[mid] 
            : Math.round((durations[mid - 1] + durations[mid]) / 2);
    }

    /**
     * Calculate fastest response time
     * @param {Array} calls - Call data
     * @returns {number} Fastest response in seconds
     */
    calculateFastestResponse(calls) {
        const responseTimes = calls
            .filter(call => call.machine_detection_duration > 0)
            .map(call => call.machine_detection_duration);
            
        return responseTimes.length > 0 ? Math.min(...responseTimes) : 0;
    }

    /**
     * Calculate slowest response time
     * @param {Array} calls - Call data
     * @returns {number} Slowest response in seconds
     */
    calculateSlowestResponse(calls) {
        const responseTimes = calls
            .filter(call => call.machine_detection_duration > 0)
            .map(call => call.machine_detection_duration);
            
        return responseTimes.length > 0 ? Math.max(...responseTimes) : 0;
    }

    /**
     * Get detailed daily activity for a specific date
     * @param {string} organizationId - Organization ID
     * @param {string} date - Date in YYYY-MM-DD format
     * @param {string} agentId - Optional agent ID filter
     * @returns {Object} Detailed daily activity
     */
    async getDetailedDailyActivity(organizationId, date, agentId = null) {
        try {
            logInfo('DailyActivityAnalytics', `Getting detailed daily activity for ${date}`, { organizationId, agentId });

            const startOfDay = new Date(`${date}T00:00:00.000Z`);
            const endOfDay = new Date(`${date}T23:59:59.999Z`);
            
            const dateRange = {
                start: startOfDay.toISOString(),
                end: endOfDay.toISOString()
            };

            const calls = await this.getCallData(organizationId, dateRange, agentId);
            
            // Analyze calls for the day
            const hourlyBreakdown = this.generateHourlyBreakdown(calls);
            const dispositionAnalysis = this.calculateDispositionBreakdown(calls);
            const performanceMetrics = this.calculateDayPerformanceMetrics(calls);
            const callTimeline = this.generateCallTimeline(calls);

            return {
                date: date,
                total_calls: calls.length,
                hourly_breakdown: hourlyBreakdown,
                disposition_analysis: dispositionAnalysis,
                performance_metrics: performanceMetrics,
                call_timeline: callTimeline,
                peak_hours: this.identifyPeakHours(hourlyBreakdown),
                quiet_hours: this.identifyQuietHours(hourlyBreakdown)
            };
        } catch (error) {
            logError('DailyActivityAnalytics', 'Error getting detailed daily activity:', error);
            throw error;
        }
    }

    /**
     * Generate hourly breakdown for a day
     * @param {Array} calls - Calls for the day
     * @returns {Array} Hourly breakdown
     */
    generateHourlyBreakdown(calls) {
        const hourlyData = {};
        
        // Initialize all hours
        for (let hour = 0; hour < 24; hour++) {
            hourlyData[hour] = {
                hour,
                total_calls: 0,
                answered_calls: 0,
                successful_calls: 0,
                avg_duration: 0,
                dispositions: {}
            };
        }
        
        // Group calls by hour
        calls.forEach(call => {
            const hour = new Date(call.created_at).getHours();
            const hourData = hourlyData[hour];
            
            hourData.total_calls++;
            
            if (this.getAnsweredCalls([call]).length > 0) {
                hourData.answered_calls++;
            }
            
            if (this.getSuccessfulCalls([call]).length > 0) {
                hourData.successful_calls++;
            }
            
            const disposition = call.disposition || 'unknown';
            hourData.dispositions[disposition] = (hourData.dispositions[disposition] || 0) + 1;
        });
        
        // Calculate average duration for each hour
        Object.keys(hourlyData).forEach(hour => {
            const hourCalls = calls.filter(call => new Date(call.created_at).getHours() == hour);
            hourlyData[hour].avg_duration = this.calculateAverageDuration(hourCalls);
        });
        
        return Object.values(hourlyData);
    }

    /**
     * Calculate performance metrics for a specific day
     * @param {Array} calls - Calls for the day
     * @returns {Object} Performance metrics
     */
    calculateDayPerformanceMetrics(calls) {
        const answeredCalls = this.getAnsweredCalls(calls);
        const successfulCalls = this.getSuccessfulCalls(calls);
        const transferredCalls = calls.filter(call => call.transfer_status === 'completed');
        const campaignCalls = calls.filter(call => call.campaign_id);

        return {
            answer_rate: calls.length > 0 ? Math.round((answeredCalls.length / calls.length) * 100 * 10) / 10 : 0,
            success_rate: calls.length > 0 ? Math.round((successfulCalls.length / calls.length) * 100 * 10) / 10 : 0,
            transfer_rate: successfulCalls.length > 0 ? Math.round((transferredCalls.length / successfulCalls.length) * 100 * 10) / 10 : 0,
            campaign_calls: campaignCalls.length,
            avg_duration: this.calculateAverageDuration(calls),
            total_talk_time: this.calculateTotalDuration(calls),
            avg_response_time: this.calculateAverageResponseTime(calls)
        };
    }

    /**
     * Generate call timeline for a day (useful for debugging and detailed analysis)
     * @param {Array} calls - Calls for the day
     * @returns {Array} Call timeline
     */
    generateCallTimeline(calls) {
        return calls.map(call => ({
            time: new Date(call.created_at).toISOString(),
            hour: new Date(call.created_at).getHours(),
            minute: new Date(call.created_at).getMinutes(),
            duration: call.duration,
            status: call.status,
            disposition: call.disposition,
            answered_by: call.answered_by,
            transfer_status: call.transfer_status,
            campaign_id: call.campaign_id
        })).sort((a, b) => new Date(a.time) - new Date(b.time));
    }

    /**
     * Identify peak hours from hourly breakdown
     * @param {Array} hourlyData - Hourly breakdown data
     * @returns {Array} Peak hours
     */
    identifyPeakHours(hourlyData) {
        if (hourlyData.length === 0) return [];
        
        const maxCalls = Math.max(...hourlyData.map(h => h.total_calls));
        if (maxCalls === 0) return [];
        
        return hourlyData
            .filter(h => h.total_calls === maxCalls)
            .map(h => ({
                hour: h.hour,
                total_calls: h.total_calls,
                time_label: this.formatHourLabel(h.hour)
            }));
    }

    /**
     * Identify quiet hours from hourly breakdown
     * @param {Array} hourlyData - Hourly breakdown data
     * @returns {Array} Quiet hours
     */
    identifyQuietHours(hourlyData) {
        if (hourlyData.length === 0) return [];
        
        const minCalls = Math.min(...hourlyData.map(h => h.total_calls));
        
        return hourlyData
            .filter(h => h.total_calls === minCalls && h.total_calls < 2)
            .map(h => ({
                hour: h.hour,
                total_calls: h.total_calls,
                time_label: this.formatHourLabel(h.hour)
            }));
    }

    /**
     * Format hour as readable label
     * @param {number} hour - Hour (0-23)
     * @returns {string} Formatted hour label
     */
    formatHourLabel(hour) {
        const period = hour < 12 ? 'AM' : 'PM';
        const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
        return `${displayHour}:00 ${period}`;
    }

    /**
     * Get activity trends for dashboard widgets
     * @param {string} organizationId - Organization ID
     * @param {Object} options - Options with measure and filters
     * @returns {Object} Activity trends
     */
    async getActivityTrends(organizationId, options = {}) {
        try {
            const { measure = 'total_calls', agentId = null } = options;
            
            // Get last 7 days and previous 7 days for trending
            const now = new Date();
            const last7Days = {
                start: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString(),
                end: now.toISOString()
            };
            
            const previous7Days = {
                start: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).toISOString(),
                end: new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString()
            };

            const [currentData, previousData] = await Promise.all([
                this.getCallData(organizationId, last7Days, agentId),
                this.getCallData(organizationId, previous7Days, agentId)
            ]);

            const currentMetrics = this.calculateSummaryMetrics(currentData, measure);
            const previousMetrics = this.calculateSummaryMetrics(previousData, measure);

            const trend = this.calculateTrendDirection(currentMetrics, previousMetrics, measure);

            return {
                current_week: currentMetrics,
                previous_week: previousMetrics,
                trend: trend,
                measure_type: measure
            };
        } catch (error) {
            logError('DailyActivityAnalytics', 'Error getting activity trends:', error);
            throw error;
        }
    }

    /**
     * Calculate trend direction and magnitude
     * @param {Object} current - Current metrics
     * @param {Object} previous - Previous metrics
     * @param {string} measure - Measure type
     * @returns {Object} Trend analysis
     */
    calculateTrendDirection(current, previous, measure) {
        let primaryMetric, currentValue, previousValue;
        
        switch (measure) {
            case 'total_calls':
                primaryMetric = 'total_calls';
                currentValue = current.total_calls;
                previousValue = previous.total_calls;
                break;
            case 'answered_calls':
                primaryMetric = 'answered_calls';
                currentValue = current.answered_calls;
                previousValue = previous.answered_calls;
                break;
            case 'avg_duration':
                primaryMetric = 'avg_duration';
                currentValue = current.avg_duration || 0;
                previousValue = previous.avg_duration || 0;
                break;
            case 'success_rate':
                primaryMetric = 'success_rate';
                currentValue = current.success_rate;
                previousValue = previous.success_rate;
                break;
            default:
                primaryMetric = 'total_calls';
                currentValue = current.total_calls;
                previousValue = previous.total_calls;
        }

        const absoluteChange = currentValue - previousValue;
        const percentageChange = previousValue > 0 ? Math.round((absoluteChange / previousValue) * 100 * 10) / 10 : 0;
        
        let direction = 'stable';
        if (Math.abs(percentageChange) > 5) {
            direction = percentageChange > 0 ? 'increasing' : 'decreasing';
        }

        return {
            metric: primaryMetric,
            direction: direction,
            absolute_change: absoluteChange,
            percentage_change: percentageChange,
            is_positive: this.isTrendPositive(measure, direction),
            magnitude: this.getTrendMagnitude(Math.abs(percentageChange))
        };
    }

    /**
     * Determine if trend direction is positive for the measure
     * @param {string} measure - Measure type
     * @param {string} direction - Trend direction
     * @returns {boolean} Whether trend is positive
     */
    isTrendPositive(measure, direction) {
        // For most measures, increasing is positive
        const positiveIncreasing = ['total_calls', 'answered_calls', 'success_rate'];
        
        if (positiveIncreasing.includes(measure)) {
            return direction === 'increasing';
        }
        
        // For response_time, decreasing is better (faster response)
        if (measure === 'response_time') {
            return direction === 'decreasing';
        }
        
        // For avg_duration, it depends on context, but generally stable is good
        if (measure === 'avg_duration') {
            return direction !== 'decreasing'; // Very short calls might indicate issues
        }
        
        return direction === 'increasing';
    }

    /**
     * Get trend magnitude description
     * @param {number} percentage - Absolute percentage change
     * @returns {string} Magnitude description
     */
    getTrendMagnitude(percentage) {
        if (percentage < 5) return 'minimal';
        if (percentage < 15) return 'moderate';
        if (percentage < 30) return 'significant';
        return 'dramatic';
    }

    /**
     * Get agent comparison for daily activity (when agentId is provided)
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range
     * @param {string} agentId - Agent ID
     * @param {string} measure - Measure type
     * @returns {Object} Agent comparison data
     */
    async getAgentComparison(organizationId, dateRange, agentId, measure) {
        try {
            // Get data for specific agent
            const agentData = await this.getCallData(organizationId, dateRange, agentId);
            const agentMetrics = this.calculateSummaryMetrics(agentData, measure);

            // Get data for entire organization
            const orgData = await this.getCallData(organizationId, dateRange, null);
            const orgMetrics = this.calculateSummaryMetrics(orgData, measure);

            // Calculate agent's contribution to organization
            const contribution = this.calculateAgentContribution(agentMetrics, orgMetrics, measure);

            return {
                agent_metrics: agentMetrics,
                organization_metrics: orgMetrics,
                contribution: contribution,
                ranking: await this.getAgentRanking(organizationId, dateRange, agentId, measure)
            };
        } catch (error) {
            logError('DailyActivityAnalytics', 'Error getting agent comparison:', error);
            throw error;
        }
    }

    /**
     * Calculate agent's contribution to organization metrics
     * @param {Object} agentMetrics - Agent-specific metrics
     * @param {Object} orgMetrics - Organization-wide metrics
     * @param {string} measure - Measure type
     * @returns {Object} Contribution analysis
     */
    calculateAgentContribution(agentMetrics, orgMetrics, measure) {
        const contribution = {};

        if (orgMetrics.total_calls > 0) {
            contribution.call_volume_percentage = Math.round((agentMetrics.total_calls / orgMetrics.total_calls) * 100 * 10) / 10;
        } else {
            contribution.call_volume_percentage = 0;
        }

        switch (measure) {
            case 'total_calls':
                contribution.primary_metric = contribution.call_volume_percentage;
                contribution.metric_label = 'Call Volume Contribution';
                break;
            case 'answered_calls':
                contribution.primary_metric = orgMetrics.answered_calls > 0 
                    ? Math.round((agentMetrics.answered_calls / orgMetrics.answered_calls) * 100 * 10) / 10 
                    : 0;
                contribution.metric_label = 'Answered Calls Contribution';
                break;
            case 'success_rate':
                contribution.primary_metric = agentMetrics.success_rate - orgMetrics.success_rate;
                contribution.metric_label = 'Success Rate vs Org Average';
                break;
            default:
                contribution.primary_metric = contribution.call_volume_percentage;
                contribution.metric_label = 'Call Volume Contribution';
        }

        return contribution;
    }

    /**
     * Get agent ranking among all agents for a measure
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range
     * @param {string} agentId - Agent ID
     * @param {string} measure - Measure type
     * @returns {Object} Agent ranking
     */
    async getAgentRanking(organizationId, dateRange, agentId, measure) {
        try {
            // Get all agents for the organization
            const { data: allAgents, error } = await this.supabase
                .from('legacy_ai_agents')
                .select('agent_id, agent_name, phone_number')
                .eq('organization_id', organizationId);

            if (error || !allAgents) {
                return { rank: 1, total_agents: 1, percentile: 100 };
            }

            // Get metrics for all agents
            const agentPerformances = await Promise.all(
                allAgents.map(async (agent) => {
                    const agentCalls = await this.getCallData(organizationId, dateRange, agent.agent_id);
                    const metrics = this.calculateSummaryMetrics(agentCalls, measure);
                    
                    let primaryValue;
                    switch (measure) {
                        case 'total_calls':
                            primaryValue = metrics.total_calls;
                            break;
                        case 'answered_calls':
                            primaryValue = metrics.answered_calls;
                            break;
                        case 'avg_duration':
                            primaryValue = metrics.avg_duration || 0;
                            break;
                        case 'success_rate':
                            primaryValue = metrics.success_rate;
                            break;
                        default:
                            primaryValue = metrics.total_calls;
                    }
                    
                    return {
                        agent_id: agent.agent_id,
                        agent_name: agent.agent_name,
                        primary_value: primaryValue,
                        metrics: metrics
                    };
                })
            );

            // Sort by primary value (descending for most measures, ascending for response_time)
            const sortDescending = measure !== 'response_time';
            agentPerformances.sort((a, b) => 
                sortDescending 
                    ? b.primary_value - a.primary_value
                    : a.primary_value - b.primary_value
            );

            // Find current agent's rank
            const agentIndex = agentPerformances.findIndex(perf => perf.agent_id === agentId);
            const rank = agentIndex + 1;
            const totalAgents = agentPerformances.length;
            const percentile = Math.round((totalAgents - agentIndex) / totalAgents * 100);

            return {
                rank: rank,
                total_agents: totalAgents,
                percentile: percentile,
                performance_comparison: agentPerformances.slice(0, 5), // Top 5 for context
                agent_performance: agentPerformances[agentIndex]
            };
        } catch (error) {
            logWarn('DailyActivityAnalytics', 'Could not calculate agent ranking:', error);
            return { rank: 1, total_agents: 1, percentile: 100 };
        }
    }

    /**
     * Get daily activity insights and anomalies
     * @param {string} organizationId - Organization ID
     * @param {Object} dateRange - Date range
     * @param {string} agentId - Optional agent ID
     * @returns {Object} Activity insights
     */
    async getActivityInsights(organizationId, dateRange, agentId = null) {
        try {
            const calls = await this.getCallData(organizationId, dateRange, agentId);
            const dailyGroups = this.groupCallsByDate(calls);
            
            const insights = {
                anomalies: [],
                patterns: [],
                recommendations: []
            };

            // Detect anomalies
            const dailyCallCounts = Object.values(dailyGroups).map(dayCallsArr => dayCallsArr.length);
            const avgDailyCalls = dailyCallCounts.reduce((sum, count) => sum + count, 0) / dailyCallCounts.length;
            const threshold = avgDailyCalls * 2; // 2x average is anomaly

            Object.entries(dailyGroups).forEach(([date, dayCalls]) => {
                if (dayCalls.length > threshold) {
                    insights.anomalies.push({
                        type: 'high_volume',
                        date: date,
                        value: dayCalls.length,
                        description: `Unusually high call volume: ${dayCalls.length} calls (avg: ${Math.round(avgDailyCalls)})`
                    });
                }
                
                if (dayCalls.length > 0) {
                    const successRate = this.calculateDailySuccessRate(dayCalls);
                    if (successRate < 30) {
                        insights.anomalies.push({
                            type: 'low_success',
                            date: date,
                            value: successRate,
                            description: `Low success rate: ${successRate}% on ${date}`
                        });
                    }
                }
            });

            // Identify patterns
            const weekdayData = this.analyzeWeekdayPatterns(calls);
            insights.patterns.push({
                type: 'weekday_distribution',
                data: weekdayData,
                description: 'Call volume distribution by day of week'
            });

            // Generate recommendations
            if (avgDailyCalls < 5) {
                insights.recommendations.push({
                    type: 'increase_volume',
                    priority: 'medium',
                    description: 'Consider marketing campaigns to increase call volume'
                });
            }

            if (insights.anomalies.filter(a => a.type === 'low_success').length > 2) {
                insights.recommendations.push({
                    type: 'improve_success_rate',
                    priority: 'high',
                    description: 'Multiple days with low success rates detected. Review agent configuration.'
                });
            }

            return insights;
        } catch (error) {
            logError('DailyActivityAnalytics', 'Error getting activity insights:', error);
            throw error;
        }
    }

    /**
     * Analyze weekday patterns
     * @param {Array} calls - Call data
     * @returns {Object} Weekday analysis
     */
    analyzeWeekdayPatterns(calls) {
        const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const weekdayData = {};
        
        weekdays.forEach((day, index) => {
            weekdayData[day] = {
                day_index: index,
                total_calls: 0,
                avg_duration: 0,
                success_rate: 0
            };
        });

        calls.forEach(call => {
            const dayOfWeek = new Date(call.created_at).getDay();
            const dayName = weekdays[dayOfWeek];
            weekdayData[dayName].total_calls++;
        });

        // Calculate averages for each weekday
        weekdays.forEach(day => {
            const dayCalls = calls.filter(call => 
                weekdays[new Date(call.created_at).getDay()] === day
            );
            
            weekdayData[day].avg_duration = this.calculateAverageDuration(dayCalls);
            weekdayData[day].success_rate = this.calculateDailySuccessRate(dayCalls);
        });

        return weekdayData;
    }

    /**
     * Export daily activity data (for reports/downloads)
     * @param {string} organizationId - Organization ID
     * @param {Object} options - Export options
     * @returns {Object} Exportable data
     */
    async exportDailyActivityData(organizationId, options = {}) {
        try {
            const {
                startDate,
                endDate,
                agentId = null,
                format = 'json'
            } = options;

            const dateRange = this.validateAndParseDateRange(startDate, endDate);
            const calls = await this.getCallData(organizationId, dateRange, agentId);
            
            const exportData = {
                organization_id: organizationId,
                agent_id: agentId,
                date_range: dateRange,
                total_calls: calls.length,
                export_generated_at: new Date().toISOString(),
                daily_breakdown: []
            };

            // Generate comprehensive daily breakdown
            const dailyGroups = this.groupCallsByDate(calls);
            
            for (const [date, dayCalls] of Object.entries(dailyGroups)) {
                const dayData = {
                    date: date,
                    total_calls: dayCalls.length,
                    answered_calls: this.getAnsweredCalls(dayCalls).length,
                    successful_calls: this.getSuccessfulCalls(dayCalls).length,
                    avg_duration: this.calculateAverageDuration(dayCalls),
                    success_rate: this.calculateDailySuccessRate(dayCalls),
                    disposition_breakdown: this.calculateDispositionBreakdown(dayCalls),
                    hourly_breakdown: this.generateHourlyBreakdown(dayCalls),
                    performance_metrics: this.calculateDayPerformanceMetrics(dayCalls)
                };
                
                exportData.daily_breakdown.push(dayData);
            }

            exportData.daily_breakdown.sort((a, b) => new Date(a.date) - new Date(b.date));

            return exportData;
        } catch (error) {
            logError('DailyActivityAnalytics', 'Error exporting daily activity data:', error);
            throw error;
        }
    }
}

export default DailyActivityAnalyticsService;