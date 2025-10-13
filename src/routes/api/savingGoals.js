import express from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
    validateSavingGoal,
    createSavingGoal,
    listSavingGoals,
    showSavingGoal,
    updateSavingGoal,
    deleteSavingGoal,
    addContribution,
    getGoalContributions,
    getSavingsSummary,
    getUpcomingDeadlines,
    getGoalAnalytics
} from '../../controllers/SavingGoalController.js';

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(requireAuth);

// Routes CRUD des objectifs d'épargne
router.post('/', validateSavingGoal, createSavingGoal);      // POST /api/saving-goals
router.get('/', listSavingGoals);                           // GET /api/saving-goals
router.get('/summary', getSavingsSummary);                  // GET /api/saving-goals/summary
router.get('/upcoming-deadlines', getUpcomingDeadlines);    // GET /api/saving-goals/upcoming-deadlines
router.get('/analytics', getGoalAnalytics);                 // GET /api/saving-goals/analytics
router.get('/:id', showSavingGoal);                        // GET /api/saving-goals/:id
router.put('/:id', validateSavingGoal, updateSavingGoal);  // PUT /api/saving-goals/:id
router.delete('/:id', deleteSavingGoal);                   // DELETE /api/saving-goals/:id

// Routes pour les contributions
router.post('/:id/contributions', addContribution);         // POST /api/saving-goals/:id/contributions
router.get('/:id/contributions', getGoalContributions);     // GET /api/saving-goals/:id/contributions

export default router;