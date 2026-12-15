import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { connectDb, disconnectDb } from '../../config/db.js';
import { env } from '../../config/env.js';
import { Incident } from '../../models/Incident.js';
import { IncidentEvent } from '../../models/IncidentEvent.js';
import { Runbook } from '../../models/Runbook.js';
import { User } from '../../models/User.js';

export const TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/opspulse_test';

const LOCK_COLLECTION = '_qa_suite_locks';
const LOCK_DOC_ID = 'opspulse_test_suite_lock';
const LOCK_TTL_MS = 60_000;
const LOCK_RETRY_MS = 50;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function assertTestDatabaseTarget() {
  if (process.env.MONGODB_URI !== TEST_MONGODB_URI || env.mongodbUri !== TEST_MONGODB_URI) {
    throw new Error(
      `Integration tests must connect ONLY to ${TEST_MONGODB_URI}, got env=${env.mongodbUri}`,
    );
  }
  if (mongoose.connection.readyState === 1 && mongoose.connection.name !== 'opspulse_test') {
    throw new Error(
      `Connected to unexpected database "${mongoose.connection.name}" instead of "opspulse_test"`,
    );
  }
}

export async function clearTestCollections() {
  assertTestDatabaseTarget();
  await Promise.all([
    IncidentEvent.deleteMany({}),
    Incident.deleteMany({}),
    Runbook.deleteMany({}),
    User.deleteMany({}),
  ]);
}

/**
 * Connect to opspulse_test and acquire an atomic MongoDB suite lock so parallel Vitest
 * workers never clobber shared collections mid-test.
 */
export async function connectAndLockTestDb() {
  assertTestDatabaseTarget();
  await connectDb(TEST_MONGODB_URI);
  assertTestDatabaseTarget();

  const owner = randomUUID();
  const locks = mongoose.connection.db.collection(LOCK_COLLECTION);
  const deadline = Date.now() + 45_000;

  while (Date.now() < deadline) {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + LOCK_TTL_MS);
    try {
      await locks.findOneAndUpdate(
        {
          _id: LOCK_DOC_ID,
          $or: [{ locked: false }, { expiresAt: { $lt: now } }],
        },
        {
          $set: {
            locked: true,
            owner,
            acquiredAt: now,
            expiresAt,
          },
        },
        { upsert: true, returnDocument: 'after' },
      );
      await Promise.all([
        User.init(),
        Incident.init(),
        IncidentEvent.init(),
        Runbook.init(),
      ]);
      await clearTestCollections();
      return owner;
    } catch (err) {
      if (err?.code === 11000) {
        await sleep(LOCK_RETRY_MS);
        continue;
      }
      throw err;
    }
  }

  throw new Error('Timed out waiting for opspulse_test suite lock');
}

export async function cleanupAndUnlockTestDb(owner) {
  try {
    if (mongoose.connection.readyState === 1) {
      await clearTestCollections();
      if (owner) {
        await mongoose.connection.db
          .collection(LOCK_COLLECTION)
          .deleteOne({ _id: LOCK_DOC_ID, owner });
      }
    }
  } finally {
    await disconnectDb();
  }
}
