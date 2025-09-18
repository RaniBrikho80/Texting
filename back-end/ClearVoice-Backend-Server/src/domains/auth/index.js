import express from 'express';
import authRoutes from './routes/auth-routes.js';
import subscriptionStatusRoutes from './routes/subscription-status-routes.js';
import AuthService from './services/AuthService.js';

const router = express.Router();

// Mount auth routes
router.use('/', authRoutes);

// Mount subscription status routes
router.use('/', subscriptionStatusRoutes);

export {
    authRoutes,
    subscriptionStatusRoutes,
    AuthService
};

export default {
    routes: router,
    services: {
        AuthService
    }
};