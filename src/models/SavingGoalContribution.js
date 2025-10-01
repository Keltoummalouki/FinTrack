import { DataTypes } from "sequelize";
import sequelize from "../config/sequelize.js";


// define() -> (modelName, attributes, options)
const SavingGoalContribution = sequelize.define('SavingGoalContribution', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true
    },
    goal_id: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: {
            model: 'savings_goals',
            key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE'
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
    transaction_id: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: true, // Can be null for manual contributions
        references: {
            model: 'transactions',
            key: 'id'
        },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE'
    },
    amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        validate: {
            notEmpty: true,
            min: {
                args: [0.01],
                msg: 'Contribution amount must be greater than 0'
            },
            isDecimal: {
                msg: 'Contribution amount must be a valid decimal number'
            }
        },
        get() {
            const value = this.getDataValue('amount');
            return value ? parseFloat(value) : 0;
        }
    },
    contributed_at: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
    }
}, {
    tableName: 'savings_goal_contributions',
    timestamps: false, // Using contributed_at instead
    underscored: true,
    freezeTableName: true,
    indexes: [
        {
            name: 'idx_contrib_goal',
            fields: ['goal_id']
        },
        {
            name: 'idx_contrib_user',
            fields: ['user_id']
        }
    ],
    hooks: {
        afterCreate: async (contribution, options) => {
            // Update the goal's current_amount
            const goal = await sequelize.models.SavingGoal.findByPk(contribution.goal_id);
            if (goal) {
                await goal.increment('current_amount', { by: contribution.amount });
            }
        },
        afterDestroy: async (contribution, options) => {
            // Decrease the goal's current_amount
            const goal = await sequelize.models.SavingGoal.findByPk(contribution.goal_id);
            if (goal) {
                await goal.decrement('current_amount', { by: contribution.amount });
            }
        }
    }
});

// Static methods
SavingGoalContribution.createContribution = async function(contributionData) {
    const { goal_id, user_id, transaction_id, amount } = contributionData;
    
    // Validate goal belongs to user
    const goal = await sequelize.models.SavingGoal.findOne({
        where: { id: goal_id, user_id: user_id }
    });
    
    if (!goal) {
        throw new Error('Savings goal not found or does not belong to user');
    }
    
    // Validate transaction belongs to user (if provided)
    if (transaction_id) {
        const transaction = await sequelize.models.Transaction.findOne({
            where: { id: transaction_id, user_id: user_id, type: 'income' }
        });
        
        if (!transaction) {
            throw new Error('Transaction not found or is not an income transaction');
        }
    }
    
    return await this.create({
        goal_id,
        user_id,
        transaction_id: transaction_id || null,
        amount: parseFloat(amount),
        contributed_at: new Date()
    });
};

SavingGoalContribution.getUserContributions = async function(userId, options = {}) {
    const { goalId = null, limit = 100, offset = 0, startDate = null, endDate = null } = options;
    
    const whereClause = { user_id: userId };
    
    if (goalId) whereClause.goal_id = goalId;
    
    if (startDate || endDate) {
        whereClause.contributed_at = {};
        if (startDate) whereClause.contributed_at[sequelize.Op.gte] = startDate;
        if (endDate) whereClause.contributed_at[sequelize.Op.lte] = endDate;
    }
    
    return await this.findAll({
        where: whereClause,
        include: [
            {
                model: sequelize.models.SavingGoal,
                as: 'goal',
                attributes: ['id', 'title', 'target_amount']
            },
            {
                model: sequelize.models.Transaction,
                as: 'transaction',
                attributes: ['id', 'description', 'txn_date'],
                required: false
            }
        ],
        order: [['contributed_at', 'DESC']],
        limit,
        offset
    });
};

SavingGoalContribution.getMonthlyContributions = async function(userId, year, month) {
    const startDate = new Date(year, month - 1, 1);
    const endDate = new Date(year, month, 0);
    
    return await this.findAll({
        where: {
            user_id: userId,
            contributed_at: {
                [sequelize.Op.between]: [startDate, endDate]
            }
        },
        include: [{
            model: sequelize.models.SavingGoal,
            as: 'goal',
            attributes: ['id', 'title']
        }],
        attributes: [
            'goal_id',
            [sequelize.fn('SUM', sequelize.col('amount')), 'total_contributed'],
            [sequelize.fn('COUNT', sequelize.col('SavingGoalContribution.id')), 'contribution_count']
        ],
        group: ['goal_id', 'goal.id'],
        order: [[sequelize.fn('SUM', sequelize.col('amount')), 'DESC']]
    });
};

SavingGoalContribution.getContributionStats = async function(userId, period = 'month') {
    const now = new Date();
    const startDate = new Date();
    
    switch (period) {
        case 'week':
            startDate.setDate(now.getDate() - 7);
            break;
        case 'month':
            startDate.setMonth(now.getMonth() - 1);
            break;
        case 'year':
            startDate.setFullYear(now.getFullYear() - 1);
            break;
        default:
            startDate.setMonth(now.getMonth() - 1);
    }
    
    const contributions = await this.findAll({
        where: {
            user_id: userId,
            contributed_at: {
                [sequelize.Op.gte]: startDate
            }
        },
        attributes: [
            [sequelize.fn('SUM', sequelize.col('amount')), 'total_amount'],
            [sequelize.fn('COUNT', sequelize.col('id')), 'total_count'],
            [sequelize.fn('AVG', sequelize.col('amount')), 'average_amount']
        ],
        raw: true
    });
    
    const stats = contributions[0];
    
    return {
        period,
        total_contributed: parseFloat(stats.total_amount || 0),
        contribution_count: parseInt(stats.total_count || 0),
        average_contribution: parseFloat(stats.average_amount || 0),
        period_start: startDate.toISOString().split('T')[0],
        period_end: now.toISOString().split('T')[0]
    };
};

// Instance methods
SavingGoalContribution.prototype.getPublicInfo = function() {
    return {
        id: this.id,
        goal_id: this.goal_id,
        goal: this.goal ? {
            id: this.goal.id,
            title: this.goal.title,
            target_amount: this.goal.target_amount
        } : null,
        transaction_id: this.transaction_id,
        transaction: this.transaction ? {
            id: this.transaction.id,
            description: this.transaction.description,
            txn_date: this.transaction.txn_date
        } : null,
        amount: this.amount,
        contributed_at: this.contributed_at,
        is_manual: !this.transaction_id
    };
};

SavingGoalContribution.prototype.formatAmount = function(currency = 'USD') {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency
    }).format(this.amount);
};

export default SavingGoalContribution;