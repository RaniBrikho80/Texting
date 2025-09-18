import { createClient } from '@supabase/supabase-js';
import { logInfo, logError, logDebug, logWarn } from '../../../shared/logger.js';

/**
 * DID Daily Reset Service - Resets daily call counts at midnight
 * Cleans up the did_daily_call_tracking table to reset call limits
 */
class DIDDailyResetService {
    constructor(supabase = null) {
        // Initialize Supabase client if not provided
        if (!supabase) {
            // Validate required environment variables
            const supabaseUrl = process.env.SUPABASE_URL;
            const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
            
            if (!supabaseUrl || !serviceRoleKey) {
                throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in environment variables');
            }
            
            this.supabase = createClient(
                supabaseUrl,
                serviceRoleKey,
                {
                    auth: {
                        autoRefreshToken: false,
                        persistSession: false
                    }
                }
            );
        } else {
            this.supabase = supabase;
        }
        
        this.resetInterval = null;
        this.isRunning = false;
    }

    /**
     * Start the daily reset scheduler
     */
    start() {
        if (this.isRunning) {
            logWarn('DIDDailyResetService', 'Service is already running');
            return;
        }

        logInfo('DIDDailyResetService', 'Starting daily reset scheduler');
        
        // Calculate time until next midnight
        const now = new Date();
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(0, 0, 0, 0); // Set to midnight
        
        const timeUntilMidnight = tomorrow.getTime() - now.getTime();
        
        logInfo('DIDDailyResetService', `Next reset scheduled in ${Math.round(timeUntilMidnight / 1000 / 60)} minutes`);
        
        // Schedule first reset at next midnight
        setTimeout(() => {
            this.performDailyReset();
            
            // Then schedule daily resets every 24 hours
            this.resetInterval = setInterval(() => {
                this.performDailyReset();
            }, 24 * 60 * 60 * 1000); // 24 hours
            
        }, timeUntilMidnight);
        
        this.isRunning = true;
    }

    /**
     * Stop the daily reset scheduler
     */
    stop() {
        if (this.resetInterval) {
            clearInterval(this.resetInterval);
            this.resetInterval = null;
        }
        this.isRunning = false;
        logInfo('DIDDailyResetService', 'Daily reset scheduler stopped');
    }

    /**
     * Perform the daily reset of call counts
     */
    async performDailyReset() {
        try {
            logInfo('DIDDailyResetService', 'Starting daily reset of DID call counts');
            
            // Get yesterday's date (the day we want to clean up)
            const yesterday = new Date();
            yesterday.setDate(yesterday.getDate() - 1);
            const yesterdayStr = yesterday.toISOString().split('T')[0];
            
            // Get today's date
            const today = new Date().toISOString().split('T')[0];
            
            // First, get statistics before cleanup
            const { data: beforeStats, error: beforeError } = await this.supabase
                .from('did_daily_call_tracking')
                .select('call_date, call_count')
                .lt('call_date', today); // All records before today
            
            if (beforeError) {
                logError('DIDDailyResetService', 'Error getting pre-cleanup statistics', beforeError);
            } else {
                const totalRecords = beforeStats?.length || 0;
                const totalCalls = beforeStats?.reduce((sum, record) => sum + (record.call_count || 0), 0) || 0;
                logInfo('DIDDailyResetService', `Found ${totalRecords} old records with ${totalCalls} total calls to clean up`);
            }
            
            // Delete all records older than today (keeps today's records intact)
            const { data: deleteResult, error: deleteError } = await this.supabase
                .from('did_daily_call_tracking')
                .delete()
                .lt('call_date', today);
            
            if (deleteError) {
                throw new Error(`Failed to reset daily call counts: ${deleteError.message}`);
            }
            
            logInfo('DIDDailyResetService', `Successfully reset DID call counts. Cleaned up records before ${today}`);
            
            // Get remaining records count
            const { data: remainingStats, error: remainingError } = await this.supabase
                .from('did_daily_call_tracking')
                .select('call_date, call_count')
                .eq('call_date', today);
            
            if (!remainingError) {
                const remainingRecords = remainingStats?.length || 0;
                const todaysCalls = remainingStats?.reduce((sum, record) => sum + (record.call_count || 0), 0) || 0;
                logInfo('DIDDailyResetService', `Remaining records for today (${today}): ${remainingRecords} DIDs with ${todaysCalls} total calls`);
            }
            
            // Optional: Archive old data instead of deleting (uncomment if you want to keep historical data)
            // await this.archiveOldData(yesterdayStr);
            
        } catch (error) {
            logError('DIDDailyResetService', 'Failed to perform daily reset', error);
        }
    }

    /**
     * Archive old data to a separate table (optional)
     * Uncomment and use if you want to keep historical call count data
     */
    async archiveOldData(cutoffDate) {
        try {
            logDebug('DIDDailyResetService', `Archiving data older than ${cutoffDate}`);
            
            // This would require creating a did_daily_call_tracking_archive table
            // const { error } = await this.supabase.rpc('archive_old_call_tracking', {
            //     p_cutoff_date: cutoffDate
            // });
            
            // if (error) {
            //     throw error;
            // }
            
            logDebug('DIDDailyResetService', 'Old data archived successfully');
        } catch (error) {
            logError('DIDDailyResetService', 'Failed to archive old data', error);
        }
    }

    /**
     * Manual reset for testing or emergency use
     */
    async manualReset() {
        logWarn('DIDDailyResetService', 'Performing manual reset of DID call counts');
        await this.performDailyReset();
    }

    /**
     * Get service status
     */
    getStatus() {
        return {
            isRunning: this.isRunning,
            hasInterval: !!this.resetInterval,
            nextReset: this.getNextResetTime()
        };
    }

    /**
     * Calculate next reset time
     */
    getNextResetTime() {
        const now = new Date();
        const nextMidnight = new Date(now);
        nextMidnight.setDate(nextMidnight.getDate() + 1);
        nextMidnight.setHours(0, 0, 0, 0);
        return nextMidnight.toISOString();
    }
}

export default DIDDailyResetService;