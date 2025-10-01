import express from 'express';
import { requireAuth, requireGuest } from '../middlewares/auth.js';

const router = express.Router();

// globals var Middleware  
router.use((req, res, next) => {
    res.locals.messages = req.session?.messages || {}; 
    res.locals.user = res.locals.currentUser;
    res.locals.scripts = [];
    
    if (req.session?.messages) {
        delete req.session.messages;
    }
    
    next();
});

router.get('/', requireGuest, (req, res) => {
    res.render('pages/home', {  
        title: 'Accueil - FinTrack',
        pageTitle: 'Bienvenue sur FinTrack'
    });
});

router.get('/register', requireGuest, (req, res) => {
    res.render('auth/register', {  
        title: 'Inscription - FinTrack',
        pageTitle: 'Créer un compte'
    });
});

router.get('/login', requireGuest, (req, res) => {
    res.render('auth/login', {   
        title: 'Connexion - FinTrack',
        pageTitle: 'Se connecter',
        redirectUrl: req.query.redirect || '/'
    });
});

router.get('/dashboard', requireAuth, (req, res) => {
    res.render('pages/dashboard', {  
        title: 'Dashboard - FinTrack',
        pageTitle: 'Tableau de bord'
    });
});

router.get('/profile', requireAuth, (req, res) => {
    res.render('pages/profile', {  
        title: 'Profile - FinTrack',
        pageTitle: 'Profile'
    });
});

export default router;