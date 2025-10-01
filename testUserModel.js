import sequelize from './src/config/sequelize.js';
import User from './src/models/User.js';

const testUserModel = async () => {
  try {
    console.log('🔄 Testing User model...');
    
    await sequelize.sync({ alter: true }); 
    console.log('✅ Model synchronized');
    
    await sequelize.close();
    console.log('✅ User model test passed!');
    
  } catch (error) {
    console.error('❌ Model test failed:', error.message);
  }
};

testUserModel();