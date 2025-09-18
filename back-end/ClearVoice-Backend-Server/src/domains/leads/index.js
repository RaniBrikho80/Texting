// Leads Domain Index
// Exports all leads-related functionality

import router, { storeLeadsInSupabase } from './services/leads.js';

export const leadsRouter = router;
export { storeLeadsInSupabase };

// Re-export any leads controllers when created
// export * from './controllers/index.js';

// Re-export any leads routes when created
// export * from './routes/index.js';