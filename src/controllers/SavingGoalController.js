import { body, validationResult } from 'express-validator';
import { Op } from 'sequelize';
import SavingGoal from '../models/SavingGoal.js';
import SavingGoalContribution from '../models/SavingGoalContribution.js';
import Transaction from '../models/Transaction.js';

/**
 * SAVING GOAL CONTROLLER
 * 
 * Manages savings goal creation, tracking, and progress monitoring.
 * Provides comprehensive savings management with contribution tracking,
 * progress analysis, and goal achievement monitoring.
 * 
 * Features:
 * - Create and manage savings goals with target amounts and deadlines
 * - Track contributions and automatic progress updates
 * - Monitor goal completion status and deadlines
 * - Provide analytics and projections for goal achievement
 * - Generate savings reports and summaries
 */

/**
 * INPUT VALIDATION MIDDLEWARE
 * 
 * Defines validation rules for savings goal creation and updates.
 * Ensures data integrity and prevents invalid goal configurations.
 */
export const validateSavingGoal = [
    // Title validation: required, meaningful length
    body('title')
        .notEmpty()
        .withMessage('Goal title is required')
        .isLength({ min: 2, max: 150 })
        .withMessage('Title must be between 2 and 150 characters')
        .trim()
        .escape(),

    // Target amount validation: must be positive decimal
    body('target_amount')
        .notEmpty()
        .withMessage('Target amount is required')
        .isDecimal({ decimal_digits: '0,2' })
        .withMessage('Target amount must be a valid decimal with max 2 decimal places')
        .custom(value => parseFloat(value) > 0)
        .withMessage('Target amount must be greater than 0'),

    // Due date validation: optional, must be future date if provided
    body('due_date')
        .optional()
        .isDate()
        .withMessage('Due date must be a valid date')
        .custom(value => {
            if (value) {
                const today = new Date().toISOString().split('T')[0];
                return new Date(value) > new Date(today);
            }
            return true;
        })
        .withMessage('Due date must be in the future'),

    // Description validation: optional field for additional details
    body('description')
        .optional()
        .isLength({ max: 500 })
        .withMessage('Description cannot exceed 500 characters')
        .trim()
        .escape()
];

/**
 * CONTRIBUTION VALIDATION MIDDLEWARE
 * 
 * Validates contribution amounts for adding money to savings goals.
 */
export const validateContribution = [
    // Amount validation: must be positive
    body('amount')
        .notEmpty()
        .withMessage('Contribution amount is required')
        .isDecimal({ decimal_digits: '0,2' })
        .withMessage('Amount must be a valid decimal')
        .custom(value => parseFloat(value) > 0)
        .withMessage('Contribution amount must be greater than 0'),

    // Transaction ID validation: optional link to transaction
    body('transaction_id')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Transaction ID must be a positive integer'),

    // Note validation: optional contribution note
    body('note')
        .optional()
        .isLength({ max: 255 })
        .withMessage('Note cannot exceed 255 characters')
        .trim()
        .escape()
];

/**
 * CREATE NEW SAVING GOAL
 * 
 * Creates a new savings goal for the authenticated user with specified target
 * amount and optional deadline. Validates input data and ensures realistic
 * goal parameters.
 * 
 * @param {Object} req - Express request object containing goal data
 * @param {Object} res - Express response object
 * 
 * Process flow:
 * 1. Validate input data using express-validator
 * 2. Extract user ID from authenticated session
 * 3. Create new savings goal with initial progress tracking
 * 4. Return created goal with progress information
 */
export const createSavingGoal = async (req, res) => {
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
        const { title, target_amount, due_date, description } = req.body;

        // Step 3: Create new savings goal using model method
        const newGoal = await SavingGoal.createGoal({
            user_id: userId,
            title: title,
            target_amount: parseFloat(target_amount),
            due_date: due_date || null,
            description: description || null
        });

        // Step 4: Get initial progress information
        const progress = newGoal.getProgress();
        const projection = newGoal.calculateProjection();

        // Return success response with created goal and progress
        res.status(201).json({
            success: true,
            message: 'Savings goal created successfully',
            data: {
                ...newGoal.getPublicInfo(),
                progress: progress,
                projection: projection
            }
        });

    } catch (error) {
        console.error('Error creating savings goal:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * LIST USER SAVINGS GOALS
 * 
 * Retrieves all savings goals for the authenticated user with optional filtering.
 * Supports filtering by status, sorting options, and includes real-time progress
 * calculations for each goal.
 * 
 * @param {Object} req - Express request object with optional query parameters
 * @param {Object} res - Express response object
 * 
 * Query parameters:
 * - status: 'all', 'active', 'completed', 'overdue' (default: 'all')
 * - sort_by: field to sort by (default: 'created_at')
 * - sort_order: 'ASC' or 'DESC' (default: 'DESC')
 * - include_progress: true/false to include progress data (default: true)
 */
export const listSavingGoals = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Parse query parameters with defaults
        const {
            status = 'all',
            sort_by = 'created_at',
            sort_order = 'DESC',
            include_progress = 'true'
        } = req.query;

        // Validate status parameter
        const validStatuses = ['all', 'active', 'completed', 'overdue'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid status. Must be: all, active, completed, or overdue'
            });
        }

        // Build options object for model method
        const options = {
            status: status,
            sortBy: sort_by,
            sortOrder: sort_order.toUpperCase(),
            includeProgress: include_progress === 'true'
        };

        // Use model method to get filtered goals with progress
        const goals = await SavingGoal.getUserGoals(userId, options);

        // Add projections for goals with due dates
        const goalsWithProjections = goals.map(goal => {
            const goalData = goal.progress ? goal : { ...goal, progress: goal.getProgress() };
            if (goal.due_date) {
                goalData.projection = goal.calculateProjection();
            }
            return goalData;
        });

        res.status(200).json({
            success: true,
            data: goalsWithProjections,
            meta: {
                total_goals: goals.length,
                filters_applied: {
                    status: status,
                    sort_by: sort_by,
                    sort_order: sort_order
                }
            }
        });

    } catch (error) {
        console.error('Error fetching savings goals:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET SINGLE SAVING GOAL
 * 
 * Retrieves a specific savings goal by ID with detailed progress information,
 * contribution history, and achievement projections.
 * 
 * @param {Object} req - Express request object with goal ID in params
 * @param {Object} res - Express response object
 */
export const showSavingGoal = async (req, res) => {
    try {
        const goalId = req.params.id;
        const userId = req.user.id;

        // Validate goal ID format
        if (!goalId || isNaN(goalId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid goal ID format'
            });
        }

        // Find goal with ownership check
        const goal = await SavingGoal.findOne({
            where: {
                id: goalId,
                user_id: userId
            }
        });

        if (!goal) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        // Get comprehensive goal information
        const progress = goal.getProgress();
        const projection = goal.calculateProjection();
        const contributions = await goal.getContributions({ limit: 10 });

        // Calculate contribution statistics
        const contributionStats = {
            total_contributions: contributions.length,
            latest_contribution: contributions[0] || null,
            average_contribution: contributions.length > 0 
                ? contributions.reduce((sum, c) => sum + parseFloat(c.amount), 0) / contributions.length 
                : 0
        };

        res.status(200).json({
            success: true,
            data: {
                ...goal.getPublicInfo(),
                progress: progress,
                projection: projection,
                recent_contributions: contributions.map(c => ({
                    id: c.id,
                    amount: parseFloat(c.amount),
                    contributed_at: c.contributed_at,
                    note: c.note,
                    transaction: c.transaction
                })),
                contribution_stats: contributionStats
            }
        });

    } catch (error) {
        console.error('Error fetching savings goal:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * UPDATE SAVING GOAL
 * 
 * Modifies an existing savings goal while maintaining data integrity.
 * Validates ownership, ensures realistic targets, and updates progress tracking.
 * 
 * @param {Object} req - Express request object with goal ID and update data
 * @param {Object} res - Express response object
 */
export const updateSavingGoal = async (req, res) => {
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
        const goalId = req.params.id;
        const userId = req.user.id;
        const updateData = req.body;

        // Validate goal ID format
        if (!goalId || isNaN(goalId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid goal ID format'
            });
        }

        // Step 3: Find and verify goal ownership
        const goal = await SavingGoal.findOne({
            where: {
                id: goalId,
                user_id: userId
            }
        });

        if (!goal) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        // Step 4: Prepare update data with proper formatting
        const formattedUpdateData = {};
        if (updateData.title !== undefined) formattedUpdateData.title = updateData.title.trim();
        if (updateData.target_amount !== undefined) formattedUpdateData.target_amount = parseFloat(updateData.target_amount);
        if (updateData.due_date !== undefined) formattedUpdateData.due_date = updateData.due_date;
        if (updateData.description !== undefined) formattedUpdateData.description = updateData.description?.trim() || null;

        // Step 5: Validate target amount vs current amount
        if (formattedUpdateData.target_amount && formattedUpdateData.target_amount < goal.current_amount) {
            return res.status(400).json({
                success: false,
                message: 'Target amount cannot be less than current saved amount'
            });
        }

        // Step 6: Perform update using Sequelize instance method
        await goal.update(formattedUpdateData);

        // Step 7: Get updated progress and projection information
        const updatedGoal = await SavingGoal.findByPk(goalId);
        const progress = updatedGoal.getProgress();
        const projection = updatedGoal.calculateProjection();

        // Return updated goal with progress
        res.status(200).json({
            success: true,
            message: 'Savings goal updated successfully',
            data: {
                ...updatedGoal.getPublicInfo(),
                progress: progress,
                projection: projection
            }
        });

    } catch (error) {
        console.error('Error updating savings goal:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * DELETE SAVING GOAL
 * 
 * Removes a savings goal from the system with ownership verification.
 * Note: This will also cascade delete all associated contributions.
 * 
 * @param {Object} req - Express request object with goal ID
 * @param {Object} res - Express response object
 */
export const deleteSavingGoal = async (req, res) => {
    try {
        const goalId = req.params.id;
        const userId = req.user.id;

        // Validate goal ID format
        if (!goalId || isNaN(goalId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid goal ID format'
            });
        }

        // Find and delete goal with ownership check
        const result = await SavingGoal.destroy({
            where: {
                id: goalId,
                user_id: userId
            }
        });

        // Check if goal was found and deleted
        if (result === 0) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        res.status(200).json({
            success: true,
            message: 'Savings goal deleted successfully'
        });

    } catch (error) {
        console.error('Error deleting savings goal:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * ADD CONTRIBUTION TO GOAL
 * 
 * Adds a monetary contribution to a specific savings goal and updates
 * the goal's current amount. Can optionally link to a transaction record.
 * 
 * @param {Object} req - Express request object with goal ID and contribution data
 * @param {Object} res - Express response object
 */
export const addContribution = async (req, res) => {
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
        const goalId = req.params.id;
        const userId = req.user.id;
        const { amount, transaction_id, note } = req.body;

        // Validate goal ID format
        if (!goalId || isNaN(goalId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid goal ID format'
            });
        }

        // Step 3: Find and verify goal ownership
        const goal = await SavingGoal.findOne({
            where: {
                id: goalId,
                user_id: userId
            }
        });

        if (!goal) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        // Step 4: Validate transaction if provided
        if (transaction_id) {
            const transaction = await Transaction.findOne({
                where: {
                    id: transaction_id,
                    user_id: userId,
                    type: 'income' // Only income transactions can contribute to savings
                }
            });

            if (!transaction) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid income transaction for contribution'
                });
            }
        }

        // Step 5: Add contribution using model method
        const contribution = await goal.addContribution(parseFloat(amount), transaction_id);

        // Add note if provided
        if (note) {
            await contribution.update({ note: note.trim() });
        }

        // Step 6: Get updated goal progress
        await goal.reload(); // Refresh goal data after contribution
        const progress = goal.getProgress();
        const projection = goal.calculateProjection();

        // Return success response with updated goal data
        res.status(201).json({
            success: true,
            message: 'Contribution added successfully',
            data: {
                contribution: {
                    id: contribution.id,
                    amount: parseFloat(contribution.amount),
                    contributed_at: contribution.contributed_at,
                    note: contribution.note
                },
                goal: {
                    ...goal.getPublicInfo(),
                    progress: progress,
                    projection: projection
                }
            }
        });

    } catch (error) {
        console.error('Error adding contribution:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET GOAL CONTRIBUTIONS
 * 
 * Retrieves the contribution history for a specific savings goal with
 * pagination support and optional filtering.
 * 
 * @param {Object} req - Express request object with goal ID and query params
 * @param {Object} res - Express response object
 */
export const getGoalContributions = async (req, res) => {
    try {
        const goalId = req.params.id;
        const userId = req.user.id;

        // Parse pagination parameters
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        // Validate goal ID format
        if (!goalId || isNaN(goalId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid goal ID format'
            });
        }

        // Verify goal ownership
        const goal = await SavingGoal.findOne({
            where: {
                id: goalId,
                user_id: userId
            }
        });

        if (!goal) {
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found'
            });
        }

        // Get contributions with pagination
        const { count, rows: contributions } = await SavingGoalContribution.findAndCountAll({
            where: { goal_id: goalId },
            include: [{
                model: Transaction,
                as: 'transaction',
                attributes: ['id', 'description', 'txn_date'],
                required: false
            }],
            order: [['contributed_at', 'DESC']],
            limit: limit,
            offset: offset
        });

        // Format contributions for response
        const formattedContributions = contributions.map(contribution => ({
            id: contribution.id,
            amount: parseFloat(contribution.amount),
            contributed_at: contribution.contributed_at,
            note: contribution.note,
            transaction: contribution.transaction
        }));

        // Calculate pagination metadata
        const totalPages = Math.ceil(count / limit);

        res.status(200).json({
            success: true,
            data: formattedContributions,
            pagination: {
                currentPage: page,
                totalPages: totalPages,
                totalItems: count,
                itemsPerPage: limit
            },
            goal_summary: {
                id: goal.id,
                title: goal.title,
                current_amount: goal.current_amount,
                target_amount: goal.target_amount
            }
        });

    } catch (error) {
        console.error('Error fetching goal contributions:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET SAVINGS SUMMARY
 * 
 * Provides comprehensive savings analytics including goal completion rates,
 * total saved amounts, and overall progress statistics.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const getSavingsSummary = async (req, res) => {
    try {
        const userId = req.user.id;

        // Use model method to get comprehensive summary
        const summary = await SavingGoal.getGoalsSummary(userId);

        // Get additional analytics
        const recentGoals = await SavingGoal.findAll({
            where: { user_id: userId },
            order: [['created_at', 'DESC']],
            limit: 5,
            attributes: ['id', 'title', 'target_amount', 'current_amount', 'created_at']
        });

        // Calculate monthly savings trend (last 6 months)
        const monthlyTrend = await SavingGoalContribution.findAll({
            where: {
                user_id: userId,
                contributed_at: {
                    [Op.gte]: new Date(Date.now() - 6 * 30 * 24 * 60 * 60 * 1000) // Last 6 months
                }
            },
            attributes: [
                [sequelize.fn('DATE_FORMAT', sequelize.col('contributed_at'), '%Y-%m'), 'month'],
                [sequelize.fn('SUM', sequelize.col('amount')), 'total_saved']
            ],
            group: [sequelize.fn('DATE_FORMAT', sequelize.col('contributed_at'), '%Y-%m')],
            order: [[sequelize.fn('DATE_FORMAT', sequelize.col('contributed_at'), '%Y-%m'), 'ASC']],
            raw: true
        });

        res.status(200).json({
            success: true,
            data: {
                summary: summary,
                recent_goals: recentGoals.map(goal => goal.getPublicInfo()),
                monthly_trend: monthlyTrend.map(trend => ({
                    month: trend.month,
                    total_saved: parseFloat(trend.total_saved)
                }))
            }
        });

    } catch (error) {
        console.error('Error fetching savings summary:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET UPCOMING DEADLINES
 * 
 * Returns savings goals with approaching deadlines to help users
 * prioritize their saving efforts and meet their targets.
 * 
 * @param {Object} req - Express request object with optional days parameter
 * @param {Object} res - Express response object
 */
export const getUpcomingDeadlines = async (req, res) => {
    try {
        const userId = req.user.id;
        const days = parseInt(req.query.days) || 30; // Default to 30 days

        // Validate days parameter
        if (days < 1 || days > 365) {
            return res.status(400).json({
                success: false,
                message: 'Days parameter must be between 1 and 365'
            });
        }

        // Use model method to get upcoming deadlines
        const upcomingGoals = await SavingGoal.getUpcomingDeadlines(userId, days);

        // Add progress and urgency information
        const goalsWithProgress = upcomingGoals.map(goal => {
            const progress = goal.getProgress();
            const projection = goal.calculateProjection();
            
            return {
                ...goal.getPublicInfo(),
                progress: progress,
                projection: projection,
                urgency: progress.days_remaining <= 7 ? 'high' : 
                        progress.days_remaining <= 14 ? 'medium' : 'low'
            };
        });

        // Sort by urgency and days remaining
        goalsWithProgress.sort((a, b) => {
            const urgencyOrder = { high: 3, medium: 2, low: 1 };
            if (urgencyOrder[a.urgency] !== urgencyOrder[b.urgency]) {
                return urgencyOrder[b.urgency] - urgencyOrder[a.urgency];
            }
            return a.progress.days_remaining - b.progress.days_remaining;
        });

        res.status(200).json({
            success: true,
            data: goalsWithProgress,
            meta: {
                total_upcoming: goalsWithProgress.length,
                high_urgency: goalsWithProgress.filter(g => g.urgency === 'high').length,
                medium_urgency: goalsWithProgress.filter(g => g.urgency === 'medium').length,
                low_urgency: goalsWithProgress.filter(g => g.urgency === 'low').length,
                days_ahead: days
            }
        });

    } catch (error) {
        console.error('Error fetching upcoming deadlines:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET GOAL ANALYTICS
 * 
 * Provides detailed analytics for savings goals including success patterns,
 * contribution frequency, and achievement projections.
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
export const getGoalAnalytics = async (req, res) => {
    try {
        const userId = req.user.id;

        // Get all goals for analysis
        const allGoals = await SavingGoal.findAll({
            where: { user_id: userId },
            include: [{
                model: SavingGoalContribution,
                as: 'contributions',
                attributes: ['amount', 'contributed_at']
            }]
        });

        if (allGoals.length === 0) {
            return res.status(200).json({
                success: true,
                data: {
                    message: 'No savings goals found for analysis',
                    analytics: null
                }
            });
        }

        // Calculate comprehensive analytics
        const analytics = {
            goal_completion_patterns: {
                completed_goals: 0,
                average_completion_time: 0,
                fastest_completion: null,
                slowest_completion: null
            },
            contribution_patterns: {
                total_contributions: 0,
                average_contribution_size: 0,
                contribution_frequency: 0,
                most_active_month: null
            },
            goal_size_analysis: {
                average_goal_size: 0,
                largest_goal: 0,
                smallest_goal: 0,
                most_common_range: null
            },
            success_factors: {
                goals_with_deadlines_success_rate: 0,
                goals_without_deadlines_success_rate: 0,
                optimal_goal_size_range: null
            }
        };

        let completedGoals = [];
        let allContributions = [];
        let goalSizes = [];

        // Analyze each goal
        allGoals.forEach(goal => {
            const progress = goal.getProgress();
            goalSizes.push(goal.target_amount);

            if (progress.is_completed) {
                analytics.goal_completion_patterns.completed_goals++;
                completedGoals.push({
                    goal: goal,
                    completion_time: new Date(goal.updated_at) - new Date(goal.created_at)
                });
            }

            // Collect all contributions
            if (goal.contributions) {
                allContributions = allContributions.concat(
                    goal.contributions.map(c => ({
                        amount: parseFloat(c.amount),
                        date: c.contributed_at,
                        goal_id: goal.id
                    }))
                );
            }
        });

        // Calculate goal completion patterns
        if (completedGoals.length > 0) {
            const totalCompletionTime = completedGoals.reduce((sum, g) => sum + g.completion_time, 0);
            analytics.goal_completion_patterns.average_completion_time = Math.round(totalCompletionTime / completedGoals.length / (1000 * 60 * 60 * 24)); // Convert to days

            analytics.goal_completion_patterns.fastest_completion = Math.min(...completedGoals.map(g => g.completion_time)) / (1000 * 60 * 60 * 24);
            analytics.goal_completion_patterns.slowest_completion = Math.max(...completedGoals.map(g => g.completion_time)) / (1000 * 60 * 60 * 24);
        }

        // Calculate contribution patterns
        if (allContributions.length > 0) {
            analytics.contribution_patterns.total_contributions = allContributions.length;
            
            const totalContributionAmount = allContributions.reduce((sum, c) => sum + c.amount, 0);
            analytics.contribution_patterns.average_contribution_size = totalContributionAmount / allContributions.length;

            // Calculate contribution frequency (contributions per month)
            const firstContribution = new Date(Math.min(...allContributions.map(c => new Date(c.date))));
            const lastContribution = new Date(Math.max(...allContributions.map(c => new Date(c.date))));
            const monthsDiff = (lastContribution - firstContribution) / (1000 * 60 * 60 * 24 * 30) || 1;
            analytics.contribution_patterns.contribution_frequency = allContributions.length / monthsDiff;

            // Find most active month
            const monthlyContributions = {};
            allContributions.forEach(c => {
                const month = new Date(c.date).toISOString().slice(0, 7); // YYYY-MM format
                monthlyContributions[month] = (monthlyContributions[month] || 0) + 1;
            });
            
            analytics.contribution_patterns.most_active_month = Object.keys(monthlyContributions).reduce((a, b) => 
                monthlyContributions[a] > monthlyContributions[b] ? a : b
            );
        }

        // Calculate goal size analysis
        if (goalSizes.length > 0) {
            analytics.goal_size_analysis.average_goal_size = goalSizes.reduce((sum, size) => sum + size, 0) / goalSizes.length;
            analytics.goal_size_analysis.largest_goal = Math.max(...goalSizes);
            analytics.goal_size_analysis.smallest_goal = Math.min(...goalSizes);
        }

        // Calculate success factors
        const goalsWithDeadlines = allGoals.filter(g => g.due_date);
        const goalsWithoutDeadlines = allGoals.filter(g => !g.due_date);

        if (goalsWithDeadlines.length > 0) {
            const completedWithDeadlines = goalsWithDeadlines.filter(g => g.getProgress().is_completed).length;
            analytics.success_factors.goals_with_deadlines_success_rate = (completedWithDeadlines / goalsWithDeadlines.length) * 100;
        }

        if (goalsWithoutDeadlines.length > 0) {
            const completedWithoutDeadlines = goalsWithoutDeadlines.filter(g => g.getProgress().is_completed).length;
            analytics.success_factors.goals_without_deadlines_success_rate = (completedWithoutDeadlines / goalsWithoutDeadlines.length) * 100;
        }

        res.status(200).json({
            success: true,
            data: {
                analytics: analytics,
                analysis_period: {
                    total_goals_analyzed: allGoals.length,
                    analysis_date: new Date().toISOString().split('T')[0]
                }
            }
        });

    } catch (error) {
        console.error('Error fetching goal analytics:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};