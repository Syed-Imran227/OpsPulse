import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signToken } from '../utils/jwt.js';

function issueAuthPayload(user) {
  const token = signToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
  });
  return {
    token,
    user: user.toJSON(),
  };
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, role } = req.body;

  const existing = await User.findOne({ email });
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_EXISTS');
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role,
  });

  res.status(201).json(issueAuthPayload(user));
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user || !(await user.comparePassword(password))) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  res.status(200).json(issueAuthPayload(user));
});

export const demoLogin = asyncHandler(async (_req, res) => {
  let user = await User.findOne({ email: 'demo@opspulse.dev' });
  if (!user) {
    const passwordHash = await bcrypt.hash('DemoPass123!', 10);
    user = await User.create({
      name: 'Alex Rivera',
      email: 'demo@opspulse.dev',
      passwordHash,
      role: 'engineer',
    });
  }

  res.status(200).json(issueAuthPayload(user));
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({ user: req.user.toJSON() });
});

export const listUsers = asyncHandler(async (_req, res) => {
  const users = await User.find({}).sort({ name: 1 }).select('name email role createdAt');
  res.status(200).json({ users });
});
