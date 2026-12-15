import { Router } from 'express';
import {
  demoLogin,
  getMe,
  listUsers,
  login,
  register,
} from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import { loginSchema, registerSchema } from '../validators/authValidator.js';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.post('/demo', demoLogin);
router.get('/me', requireAuth, getMe);
router.get('/users', requireAuth, listUsers);

export default router;
