import { body, validationResult } from 'express-validator';
import { Op } from 'sequelize';
import Budget from '../models/Budget.js';
import Category from '../models/Category.js';
import Transaction from '../models/Transaction.js';

export const validateBudget = [
    // Category validation: must be a valid expense category owned by user
    body('category_id')
        .notEmpty()
        .withMessage('Category ID is required')
        .isInt({ min: 1 })
        .withMessage('Category ID must be a positive integer'),

    // Amount validation: must be positive decimal with max 2 decimal places
    body('amount_limit')
        .notEmpty()
        .withMessage('Budget amount is required')
        .isDecimal({ decimal_digits: '0,2' })
        .withMessage('Amount must be a valid decimal with max 2 decimal places')
        .custom(value => parseFloat(value) > 0)
        .withMessage('Budget amount must be greater than 0'),

    // Period start validation: must be valid date, not in the past
    body('period_start')
        .notEmpty()
        .withMessage('Budget start date is required')
        .isDate()
        .withMessage('Start date must be valid')
        .custom(value => {
            const today = new Date().toISOString().split('T')[0];
            return new Date(value) >= new Date(today);
        })
        .withMessage('Start date cannot be in the past'),

    // Period end validation: must be valid date, after start date
    body('period_end')
        .notEmpty()
        .withMessage('Budget end date is required')
        .isDate()
        .withMessage('End date must be valid')
        .custom((value, { req }) => {
            if (req.body.period_start) {
                return new Date(value) > new Date(req.body.period_start);
            }
            return true;
        })
        .withMessage('End date must be after start date')
];

export const createBudget = async (req, res) => {
    try {
        // Step 1: Check for validation errors from middleware
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array()
            });
        }

        // Step 2: Extract validated data from request
        const userId = req.user.id;
        const { category_id, amount_limit, period_start, period_end } = req.body;

        // Step 3: Verify category ownership and type
        const category = await Category.findOne({
            where: {
                id: category_id,
                user_id: userId,
                type: 'expense' // Only expense categories can have budgets
            }
        });

        if (!category) {
            return res.status(400).json({
                success: false,
                message: 'Invalid expense category for this user'
            });
        }

        // Step 4: Check for overlapping budget periods using model method
        try {
            const newBudget = await Budget.createBudget({
                user_id: userId,
                category_id: category_id,
                period_start: period_start,
                period_end: period_end,
                amount_limit: parseFloat(amount_limit)
            });

            // Step 5: Get initial progress data for the new budget
            const progress = await newBudget.getProgress();

            // Return success response with created budget and progress
            res.status(201).json({
                success: true,
                message: 'Budget created successfully',
                data: {
                    ...newBudget.getPublicInfo(),
                    progress: progress
                }
            });

        } catch (modelError) {
            // Handle specific model validation errors (overlapping periods, etc.)
            return res.status(409).json({
                success: false,
                message: modelError.message
            });
        }

    } catch (error) {
        console.error('Error creating budget:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const listBudgets = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Parse query parameters with defaults
        const {
            active,
            category_id,
            start_date,
            end_date,
            include_progress = 'true'
        } = req.query;

        // Build filter options object for model method
        const options = {
            active: active === 'true',
            categoryId: category_id ? parseInt(category_id) : null,
            startDate: start_date || null,
            endDate: end_date || null,
            includeProgress: include_progress === 'true'
        };

        // Use model method to get filtered budgets with progress
        const budgets = await Budget.getUserBudgets(userId, options);

        res.status(200).json({
            success: true,
            data: budgets,
            meta: {
                total_budgets: budgets.length,
                filters_applied: {
                    active: active === 'true',
                    category_id: category_id || null,
                    date_range: start_date && end_date ? { start_date, end_date } : null
                }
            }
        });

    } catch (error) {
        console.error('Error fetching budgets:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const showBudget = async (req, res) => {
    try {
        const budgetId = req.params.id;
        const userId = req.user.id;

        // Validate budget ID format
        if (!budgetId || isNaN(budgetId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid budget ID format'
            });
        }

        // Find budget with category information and ownership check
        const budget = await Budget.findOne({
            where: {
                id: budgetId,
                user_id: userId
            },
            include: [{
                model: Category,
                as: 'category',
                attributes: ['id', 'name', 'icon', 'color']
            }]
        });

        if (!budget) {
            return res.status(404).json({
                success: false,
                message: 'Budget not found'
            });
        }

        // Get detailed progress information using model method
        const progress = await budget.getProgress();

        // Return budget with comprehensive progress data
        res.status(200).json({
            success: true,
            data: {
                ...budget.getPublicInfo(),
                progress: progress
            }
        });

    } catch (error) {
        console.error('Error fetching budget:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const updateBudget = async (req, res) => {
    try {
        // Step 1: Validate input data
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array()
            });
        }

        // Step 2: Extract parameters and data
        const budgetId = req.params.id;
        const userId = req.user.id;
        const updateData = req.body;

        // Validate budget ID format
        if (!budgetId || isNaN(budgetId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid budget ID format'
            });
        }

        // Step 3: Find and verify budget ownership
        const budget = await Budget.findOne({
            where: {
                id: budgetId,
                user_id: userId
            }
        });

        if (!budget) {
            return res.status(404).json({
                success: false,
                message: 'Budget not found'
            });
        }

        // Step 4: Validate category if being changed
        if (updateData.category_id && updateData.category_id !== budget.category_id) {
            const category = await Category.findOne({
                where: {
                    id: updateData.category_id,
                    user_id: userId,
                    type: 'expense'
                }
            });

            if (!category) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid expense category'
                });
            }
        }

        // Step 5: Check for period overlaps if dates are being changed
        if (updateData.period_start || updateData.period_end) {
            const newStartDate = updateData.period_start || budget.period_start;
            const newEndDate = updateData.period_end || budget.period_end;
            const categoryId = updateData.category_id || budget.category_id;

            const overlappingBudget = await Budget.findOne({
                where: {
                    user_id: userId,
                    category_id: categoryId,
                    id: { [Op.ne]: budgetId }, // Exclude current budget
                    [Op.or]: [
                        {
                            period_start: { [Op.lte]: newStartDate },
                            period_end: { [Op.gte]: newStartDate }
                        },
                        {
                            period_start: { [Op.lte]: newEndDate },
                            period_end: { [Op.gte]: newEndDate }
                        },
                        {
                            period_start: { [Op.gte]: newStartDate },
                            period_end: { [Op.lte]: newEndDate }
                        }
                    ]
                }
            });

            if (overlappingBudget) {
                return res.status(409).json({
                    success: false,
                    message: 'Budget period overlaps with existing budget'
                });
            }
        }

        // Step 6: Prepare update data with proper formatting
        const formattedUpdateData = {};
        if (updateData.category_id !== undefined) formattedUpdateData.category_id = updateData.category_id;
        if (updateData.amount_limit !== undefined) formattedUpdateData.amount_limit = parseFloat(updateData.amount_limit);
        if (updateData.period_start !== undefined) formattedUpdateData.period_start = updateData.period_start;
        if (updateData.period_end !== undefined) formattedUpdateData.period_end = updateData.period_end;

        // Step 7: Perform update using Sequelize instance method
        await budget.update(formattedUpdateData);

        // Step 8: Get updated progress information
        const updatedBudget = await Budget.findOne({
            where: { id: budgetId },
            include: [{
                model: Category,
                as: 'category',
                attributes: ['id', 'name', 'icon', 'color']
            }]
        });

        const progress = await updatedBudget.getProgress();

        // Return updated budget with progress
        res.status(200).json({
            success: true,
            message: 'Budget updated successfully',
            data: {
                ...updatedBudget.getPublicInfo(),
                progress: progress
            }
        });

    } catch (error) {
        console.error('Error updating budget:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const deleteBudget = async (req, res) => {
    try {
        const budgetId = req.params.id;
        const userId = req.user.id;

        // Validate budget ID format
        if (!budgetId || isNaN(budgetId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid budget ID format'
            });
        }

        // Find and delete budget with ownership check
        const result = await Budget.destroy({
            where: {
                id: budgetId,
                user_id: userId
            }
        });

        // Check if budget was found and deleted
        if (result === 0) {
            return res.status(404).json({
                success: false,
                message: 'Budget not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Budget deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting budget:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getActiveBudgets = async (req, res) => {
    try {
        const userId = req.user.id;

        // Use model method to get active budgets with progress
        const activeBudgets = await Budget.getActiveBudgets(userId);

        // Calculate summary statistics
        const summary = {
            total_budgets: activeBudgets.length,
            total_budgeted: activeBudgets.reduce((sum, budget) => sum + budget.amount_limit, 0),
            total_spent: activeBudgets.reduce((sum, budget) => sum + budget.progress.spent, 0),
            budgets_over_limit: activeBudgets.filter(budget => budget.progress.percentage > 100).length,
            budgets_at_warning: activeBudgets.filter(budget => budget.progress.percentage > 80 && budget.progress.percentage <= 100).length
        };

        res.status(200).json({
            success: true,
            data: activeBudgets,
            summary: summary
        });

    } catch (error) {
        console.error('Error fetching active budgets:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getBudgetAlerts = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Parse threshold parameters with defaults
        const warningThreshold = parseInt(req.query.warning) || 80;
        const dangerThreshold = parseInt(req.query.danger) || 100;

        // Use model method to get budget alerts
        const alerts = await Budget.getBudgetAlerts(userId, {
            warning: warningThreshold,
            danger: dangerThreshold
        });

        // Categorize alerts by severity
        const categorizedAlerts = {
            danger: alerts.filter(alert => alert.alert_level === 'danger'),
            warning: alerts.filter(alert => alert.alert_level === 'warning'),
            total_count: alerts.length
        };

        res.status(200).json({
            success: true,
            data: categorizedAlerts,
            thresholds: {
                warning: warningThreshold,
                danger: dangerThreshold
            }
        });

    } catch (error) {
        console.error('Error fetching budget alerts:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getMonthlySummary = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Parse date parameters with defaults to current month
        const currentDate = new Date();
        const year = parseInt(req.query.year) || currentDate.getFullYear();
        const month = parseInt(req.query.month) || currentDate.getMonth() + 1;

        // Validate month parameter
        if (month < 1 || month > 12) {
            return res.status(400).json({
                success: false,
                message: 'Month must be between 1 and 12'
            });
        }

        // Use model method to get monthly summary
        const summary = await Budget.getMonthlySummary(userId, year, month);

        // Add additional metadata
        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                           'July', 'August', 'September', 'October', 'November', 'December'];

        res.status(200).json({
            success: true,
            data: summary,
            period: {
                year: year,
                month: month,
                month_name: monthNames[month - 1],
                is_current_month: year === currentDate.getFullYear() && month === currentDate.getMonth() + 1
            }
        });

    } catch (error) {
        console.error('Error fetching monthly summary:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getBudgetSuggestions = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Parse analysis parameters
        const months = parseInt(req.query.months) || 3;
        const confidenceFilter = req.query.confidence || null;

        // Validate months parameter
        if (months < 1 || months > 12) {
            return res.status(400).json({
                success: false,
                message: 'Analysis period must be between 1 and 12 months'
            });
        }

        // Use model method to get budget suggestions
        let suggestions = await Budget.suggestBudgets(userId, months);

        // Filter by confidence level if requested
        if (confidenceFilter && ['high', 'medium'].includes(confidenceFilter)) {
            suggestions = suggestions.filter(suggestion => suggestion.confidence === confidenceFilter);
        }

        res.status(200).json({
            success: true,
            data: suggestions,
            analysis_period: {
                months: months,
                confidence_filter: confidenceFilter,
                suggestions_count: suggestions.length
            }
        });

    } catch (error) {
        console.error('Error generating budget suggestions:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

export const getBudgetAnalytics = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Get last 6 months of budget data for trend analysis
        const endDate = new Date();
        const startDate = new Date();
        startDate.setMonth(startDate.getMonth() - 6);

        const budgets = await Budget.findAll({
            where: {
                user_id: userId,
                period_start: {
                    [Op.gte]: startDate.toISOString().split('T')[0]
                }
            },
            include: [{
                model: Category,
                as: 'category',
                attributes: ['id', 'name', 'icon', 'color']
            }],
            order: [['period_start', 'ASC']]
        });

        // Calculate analytics
        const analytics = {
            budget_success_rate: 0,
            average_utilization: 0,
            most_successful_category: null,
            most_challenging_category: null,
            monthly_trends: [],
            category_performance: []
        };

        if (budgets.length > 0) {
            // Calculate progress for all budgets
            const budgetProgress = await Promise.all(
                budgets.map(async budget => ({
                    ...budget.getPublicInfo(),
                    progress: await budget.getProgress()
                }))
            );

            // Calculate success rate (budgets staying within limit)
            const successfulBudgets = budgetProgress.filter(b => b.progress.percentage <= 100);
            analytics.budget_success_rate = ((successfulBudgets.length / budgetProgress.length) * 100).toFixed(2);

            // Calculate average utilization
            const totalUtilization = budgetProgress.reduce((sum, b) => sum + b.progress.percentage, 0);
            analytics.average_utilization = (totalUtilization / budgetProgress.length).toFixed(2);

            // Group by category for performance analysis
            const categoryGroups = budgetProgress.reduce((groups, budget) => {
                const categoryId = budget.category_id;
                if (!groups[categoryId]) {
                    groups[categoryId] = {
                        category: budget.category,
                        budgets: [],
                        average_utilization: 0,
                        success_rate: 0
                    };
                }
                groups[categoryId].budgets.push(budget);
                return groups;
            }, {});

            // Calculate category performance metrics
            analytics.category_performance = Object.values(categoryGroups).map(group => {
                const avgUtilization = group.budgets.reduce((sum, b) => sum + b.progress.percentage, 0) / group.budgets.length;
                const successfulCount = group.budgets.filter(b => b.progress.percentage <= 100).length;
                const successRate = (successfulCount / group.budgets.length) * 100;

                return {
                    category: group.category,
                    budget_count: group.budgets.length,
                    average_utilization: avgUtilization.toFixed(2),
                    success_rate: successRate.toFixed(2),
                    total_budgeted: group.budgets.reduce((sum, b) => sum + b.amount_limit, 0),
                    total_spent: group.budgets.reduce((sum, b) => sum + b.progress.spent, 0)
                };
            });

            // Find best and worst performing categories
            if (analytics.category_performance.length > 0) {
                analytics.most_successful_category = analytics.category_performance.reduce((best, current) => 
                    parseFloat(current.success_rate) > parseFloat(best.success_rate) ? current : best
                );

                analytics.most_challenging_category = analytics.category_performance.reduce((worst, current) => 
                    parseFloat(current.success_rate) < parseFloat(worst.success_rate) ? current : worst
                );
            }
        }

        res.status(200).json({
            success: true,
            data: analytics,
            analysis_period: {
                start_date: startDate.toISOString().split('T')[0],
                end_date: endDate.toISOString().split('T')[0],
                total_budgets_analyzed: budgets.length
            }
        });

    } catch (error) {
        console.error('Error fetching budget analytics:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};