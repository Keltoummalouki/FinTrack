import express from 'express';
import { validationResult, body } from 'express-validator';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';

const router = express.Router();

router.use((req, res, next) => {
    console.log(`🔍 Route auth: ${req.method} ${req.path}`);
    console.log('📦 Body:', req.body);
    next();
});

router.get('/test', (req, res) => {
    console.log('✅ Route test auth appelée !');
    res.json({ 
        message: 'Routes auth fonctionnent !', 
        timestamp: new Date().toISOString(),
        method: req.method,
        path: req.path
    });
});

const registerValidation = [
    body('name')
        .trim()
        .isLength({ min: 2, max: 100 })
        .withMessage('Le nom doit contenir entre 2 et 100 caractères'),
    body('email')
        .trim()
        .isEmail()
        .withMessage('Email invalide'),
    body('password')
        .isLength({ min: 6 })
        .withMessage('Le mot de passe doit contenir au moins 6 caractères')
];

router.post('/register', registerValidation, async (req, res) => {
    console.log('🚀 INSCRIPTION DÉMARRÉE !');
    console.log('📦 Données:', req.body);
    
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            console.log('❌ Erreurs validation:', errors.array());
            return res.status(400).json({
                success: false,
                message: 'Données invalides',
                errors: errors.array()
            });
        }

        const { name, email, password, currency } = req.body;

        const existingUser = await User.findOne({
            where: { email: email.toLowerCase().trim() }
        });

        if (existingUser) {
            console.log('❌ Email déjà utilisé');
            return res.status(409).json({
                success: false,
                message: 'Cet email est déjà utilisé'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        
        const newUser = await User.create({
            name: name.trim(),
            email: email.toLowerCase().trim(),
            password_hash: hashedPassword,
            currency: currency || 'MAD'
        });

        console.log('✅ UTILISATEUR CRÉÉ !', {
            id: newUser.id,
            name: newUser.name,
            email: newUser.email
        });

        req.session.isAuthenticated = true;
        req.session.userId = newUser.id;

        return res.status(201).json({
            success: true,
            message: 'Compte créé avec succès',
            user: {
                id: newUser.id,
                name: newUser.name,
                email: newUser.email,
                currency: newUser.currency
            },
            redirect: '/dashboard'
        });

    } catch (error) {
        console.error('❌ ERREUR INSCRIPTION:', error);
        return res.status(500).json({
            success: false,
            message: 'Erreur serveur',
            error: error.message
        });
    }
});

router.post('/login', async (req, res) => {
    console.log('🔐 CONNEXION DÉMARRÉE !');
    console.log('📦 Données reçues:', req.body);
    
    try {
        const { email, password } = req.body;

        console.log('🔍 Recherche utilisateur avec email:', email);
        
        const user = await User.findOne({
            where: { email: email.toLowerCase().trim() }
        });

        if (!user) {
            console.log('❌ UTILISATEUR NON TROUVÉ pour email:', email);
            
            const allUsers = await User.findAll({ attributes: ['id', 'email'] });
            console.log('📋 Emails en base:', allUsers.map(u => u.email));
            
            return res.status(401).json({
                success: false,
                message: 'Email ou mot de passe incorrect'
            });
        }

        console.log('✅ UTILISATEUR TROUVÉ:', {
            id: user.id,
            email: user.email,
            name: user.name
        });

        console.log('🔒 Vérification mot de passe...');
        console.log('📝 Mot de passe fourni:', password);
        console.log('🗝️  Hash en base:', user.password_hash);
        console.log('🔍 Type du hash:', typeof user.password_hash);
        console.log('🔍 Longueur du hash:', user.password_hash?.length);

        const isPasswordValid = await bcrypt.compare(password, user.password_hash);
        console.log('🔓 Résultat comparaison bcrypt:', isPasswordValid);

        if (!isPasswordValid) {
            console.log('❌ MOT DE PASSE INCORRECT');
            
            console.log('🧪 Test de hashage avec le mot de passe fourni...');
            const testHash = await bcrypt.hash(password, 10);
            console.log('🧪 Nouveau hash généré:', testHash);
            const testCompare = await bcrypt.compare(password, testHash);
            console.log('🧪 Test comparaison:', testCompare);
            
            return res.status(401).json({
                success: false,
                message: 'Email ou mot de passe incorrect'
            });
        }

        req.session.isAuthenticated = true;
        req.session.userId = user.id;

        console.log('✅ CONNEXION RÉUSSIE !');

        return res.json({
            success: true,
            message: 'Connexion réussie',
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            },
            redirect: '/dashboard'
        });

    } catch (error) {
        console.error('❌ ERREUR CONNEXION:', error);
        return res.status(500).json({
            success: false,
            message: 'Erreur serveur',
            error: error.message
        });
    }
});

export default router;