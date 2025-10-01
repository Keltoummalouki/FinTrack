import sequelize from "./src/config/sequelize.js";
import dotenv from "dotenv"

dotenv.config();

const testSequelize = async () =>{

    console.log("Testing Sequelize connection");
    console.log("Configuration utilisée");
    console.log(`   - Database ${process.env.DB_NAME}`);      
    console.log(`   - Host ${process.env.DB_HOST}`);          
    console.log(`   - Port ${process.env.DB_PORT}`);          
    console.log(`   - User ${process.env.DB_USER}`);   
    console.log(`   - Password ${'*'.repeat(process.env.DB_PASSWORD?.length || 0)}`); 
    
        await sequelize.authenticate();
        console.log('✅ Authentication successful!');
};

testSequelize();