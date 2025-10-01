import { body, validationResult } from 'express-validator';
import User from '../models/User.js';

export const register = async (req, res) => {
    try {
        const errors = validationResult(req);
        if(!RegisterResult.isEmpty()) {
            if (req.headers['content-type']?.includes('application/json')) {
                return res.status(400).json({
                    success : false,
                    message : 'Validation Errors',
                    errors : errors.array()
                });
            }

            // register form handel errors
            return res.render('layout/main', {
                title : 'Register - FinTrack',
                error: 'invalide Data : ' + errors.array().map(e => e.message).join(", "),
                FormData: req.body,
                body: res.render('auth/register', { FormData: req.body }, (err, html) => {
                    if(err) throw err;
                    return html;
                })
            });
        }

        const { name, email, password, currency, avatar_url } = req.body;

        const existingUser = await User.findOne({
            where : { email: email.toLowerCase().trim() }
        });

        if(existingUser) {
            if (req.headers['content-type']?.includes('application/json')) {
                return res.status(409).json({
                    success: false,
                    message: 'User with this email already exists',
                });
            }

            return res.render('layouts/main', {
                title: 'Register - FinTrack',
                error: 'User with this email already exists',
                formData: req.body,
                body: res.render('auth/register', { formData: req.body }, (err, html) => {
                    if (err) throw err;
                    return html;
                })
            });
        }

        const NewUser = await User.createUser({
            name, email, password, currency, avatar_url
        });

        req.session.userId = NewUser.id;
        req.session.isAuthenticated = true

        if (req.headers['content-type']?.includes('application/json')) {
            res.status(201).json({
                success: true,
                message: 'Registration successful',
                user: newUser.getPublicInfo()
            });
        }

        res.redirect('/dashboard');

    }catch (error){
        console.error('Error while registering:' , error);

        if (req.headers['content-type']?.includes('application/json')) {
            return res.status(409).json({
                success: false,
                message: 'This email is already in use'
            });
        }

        res.render('layouts/main', {
            title: 'Register - FinTrack',
            error: 'Internal Server Error',
            formData: req.body,
            body: res.render('auth/register', { formData: req.body }, (err, html) => {
                if (err) throw err;
                return html;
            })
        });
    }
};

export const login = async (req, res) => {
    try {
        const errors = validationResult(req);
        if(!errors.isEmpty()){
            if (req.headers['content-type']?.includes('application/json')) {
                return res.status(400).json({
                    success: false,
                    message: 'validation Errors',
                    errors: errors.array()
                });
            }
            
            return res.render('layouts/main', {
                title: 'Connexion - FinTrack',
                error: 'Invalid Data',
                formData: req.body,
                body: res.render('auth/login', { formData: req.body }, (err, html) => {
                    if (err) throw err;
                    return html;
                })
            });
        }

        const { email, password} = req.body;

        const user = await User.findOne({
            where: {email: email.toLowerCase().trim() }
        });

        if(!user || (await user.checkPassword(password))){
            if (req.headers['content-type']?.includes('application/json')) {
                return res.status(401).json({
                    success: false,
                    message: 'Incorrect Email or Password'
                });
            }

            return res.render('layouts/main', {
                title: 'Connexion - FinTrack',
                error: 'Email ou mot de passe incorrect',
                formData: req.body,
                body: res.render('auth/login', { formData: req.body }, (err, html) => {
                    if (err) throw err;
                    return html;
                })
            });
        }  

        req.session.userId = user.id;
        req.session.isAuthenticated = true;

        if (req.headers['content-type']?.includes('application/json')) {
            req.json({
                success: true,
                message: 'Connection successful',
                user: user.getPublicInfo()
            });
        }

        res.redirect('/dashboard')

    }catch(error){
            console.error('Erreur connexion:', error);
        
        if (req.headers['content-type']?.includes('application/json')) {
            return res.status(500).json({
                success: false,
                message: 'Erreur interne du serveur'
            });
        }
        
        res.render('layouts/main', {
            title: 'Connexion - FinTrack',
            error: 'Une erreur est survenue',
            formData: req.body,
            body: res.render('auth/login', { formData: req.body }, (err, html) => {
                if (err) throw err;
                return html;
            })
        });
    }
};

export const logout = (req,res) => {
    req.session.destroy((err) => {
        if(err) {
            return res.status(500).json({
                success: false,
                message: 'Error while logging out'
            });
        }

        if (req.headers['content-type']?.includes('application/json')) {
            return res.json({
                success: true,
                message: 'Logout successful '
            });
        }

        res.redirect('/');
        
    });
};

export const getCurrentUser = async (req, res) => {
    try {
        const user = await User.findByPk(req.userId);

        if(!user){
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        res.json({
            success: true,
            user: user.getPublicInfo()
        });
    }catch(error){
        console.error("Error retrieving user: ", error);
        res.status(500).json({
            success: false,
            message: 'Internal Server Error'
        });
    }
}
