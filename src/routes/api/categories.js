import express from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import {
    validateCategory,
    CategoryCreate,
    CategoryList,
    CategoryShow,
    CategoryUpdate,
    CategoryDelete,
    CategoryStats,
    GetDefaultCategories,
    CreateDefaultCategories
} from '../../controllers/CategoryController.js';

const router = express.Router();

// Appliquer l'authentification à toutes les routes
router.use(requireAuth);

// Routes CRUD des catégories
router.post('/', validateCategory, CategoryCreate);           // POST /api/categories
router.get('/', CategoryList);                               // GET /api/categories
router.get('/stats', CategoryStats);                         // GET /api/categories/stats
router.get('/defaults', GetDefaultCategories);               // GET /api/categories/defaults
router.post('/defaults', CreateDefaultCategories);           // POST /api/categories/defaults
router.get('/:id', CategoryShow);                           // GET /api/categories/:id
router.put('/:id', validateCategory, CategoryUpdate);       // PUT /api/categories/:id
router.delete('/:id', CategoryDelete);                      // DELETE /api/categories/:id

export default router;