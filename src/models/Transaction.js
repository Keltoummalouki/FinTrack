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
});

export default Transaction;