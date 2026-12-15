import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

function getSecret() {
  return process.env.JWT_SECRET || env.jwtSecret;
}

function getExpiresIn() {
  return process.env.JWT_EXPIRES_IN || env.jwtExpiresIn;
}

/**
 * Sign a JWT access token for an authenticated user.
 */
export function signToken(payload, options = {}) {
  return jwt.sign(payload, getSecret(), {
    expiresIn: getExpiresIn(),
    ...options,
  });
}

/**
 * Verify and decode a JWT access token.
 */
export function verifyToken(token) {
  return jwt.verify(token, getSecret());
}
