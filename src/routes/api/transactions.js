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

// Appliquer l'authentification à toutes les routes
router.use(requireAuth);

// Routes CRUD des transactions
router.post('/', validateTransaction, CategoryCreate);     // POST /api/transactions
router.get('/', listTransactions);                          // GET /api/transactions
router.get('/summary', getSummary);                         // GET /api/transactions/summary
router.get('/expenses-by-category', getExpensesByCategory); // GET /api/transactions/expenses-by-category
router.get('/monthly-trends', getMonthlyTrends);            // GET /api/transactions/monthly-trends
router.get('/:id', showTransaction);                        // GET /api/transactions/:id
router.put('/:id', validateTransaction, updateTransaction); // PUT /api/transactions/:id
router.delete('/:id', deleteTransaction);                   // DELETE /api/transactions/:id

export default router;