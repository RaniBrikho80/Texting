// Backward compatibility logger for chatbot
// Re-exports logger functions from the new shared location
import { logInfo, logError, logWarn, logDebug, logTrace, logCritical, logImportant } from './src/shared/logger.js';

export { logInfo, logError, logWarn, logDebug, logTrace, logCritical, logImportant };