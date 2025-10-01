export const requireAuth = (req, res, next) => {
    if (!req.session?.isAuthenticated) {
        // Si c'est une requête API, renvoyer JSON
        if (req.path.startsWith('/api/')) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'Vous devez être connecté pour accéder à cette ressource'
            });
        }
        
        // Si c'est une page web, rediriger vers login
        return res.redirect('/login?redirect=' + encodeURIComponent(req.originalUrl));
    }
    
    next();
};

// Middleware pour les utilisateurs non connectés seulement
export const requireGuest = (req, res, next) => {
    if (req.session?.isAuthenticated) {
        // Si c'est une requête API
        if (req.path.startsWith('/api/')) {
            return res.status(403).json({
                error: 'Already authenticated',
                message: 'Vous êtes déjà connecté'
            });
        }
        
        // Rediriger vers l'accueil
        return res.redirect('/');
    }
    
    next();
};

// Middleware pour obtenir l'utilisateur actuel
export const getCurrentUser = async (req, res, next) => {
    if (req.session?.userId) {
        try {
            const User = (await import('../models/User.js')).default;
            const user = await User.findByPk(req.session.userId);
            
            if (user) {
                req.user = user;
                res.locals.currentUser = user.getPublicInfo();
            } else {
                // Utilisateur supprimé, nettoyer la session
                req.session.destroy();
                res.locals.currentUser = null;
            }
        } catch (error) {
            console.error('Erreur récupération utilisateur:', error);
            res.locals.currentUser = null;
        }
    }
    
    next();
};

// Middleware pour vérifier les rôles (pour plus tard)
export const requireRole = (roles = []) => {
    return (req, res, next) => {
        if (!req.session?.isAuthenticated) {
            return res.status(401).json({
                error: 'Authentication required'
            });
        }
        
        // Si pas de rôles spécifiés, juste vérifier l'authentification
        if (roles.length === 0) {
            return next();
        }
        
        // Vérifier le rôle de l'utilisateur (à implémenter plus tard)
        const userRole = req.user?.role || 'user';
        
        if (!roles.includes(userRole)) {
            return res.status(403).json({
                error: 'Insufficient permissions',
                message: 'Vous n\'avez pas les permissions nécessaires'
            });
        }
        
        next();
    };
};

// Export par défaut pour la compatibilité
const authMiddleware = {
    requireAuth,
    requireGuest,
    getCurrentUser,
    requireRole
};

export default authMiddleware;