import express from 'express';
import promptEngineerShiftService from '../services/PromptEngineerShiftService.js';
import { logInfo, logError } from '../../../shared/logger.js';

const router = express.Router();

router.get('/prompt-engineers', async (req, res) => {
    try {
        const engineers = await promptEngineerShiftService.getAllPromptEngineers();
        res.json({ success: true, data: engineers });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error fetching prompt engineers: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/on-shift', async (req, res) => {
    try {
        const engineers = await promptEngineerShiftService.getOnShiftEngineers();
        res.json({ success: true, data: engineers });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error fetching on-shift engineers: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/shift-status/:userId', async (req, res) => {
    try {
        const { userId } = req.params;
        const { isOnShift } = req.body;
        const performedBy = req.user?.id;

        if (typeof isOnShift !== 'boolean') {
            return res.status(400).json({ 
                success: false, 
                error: 'isOnShift must be a boolean' 
            });
        }

        const result = await promptEngineerShiftService.setShiftStatus(
            userId, 
            isOnShift, 
            performedBy
        );

        logInfo('PromptEngineerShiftsRoutes', 
            `Shift status updated for ${userId} to ${isOnShift} by ${performedBy}`);

        res.json({ success: true, data: result });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error updating shift status: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/history', async (req, res) => {
    try {
        const { userId, limit } = req.query;
        const history = await promptEngineerShiftService.getShiftHistory(
            userId || null,
            limit ? parseInt(limit) : 50
        );
        res.json({ success: true, data: history });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error fetching shift history: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/next-available', async (req, res) => {
    try {
        const engineer = await promptEngineerShiftService.getNextAvailableEngineer();
        res.json({ 
            success: true, 
            data: engineer,
            hasOnShiftEngineer: engineer !== null
        });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error getting next available engineer: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
