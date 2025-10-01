import { DataTypes, Op } from "sequelize";
import sequelize from "../config/sequelize.js";


// define() -> (modelName, attributes, options)
const SavingGoal = sequelize.define('SavingGoal', {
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
    title: {
        type: DataTypes.STRING(150),
        allowNull: false,
        validate: {
            notEmpty: true,
            len: {
                args: [2, 150],
                msg: 'Title must be between 2 and 150 characters'
            }
        }
    },
    target_amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        validate: {
            notEmpty: true,
            min: {
                args: [0.01],
                msg: 'Target amount must be greater than 0'
            },
            isDecimal: {
                msg: 'Target amount must be a valid decimal number'
            }
        },
        get() {
            const value = this.getDataValue('target_amount');
            return value ? parseFloat(value) : 0;
        }
    },
    current_amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        defaultValue: 0,
        validate: {
            min: {
                args: [0],
                msg: 'Current amount cannot be negative'
            },
            isDecimal: {
                msg: 'Current amount must be a valid decimal number'
            }
        },
        get() {
            const value = this.getDataValue('current_amount');
            return value ? parseFloat(value) : 0;
        }
    },
    due_date: {
        type: DataTypes.DATEONLY,
        allowNull: true,
        validate: {
            isDate: {
                msg: 'Due date must be a valid date'
            },
            isAfterToday(value) {
                if (value && new Date(value) <= new Date()) {
                    throw new Error('Due date must be in the future');
                }
            }
        }
    }
}, {
    tableName: 'savings_goals',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    underscored: true,
    freezeTableName: true,
    indexes: [
        {
            name: 'idx_goal_user',
            fields: ['user_id']
        }
    ],
    hooks: {
        beforeUpdate: async (goal, options) => {
            // Recalculate current_amount from contributions
            const totalContributions = await sequelize.models.SavingGoalContribution.sum('amount', {
                where: { goal_id: goal.id }
            });
            goal.current_amount = totalContributions || 0;
        }
    }
});

// Static methods for goal management
SavingGoal.createGoal = async function(goalData) {
    const { user_id, title, target_amount, due_date } = goalData;
    
    // Validate user exists
    const user = await sequelize.models.User.findByPk(user_id);
    if (!user) {
        throw new Error('User not found');
    }
    
    return await this.create({
        user_id,
        title: title.trim(),
        target_amount: parseFloat(target_amount),
        due_date: due_date || null,
        current_amount: 0
    });
};

SavingGoal.getUserGoals = async function(userId, options = {}) {
    const {
        status = 'all', // 'all', 'active', 'completed', 'overdue'
        sortBy = 'created_at',
        sortOrder = 'DESC',
        includeProgress = true
    } = options;

    const whereClause = { user_id: userId };
    const today = new Date().toISOString().split('T')[0];

    // Filter by status
    if (status === 'completed') {
        whereClause[Op.and] = sequelize.literal('current_amount >= target_amount');
    } else if (status === 'active') {
        whereClause[Op.and] = [
            sequelize.literal('current_amount < target_amount'),
            {
                [Op.or]: [
                    { due_date: null },
                    { due_date: { [Op.gte]: today } }
                ]
            }
        ];
    } else if (status === 'overdue') {
        whereClause[Op.and] = [
            sequelize.literal('current_amount < target_amount'),
            { due_date: { [Op.lt]: today } }
        ];
    }

    const goals = await this.findAll({
        where: whereClause,
        order: [[sortBy, sortOrder]]
    });

    if (includeProgress) {
        return goals.map(goal => ({
            ...goal.getPublicInfo(),
            progress: goal.getProgress()
        }));
    }

    return goals.map(goal => goal.getPublicInfo());
};

SavingGoal.getGoalsSummary = async function(userId) {
    const goals = await this.findAll({
        where: { user_id: userId },
        attributes: [
            'id',
            'target_amount',
            'current_amount',
            'due_date',
            [sequelize.literal('CASE WHEN current_amount >= target_amount THEN 1 ELSE 0 END'), 'is_completed']
        ],
        raw: true
    });

    const today = new Date().toISOString().split('T')[0];
    
    const summary = {
        total_goals: goals.length,
        completed_goals: 0,
        active_goals: 0,
        overdue_goals: 0,
        total_target: 0,
        total_saved: 0,
        completion_rate: 0,
        average_progress: 0
    };

    let totalProgress = 0;

    goals.forEach(goal => {
        const targetAmount = parseFloat(goal.target_amount);
        const currentAmount = parseFloat(goal.current_amount);
        const isCompleted = currentAmount >= targetAmount;
        const isOverdue = goal.due_date && goal.due_date < today && !isCompleted;

        summary.total_target += targetAmount;
        summary.total_saved += currentAmount;

        if (isCompleted) {
            summary.completed_goals++;
            totalProgress += 100;
        } else if (isOverdue) {
            summary.overdue_goals++;
            totalProgress += (currentAmount / targetAmount) * 100;
        } else {
            summary.active_goals++;
            totalProgress += (currentAmount / targetAmount) * 100;
        }
    });

    summary.completion_rate = summary.total_goals > 0 ? 
        (summary.completed_goals / summary.total_goals * 100).toFixed(2) : 0;
    
    summary.average_progress = summary.total_goals > 0 ? 
        (totalProgress / summary.total_goals).toFixed(2) : 0;

    return summary;
};

SavingGoal.getUpcomingDeadlines = async function(userId, days = 30) {
    const today = new Date();
    const futureDate = new Date();
    futureDate.setDate(today.getDate() + days);

    return await this.findAll({
        where: {
            user_id: userId,
            due_date: {
                [Op.between]: [
                    today.toISOString().split('T')[0],
                    futureDate.toISOString().split('T')[0]
                ]
            },
            [Op.and]: sequelize.literal('current_amount < target_amount')
        },
        order: [['due_date', 'ASC']]
    });
};

// Instance methods
SavingGoal.prototype.getProgress = function() {
    const percentage = this.target_amount > 0 ? 
        (this.current_amount / this.target_amount * 100) : 0;
    
    const remaining = Math.max(0, this.target_amount - this.current_amount);
    const isCompleted = this.current_amount >= this.target_amount;
    
    let status = 'active';
    let daysRemaining = null;
    let dailyTarget = null;
    
    if (isCompleted) {
        status = 'completed';
    } else if (this.due_date) {
        const today = new Date();
        const dueDate = new Date(this.due_date);
        const timeDiff = dueDate - today;
        daysRemaining = Math.ceil(timeDiff / (1000 * 60 * 60 * 24));
        
        if (daysRemaining < 0) {
            status = 'overdue';
        } else if (daysRemaining > 0) {
            dailyTarget = remaining / daysRemaining;
        }
    }

    return {
        percentage: parseFloat(percentage.toFixed(2)),
        remaining: remaining,
        is_completed: isCompleted,
        status: status,
        days_remaining: daysRemaining,
        daily_target: dailyTarget ? parseFloat(dailyTarget.toFixed(2)) : null,
        completion_date: isCompleted ? this.updated_at : null
    };
};

SavingGoal.prototype.addContribution = async function(amount, transactionId = null) {
    const contribution = await sequelize.models.SavingGoalContribution.create({
        goal_id: this.id,
        user_id: this.user_id,
        transaction_id: transactionId,
        amount: parseFloat(amount)
    });

    // Update current amount
    await this.increment('current_amount', { by: parseFloat(amount) });
    await this.reload();

    return contribution;
};

SavingGoal.prototype.getContributions = async function(options = {}) {
    const { limit = 50, offset = 0 } = options;
    
    return await sequelize.models.SavingGoalContribution.findAll({
        where: { goal_id: this.id },
        include: [{
            model: sequelize.models.Transaction,
            as: 'transaction',
            attributes: ['id', 'description', 'txn_date'],
            required: false
        }],
        order: [['contributed_at', 'DESC']],
        limit,
        offset
    });
};

SavingGoal.prototype.calculateProjection = function() {
    if (!this.due_date) {
        return null;
    }

    const today = new Date();
    const dueDate = new Date(this.due_date);
    const createdDate = new Date(this.created_at);
    
    const totalDays = Math.ceil((dueDate - createdDate) / (1000 * 60 * 60 * 24));
    const elapsedDays = Math.ceil((today - createdDate) / (1000 * 60 * 60 * 24));
    const remainingDays = Math.ceil((dueDate - today) / (1000 * 60 * 60 * 24));
    
    if (remainingDays <= 0) {
        return { status: 'overdue', projection: null };
    }

    const currentRate = elapsedDays > 0 ? this.current_amount / elapsedDays : 0;
    const projectedTotal = currentRate * totalDays;
    const willMeetGoal = projectedTotal >= this.target_amount;

    return {
        status: willMeetGoal ? 'on_track' : 'behind',
        projected_total: parseFloat(projectedTotal.toFixed(2)),
        daily_rate: parseFloat(currentRate.toFixed(2)),
        required_daily_rate: parseFloat((this.target_amount / totalDays).toFixed(2)),
        days_remaining: remainingDays,
        will_meet_goal: willMeetGoal
    };
};

SavingGoal.prototype.getPublicInfo = function() {
    return {
        id: this.id,
        title: this.title,
        target_amount: this.target_amount,
        current_amount: this.current_amount,
        due_date: this.due_date,
        created_at: this.created_at,
        updated_at: this.updated_at
    };
};

SavingGoal.prototype.formatAmount = function(currency = 'USD') {
    return {
        target: new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency
        }).format(this.target_amount),
        current: new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: currency
        }).format(this.current_amount)
    };
};

export default SavingGoal;