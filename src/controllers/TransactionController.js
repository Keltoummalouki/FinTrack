import { body, validationResult } from 'express-validator';
import Category from '../models/Category.js';
import { where } from 'sequelize';
import sequelize from '../config/sequelize.js';

/**
* Features:
* - Create new transactions
* - View all of a user's transactions
* - View a specific transaction
* - Edit an existing transaction
* - Delete a transaction
* 
 * INPUT VALIDATION MIDDLEWARE
 * 
 * Defines validation rules for category creation and updates.
 * These rules ensure data integrity and security before database operations.
 */


export const validateTransaction = [
    body('type')
        .notEmpty().withMessage('Transaction type is required')
        .isIn(['income', 'expense']).withMessage('Type must be income or expense'),
    body('amount')
        .notEmpty().withMessage('Amount is required')
        .isDecimal({ decimal_digits: '0,2' }).withMessage('Amount must be a valid decimal')
        .custom(value => parseFloat(value) > 0).withMessage('Amount must be greater than 0'),
    body('txn_date')
        .notEmpty().withMessage('Transaction date is required')
        .isDate().withMessage('Transaction date must be valid')
        .custom(value => new Date(value) <= new Date()).withMessage('Transaction date cannot be in the future'),
    body('category_id')
        .optional()
        .isInt({ min: 1 }).withMessage('Category ID must be a positive integer'),
    body('description')
        .optional()
        .isLength({ max: 255 }).withMessage('Description max length is 255')
        .trim().escape()
];

/**
 * Create a new transaction
 * Validates input, checks category ownership, and inserts into DB.
 */

export const CategoryCreate = async (req, res) => {
    try {
        // Check for validation errors from middleware
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array()
            });
        }

        // Extract validated data from request body
        const userId = req.user.id;
        const { type, amount, description, txn_date, category_id } = req.body;

        // Validate category if provided
        if (category_id) {
            const category = await Category.findOne({
                where: { id: category_id, user_id: userId }
            });
            if (!category) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid category for this user'
                });
            }
            if (category.type !== type) {
                return res.status(400).json({
                    success: false,
                    message: 'Transaction type must match category type'
                });
            }
        }

        // Create new category
        const transaction = await Transaction.create({
            user_id: userId,
            category_id: category_id || null,
            type,
            amount: parseFloat(amount),
            description: description?.trim() || null,
            txn_date: txn_date || new Date().toISOString().split('T')[0]
        });

        const newCategory = await Category.create(CategoryData);

        // Return success response with created transaction
        res.status(201).json({
            success: true,
            message: 'Transaction created successfully',
            data: transaction.getPublicInfo()
        });
    } catch (error) {
        console.error('Error creating transaction:', error);

        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });    
    }
};

export const listTransactions = async (req, res) => {
    try {
        // Extract user ID from authenticated session
        const userId = req.user.id;

        // parse query params with default
        const {
            type,
            category_id,
            start_date,
            end_date,
            page = 1,
            limit = 20
        } = req.query;

        const offset = (parseInt(page) - 1) * parseInt(limit);

        // Build filter options
        const options = {
            type: type || null,
            categoryId: category_id || null,
            startDate: start_date || null,
            endDate: end_date || null,
            limit: parseInt(limit),
            offset: offset
        };

        const { count, rows } = await Transaction.getUserTransactions(userId, options);

        const transactions = rows.map(txn => txn.getPublicInfo());

        // return paginated results + metadata
        res.status(200).json({
            success: true,
            data: transactions,
            pagination: {
                currentPage: parseInt(page),
                totalPages: Math.ceil(count / limit),
                totalItems: count,
                itemsPerPage: parseInt(limit)
            }
        });
    } catch (error) {
        console.error('Error fetching transactions:', error);
        res.status(500).json({
            success: false,
            message: 'Internal sever error'
        });
        
    }
};

export const showTransaction = async (req, res) => {
    try {
        // Extract and validate category ID from URL parameters
        const userId = req.user.id;
        const txnId = req.params.id;

        // Validate ID format
        if (!txnId || isNaN(txnId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid transaction ID'
            });
        }

        // Find Transaction with security check (user ownership)
        const transaction = await Transaction.findOne({
            where: { id: txnId, user_id: userId },
            include: [{
                model: Category,
                as: 'category',
                attributes: ['id', 'name', 'icon', 'color']
            }]
        });

        // Handle case where Transition doesn't exist or doesn't belong to user  
        if (!transaction) {
            return res.status(404).json({
                success: false,
                message: 'Transaction not found'
            });
        }

        // Return category data using model's safe public method
        res.status(200).json({
            success: true,
            data: transaction.getPublicInfo()
        });

    } catch (error) {
        console.error('Error fetching transaction:' , error);
        res.status(500).json({
            success:false,
            message: 'Internal server error'
        }); 
    }
};


export const updateTransaction = async (req , res) => {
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
        const userId = req.user.id;
        const txnId = req.params.id;
        const updateData = req.body;

        // Validate category if provided
        if (updateData.category_id) {
            const category = await Category.findOne({
                where: { id: updateData.category_id, user_id: userId }
            });
            if (!category) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid category'
                });
            }
            if (updateData.type && category.type !== updateData.type) {
                return res.status(400).json({
                    success: false,
                    message: 'Transaction type must match category type'
                });
            }
        }

        // Find and Verify ownership of Transition to update 
        const transaction = await Transaction.findOne({
            where: { id: txnId, user_id: userId }
        });


        if (!transaction) {
            return res.status(404).json({
                success: false,
                message: 'Transaction not found'
            });
        }

        // Perform update using Sequelize instance method
       await transaction.update(updateData);

        // return updated Data 
        res.status(200).json({
            success: true,
            message: 'Transaction updated successfully',
            data: transaction.getPublicInfo()
        });
    } catch (error) {
        console.error('Error updating transaction' , error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
}

export const deleteTransaction = async (req, res) => {
    try {
        // Extract and params validation
        const userId = req.user.id;
        const txnId = req.params.id;

        // Find transaction + verify ownership
        const result = await Transaction.destroy({
            where: { id: txnId, user_id: userId }
        });

        if (result === 0) {
            return res.status(404).json({
                success: false,
                message: 'Transaction not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Transaction deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting transaction', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        })        
    }
};

export const getSummary = async (req, res) => {
    try {
        const userId = req.user.id;
        const period = req.query.period || 'month';

        const summary = await Transaction.getUserSummary(userId, period);

        res.status(200).json({
            success: true,
            data: summary
        });
    } catch (error) {
        console.error('Error fetching summary:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getExpensesByCategory = async (req, res) => {
    try {
        const userId = req.user.id;
        const period = req.query.period || 'month';

        const data = await Transaction.getExpensesByCategory(userId, period);

        res.status(200).json({
            success: true,
            data
        });
    } catch (error) {
        console.error('Error fetching expenses by category:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getMonthlyTrends = async (req, res) => {
    try {
        const userId = req.user.id;
        const months = parseInt(req.query.months) || 6;

        const data = await Transaction.getMonthlyTrends(userId, months);

        res.status(200).json({
            success: true,
            data
        });
    } catch (error) {
        console.error('Error fetching monthly trends:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};