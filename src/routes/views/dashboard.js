import express from 'express';
import { requireAuth } from '../../middlewares/auth.js';

const router = express.Router();

router.use(requireAuth);

router.get('/', async (req, res) => {
    try {
        res.render('pages/dashboard', {
            title: 'Dashboard - FinTrack',
            user: req.user,
            activePage: 'dashboard'
        });
    } catch (error) {
        console.error('Erreur chargement dashboard:', error);
        res.status(500).render('pages/error', {
            title: 'Erreur - FinTrack',
            message: 'Impossible de charger le dashboard',
            user: req.user,
            activePage: 'error'
        });
    }
});

router.get('/transactions', async (req, res) => {
    try {
        res.render('pages/transactions', {
            title: 'Transactions - FinTrack',
            user: req.user,
            activePage: 'transactions'
        });
    } catch (error) {
        console.error('Erreur chargement transactions:', error);
        res.status(500).render('pages/error', {
            title: 'Erreur - FinTrack',
            message: 'Impossible de charger les transactions',
            user: req.user,
            activePage: 'error'
        });
    }
});

router.get('/categories', async (req, res) => {
    try {
        res.render('pages/categories', {
            title: 'Catégories - FinTrack',
            user: req.user,
            activePage: 'categories'
        });
    } catch (error) {
        console.error('Erreur chargement catégories:', error);
        res.status(500).render('pages/error', {
            title: 'Erreur - FinTrack',
            message: 'Impossible de charger les catégories',
            user: req.user,
            activePage: 'error'
        });
    }
});

router.get('/budgets', async (req, res) => {
    try {
        res.render('pages/budgets', {
            title: 'Budgets - FinTrack',
            user: req.user,
            activePage: 'budgets'
        });
    } catch (error) {
        console.error('Erreur chargement budgets:', error);
        res.status(500).render('pages/error', {
            title: 'Erreur - FinTrack',
            message: 'Impossible de charger les budgets',
            user: req.user,
            activePage: 'error'
        });
    }
});

router.get('/savings', async (req, res) => {
    try {
        res.render('pages/savings', {
            title: 'Objectifs d\'Épargne - FinTrack',
            user: req.user,
            activePage: 'savings'
        });
    } catch (error) {
        console.error('Erreur chargement épargne:', error);
        res.status(500).render('pages/error', {
            title: 'Erreur - FinTrack',
            message: 'Impossible de charger les objectifs d\'épargne',
            user: req.user,
            activePage: 'error'
        });
    }
});

export default router;