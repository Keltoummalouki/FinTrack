import { body, validationResult } from 'express-validator';
import User from '../models/User.js';

const wantsJson = (req) => req.headers['content-type']?.includes('application/json') || req.is('json');

export const register = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            if (wantsJson(req)) {
                return res.status(400).json({
                    success: false,
                    message: 'Validation Errors',
                    errors: errors.array()
                });
            }

            return res.render('layouts/main', {
                title: 'Register - FinTrack',
                error: 'Invalid Data: ' + errors.array().map(e => e.msg || e.message).join(", "),
                formData: req.body,
                body: await new Promise((resolve, reject) => {
                    res.render('auth/register', { formData: req.body }, (err, html) => {
                        if (err) return reject(err);
                        resolve(html);
                    });
                })
            });
        }

        const { name, email, password, currency, avatar_url } = req.body;

        const existingUser = await User.findOne({
            where: { email: email.toLowerCase().trim() }
        });

        if (existingUser) {
            if (wantsJson(req)) {
                return res.status(409).json({
                    success: false,
                    message: 'User with this email already exists',
                });
            }

            return res.render('layouts/main', {
                title: 'Register - FinTrack',
                error: 'User with this email already exists',
                formData: req.body,
                body: await new Promise((resolve, reject) => {
                    res.render('auth/register', { formData: req.body }, (err, html) => {
                        if (err) return reject(err);
                        resolve(html);
                    });
                })
            });
        }

        const newUser = await User.createUser({
            name, email, password, currency, avatar_url
        });

        req.session.userId = newUser.id;
        req.session.isAuthenticated = true;

        if (wantsJson(req)) {
            return res.status(201).json({
                success: true,
                message: 'Registration successful',
                user: newUser.getPublicInfo()
            });
        }

        return res.redirect('/dashboard');

    } catch (error) {
        console.error('Error while registering:', error);

        if (wantsJson(req)) {
            return res.status(500).json({
                success: false,
                message: 'Internal Server Error'
            });
        }

        return res.render('layouts/main', {
            title: 'Register - FinTrack',
            error: 'Internal Server Error',
            formData: req.body,
            body: await new Promise((resolve, reject) => {
                res.render('auth/register', { formData: req.body }, (err, html) => {
                    if (err) return reject(err);
                    resolve(html);
                });
            })
        });
    }
};

export const login = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            if (wantsJson(req)) {
                return res.status(400).json({ success: false, message: 'Validation Errors', errors: errors.array() });
            }

            return res.render('layouts/main', {
                title: 'Connexion - FinTrack',
                error: 'Invalid Data',
                formData: req.body,
                body: await new Promise((resolve, reject) => {
                    res.render('auth/login', { formData: req.body }, (err, html) => {
                        if (err) return reject(err);
                        resolve(html);
                    });
                })
            });
        }

        const { email, password } = req.body;

        const user = await User.findOne({ where: { email: email.toLowerCase().trim() } });

        if (!user || !(await user.checkPassword(password))) {
            if (wantsJson(req)) {
                return res.status(401).json({ success: false, message: 'Incorrect Email or Password' });
            }

            return res.render('layouts/main', {
                title: 'Connexion - FinTrack',
                error: 'Email ou mot de passe incorrect',
                formData: req.body,
                body: await new Promise((resolve, reject) => {
                    res.render('auth/login', { formData: req.body }, (err, html) => {
                        if (err) return reject(err);
                        resolve(html);
                    });
                })
            });
        }

        req.session.userId = user.id;
        req.session.isAuthenticated = true;

        if (wantsJson(req)) {
            return res.json({ success: true, message: 'Connection successful', user: user.getPublicInfo() });
        }

        return res.redirect('/dashboard');

    } catch (error) {
        console.error('Erreur connexion:', error);

        if (wantsJson(req)) {
            return res.status(500).json({
                success: false,
                message: 'Erreur interne du serveur'
            });
        }

        return res.render('layouts/main', {
            title: 'Connexion - FinTrack',
            error: 'Une erreur est survenue',
            formData: req.body,
            body: await new Promise((resolve, reject) => {
                res.render('auth/login', { formData: req.body }, (err, html) => {
                    if (err) return reject(err);
                    resolve(html);
                });
            })
        });
    }
};

export const logout = (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            if (wantsJson(req)) {
                return res.status(500).json({ success: false, message: 'Error while logging out' });
            }
            return res.status(500).send('Error while logging out');
        }

        if (wantsJson(req)) {
            return res.json({ success: true, message: 'Logout successful' });
        }

        return res.redirect('/');
    });
};

export const getCurrentUser = async (req, res) => {
    try {
        const user = await User.findByPk(req.userId);

        if (!user) {
            return res.status(404).json({ success: false, message: 'User not found' });
        }

        return res.json({ success: true, user: user.getPublicInfo() });
    } catch (error) {
        console.error("Error retrieving user: ", error);
        return res.status(500).json({ success: false, message: 'Internal Server Error' });
    }
};
