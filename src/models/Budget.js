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
});

export default Budget;