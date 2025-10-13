import { body, validationResult } from 'express-validator';
import Category from '../models/Category.js';
import { Op } from 'sequelize';
import sequelize from '../config/sequelize.js';

/**
* Features:
* - Create new categories
* - View all of a user's categories
* - View a specific category
* - Edit an existing category
* - Delete a category
* 
 * INPUT VALIDATION MIDDLEWARE
 * 
 * Defines validation rules for category creation and updates.
 * These rules ensure data integrity and security before database operations.
 */


export const validateCategory = [
    body('name')
        .notEmpty()
        .withMessage('Category name is required')
        .isLength({ min: 2, max: 100})
        .withMessage('Name must be between 2 and 100 characters')
        .trim()
        .escape(), // XSS protection by escaping HTML entities. `<,>,&,"` ex: <script> → &lt;script&gt;.
    
    body("type")
    .notEmpty()
    .withMessage('Category Type is required')
    .isIn(['income', 'expense'])
    .withMessage("Type must be either income or expense"),

    body('description')
    .optional()
    .isLength({max: 255})
    .withMessage("Description cannot exceed 255 characters")
    .trim()
    .escape(),
]

/**
 * Process flow:
 * 1. Validate input data using express-validator
 * 2. Extract user ID from authenticated session
 * 3. Check for existing category with same name and type
 * 4. Create new category record in database
 * 5. Return success response with created category data
 */

export const CategoryCreate = async (req, res) => {
    try {
        // Check for validation errors from middleware
        const errors = validationResult(req);
        if(!errors.isEmpty()){
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array() // Array of specific validation failures
            });
        }

        // Extract validated data from request body
        const { name, type,description } = req.body;

        const userId = req.user.id;

        const existingCategory = await Category.findOne({
            where: {
                name: name,
                type: type,
                user_id: userId
            }
        });

        if(existingCategory){
            return res.status(409).json({
                success: false,
                message: `A ${type} category with this name already exists`
            });
        }

        // Create new category
        const CategoryData = {
            name: name,
            type: type,
            user_id: userId
        };

        const newCategory = await Category.create(CategoryData);

        // Return success response with created category
        res.status(201).json({
            success: true,
            message: 'Category created successfully',
            data: newCategory.getPublicInfo()
        });
    } catch (error) {
        console.error('Error creating category:', error);

        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });    
    }
};

export const CategoryList = async (req, res) => {
    try {
        // Extract user ID from authenticated session
        const userId = req.user.id;

        // parse query params with default
        const type = req.query.type; // income or expense
        const page = parseInt(req.query.page) || 1; 
        const limit = parseInt(req.query.limit) || 20; // Items
        const offset = (page - 1) * limit; // Calculate skip amount for pagination 

        // Validate type parameter if provided
        if(type && !['income' , 'expense'].includes(type)) {
            return res.status(400).json({
                success: false,
                message: 'Type must be either income or expense'
            });

        }

        //  Condition to getData
        const whereClause = {
            user_id: userId
        };

        if(type) {
            whereClause.type = type;
        }

        const { count, rows: categories } = await Category.findAndCountAll({
            where: whereClause,
            limit: limit, // max records return 
            offset: offset, // Number records to skip
            order: [['name', 'ASC']] // sort alphabet by name
        });

        // pagination(meta.data)
        const totalPages = Math.ceil(count/ limit);
        const hasNextPage = page < totalPages;
        const hasPrevPage = page > 1; // <-- fix: oage -> page

        // Transform categories using model's getPublicInfo method
        const publicCategories = categories.map(category => category.getPublicInfo());

        // return paginated results + metadata
        res.status(200).json({
            success: true,
            data: publicCategories,
            pagination: {
                currentPage: page,
                totalPages: totalPages,
                totalItems: count,
                itemsPerPage: limit,
                hasNextPage: hasNextPage,
                hasPrevPage: hasPrevPage
            }
        });
    } catch (error) {
        console.error('Error fetching categories:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error' // <-- corriger la faute
        });
        
    }
};

export const CategoryShow = async (req, res) => {
    try {
        // Extract and validate category ID from URL parameters
        const categoryId = req.params.id;
        const userId = req.user.id;

        // Validate ID format
        if(!categoryId || isNaN(categoryId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID format'
            });
        }

        // Find category with security check (user ownership)
        const category = await Category.findOne({
            where: {
                id: categoryId,     // Specific category ID
                user_id: userId     // Security: only user's own categories
            }
        });

        // Handle case where category doesn't exist or doesn't belong to user  
        if(!category){
            return res.status(404).json({
                success: false,
                message: 'category not found'
            });
        }

        // Return category data using model's safe public method
        res.status(200).json({
            success: true,
            data: category.getPublicInfo()
        });

    } catch (error) {
        console.error('Error fetching category:' , error);
        res.status(500).json({
            success:false,
            message: 'Internal server error'
        }); 
    }
};


export const CategoryUpdate = async (req , res) => {
    try {
        // validate input data
        const errors = validationResult(req);
        if(!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Invalid Input data',
                errors: errors.array()
            });
        }

        //extract prams + data
        const categoryId = req.params.id;
        const userId = req.user.id;
        const { name, type, description, color, icon } = req.body;

        // category ID format validation
        if(!categoryId || isNaN(categoryId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID format'
            });
        }

        // Find and Verify ownership of category to update 
        const category = await Category.findOne({
            where: {
                id: categoryId,
                user_id: userId
            }
        });

        if(!category){
            return res.status(400).json({
                success: false,
                message: 'Category not found'
            });
        }

        // check name/type conflicts -> name/type is being changed
        if((name && name !== category.name) || (type && type !== category.type)) {
            const conflictingCategory = await Category.findOne({
                where: {
                    name: name || category.name,
                    type: type || category.type,
                    user_id: userId,
                    id: { [Op.ne]: categoryId } // <-- Op fonctionne maintenant
                }
            });

            if(conflictingCategory) {
                return res.status(409).json({
                    success: false,
                    message: 'A category with this name and type already exists'
                });
            }
        }

        // Prepare update data (only include)
        const updateData = {};
        if(name !== undefined ) updateData.name = name; 
        if(type !== undefined ) updateData.type = type; 
        if(description !== undefined ) updateData.description = description; 

        // Perform update using Sequelize instance method
        await category.update(updateData);

        // return updated Data 
        res.status(200).json({
            success: true,
            message: 'Category updated successfully',
            data: category.getPublicInfo()
        });

    } catch (error) {
        console.error('Error updating category' , error);
        res.status(500).json({ success:false, message:'Internal server error' });
    }
}

export const CategoryDelete = async (req, res) => {
    try {
        // Extract and params validation
        const categoryId = req.params.id;
        const userId = req.user.id;

        if(!categoryId || isNaN(categoryId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid category ID format'
            });
        }

        // Find category + verify ownership
        const category = await Category.findOne({
            where: {
                id: categoryId,
                user_id: userId
            }
        });

        if(!category) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }

        //remove from database completely
        await category.destroy();

        // success confirmation 
        res.status(200).json({
            success: true,
            message: 'Category deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting category', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        })        
    }
};

export const CategoryStats = async (req, res) => {
    try {
        const userId = req.user.id;

        const categoryStats = await Category.findAll({
            where: { user_id: userId },
            attributes: [
                'type',
                [sequelize.fn('COUNT', sequelize.col('id')), 'count'] // <-- corriger fn alias
            ],
            group: ['type'],
            raw: true
        });

        const totalCategories = await Category.count({ where: { user_id: userId } });

        const thirtyDaysAgo = new Date();
        thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30); // <-- fix: setData -> setDate

        const recentCategories = await Category.findAll({
            where: {
                user_id: userId,
                created_at: { [Op.gte]: thirtyDaysAgo }
            },
            order: [['created_at', 'DESC']],
            limit: 5
        });

        const publicRecentCategories = recentCategories.map(cat => cat.getPublicInfo());

        const stats = {
            total: totalCategories,
            byType: categoryStats.reduce((acc, stat) => {
                acc[stat.type] = parseInt(stat.count);
                return acc;
            }, {}),
            recent: publicRecentCategories
        };

        res.status(200).json({ success: true, data: stats });
    } catch (error) {
        console.error('Error fetching category statistics:' , error);
        res.status(500).json({ success: false, message: 'Internal server error' });
    }
};


export const GetDefaultCategories = async (req, res) => {
    try {
        // Use the static method from Category model to get default categories
        const defaultCategories = Category.getDefaultCategories();

        res.status(200).json({
            success: true,
            data: defaultCategories
        });

    } catch (error) {
        console.error('Error fetching default categories:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
}

export const CreateDefaultCategories = async (req, res) => {
        try {
        const userId = req.user.id;

        // Check if user already has categories to avoid duplicates
        const existingCount = await Category.count({
            where: { user_id: userId }
        });

        if (existingCount > 0) {
            return res.status(409).json({
                success: false,
                message: 'User already has categories. Cannot create defaults.'
            });
        }

        // Use model's static method to create default categories
        const createdCategories = await Category.createDefaultCategories(userId);

        // Transform to public format for response
        const publicCategories = createdCategories.map(cat => cat.getPublicInfo());

        res.status(201).json({
            success: true,
            message: `Created ${createdCategories.length} default categories`,
            data: publicCategories
        });

    } catch (error) {
        console.error('Error creating default categories:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
}
