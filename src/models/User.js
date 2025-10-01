import { DataTypes } from "sequelize";
import sequelize from "../config/sequelize.js";
import bcrypt from 'bcryptjs';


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

    User.prototype.checkPassword = async function (plainPassword) {
        return await bcrypt.compare(plainPassword, this.password_hash) // compare return true/false
    }

    User.prototype.getPublicInfo = function() {
        return {
            id: this.id,
            name: this.name,
            email: this.email,
            currency: this.currency,
            avatar_url: this.avatar_url,
            created_at: this.created_at,
            updated_at: this.updated_at
        };
}

    User.createUser = async function (userData) {
        const { name, email, password, currency, avatar} = userData;

        return await this.create({
            name: name.trim(), // remove whitespace both sides
            email: email.toLowerCase().trim(), // remove whiteSpaces from both sides
            password_hash: password,
            currency: currency || 'MAD',
            avatar_url: avatar || null
        });

    };

export default User;
