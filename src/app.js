import express from "express";
import session from "express-session";
import sequelize from "./config/sequelize.js";
import methodOverride from 'method-override';
import path from 'path';
import { fileURLToPath } from "url";
import expressLayouts from 'express-ejs-layouts';

import User from './models/User.js';
import Category from "./models/Category.js";
import Budget from "./models/Budget.js";
import Transaction from "./models/Transaction.js";
import SavingGoal from "./models/SavingGoal.js";
import SavingGoalContribution from "./models/SavingGoalContribution.js";

import authRoutes from './routes/auth.js';    
import viewRoutes from './routes/views.js';
import apiRoutes from './routes/api/index.js'; 

const app = express();


app.use(express.json()); // use() : Register middleware
app.use(express.urlencoded({ extended: true }));

// current fileName -> full path
const __filename = fileURLToPath(import.meta.url); // import.meta.url: URL of the current module
// current folder -> full path
const __dirname = path.dirname(__filename); // path.dirname: func returns parentDirectory(folder) of a file.

app.use(expressLayouts);
app.set('layout', './layouts/main'); // Set app config
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.static(path.join(__dirname, '../public')));

app.use(session({
    secret: process.env.SESSION_SECRET || '476f313f125524231d486a460362ff2fd8a7ff52e34f21910250eaadee9b7919',
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: false,
        maxAge: 24 * 60 * 60 * 1000
    }
}));

app.use(methodOverride('_method'));

// debug Middleware
app.use((req, res, next) => {
    console.log(`📍 ${req.method} ${req.path}`);
    next();
});


app.use('/api/auth', authRoutes);     // Routes d'authentification
app.use('/api', apiRoutes);           // NOUVEAU: Routes API
app.use('/', viewRoutes);             // Routes des vues

const initDatabase = async () => {
    try {
        console.log('🔍 Initialisation de la base de données...');
        
        await sequelize.authenticate();
        console.log('✅ Connexion MySQL établie');
        
        console.log('📋 Modèles définis:', Object.keys(sequelize.models));
        
        await sequelize.sync({ 
            force: false,
            alter: true
        });
        console.log('✅ Tables synchronisées');
        
    } catch (error) {
        console.error('❌ Erreur initialisation DB:', error.message);
    }
};

await initDatabase();

export default app;