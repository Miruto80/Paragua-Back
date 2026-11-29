const requireRoles = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    return res.status(403).json({ message: 'No tienes permiso para acceder a este recurso' });
  }
  return next();
};

export default requireRoles;
