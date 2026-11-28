/**
 * Role-Based Access Control (RBAC) Middleware
 * Enforces explicit role boundaries at the HTTP router layer.
 * Does NOT rely on frontend UI gating for security.
 *
 * @param {string|string[]} roles - Permitted roles (e.g. 'owner', ['owner', 'staff'])
 * @returns {Function} Express middleware handler
 */
export const requireRole = (roles = ['owner']) => {
  const allowed = Array.isArray(roles)
    ? roles.map((r) => String(r).toLowerCase().trim())
    : [String(roles).toLowerCase().trim()];

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        status: 'error',
        code: 'UNAUTHORIZED',
        message: 'Authentication required before verifying role permissions.'
      });
    }

    const userRole = String(req.user.role || '').toLowerCase().trim();

    if (!allowed.includes(userRole)) {
      return res.status(403).json({
        success: false,
        status: 'error',
        code: 'FORBIDDEN',
        message: `Access denied. Action restricted to [${allowed.join(', ')}]. Current role: '${userRole}'.`
      });
    }

    next();
  };
};

export default {
  requireRole
};
