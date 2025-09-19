/**
 * Environment Safety Startup Module
 * This should be imported at the very top of index.js
 * to ensure all safety checks run before the server starts
 */

import devEnvironmentInit from '../domains/organizations/services/DevEnvironmentInit.js';

// Export the initialization function that should be called in index.js
export async function initializeEnvironmentSafety() {
    console.log('[EnvSafety] Starting environment safety initialization...');
    
    try {
        // Initialize the development environment safety system
        const success = await devEnvironmentInit.initialize();
        
        if (!success) {
            console.error('[EnvSafety] Environment safety initialization failed');
            
            // In production, this is fatal
            if (process.env.NODE_ENV === 'production' || process.env.APP_ENVIRONMENT === 'production') {
                console.error('[EnvSafety] FATAL: Cannot start production with failed safety checks');
                process.exit(1);
            }
            
            // In development, allow with warnings
            console.warn('[EnvSafety] Continuing in development with restricted mode');
        }
        
        console.log('[EnvSafety] Environment safety initialization complete');
        return success;
    } catch (error) {
        console.error('[EnvSafety] Critical error during initialization:', error.message);
        
        // Always fatal if initialization throws
        process.exit(1);
    }
}

// Export the dev environment init for use in other modules
export { default as devEnvironmentInit } from '../domains/organizations/services/DevEnvironmentInit.js';
export { default as environmentService } from '../domains/organizations/services/EnvironmentService.js';
export { default as runtimeAssertions } from '../domains/organizations/services/RuntimeAssertions.js';
export { default as phoneWhitelistService } from '../domains/organizations/services/PhoneWhitelistService.js';