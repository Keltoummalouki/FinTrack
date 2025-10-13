import { body, validationResult } from 'express-validator';
import { Op } from 'sequelize';
import SavingGoalContribution from '../models/SavingGoalContribution.js';
import SavingGoal from '../models/SavingGoal.js';
import Transaction from '../models/Transaction.js';
import sequelize from '../config/sequelize.js';

/**
 * SAVING GOAL CONTRIBUTION CONTROLLER
 * 
 * Manages individual contributions to savings goals including creation,
 * modification, deletion, and analytics. Handles the relationship between
 * contributions, savings goals, and transactions.
 * 
 * Features:
 * - Create, read, update, delete individual contributions
 * - Link contributions to specific transactions
 * - Track contribution history and patterns
 * - Provide contribution analytics and insights
 * - Manage bulk contribution operations
 */

/**
 * INPUT VALIDATION MIDDLEWARE
 * 
 * Defines validation rules for contribution creation and updates.
 * Ensures data integrity and prevents invalid contribution data.
 */
export const validateContribution = [
    // Goal ID validation: must be a valid savings goal owned by user
    body('goal_id')
        .notEmpty()
        .withMessage('Goal ID is required')
        .isInt({ min: 1 })
        .withMessage('Goal ID must be a positive integer'),

    // Amount validation: must be positive decimal
    body('amount')
        .notEmpty()
        .withMessage('Contribution amount is required')
        .isDecimal({ decimal_digits: '0,2' })
        .withMessage('Amount must be a valid decimal with max 2 decimal places')
        .custom(value => parseFloat(value) > 0)
        .withMessage('Contribution amount must be greater than 0'),

    // Transaction ID validation: optional link to existing transaction
    body('transaction_id')
        .optional()
        .isInt({ min: 1 })
        .withMessage('Transaction ID must be a positive integer'),

    // Contribution date validation: cannot be in the future
    body('contributed_at')
        .optional()
        .isDate()
        .withMessage('Contribution date must be valid')
        .custom(value => {
            if (value) {
                const today = new Date();
                today.setHours(23, 59, 59, 999); // End of today
                return new Date(value) <= today;
            }
            return true;
        })
        .withMessage('Contribution date cannot be in the future'),

    // Note validation: optional descriptive text
    body('note')
        .optional()
        .isLength({ max: 255 })
        .withMessage('Note cannot exceed 255 characters')
        .trim()
        .escape()
];

/**
 * BULK CONTRIBUTION VALIDATION MIDDLEWARE
 * 
 * Validates multiple contributions for bulk operations.
 */
export const validateBulkContributions = [
    body('contributions')
        .isArray({ min: 1 })
        .withMessage('Contributions must be a non-empty array'),
    
    body('contributions.*.goal_id')
        .isInt({ min: 1 })
        .withMessage('Each contribution must have a valid goal ID'),
    
    body('contributions.*.amount')
        .isDecimal({ decimal_digits: '0,2' })
        .custom(value => parseFloat(value) > 0)
        .withMessage('Each contribution amount must be positive'),
    
    body('contributions.*.contributed_at')
        .optional()
        .isDate()
        .withMessage('Contribution date must be valid'),
    
    body('contributions.*.note')
        .optional()
        .isLength({ max: 255 })
        .withMessage('Note cannot exceed 255 characters')
];

/**
 * CREATE NEW CONTRIBUTION
 * 
 * Creates a new contribution to a specific savings goal and updates
 * the goal's current amount. Validates goal ownership and transaction linking.
 * 
 * @param {Object} req - Express request object containing contribution data
 * @param {Object} res - Express response object
 * 
 * Process flow:
 * 1. Validate input data using express-validator
 * 2. Verify savings goal ownership and existence
 * 3. Validate linked transaction if provided
 * 4. Create contribution record and update goal amount
 * 5. Return created contribution with updated goal progress
 */
export const createContribution = async (req, res) => {
    const transaction = await sequelize.transaction();
    
    try {
        // Step 1: Check for validation errors from middleware
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array()
            });
        }

        // Step 2: Extract validated data from request
        const userId = req.user.id;
        const { goal_id, amount, transaction_id, contributed_at, note } = req.body;

        // Step 3: Verify savings goal ownership and existence
        const savingGoal = await SavingGoal.findOne({
            where: {
                id: goal_id,
                user_id: userId
            },
            transaction
        });

        if (!savingGoal) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: 'Savings goal not found or not owned by user'
            });
        }

        // Step 4: Validate linked transaction if provided
        if (transaction_id) {
            const linkedTransaction = await Transaction.findOne({
                where: {
                    id: transaction_id,
                    user_id: userId,
                    type: 'income' // Only income transactions can contribute to savings
                },
                transaction
            });

            if (!linkedTransaction) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Invalid income transaction for contribution linking'
                });
            }

            // Check if transaction is already linked to another contribution
            const existingContribution = await SavingGoalContribution.findOne({
                where: { transaction_id: transaction_id },
                transaction
            });

            if (existingContribution) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'Transaction is already linked to another contribution'
                });
            }
        }

        // Step 5: Create contribution record
        const contributionData = {
            goal_id: goal_id,
            user_id: userId,
            amount: parseFloat(amount),
            transaction_id: transaction_id || null,
            contributed_at: contributed_at || new Date(),
            note: note?.trim() || null
        };

        const newContribution = await SavingGoalContribution.create(contributionData, { transaction });

        // Step 6: Update savings goal current amount
        await savingGoal.increment('current_amount', { 
            by: parseFloat(amount),
            transaction
        });

        // Step 7: Get updated goal progress
        await savingGoal.reload({ transaction });
        const progress = savingGoal.getProgress();

        await transaction.commit();

        // Return success response with created contribution and updated goal progress
        res.status(201).json({
            success: true,
            message: 'Contribution created successfully',
            data: {
                contribution: {
                    id: newContribution.id,
                    goal_id: newContribution.goal_id,
                    amount: parseFloat(newContribution.amount),
                    contributed_at: newContribution.contributed_at,
                    note: newContribution.note,
                    transaction_id: newContribution.transaction_id
                },
                updated_goal: {
                    id: savingGoal.id,
                    title: savingGoal.title,
                    current_amount: savingGoal.current_amount,
                    target_amount: savingGoal.target_amount,
                    progress: progress
                }
            }
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error creating contribution:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * LIST USER CONTRIBUTIONS
 * 
 * Retrieves all contributions for the authenticated user with optional filtering
 * by goal, date range, amount range, and includes pagination support.
 * 
 * @param {Object} req - Express request object with optional query parameters
 * @param {Object} res - Express response object
 * 
 * Query parameters:
 * - goal_id: filter by specific savings goal
 * - start_date: filter contributions after this date
 * - end_date: filter contributions before this date
 * - min_amount: minimum contribution amount
 * - max_amount: maximum contribution amount
 * - page: page number for pagination (default: 1)
 * - limit: items per page (default: 20)
 */
export const listContributions = async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Parse query parameters with defaults
        const {
            goal_id,
            start_date,
            end_date,
            min_amount,
            max_amount,
            page = 1,
            limit = 20
        } = req.query;

        // Calculate pagination offset
        const offset = (parseInt(page) - 1) * parseInt(limit);

        // Build WHERE clause dynamically
        const whereClause = { user_id: userId };

        // Add goal filter if specified
        if (goal_id) {
            if (isNaN(goal_id)) {
                return res.status(400).json({
                    success: false,
                    message: 'Goal ID must be a valid number'
                });
            }
            whereClause.goal_id = goal_id;
        }

        // Add date range filters if specified
        if (start_date || end_date) {
            whereClause.contributed_at = {};
            if (start_date) {
                whereClause.contributed_at[Op.gte] = start_date;
            }
            if (end_date) {
                whereClause.contributed_at[Op.lte] = end_date;
            }
        }

        // Add amount range filters if specified
        if (min_amount || max_amount) {
            whereClause.amount = {};
            if (min_amount) {
                whereClause.amount[Op.gte] = parseFloat(min_amount);
            }
            if (max_amount) {
                whereClause.amount[Op.lte] = parseFloat(max_amount);
            }
        }

        // Execute query with pagination and includes
        const { count, rows: contributions } = await SavingGoalContribution.findAndCountAll({
            where: whereClause,
            include: [
                {
                    model: SavingGoal,
                    as: 'goal',
                    attributes: ['id', 'title', 'target_amount', 'current_amount']
                },
                {
                    model: Transaction,
                    as: 'transaction',
                    attributes: ['id', 'description', 'txn_date', 'amount'],
                    required: false
                }
            ],
            order: [['contributed_at', 'DESC']],
            limit: parseInt(limit),
            offset: offset
        });

        // Format contributions for response
        const formattedContributions = contributions.map(contribution => ({
            id: contribution.id,
            goal: contribution.goal,
            amount: parseFloat(contribution.amount),
            contributed_at: contribution.contributed_at,
            note: contribution.note,
            transaction: contribution.transaction,
            created_at: contribution.created_at
        }));

        // Calculate pagination metadata
        const totalPages = Math.ceil(count / limit);

        res.status(200).json({
            success: true,
            data: formattedContributions,
            pagination: {
                currentPage: parseInt(page),
                totalPages: totalPages,
                totalItems: count,
                itemsPerPage: parseInt(limit),
                hasNextPage: parseInt(page) < totalPages,
                hasPrevPage: parseInt(page) > 1
            },
            filters_applied: {
                goal_id: goal_id || null,
                date_range: (start_date || end_date) ? { start_date, end_date } : null,
                amount_range: (min_amount || max_amount) ? { min_amount, max_amount } : null
            }
        });

    } catch (error) {
        console.error('Error fetching contributions:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET SINGLE CONTRIBUTION
 * 
 * Retrieves a specific contribution by ID with detailed information
 * including linked goal and transaction data.
 * 
 * @param {Object} req - Express request object with contribution ID in params
 * @param {Object} res - Express response object
 */
export const showContribution = async (req, res) => {
    try {
        const contributionId = req.params.id;
        const userId = req.user.id;

        // Validate contribution ID format
        if (!contributionId || isNaN(contributionId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid contribution ID format'
            });
        }

        // Find contribution with ownership check and includes
        const contribution = await SavingGoalContribution.findOne({
            where: {
                id: contributionId,
                user_id: userId
            },
            include: [
                {
                    model: SavingGoal,
                    as: 'goal',
                    attributes: ['id', 'title', 'target_amount', 'current_amount', 'due_date']
                },
                {
                    model: Transaction,
                    as: 'transaction',
                    attributes: ['id', 'description', 'txn_date', 'amount', 'type'],
                    required: false
                }
            ]
        });

        if (!contribution) {
            return res.status(404).json({
                success: false,
                message: 'Contribution not found'
            });
        }

        // Get goal progress for additional context
        const goalProgress = contribution.goal.getProgress();

        res.status(200).json({
            success: true,
            data: {
                id: contribution.id,
                amount: parseFloat(contribution.amount),
                contributed_at: contribution.contributed_at,
                note: contribution.note,
                created_at: contribution.created_at,
                updated_at: contribution.updated_at,
                goal: {
                    ...contribution.goal.getPublicInfo(),
                    progress: goalProgress
                },
                transaction: contribution.transaction
            }
        });

    } catch (error) {
        console.error('Error fetching contribution:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * UPDATE CONTRIBUTION
 * 
 * Modifies an existing contribution while maintaining data integrity.
 * Updates the associated savings goal's current amount accordingly.
 * 
 * @param {Object} req - Express request object with contribution ID and update data
 * @param {Object} res - Express response object
 */
export const updateContribution = async (req, res) => {
    const transaction = await sequelize.transaction();
    
    try {
        // Step 1: Validate input data
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array()
            });
        }

        // Step 2: Extract parameters and data
        const contributionId = req.params.id;
        const userId = req.user.id;
        const updateData = req.body;

        // Validate contribution ID format
        if (!contributionId || isNaN(contributionId)) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: 'Invalid contribution ID format'
            });
        }

        // Step 3: Find and verify contribution ownership
        const contribution = await SavingGoalContribution.findOne({
            where: {
                id: contributionId,
                user_id: userId
            },
            include: [{
                model: SavingGoal,
                as: 'goal'
            }],
            transaction
        });

        if (!contribution) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: 'Contribution not found'
            });
        }

        // Step 4: Validate transaction linking if being updated
        if (updateData.transaction_id && updateData.transaction_id !== contribution.transaction_id) {
            const linkedTransaction = await Transaction.findOne({
                where: {
                    id: updateData.transaction_id,
                    user_id: userId,
                    type: 'income'
                },
                transaction
            });

            if (!linkedTransaction) {
                await transaction.rollback();
                return res.status(400).json({
                    success: false,
                    message: 'Invalid income transaction for linking'
                });
            }

            // Check if new transaction is already linked elsewhere
            const existingLink = await SavingGoalContribution.findOne({
                where: { 
                    transaction_id: updateData.transaction_id,
                    id: { [Op.ne]: contributionId }
                },
                transaction
            });

            if (existingLink) {
                await transaction.rollback();
                return res.status(409).json({
                    success: false,
                    message: 'Transaction is already linked to another contribution'
                });
            }
        }

        // Step 5: Calculate amount difference for goal update
        const oldAmount = parseFloat(contribution.amount);
        const newAmount = updateData.amount ? parseFloat(updateData.amount) : oldAmount;
        const amountDifference = newAmount - oldAmount;

        // Step 6: Prepare update data with proper formatting
        const formattedUpdateData = {};
        if (updateData.amount !== undefined) formattedUpdateData.amount = newAmount;
        if (updateData.contributed_at !== undefined) formattedUpdateData.contributed_at = updateData.contributed_at;
        if (updateData.note !== undefined) formattedUpdateData.note = updateData.note?.trim() || null;
        if (updateData.transaction_id !== undefined) formattedUpdateData.transaction_id = updateData.transaction_id || null;

        // Step 7: Update contribution record
        await contribution.update(formattedUpdateData, { transaction });

        // Step 8: Update savings goal current amount if amount changed
        if (amountDifference !== 0) {
            await contribution.goal.increment('current_amount', { 
                by: amountDifference,
                transaction
            });
            await contribution.goal.reload({ transaction });
        }

        // Step 9: Get updated progress information
        const updatedContribution = await SavingGoalContribution.findOne({
            where: { id: contributionId },
            include: [
                {
                    model: SavingGoal,
                    as: 'goal'
                },
                {
                    model: Transaction,
                    as: 'transaction',
                    required: false
                }
            ],
            transaction
        });

        const goalProgress = updatedContribution.goal.getProgress();

        await transaction.commit();

        // Return updated contribution with goal progress
        res.status(200).json({
            success: true,
            message: 'Contribution updated successfully',
            data: {
                contribution: {
                    id: updatedContribution.id,
                    amount: parseFloat(updatedContribution.amount),
                    contributed_at: updatedContribution.contributed_at,
                    note: updatedContribution.note,
                    transaction: updatedContribution.transaction
                },
                updated_goal: {
                    id: updatedContribution.goal.id,
                    title: updatedContribution.goal.title,
                    current_amount: updatedContribution.goal.current_amount,
                    target_amount: updatedContribution.goal.target_amount,
                    progress: goalProgress
                }
            }
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error updating contribution:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * DELETE CONTRIBUTION
 * 
 * Removes a contribution from the system and adjusts the associated
 * savings goal's current amount accordingly.
 * 
 * @param {Object} req - Express request object with contribution ID
 * @param {Object} res - Express response object
 */
export const deleteContribution = async (req, res) => {
    const transaction = await sequelize.transaction();
    
    try {
        const contributionId = req.params.id;
        const userId = req.user.id;

        // Validate contribution ID format
        if (!contributionId || isNaN(contributionId)) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: 'Invalid contribution ID format'
            });
        }

        // Find contribution with goal information
        const contribution = await SavingGoalContribution.findOne({
            where: {
                id: contributionId,
                user_id: userId
            },
            include: [{
                model: SavingGoal,
                as: 'goal'
            }],
            transaction
        });

        if (!contribution) {
            await transaction.rollback();
            return res.status(404).json({
                success: false,
                message: 'Contribution not found'
            });
        }

        // Store contribution amount for goal adjustment
        const contributionAmount = parseFloat(contribution.amount);

        // Delete the contribution
        await contribution.destroy({ transaction });

        // Adjust savings goal current amount
        await contribution.goal.decrement('current_amount', { 
            by: contributionAmount,
            transaction
        });

        await transaction.commit();

        res.status(200).json({
            success: true,
            message: 'Contribution deleted successfully',
            data: {
                deleted_contribution: {
                    id: contributionId,
                    amount: contributionAmount
                },
                goal_adjustment: {
                    goal_id: contribution.goal.id,
                    amount_removed: contributionAmount
                }
            }
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error deleting contribution:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * CREATE BULK CONTRIBUTIONS
 * 
 * Creates multiple contributions in a single transaction for efficiency.
 * Useful for importing contribution data or batch operations.
 * 
 * @param {Object} req - Express request object with array of contributions
 * @param {Object} res - Express response object
 */
export const createBulkContributions = async (req, res) => {
    const transaction = await sequelize.transaction();
    
    try {
        // Step 1: Validate input data
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: 'Invalid input data',
                errors: errors.array()
            });
        }

        const userId = req.user.id;
        const { contributions } = req.body;

        // Step 2: Validate all goals exist and belong to user
        const goalIds = [...new Set(contributions.map(c => c.goal_id))];
        const validGoals = await SavingGoal.findAll({
            where: {
                id: { [Op.in]: goalIds },
                user_id: userId
            },
            transaction
        });

        if (validGoals.length !== goalIds.length) {
            await transaction.rollback();
            return res.status(400).json({
                success: false,
                message: 'One or more invalid goals specified'
            });
        }

        // Step 3: Prepare contribution data
        const contributionData = contributions.map(contrib => ({
            goal_id: contrib.goal_id,
            user_id: userId,
            amount: parseFloat(contrib.amount),
            contributed_at: contrib.contributed_at || new Date(),
            note: contrib.note?.trim() || null,
            transaction_id: contrib.transaction_id || null
        }));

        // Step 4: Create all contributions
        const createdContributions = await SavingGoalContribution.bulkCreate(
            contributionData, 
            { transaction, returning: true }
        );

        // Step 5: Update goal amounts
        const goalUpdates = {};
        contributionData.forEach(contrib => {
            goalUpdates[contrib.goal_id] = (goalUpdates[contrib.goal_id] || 0) + contrib.amount;
        });

        for (const [goalId, totalAmount] of Object.entries(goalUpdates)) {
            await SavingGoal.increment('current_amount', {
                by: totalAmount,
                where: { id: goalId },
                transaction
            });
        }

        await transaction.commit();

        // Step 6: Format response
        const formattedContributions = createdContributions.map(contrib => ({
            id: contrib.id,
            goal_id: contrib.goal_id,
            amount: parseFloat(contrib.amount),
            contributed_at: contrib.contributed_at,
            note: contrib.note
        }));

        res.status(201).json({
            success: true,
            message: `Created ${createdContributions.length} contributions successfully`,
            data: {
                contributions: formattedContributions,
                goal_updates: goalUpdates,
                total_amount: Object.values(goalUpdates).reduce((sum, amount) => sum + amount, 0)
            }
        });

    } catch (error) {
        await transaction.rollback();
        console.error('Error creating bulk contributions:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET CONTRIBUTION ANALYTICS
 * 
 * Provides comprehensive analytics for user's contribution patterns
 * including frequency, amounts, timing, and goal distribution.
 * 
 * @param {Object} req - Express request object with optional analytics parameters
 * @param {Object} res - Express response object
 */
export const getContributionAnalytics = async (req, res) => {
    try {
        const userId = req.user.id;
        const months = parseInt(req.query.months) || 6; // Default to 6 months

        // Validate months parameter
        if (months < 1 || months > 24) {
            return res.status(400).json({
                success: false,
                message: 'Months parameter must be between 1 and 24'
            });
        }

        // Calculate date range
        const endDate = new Date();
        const startDate = new Date();
        startDate.setMonth(startDate.getMonth() - months);

        // Get all contributions in the period
        const contributions = await SavingGoalContribution.findAll({
            where: {
                user_id: userId,
                contributed_at: {
                    [Op.between]: [startDate.toISOString().split('T')[0], endDate.toISOString().split('T')[0]]
                }
            },
            include: [{
                model: SavingGoal,
                as: 'goal',
                attributes: ['id', 'title']
            }],
            order: [['contributed_at', 'ASC']]
        });

        if (contributions.length === 0) {
            return res.status(200).json({
                success: true,
                data: {
                    message: 'No contributions found in the specified period',
                    analytics: null
                }
            });
        }

        // Calculate analytics
        const analytics = {
            summary: {
                total_contributions: contributions.length,
                total_amount: 0,
                average_contribution: 0,
                largest_contribution: 0,
                smallest_contribution: 0,
                contribution_frequency: 0
            },
            monthly_trends: {},
            goal_distribution: {},
            contribution_patterns: {
                by_day_of_week: {},
                by_day_of_month: {},
                most_productive_day: null,
                most_productive_month: null
            },
            consistency_metrics: {
                days_with_contributions: 0,
                longest_streak: 0,
                current_streak: 0,
                average_days_between: 0
            }
        };

        let totalAmount = 0;
        const amounts = [];
        const goalCounts = {};
        const monthlyTotals = {};
        const dayOfWeekCounts = {};
        const dayOfMonthCounts = {};
        const contributionDates = [];

        // Process each contribution
        contributions.forEach(contrib => {
            const amount = parseFloat(contrib.amount);
            totalAmount += amount;
            amounts.push(amount);

            const date = new Date(contrib.contributed_at);
            const monthKey = date.toISOString().slice(0, 7); // YYYY-MM
            const dayOfWeek = date.getDay(); // 0 = Sunday
            const dayOfMonth = date.getDate();

            contributionDates.push(date);

            // Monthly trends
            monthlyTotals[monthKey] = (monthlyTotals[monthKey] || 0) + amount;

            // Goal distribution
            const goalTitle = contrib.goal.title;
            goalCounts[goalTitle] = (goalCounts[goalTitle] || 0) + 1;

            // Day patterns
            dayOfWeekCounts[dayOfWeek] = (dayOfWeekCounts[dayOfWeek] || 0) + 1;
            dayOfMonthCounts[dayOfMonth] = (dayOfMonthCounts[dayOfMonth] || 0) + 1;
        });

        // Calculate summary statistics
        analytics.summary.total_amount = totalAmount;
        analytics.summary.average_contribution = totalAmount / contributions.length;
        analytics.summary.largest_contribution = Math.max(...amounts);
        analytics.summary.smallest_contribution = Math.min(...amounts);
        analytics.summary.contribution_frequency = contributions.length / months; // Per month

        // Monthly trends
        analytics.monthly_trends = Object.keys(monthlyTotals)
            .sort()
            .map(month => ({
                month: month,
                total_amount: monthlyTotals[month],
                contribution_count: contributions.filter(c => 
                    c.contributed_at.startsWith(month)
                ).length
            }));

        // Goal distribution
        analytics.goal_distribution = Object.entries(goalCounts)
            .map(([goal, count]) => ({ goal, count }))
            .sort((a, b) => b.count - a.count);

        // Contribution patterns
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        analytics.contribution_patterns.by_day_of_week = Object.entries(dayOfWeekCounts)
            .map(([day, count]) => ({ day: dayNames[day], count }))
            .sort((a, b) => b.count - a.count);

        analytics.contribution_patterns.by_day_of_month = Object.entries(dayOfMonthCounts)
            .map(([day, count]) => ({ day: parseInt(day), count }))
            .sort((a, b) => b.count - a.count);

        // Most productive periods
        analytics.contribution_patterns.most_productive_day = analytics.contribution_patterns.by_day_of_week[0]?.day;
        analytics.contribution_patterns.most_productive_month = analytics.monthly_trends
            .reduce((max, current) => current.total_amount > max.total_amount ? current : max)?.month;

        // Consistency metrics
        const uniqueDates = [...new Set(contributionDates.map(d => d.toDateString()))];
        analytics.consistency_metrics.days_with_contributions = uniqueDates.length;

        // Calculate streaks and average days between contributions
        if (contributionDates.length > 1) {
            contributionDates.sort((a, b) => a - b);
            const daysBetween = [];
            
            for (let i = 1; i < contributionDates.length; i++) {
                const days = Math.ceil((contributionDates[i] - contributionDates[i-1]) / (1000 * 60 * 60 * 24));
                daysBetween.push(days);
            }
            
            analytics.consistency_metrics.average_days_between = 
                daysBetween.reduce((sum, days) => sum + days, 0) / daysBetween.length;
        }

        res.status(200).json({
            success: true,
            data: {
                analytics: analytics,
                analysis_period: {
                    start_date: startDate.toISOString().split('T')[0],
                    end_date: endDate.toISOString().split('T')[0],
                    months: months
                }
            }
        });

    } catch (error) {
        console.error('Error fetching contribution analytics:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};

/**
 * GET MONTHLY CONTRIBUTION SUMMARY
 * 
 * Provides a detailed summary of contributions for a specific month
 * including daily breakdowns and goal-wise analysis.
 * 
 * @param {Object} req - Express request object with month/year parameters
 * @param {Object} res - Express response object
 */
export const getMonthlyContributionSummary = async (req, res) => {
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

        // Calculate month boundaries
        const startDate = new Date(year, month - 1, 1);
        const endDate = new Date(year, month, 0); // Last day of the month

        // Get contributions for the month
        const contributions = await SavingGoalContribution.findAll({
            where: {
                user_id: userId,
                contributed_at: {
                    [Op.between]: [
                        startDate.toISOString().split('T')[0],
                        endDate.toISOString().split('T')[0]
                    ]
                }
            },
            include: [{
                model: SavingGoal,
                as: 'goal',
                attributes: ['id', 'title', 'target_amount']
            }],
            order: [['contributed_at', 'ASC']]
        });

        // Calculate summary
        const summary = {
            month_info: {
                year: year,
                month: month,
                month_name: new Date(year, month - 1).toLocaleString('default', { month: 'long' }),
                total_days: endDate.getDate()
            },
            totals: {
                contribution_count: contributions.length,
                total_amount: 0,
                unique_goals: new Set(),
                active_days: new Set()
            },
            daily_breakdown: {},
            goal_breakdown: {},
            weekly_totals: [0, 0, 0, 0, 0] // Up to 5 weeks in a month
        };

        // Process contributions
        contributions.forEach(contrib => {
            const amount = parseFloat(contrib.amount);
            const date = new Date(contrib.contributed_at);
            const day = date.getDate();
            const weekOfMonth = Math.floor((day - 1) / 7);

            summary.totals.total_amount += amount;
            summary.totals.unique_goals.add(contrib.goal.title);
            summary.totals.active_days.add(day);

            // Daily breakdown
            if (!summary.daily_breakdown[day]) {
                summary.daily_breakdown[day] = {
                    date: date.toISOString().split('T')[0],
                    contribution_count: 0,
                    total_amount: 0,
                    goals: []
                };
            }
            summary.daily_breakdown[day].contribution_count++;
            summary.daily_breakdown[day].total_amount += amount;
            summary.daily_breakdown[day].goals.push({
                goal_title: contrib.goal.title,
                amount: amount
            });

            // Goal breakdown
            if (!summary.goal_breakdown[contrib.goal.title]) {
                summary.goal_breakdown[contrib.goal.title] = {
                    goal_id: contrib.goal.id,
                    contribution_count: 0,
                    total_amount: 0,
                    target_amount: contrib.goal.target_amount
                };
            }
            summary.goal_breakdown[contrib.goal.title].contribution_count++;
            summary.goal_breakdown[contrib.goal.title].total_amount += amount;

            // Weekly totals
            if (weekOfMonth < 5) {
                summary.weekly_totals[weekOfMonth] += amount;
            }
        });

        // Convert sets to counts
        summary.totals.unique_goals = summary.totals.unique_goals.size;
        summary.totals.active_days = summary.totals.active_days.size;

        // Convert objects to arrays for easier frontend consumption
        summary.daily_breakdown = Object.values(summary.daily_breakdown);
        summary.goal_breakdown = Object.values(summary.goal_breakdown);

        res.status(200).json({
            success: true,
            data: summary
        });

    } catch (error) {
        console.error('Error fetching monthly contribution summary:', error);
        res.status(500).json({
            success: false,
            message: 'Internal server error'
        });
    }
};