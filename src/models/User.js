import { DataTypes } from "sequelize";
import sequelize from "../config/sequelize.js";


// define() -> (modelName, attributes, options)
const User = sequelize.define('User', { 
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
    email: {
        type: DataTypes.STRING(199),
        allowNull: false,
        unique: true,
        validate: {
            isEmail: true,
            notEmpty: true
        }
    },
    password_hash:{
        type: DataTypes.STRING(255),
        allowNull: false,
        validate: {
            len: [6, 255],
            notEmpty: true
        }
    },
    currency: {
        type: DataTypes.CHAR(3),
        defaultValue: 'MAD',
        validate: {
            isIn: [ ['USD', 'EUR', 'GBP', 'JPY', 'CNY', 'CHF', 'CAD', 'AUD', 'NZD', 'MAD', 'DZD', 'TND', 'SAR', 'AED', 'EGP', 'INR', 'BRL', 'MXN', 'ZAR', 'TRY', 'RUB', 'KRW']],
            len: [3,3]
        }
    },
    avatar_url: {
        type: DataTypes.STRING(255),
        allowNull: true,
        validate: {
            isUrl: {
                require_protocol: true
            }
        }
    }
}, {
    tableName: 'users',
    timestamps: true, // to create createdAt/updatedAt
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    underscored:true, // convert camelCase -> snake_case
    freezeTableName: true // TableName stays exactly -> modelName bcs Sequelize auto pluralizes tableName
});


export default User;
