import User from '../models/User.js';

/**
 * Middleware d'authentification
 * Vérifie si l'utilisateur est connecté et récupère ses informations
 */
export const requireAuth = async (req, res, next) => {
  try {
    const isApi = req.originalUrl.startsWith('/api');
    if (!req.session?.userId) {
      return isApi
        ? res.status(401).json({ success: false, message: 'Authentication required' })
        : res.redirect('/login');
    }

    const user = await User.findByPk(req.session.userId);
    if (!user) {
      req.session.destroy(() => {});
      return isApi
        ? res.status(401).json({ success: false, message: 'Invalid session' })
        : res.redirect('/login');
    }

    // Attache l’instance complète (controllers utilisent req.user.id)
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    const isApi = req.originalUrl.startsWith('/api');
    return isApi
      ? res.status(500).json({ success: false, message: 'Authentication error' })
      : res.status(500).render('pages/error', { title: 'Error - FinTrack', message: 'Authentication error', user: null, activePage: 'error' });
  }
};

/**
 * Middleware pour pages publiques avec utilisateur optionnel
 */
export const optionalAuth = async (req, _res, next) => {
  try {
    if (req.session?.userId && !req.user) {
      const user = await User.findByPk(req.session.userId);
      if (user) req.user = user;
    }
  } catch (e) {
    console.error('Optional auth middleware error:', e);
  } finally {
    next();
  }
};

/**
 * Rediriger si déjà connecté
 */
export const redirectIfAuth = (req, res, next) => {
  if (req.session?.userId) return res.redirect('/dashboard');
  next();
};

// Utilitaire optionnel si vous voulez attacher l’utilisateur sans forcer l’auth
export async function attachUser(req, _res, next) {
  try {
    if (req.session?.userId && !req.user) {
      const user = await User.findByPk(req.session.userId);
      if (user) req.user = user;
    }
  } catch (e) {
    console.error('attachUser error:', e);
  } finally {
    next();
  }
}