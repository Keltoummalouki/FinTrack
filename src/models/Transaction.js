import { DataTypes } from "sequelize";
import sequelize from "../config/sequelize.js";


// define() -> (modelName, attributes, options)
const Transaction = sequelize.define('Transaction', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true
    },
    type: {
        type: DataTypes.ENUM('income', 'expense'),
        allowNull: false,
        validate: {
            notEmpty: true,
            isIn: {
                args: [['income', 'expense']],
                msg: 'Type must be either income or expense'
            }
        }
    },
    amount: {
        type: DataTypes.DECIMAL(12, 2),
        allowNull: false,
        validate: {
            notEmpty: true,
            min: {
                args: [0.01],
                msg: 'Amount must be greater than 0'
            },
            isDecimal: {
                msg: 'Amount must be a valid decimal number'
            }
        },
        get() {
            const value = this.getDataValue('amount');
            return value ? parseFloat(value) : 0;
        }
    },
    description: {
        type: DataTypes.STRING(255),
        allowNull: true,
        validate: {
            len: [0, 255]
        }
    },
    txn_date: {
        type: DataTypes.DATEONLY,
        allowNull: false,
        validate: {
            notEmpty: true,
            isDate: {
                msg: 'Transaction date must be a valid date'
            },
            isNotFuture(value) {
                if (new Date(value) > new Date()) {
                    throw new Error('Transaction date cannot be in the future');
                }
            }
        },
        defaultValue: DataTypes.NOW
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
        allowNull: true, 
        references: {
            model: 'categories',
            key: 'id'
        },
        onDelete: 'SET NULL',
        onUpdate: 'CASCADE'
    }
}, {
    tableName: 'transactions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    underscored: true, // convert camelCase -> snake_case
    freezeTableName: true, // TableName stays exactly -> modelName bcs Sequelize auto pluralizes tableName
    indexes: [
        {
            name: 'idx_txn_user_date',
            fields: ['user_id', 'txn_date']
        },
        {
            name: 'idx_txn_category',
            fields: ['category_id']
        },
        {
            name: 'idx_txn_type',
            fields: ['type']
        }
    ]
});

Transaction.getUserTransactions = async function(userId, options = {}) {
    const {
        type = null,
        categoryId = null,
        startDate = null,
        endDate = null,
        limit = 100,
        offset = 0,
        orderBy = 'txn_date',
        orderDirection = 'DESC'
    } = options;

    const whereClause = { user_id: userId };
    
    if (type) whereClause.type = type;
    if (categoryId) whereClause.category_id = categoryId;
    
    if (startDate || endDate) {
        whereClause.txn_date = {};
        if (startDate) whereClause.txn_date[sequelize.Op.gte] = startDate;
        if (endDate) whereClause.txn_date[sequelize.Op.lte] = endDate;
    }

    return await this.findAndCountAll({
        where: whereClause,
        include: [{
            model: sequelize.models.Category,
            as: 'category',
            attributes: ['id', 'name', 'icon', 'color']
        }],
        order: [[orderBy, orderDirection]],
        limit,
        offset
    });
};

Transaction.getUserSummary = async function(userId, period = 'month') {
    const { Op } = sequelize;
    let dateFilter;
    
    const now = new Date();
    const startOfPeriod = new Date();
    
    switch (period) {
        case 'week':
            startOfPeriod.setDate(now.getDate() - 7);
            break;
        case 'month':
            startOfPeriod.setMonth(now.getMonth() - 1);
            break;
        case 'year':
            startOfPeriod.setFullYear(now.getFullYear() - 1);
            break;
        default:
            startOfPeriod.setMonth(now.getMonth() - 1);
    }

    dateFilter = {
        txn_date: {
            [Op.gte]: startOfPeriod.toISOString().split('T')[0], // toISOString(string ISO standard(2025-09-30T14:15:00.000Z))
            [Op.lte]: now.toISOString().split('T')[0]
        }
    };

    const [income, expense] = await Promise.all([
        this.findAll({
            where: {
                user_id: userId,
                type: 'income',
                ...dateFilter
            },
            attributes: [
                [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            raw: true
        }),
        this.findAll({
            where: {
                user_id: userId,
                type: 'expense',
                ...dateFilter
            },
            attributes: [
                [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
                [sequelize.fn('COUNT', sequelize.col('id')), 'count']
            ],
            raw: true
        })
    ]);

    const incomeTotal = parseFloat(income[0]?.total || 0);
    const expenseTotal = parseFloat(expense[0]?.total || 0);
    const balance = incomeTotal - expenseTotal;

    return {
        period,
        income: {
            total: incomeTotal,
            count: parseInt(income[0]?.count || 0)
        },
        expense: {
            total: expenseTotal,
            count: parseInt(expense[0]?.count || 0)
        },
        balance,
        savings_rate: incomeTotal > 0 ? ((balance / incomeTotal) * 100).toFixed(2) : 0
    };
};

Transaction.getExpensesByCategory = async function(userId, period = 'month') {
    const { Op } = sequelize;
    const now = new Date();
    const startOfPeriod = new Date();
    
    switch (period) {
        case 'week':
            startOfPeriod.setDate(now.getDate() - 7);
            break;
        case 'month':
            startOfPeriod.setMonth(now.getMonth() - 1);
            break;
        case 'year':
            startOfPeriod.setFullYear(now.getFullYear() - 1);
            break;
        default:
            startOfPeriod.setMonth(now.getMonth() - 1);
    }

    return await this.findAll({
        where: {
            user_id: userId,
            type: 'expense',
            txn_date: {
                [Op.gte]: startOfPeriod.toISOString().split('T')[0],
                [Op.lte]: now.toISOString().split('T')[0]
            }
        },
        include: [{
            model: sequelize.models.Category,
            as: 'category',
            attributes: ['id', 'name', 'icon', 'color']
        }],
        attributes: [
            'category_id',
            [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
            [sequelize.fn('COUNT', sequelize.col('Transaction.id')), 'count']
        ],
        group: ['category_id', 'category.id'],
        order: [[sequelize.fn('SUM', sequelize.col('amount')), 'DESC']]
    });
};

Transaction.getMonthlyTrends = async function(userId, months = 6) {
    const { Op } = sequelize;
    const endDate = new Date();
    const startDate = new Date();
    startDate.setMonth(endDate.getMonth() - months);

    return await this.findAll({
        where: {
            user_id: userId,
            txn_date: {
                [Op.gte]: startDate.toISOString().split('T')[0],
                [Op.lte]: endDate.toISOString().split('T')[0]
            }
        },
        attributes: [
            [sequelize.fn('DATE_FORMAT', sequelize.col('txn_date'), '%Y-%m'), 'month'],
            'type',
            [sequelize.fn('SUM', sequelize.col('amount')), 'total'],
            [sequelize.fn('COUNT', sequelize.col('id')), 'count']
        ],
        group: [
            sequelize.fn('DATE_FORMAT', sequelize.col('txn_date'), '%Y-%m'),
            'type'
        ],
        order: [
            [sequelize.fn('DATE_FORMAT', sequelize.col('txn_date'), '%Y-%m'), 'ASC'],
            ['type', 'ASC']
        ],
        raw: true
    });
};

Transaction.createTransaction = async function(transactionData) {
    const { user_id, category_id, type, amount, description, txn_date } = transactionData;
    
    // Validate category belongs to user
    if (category_id) {
        const category = await sequelize.models.Category.findOne({
            where: {
                id: category_id,
                user_id: user_id,
                is_active: true
            }
        });
        
        if (!category) {
            throw new Error('Invalid category for this user');
        }
        
        if (category.type !== type) {
            throw new Error('Transaction type must match category type');
        }
    }
    
    return await this.create({
        user_id,
        category_id,
        type,
        amount: parseFloat(amount),
        description: description?.trim() || null,
        txn_date: txn_date || new Date().toISOString().split('T')[0]
    });
};

Transaction.updateTransaction = async function(id, userId, updateData) {
    const transaction = await this.findOne({
        where: { id, user_id: userId }
    });
    
    if (!transaction) {
        throw new Error('Transaction not found');
    }
    
    // Validate category if provided
    if (updateData.category_id) {
        const category = await sequelize.models.Category.findOne({
            where: {
                id: updateData.category_id,
                user_id: userId,
                is_active: true
            }
        });
        
        if (!category) {
            throw new Error('Invalid category');
        }
        
        if (updateData.type && category.type !== updateData.type) {
            throw new Error('Transaction type must match category type');
        }
    }
    
    return await transaction.update(updateData);
};

Transaction.deleteTransaction = async function(id, userId) {
    const result = await this.destroy({
        where: { id, user_id: userId }
    });
    
    if (result === 0) {
        throw new Error('Transaction not found');
    }
    
    return true;
};

Transaction.prototype.getPublicInfo = function() { // Instance methods
    return {
        id: this.id,
        type: this.type,
        amount: this.amount,
        description: this.description,
        txn_date: this.txn_date,
        category_id: this.category_id,
        category: this.category ? {
            id: this.category.id,
            name: this.category.name,
            icon: this.category.icon,
            color: this.category.color
        } : null,
        created_at: this.created_at,
        updated_at: this.updated_at
    };
};

Transaction.prototype.formatAmount = function(currency = 'USD') {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: currency
    }).format(this.amount);
};

Transaction.prototype.isRecent = function(days = 7) {
    const daysDiff = Math.ceil((new Date() - new Date(this.txn_date)) / (1000 * 60 * 60 * 24));
    return daysDiff <= days;
};

export default Transaction;