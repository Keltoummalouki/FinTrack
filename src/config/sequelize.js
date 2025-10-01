import { Sequelize } from "sequelize";
import dotenv from "dotenv";

dotenv.config(); 

const sequelize = new Sequelize(
    process.env.DB_NAME,
    process.env.DB_USER,
    process.env.DB_PASSWORD,
    {
        host: process.env.DB_HOST,
        port: process.env.DB_PORT,
        dialect: 'mysql',
        
        // Logging conditionnel (moins de bruit en production)
        logging: process.env.NODE_ENV === 'development' ? console.log : false,
        
        pool: {
            max: 5,
            min: 0,
            acquire: 30000,
            idle: 10000,
        },
        
        // Gestion d'erreurs réseau
        retry: {
            match: [/ETIMEDOUT/, /EHOSTUNREACH/, /ECONNRESET/, /ECONNREFUSED/, /ENOTFOUND/],
            max: 3
        },
        
        timezone: '+01:00',
        
        define: {
            timestamps: true,
            freezeTableName: true,
            charset: 'utf8mb4',
            collate: 'utf8mb4_unicode_ci'
        }
    }
);

export const testConnection = async () => {
    try {
        await sequelize.authenticate();
        console.log('✅ Connexion MySQL réussie');
        return true;
    } catch (error) {
        console.error('❌ Erreur MySQL:', error.message);
                if (error.message.includes('ENOTFOUND')) {
            console.log('💡 Vérifiez DB_HOST dans .env (localhost)');
        } else if (error.message.includes('ECONNREFUSED')) {
            console.log('💡 Démarrez MySQL: npm run db:up');
        }
        
        return false;
    }
};

export default sequelize;