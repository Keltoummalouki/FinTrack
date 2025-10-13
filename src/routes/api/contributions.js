import express from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
    validateContribution,
    validateBulkContributions,
    createContribution,
    listContributions,
    showContribution,
    updateContribution,
    deleteContribution,
    createBulkContributions,
    getContributionAnalytics,
    getMonthlyContributionSummary
} from '../../controllers/SavingGoalContributionController.js';

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(requireAuth);

// Routes CRUD des contributions
router.post('/', validateContribution, createContribution);                    // POST /api/contributions
router.post('/bulk', validateBulkContributions, createBulkContributions);     // POST /api/contributions/bulk
router.get('/', listContributions);                                           // GET /api/contributions
router.get('/analytics', getContributionAnalytics);                           // GET /api/contributions/analytics
router.get('/monthly-summary', getMonthlyContributionSummary);                // GET /api/contributions/monthly-summary
router.get('/:id', showContribution);                                         // GET /api/contributions/:id
router.put('/:id', validateContribution, updateContribution);                 // PUT /api/contributions/:id
router.delete('/:id', deleteContribution);                                    // DELETE /api/contributions/:id

export default router;