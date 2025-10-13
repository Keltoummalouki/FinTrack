import 'dotenv/config';
import { DataTypes } from 'sequelize';
import sequelize from './src/config/sequelize.js';

(async () => {
  console.log('Testing Sequelize with env:', {
    DB_HOST: process.env.DB_HOST,
    DB_PORT: process.env.DB_PORT,
    DB_NAME: process.env.DB_NAME,
    DB_USER: process.env.DB_USER
  });

  try {
    await sequelize.authenticate();
    console.log('✅ authenticate() OK');

    const [rows] = await sequelize.query('SELECT VERSION() AS version, NOW() AS now, DATABASE() AS db, USER() AS user');
    console.log('✅ Raw query OK:', rows[0]);

    const Ping = sequelize.define('ConnTest', {
      name: { type: DataTypes.STRING(64), allowNull: false }
    }, { tableName: 'zz_conn_test', timestamps: false, freezeTableName: true });

    await Ping.sync(); // crée si absent
    await Ping.create({ name: 'ok ' + new Date().toISOString() });
    const count = await Ping.count();
    console.log('✅ Insert/Count OK. rows:', count);

    console.log('🎉 Sequelize connection test passed');
  } catch (e) {
    const orig = e.original || e.parent || e;
    console.error('❌ Sequelize ERROR:', {
      name: e.name,
      message: e.message,
      code: orig?.code,
      errno: orig?.errno,
      sqlState: orig?.sqlState,
      address: orig?.address,
      port: orig?.port
    });
    process.exitCode = 1;
  } finally {
    await sequelize.close().catch(() => {});
  }
})();