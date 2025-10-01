import { DataTypes, Op } from "sequelize";
import sequelize from "../config/sequelize.js";

// define() -> (modelName, attributes, options)
const Budget = sequelize.define('Budget', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true
    },
    user_id: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: {
            model: 'users',
            key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE'
    },
    category_id: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: {
            model: 'categories',
            key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE'
    },
    period_start: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        validate: {
            notEmpty: true,
            isDate: {
                msg: 'Period start must be a valid date'
            }
        }
    },
    period_end: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        validate: {
            notEmpty: true,
            isDate: {
                msg: 'Period end must be a valid date'
            },
            isAfterStart(value) {
                if (this.period_start && new Date(value) < new Date(this.period_start)) {
                    throw new Error('Period end must be after period start');
                }
            }
        }
    },
    amount_limit: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        validate: {
            notEmpty: true,
            min: {
                args: [0.01],
                msg: 'Budget amount must be greater than 0'
            },
            isDecimal: {
                msg: 'Budget amount must be a valid decimal number'
            }
        },
        get() {
            const value = this.getDataValue('amount_limit');
            return value ? parseFloat(value) : 0;
        }
    }
}, {
    tableName: 'budgets',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    underscored: true, // convert camelCase -> snake_case
    freezeTableName: true, // TableName stays exactly -> modelName bcs Sequelize auto pluralizes tableName
    indexes: [
        {
            name: 'uq_budget_period',
            unique: true,
            fields: ['user_id', 'category_id', 'period_start', 'period_end']
        },
        {
            name: 'idx_budget_user',
            fields: ['user_id']
        },
        {
            name: 'idx_budget_category',
            fields: ['category_id']
        }
    ]
});

Budget.createBudget = async function(budgetData) {
    const { user_id, category_id, period_start, period_end, amount_limit } = budgetData;
    
    // Validate category belongs to user and is expense type
    const category = await sequelize.models.Category.findOne({
        where: {
            id: category_id,
            user_id: user_id,
            type: 'expense',
            is_active: true
        }
    });
    
    if (!category) {
        throw new Error('Invalid expense category for this user');
    }
    
    // Check for overlapping budgets
    const existingBudget = await this.findOne({
        where: {
            user_id,
            category_id,
            [Op.or]: [
                {
                    // New budget starts within existing period
                    period_start: { [Op.lte]: period_start },
                    period_end: { [Op.gte]: period_start }
                },
                {
                    // New budget ends within existing period
                    period_start: { [Op.lte]: period_end },
                    period_end: { [Op.gte]: period_end }
                },
                {
                    // New budget contains existing period
                    period_start: { [Op.gte]: period_start },
                    period_end: { [Op.lte]: period_end }
                }
            ]
        }
    });
    
    if (existingBudget) {
        throw new Error('Budget period overlaps with existing budget for this category');
    }
    
    return await this.create({
        user_id,
        category_id,
        period_start,
        period_end,
        amount_limit: parseFloat(amount_limit)
    });
};

Budget.getUserBudgets = async function(userId, options = {}) {
    const {
        active = true,
        categoryId = null,
        startDate = null,
        endDate = null,
        includeProgress = true
    } = options;

    const whereClause = { user_id: userId };
    
    if (categoryId) whereClause.category_id = categoryId;
    
    if (active) {
        const today = new Date().toISOString().split('T')[0];
        whereClause.period_start = { [Op.lte]: today };
        whereClause.period_end = { [Op.gte]: today };
    }
    
    if (startDate || endDate) {
        const periodFilter = {};
        if (startDate) periodFilter[Op.gte] = startDate;
        if (endDate) periodFilter[Op.lte] = endDate;
        whereClause.period_start = periodFilter;
    }

    const budgets = await this.findAll({
        where: whereClause,
        include: [{
            model: sequelize.models.Category,
            as: 'category',
            attributes: ['id', 'name', 'icon', 'color']
        }],
        order: [['period_start', 'DESC']]
    });

    if (includeProgress) {
        // Calculate spending progress for each budget
        return await Promise.all(budgets.map(async (budget) => {
            const progress = await budget.getProgress();
            return {
                ...budget.getPublicInfo(),
                progress
            };
        }));
    }

    return budgets.map(budget => budget.getPublicInfo());
};

Budget.getActiveBudgets = async function(userId) {
    const today = new Date().toISOString().split('T')[0];
    
    return await this.getUserBudgets(userId, {
        active: true,
        includeProgress: true
    });
};

Budget.getBudgetAlerts = async function(userId, thresholds = { warning: 80, danger: 100 }) {
    const activeBudgets = await this.getActiveBudgets(userId);
    
    return activeBudgets.filter(budget => {
        const percentage = budget.progress.percentage;
        return percentage >= thresholds.warning;
    }).map(budget => ({
        budget_id: budget.id,
        category: budget.category.name,
        amount_limit: budget.amount_limit,
        spent: budget.progress.spent,
        percentage: budget.progress.percentage,
        alert_level: budget.progress.percentage >= thresholds.danger ? 'danger' : 'warning',
        remaining: budget.amount_limit - budget.progress.spent,
        days_remaining: budget.progress.days_remaining
    }));
};

Budget.getMonthlySummary = async function(userId, year, month) {
    const startDate = new Date(year, month - 1, 1).toISOString().split('T')[0];
    const endDate = new Date(year, month, 0).toISOString().split('T')[0];
    
    const budgets = await this.findAll({
        where: {
            user_id: userId,
            period_start: { [Op.lte]: endDate },
            period_end: { [Op.gte]: startDate }
        },
        include: [{
            model: sequelize.models.Category,
            as: 'category',
            attributes: ['id', 'name', 'icon', 'color']
        }]
    });

    const summary = {
        total_budgeted: 0,
        total_spent: 0,
        budgets_count: budgets.length,
        over_budget_count: 0,
        categories: []
    };

    for (const budget of budgets) {
        const progress = await budget.getProgress();
        
        summary.total_budgeted += budget.amount_limit;
        summary.total_spent += progress.spent;
        
        if (progress.percentage > 100) {
            summary.over_budget_count++;
        }

        summary.categories.push({
            category: budget.category.name,
            budgeted: budget.amount_limit,
            spent: progress.spent,
            percentage: progress.percentage,
            status: progress.percentage > 100 ? 'over' : 
                    progress.percentage > 80 ? 'warning' : 'good'
        });
    }

    summary.overall_percentage = summary.total_budgeted > 0 ? 
        (summary.total_spent / summary.total_budgeted * 100).toFixed(2) : 0;

    return summary;
};

Budget.suggestBudgets = async function(userId, months = 3) {
    // Analyze spending patterns to suggest budgets
    const endDate = new Date().toISOString().split('T')[0];
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - months);
    
    const spendingAnalysis = await sequelize.models.Transaction.findAll({
        where: {
            user_id: userId,
            type: 'expense',
            txn_date: {
                [Op.gte]: startDate.toISOString().split('T')[0],
                [Op.lte]: endDate
            }
        },
        include: [{
            model: sequelize.models.Category,
            as: 'category',
            where: { type: 'expense' },
            attributes: ['id', 'name', 'icon', 'color']
        }],
        attributes: [
            'category_id',
            [sequelize.fn('AVG', sequelize.col('amount')), 'avg_amount'],
            [sequelize.fn('SUM', sequelize.col('amount')), 'total_amount'],
            [sequelize.fn('COUNT', sequelize.col('Transaction.id')), 'transaction_count']
        ],
        group: ['category_id', 'category.id'],
        having: sequelize.literal('COUNT(Transaction.id) >= 3'), // At least 3 transactions
        order: [[sequelize.fn('SUM', sequelize.col('amount')), 'DESC']]
    });

    return spendingAnalysis.map(analysis => {
        const monthlyAverage = parseFloat(analysis.dataValues.total_amount) / months;
        const suggestedBudget = Math.ceil(monthlyAverage * 1.1); // 10% buffer
        
        return {
            category_id: analysis.category_id,
            category: analysis.category,
            historical_average: monthlyAverage.toFixed(2),
            suggested_budget: suggestedBudget,
            transaction_count: parseInt(analysis.dataValues.transaction_count),
            confidence: analysis.dataValues.transaction_count >= 10 ? 'high' : 'medium'
        };
    });
};

// Instance methods
Budget.prototype.getProgress = async function() {
    const today = new Date().toISOString().split('T')[0];
    
    // Get total spent in this budget period for this category
    const transactions = await sequelize.models.Transaction.findAll({
        where: {
            user_id: this.user_id,
            category_id: this.category_id,
            type: 'expense',
            txn_date: {
                [Op.gte]: this.period_start,
                [Op.lte]: this.period_end
            }
        },
        attributes: [
            [sequelize.fn('SUM', sequelize.col('amount')), 'total_spent'],
            [sequelize.fn('COUNT', sequelize.col('id')), 'transaction_count']
        ],
        raw: true
    });

    const spent = parseFloat(transactions[0]?.total_spent || 0);
    const transactionCount = parseInt(transactions[0]?.transaction_count || 0);
    const percentage = this.amount_limit > 0 ? (spent / this.amount_limit * 100) : 0;
    const remaining = Math.max(0, this.amount_limit - spent);
    
    // Calculate days remaining in budget period
    const startDate = new Date(this.period_start);
    const endDate = new Date(this.period_end);
    const currentDate = new Date(today);
    
    const totalDays = Math.ceil((endDate - startDate) / (1000 * 60 * 60 * 24)) + 1;
    const daysElapsed = Math.max(0, Math.ceil((currentDate - startDate) / (1000 * 60 * 60 * 24)));
    const daysRemaining = Math.max(0, Math.ceil((endDate - currentDate) / (1000 * 60 * 60 * 24)));
    
    // Calculate daily burn rate
    const dailyBudget = this.amount_limit / totalDays;
    const actualDailySpent = daysElapsed > 0 ? spent / daysElapsed : 0;
    const projectedTotal = actualDailySpent * totalDays;

    return {
        spent: spent,
        percentage: parseFloat(percentage.toFixed(2)),
        remaining: remaining,
        transaction_count: transactionCount,
        status: percentage > 100 ? 'over' : 
                percentage > 80 ? 'warning' : 'good',
        days_total: totalDays,
        days_elapsed: daysElapsed,
        days_remaining: daysRemaining,
        daily_budget: parseFloat(dailyBudget.toFixed(2)),
        daily_spent: parseFloat(actualDailySpent.toFixed(2)),
        projected_total: parseFloat(projectedTotal.toFixed(2)),
        on_track: projectedTotal <= this.amount_limit
    };
};

Budget.prototype.isActive = function() {
    const today = new Date().toISOString().split('T')[0];
    return this.period_start <= today && this.period_end >= today;
};

Budget.prototype.getDaysRemaining = function() {
    const today = new Date();
    const endDate = new Date(this.period_end);
    const diffTime = endDate - today;
    return Math.max(0, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
};

Budget.prototype.getPublicInfo = function() {
    return {
        id: this.id,
        category_id: this.category_id,
        category: this.category ? {
            id: this.category.id,
            name: this.category.name,
            icon: this.category.icon,
            color: this.category.color
        } : null,
        period_start: this.period_start,
        period_end: this.period_end,
        amount_limit: this.amount_limit,
        is_active: this.isActive(),
        days_remaining: this.getDaysRemaining(),
        created_at: this.created_at,
        updated_at: this.updated_at
    };
};

Budget.prototype.formatAmount = function(currency = 'USD') {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency
    }).format(this.amount_limit);
};

export default Budget;