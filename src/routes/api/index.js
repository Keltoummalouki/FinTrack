import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
  validateCategory,
  CategoryList,
  CategoryShow,
  CategoryCreate,
  CategoryUpdate,
  CategoryDelete,
  CategoryStats,
  GetDefaultCategories,
  CreateDefaultCategories
} from '../../controllers/CategoryController.js';

const router = Router();

router.use(requireAuth);

router.get('/categories', CategoryList);                 // liste paginée
router.get('/categories/:id', CategoryShow);             // détail
router.post('/categories', validateCategory, CategoryCreate);
router.put('/categories/:id', validateCategory, CategoryUpdate);
router.delete('/categories/:id', CategoryDelete);
router.get('/categories/stats', CategoryStats);

router.get('/categories/defaults', GetDefaultCategories);
router.post('/categories/defaults', CreateDefaultCategories);

router.use('/transactions', transactionRoutes);
router.use('/budgets', budgetRoutes);
router.use('/saving-goals', savingGoalRoutes);
router.use('/contributions', contributionRoutes);


export default router;