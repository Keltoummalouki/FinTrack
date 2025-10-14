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

router.use(requireAuth);

router.post('/', validateSavingGoal, createSavingGoal);     
router.get('/', listSavingGoals);                          
router.get('/summary', getSavingsSummary);                  
router.get('/upcoming-deadlines', getUpcomingDeadlines);    
router.get('/analytics', getGoalAnalytics);                 
router.get('/:id', showSavingGoal);                       
router.put('/:id', validateSavingGoal, updateSavingGoal);  
router.delete('/:id', deleteSavingGoal);                   

router.post('/:id/contributions', addContribution);         
router.get('/:id/contributions', getGoalContributions);     

export default router;