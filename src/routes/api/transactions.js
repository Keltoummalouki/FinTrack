import express from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
    validateTransaction,
    CategoryCreate,
    listTransactions,
    showTransaction,
    updateTransaction,
    deleteTransaction,
    getSummary,
    getExpensesByCategory,
    getMonthlyTrends
} from '../../controllers/TransactionController.js';

const router = express.Router();

router.use(requireAuth);

router.post('/', validateTransaction, CategoryCreate);     
router.get('/', listTransactions);                          
router.get('/summary', getSummary);                         
router.get('/expenses-by-category', getExpensesByCategory); 
router.get('/monthly-trends', getMonthlyTrends);            
router.get('/:id', showTransaction);                      
router.put('/:id', validateTransaction, updateTransaction); 
router.delete('/:id', deleteTransaction);                   

export default router;