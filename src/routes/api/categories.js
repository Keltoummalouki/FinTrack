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

router.use(requireAuth);

router.post('/', validateCategory, CategoryCreate);          
router.get('/', CategoryList);                               
router.get('/stats', CategoryStats);                         
router.get('/defaults', GetDefaultCategories);              
router.post('/defaults', CreateDefaultCategories);           
router.get('/:id', CategoryShow);                           
router.put('/:id', validateCategory, CategoryUpdate);       
router.delete('/:id', CategoryDelete);                      

export default router;