import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { verifyToken } from '../utils/jwt.js';

/**
 * Authenticate requests bearing a JWT in the Authorization: Bearer header.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw ApiError.unauthorized('Missing or invalid authorization header', 'UNAUTHORIZED');
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw ApiError.unauthorized('Missing authentication token', 'UNAUTHORIZED');
  }

  const decoded = verifyToken(token);
  const userId = decoded.sub || decoded.id;
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.unauthorized('Authenticated user not found', 'UNAUTHORIZED');
  }

  req.user = user;
  next();
});
