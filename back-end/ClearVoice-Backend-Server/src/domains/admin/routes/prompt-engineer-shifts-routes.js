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

// ==================== WORKING HOURS CONFIGURATION ====================

router.get('/working-hours', async (req, res) => {
    try {
        const config = await promptEngineerShiftService.getWorkingHoursConfig();
        const isWithinHours = promptEngineerShiftService.isWithinWorkingHours(config);
        res.json({ 
            success: true, 
            data: config,
            isCurrentlyWithinHours: isWithinHours
        });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error fetching working hours: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/working-hours', async (req, res) => {
    try {
        const updatedBy = req.user?.id;
        
        if (!req.user?.system_role || req.user.system_role !== 'master_admin') {
            return res.status(403).json({ 
                success: false, 
                error: 'Only master admins can update working hours' 
            });
        }

        const config = await promptEngineerShiftService.updateWorkingHoursConfig(
            req.body, 
            updatedBy
        );

        logInfo('PromptEngineerShiftsRoutes', `Working hours updated by ${updatedBy}`);
        res.json({ success: true, data: config });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error updating working hours: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

// ==================== SNOOZE FUNCTIONALITY ====================

router.post('/snooze', async (req, res) => {
    try {
        const { item_type, item_id, duration_minutes, reason } = req.body;
        const snoozedBy = req.user?.id;

        if (!item_type || !item_id || !duration_minutes) {
            return res.status(400).json({ 
                success: false, 
                error: 'item_type, item_id, and duration_minutes are required' 
            });
        }

        const validTypes = ['campaign', 'receptionist', 'custom_agent'];
        if (!validTypes.includes(item_type)) {
            return res.status(400).json({ 
                success: false, 
                error: `Invalid item_type. Must be one of: ${validTypes.join(', ')}` 
            });
        }

        const result = await promptEngineerShiftService.snoozeWorkItem(
            item_type, 
            item_id, 
            parseInt(duration_minutes),
            snoozedBy,
            reason
        );

        logInfo('PromptEngineerShiftsRoutes', 
            `Item ${item_type}:${item_id} snoozed for ${result.duration_minutes}min by ${snoozedBy}`);

        res.json({ success: true, data: result });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error snoozing item: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.delete('/snooze/:itemType/:itemId', async (req, res) => {
    try {
        const { itemType, itemId } = req.params;
        
        await promptEngineerShiftService.unsnoozeWorkItem(itemType, itemId);

        logInfo('PromptEngineerShiftsRoutes', `Item ${itemType}:${itemId} unsnoozed`);
        res.json({ success: true });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error unsnoozing item: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/snoozed-items', async (req, res) => {
    try {
        const items = await promptEngineerShiftService.getSnoozedItems();
        res.json({ success: true, data: items });
    } catch (error) {
        logError('PromptEngineerShiftsRoutes', `Error fetching snoozed items: ${error.message}`);
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
