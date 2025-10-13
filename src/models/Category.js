import { DataTypes } from "sequelize";
import sequelize from "../config/sequelize.js";


// define() -> (modelName, attributes, options)
const Category = sequelize.define('Category', {
    id: {
        type: DataTypes.BIGINT.UNSIGNED,
        primaryKey: true,
        autoIncrement: true
    },
    name: {
        type: DataTypes.STRING(100),
        allowNull: false,
        validate: {
            len: [2, 100],
            notEmpty: true,
        }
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
    user_id: {
        type: DataTypes.BIGINT.UNSIGNED,
        allowNull: false,
        references: {
            model: 'users',
            key: 'id'
        },
        onDelete: 'CASCADE',
        onUpdate: 'CASCADE'
    }
}, {
    tableName: 'categories',
    timestamps: true, // to use createdAt/updatedAt
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    underscored:true, // convert camelCase -> snake_case
    freezeTableName: true // TableName stays exactly -> modelName bcs Sequelize auto pluralizes tableName
});

Category.getDefaultCategories = function() {
    return {
        income: [
            { name: 'Salary' },
            { name: 'Freelance' },
            { name: 'Investment'},
            { name: 'Business'},
            { name: 'Rental' },
            { name: 'Other Income'}
        ],
        expense: [
            { name: 'Food & Dining' },
            { name: 'Transportation' },
            { name: 'Shopping'},
            { name: 'Entertainment' },
            { name: 'Bills & Utilities' },
            { name: 'Healthcare' },
            { name: 'Education' },
            { name: 'Travel' },
            { name: 'Housing' },
            { name: 'Insurance' },
            { name: 'Savings' },
            { name: 'Other Expenses' }
        ]
    };
};

Category.createDefaultCategories = async function(userId) {
    const defaultCategories = this.getDefaultCategories();
    const categories = [];
    
    for (const cat of defaultCategories.income) {
        categories.push({
            ...cat,
            type: 'income',
            user_id: userId
        });
    }
    
    for (const cat of defaultCategories.expense) {
        categories.push({
            ...cat,
            type: 'expense',
            user_id: userId
        });
    }
    
    return await this.bulkCreate(categories); // bulkCreate: Sequelize method insert multiple records at once -> database
};


Category.getUserCategories = async function(userId, type = null) {
    //  Condition to getData
    const whereClause = {
        user_id: userId,
        is_active: true
    };
    
    if (type) {
        whereClause.type = type;
    }
    
    return await this.findAll({
        //  Condition to getData
        where: whereClause,
        order: [['name', 'ASC']]
    });
};

Category.prototype.getPublicInfo = function() {
    return {
        id: this.id,
        name: this.name,
        type: this.type,
        icon: this.icon,
        color: this.color,
        description: this.description,
        is_active: this.is_active,
        created_at: this.created_at,
        updated_at: this.updated_at
    };
};

export default Category;