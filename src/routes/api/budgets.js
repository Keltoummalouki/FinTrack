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
router.post('/', validateBudget, createBudget);              
router.get('/', listBudgets);                               
router.get('/active', getActiveBudgets);                    
router.get('/alerts', getBudgetAlerts);                     
router.get('/monthly-summary', getMonthlySummary);          
router.get('/suggestions', getBudgetSuggestions);           
router.get('/analytics', getBudgetAnalytics);               
router.get('/:id', showBudget);                           
router.put('/:id', validateBudget, updateBudget);          
router.delete('/:id', deleteBudget);                    

export default router;