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

router.use(requireAuth);

router.post('/', validateContribution, createContribution);                    
router.post('/bulk', validateBulkContributions, createBulkContributions);     
router.get('/', listContributions);                                           
router.get('/analytics', getContributionAnalytics);                           
router.get('/monthly-summary', getMonthlyContributionSummary);                
router.get('/:id', showContribution);                                         
router.put('/:id', validateContribution, updateContribution);                 
router.delete('/:id', deleteContribution);                                    
export default router;