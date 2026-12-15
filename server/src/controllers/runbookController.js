import { Incident } from '../models/Incident.js';
import { Runbook } from '../models/Runbook.js';
import { evaluateSla } from '../services/slaService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const USER_PUBLIC_FIELDS = 'name email role';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sortChecklist(checklist) {
  if (!Array.isArray(checklist)) return [];
  return [...checklist].sort((a, b) => a.stepOrder - b.stepOrder);
}

export const listRunbooks = asyncHandler(async (req, res) => {
  const { service, severityScope, tag, q } = req.query;
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

  const filter = {};
  if (service) {
    filter.service = { $regex: new RegExp(`^${escapeRegex(String(service).trim())}$`, 'i') };
  }
  if (severityScope) {
    filter.severityScope = String(severityScope).trim();
  }
  if (tag) {
    filter.tags = { $in: [String(tag).trim()] };
  }
  if (q && String(q).trim()) {
    const regex = new RegExp(escapeRegex(String(q).trim()), 'i');
    filter.$or = [
      { title: regex },
      { summary: regex },
      { service: regex },
      { tags: regex },
    ];
  }

  const [items, total] = await Promise.all([
    Runbook.find(filter)
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('createdBy', USER_PUBLIC_FIELDS)
      .populate('updatedBy', USER_PUBLIC_FIELDS),
    Runbook.countDocuments(filter),
  ]);

  res.status(200).json({
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

export const createRunbook = asyncHandler(async (req, res) => {
  const payload = {
    ...req.body,
    checklist: sortChecklist(req.body.checklist),
    createdBy: req.user._id,
    updatedBy: req.user._id,
  };

  const runbook = await Runbook.create(payload);
  await runbook.populate([
    { path: 'createdBy', select: USER_PUBLIC_FIELDS },
    { path: 'updatedBy', select: USER_PUBLIC_FIELDS },
  ]);

  res.status(201).json({ runbook });
});

export const getRunbookById = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id)
    .populate('createdBy', USER_PUBLIC_FIELDS)
    .populate('updatedBy', USER_PUBLIC_FIELDS);

  if (!runbook) {
    throw ApiError.notFound('Runbook not found', 'RUNBOOK_NOT_FOUND');
  }

  const rawIncidents = await Incident.find({ linkedRunbook: runbook._id })
    .sort({ createdAt: -1 })
    .select('incidentKey title service severity status createdAt slaTargets acknowledgedAt resolvedAt');

  const now = new Date();
  const linkedIncidents = rawIncidents.map((inc) => {
    const plain = inc.toJSON();
    return {
      ...plain,
      slaEvaluation: evaluateSla(plain, now),
    };
  });

  res.status(200).json({
    runbook,
    linkedIncidents,
  });
});

export const updateRunbook = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id);
  if (!runbook) {
    throw ApiError.notFound('Runbook not found', 'RUNBOOK_NOT_FOUND');
  }

  const updates = req.body;
  if (updates.title !== undefined) runbook.title = updates.title;
  if (updates.service !== undefined) runbook.service = updates.service;
  if (updates.severityScope !== undefined) runbook.severityScope = updates.severityScope;
  if (updates.summary !== undefined) runbook.summary = updates.summary;
  if (updates.markdownBody !== undefined) runbook.markdownBody = updates.markdownBody;
  if (updates.checklist !== undefined) runbook.checklist = sortChecklist(updates.checklist);
  if (updates.tags !== undefined) runbook.tags = updates.tags;
  runbook.updatedBy = req.user._id;

  await runbook.save();
  await runbook.populate([
    { path: 'createdBy', select: USER_PUBLIC_FIELDS },
    { path: 'updatedBy', select: USER_PUBLIC_FIELDS },
  ]);

  res.status(200).json({ runbook });
});

export const deleteRunbook = asyncHandler(async (req, res) => {
  const runbook = await Runbook.findById(req.params.id);
  if (!runbook) {
    throw ApiError.notFound('Runbook not found', 'RUNBOOK_NOT_FOUND');
  }

  await Incident.updateMany({ linkedRunbook: runbook._id }, { $set: { linkedRunbook: null } });
  await runbook.deleteOne();

  res.status(200).json({ deleted: true, id: req.params.id });
});
