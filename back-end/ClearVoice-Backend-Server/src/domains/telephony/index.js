// Telephony Domain Index
// Exports all telephony-related functionality

// Services
export { default as dids } from './services/dids.js';
export { default as transfers } from './services/dids.js';
export { default as ultravox } from './services/ultravox.js';
export { default as DIDService } from './services/DIDService.js';
export { default as SmartTransferService } from './services/SmartTransferService.js';
export { default as UnifiedConcurrencyManager } from './services/UnifiedConcurrencyManager.js';
export { default as DIDCallLimitService } from './services/DIDCallLimitService.js';
export { default as ReceptionistService } from './services/ReceptionistService.js';

// Routes
export { default as callHistoryRoutes } from './routes/call-history-routes.js';