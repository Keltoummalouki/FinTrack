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

// Protéger toutes les routes API (elles utilisent req.user.id)
router.use(requireAuth);

// Catégories
router.get('/categories', CategoryList);                 // liste paginée
router.get('/categories/:id', CategoryShow);             // détail
router.post('/categories', validateCategory, CategoryCreate);
router.put('/categories/:id', validateCategory, CategoryUpdate);
router.delete('/categories/:id', CategoryDelete);
router.get('/categories/stats', CategoryStats);

// Defaults
router.get('/categories/defaults', GetDefaultCategories);
router.post('/categories/defaults', CreateDefaultCategories);

// Monter toutes les routes API
router.use('/transactions', transactionRoutes);
router.use('/budgets', budgetRoutes);
router.use('/saving-goals', savingGoalRoutes);
router.use('/contributions', contributionRoutes);

// Route de santé pour l'API
router.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'FinTrack API is running',
        timestamp: new Date().toISOString(),
        version: '1.0.0'
    });
});

export default router;