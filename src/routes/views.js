import express from 'express';
import { requireAuth } from '../middlewares/auth.js';
import dashboardRoutes from './views/dashboard.js';

const router = express.Router();

router.get('/', (req, res) => {
    if (req.session.userId) {
        return res.redirect('/dashboard');
    }
    
    res.render('pages/home', {
        title: 'Welcome to FinTrack',
        user: null,
        activePage: 'home'
    });
});

router.get('/login', (req, res) => {
    if (req.session.userId) {
        return res.redirect('/dashboard');
    }
    
    res.render('auth/login', {
        title: 'Login - FinTrack',
        user: null,
        activePage: 'login'
    });
});

router.get('/register', (req, res) => {
    if (req.session.userId) {
        return res.redirect('/dashboard');
    }
    
    res.render('auth/register', {
        title: 'Register - FinTrack',
        user: null,
        activePage: 'register'
    });
});

router.get('/profile', requireAuth, (req, res) => {
    res.render('pages/profile', {
        title: 'Profile - FinTrack',
        user: req.user,
        activePage: 'profile'
    });
});

router.use('/dashboard', dashboardRoutes);

router.get('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Error destroying session:', err);
        }
        res.redirect('/');
    });
});

export default router;