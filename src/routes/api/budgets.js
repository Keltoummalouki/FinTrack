import express from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
    validateBudget,
    createBudget,
    listBudgets,
    showBudget,
    updateBudget,
    deleteBudget,
    getActiveBudgets,
    getBudgetAlerts,
    getMonthlySummary,
    getBudgetSuggestions,
    getBudgetAnalytics
} from '../../controllers/BudgetController.js';

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(requireAuth);

// Routes CRUD des budgets
router.post('/', validateBudget, createBudget);              // POST /api/budgets
router.get('/', listBudgets);                               // GET /api/budgets
router.get('/active', getActiveBudgets);                    // GET /api/budgets/active
router.get('/alerts', getBudgetAlerts);                     // GET /api/budgets/alerts
router.get('/monthly-summary', getMonthlySummary);          // GET /api/budgets/monthly-summary
router.get('/suggestions', getBudgetSuggestions);           // GET /api/budgets/suggestions
router.get('/analytics', getBudgetAnalytics);               // GET /api/budgets/analytics
router.get('/:id', showBudget);                            // GET /api/budgets/:id
router.put('/:id', validateBudget, updateBudget);          // PUT /api/budgets/:id
router.delete('/:id', deleteBudget);                       // DELETE /api/budgets/:id

export default router;