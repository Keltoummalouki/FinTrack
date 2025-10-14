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
});

export default SavingGoal;