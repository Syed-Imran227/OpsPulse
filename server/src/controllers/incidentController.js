import { Incident } from '../models/Incident.js';
import { IncidentEvent } from '../models/IncidentEvent.js';
import { Runbook } from '../models/Runbook.js';
import { User } from '../models/User.js';
import {
  ALLOWED_TRANSITIONS,
  computeSlaTargets,
  evaluateSla,
  isValidTransition,
} from '../services/slaService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const USER_PUBLIC_FIELDS = 'name email role';
const RUNBOOK_SUMMARY_FIELDS = 'title service severityScope summary checklist';

const SORT_FIELD_MAP = {
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  severity: 'severity',
  status: 'status',
  incidentKey: 'incidentKey',
  resolveDueAt: 'slaTargets.resolveDueAt',
  ackDueAt: 'slaTargets.ackDueAt',
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function enrichIncident(doc, now = new Date()) {
  const plain = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  return {
    ...plain,
    slaEvaluation: evaluateSla(plain, now),
  };
}

function parseSortSpec(sortParam) {
  if (!sortParam || typeof sortParam !== 'string') {
    return { createdAt: -1 };
  }
  const descending = sortParam.startsWith('-');
  const rawField = descending ? sortParam.slice(1) : sortParam;
  const dbField = SORT_FIELD_MAP[rawField];
  if (!dbField) {
    return { createdAt: -1 };
  }
  return { [dbField]: descending ? -1 : 1 };
}

async function generateNextIncidentKey() {
  const keys = await Incident.find({}, { incidentKey: 1 }).lean();
  let maxNumber = 100;
  for (const doc of keys) {
    const match = /^INC-(\d+)$/i.exec(doc.incidentKey || '');
    if (match) {
      const num = Number.parseInt(match[1], 10);
      if (num > maxNumber) {
        maxNumber = num;
      }
    }
  }
  return `INC-${maxNumber + 1}`;
}

async function populateIncidentQuery(query) {
  return query
    .populate('assignee', USER_PUBLIC_FIELDS)
    .populate('reporter', USER_PUBLIC_FIELDS)
    .populate('linkedRunbook', RUNBOOK_SUMMARY_FIELDS);
}

export const listIncidents = asyncHandler(async (req, res) => {
  const { status, severity, service, slaStatus, q, sort } = req.query;
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

  const filter = {};

  if (status) {
    if (status === 'active') {
      filter.status = { $in: ['open', 'investigating', 'mitigated'] };
    } else {
      const list = String(status)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      filter.status = list.length > 1 ? { $in: list } : list[0];
    }
  }

  if (severity) {
    const list = String(severity)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    filter.severity = list.length > 1 ? { $in: list } : list[0];
  }

  if (service) {
    filter.service = { $regex: new RegExp(`^${escapeRegex(String(service).trim())}$`, 'i') };
  }

  if (q && String(q).trim()) {
    const regex = new RegExp(escapeRegex(String(q).trim()), 'i');
    filter.$or = [
      { incidentKey: regex },
      { title: regex },
      { description: regex },
      { service: regex },
    ];
  }

  const sortSpec = parseSortSpec(sort);
  const now = new Date();

  if (slaStatus) {
    const allowedSlaStatuses = String(slaStatus)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const allDocs = await populateIncidentQuery(Incident.find(filter).sort(sortSpec));
    const filtered = allDocs
      .map((doc) => enrichIncident(doc, now))
      .filter((item) => allowedSlaStatuses.includes(item.slaEvaluation.slaStatus));

    const total = filtered.length;
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return res.status(200).json({
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  }

  const [docs, total] = await Promise.all([
    populateIncidentQuery(
      Incident.find(filter)
        .sort(sortSpec)
        .skip((page - 1) * limit)
        .limit(limit),
    ),
    Incident.countDocuments(filter),
  ]);

  const items = docs.map((doc) => enrichIncident(doc, now));

  return res.status(200).json({
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
});

export const createIncident = asyncHandler(async (req, res) => {
  const { title, description, service, environment, severity, assignee, linkedRunbook } = req.body;

  let assigneeUser = null;
  if (assignee) {
    assigneeUser = await User.findById(assignee).select(USER_PUBLIC_FIELDS);
    if (!assigneeUser) {
      throw ApiError.badRequest('Assignee user does not exist', 'INVALID_ASSIGNEE');
    }
  }

  let runbookDoc = null;
  if (linkedRunbook) {
    runbookDoc = await Runbook.findById(linkedRunbook).select('title');
    if (!runbookDoc) {
      throw ApiError.badRequest('Linked runbook does not exist', 'INVALID_RUNBOOK');
    }
  }

  let incident = null;
  const maxAttempts = 5;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const incidentKey = await generateNextIncidentKey();
    const createdAt = new Date();
    const slaTargets = computeSlaTargets(severity, createdAt);

    try {
      incident = await Incident.create({
        incidentKey,
        title,
        description,
        service,
        environment,
        severity,
        status: 'open',
        assignee: assignee || null,
        reporter: req.user._id,
        linkedRunbook: linkedRunbook || null,
        slaTargets,
        createdAt,
        updatedAt: createdAt,
      });
      break;
    } catch (err) {
      const isDuplicateKey =
        err?.code === 11000 &&
        Boolean(err?.keyPattern?.incidentKey || err?.keyValue?.incidentKey);
      if (!isDuplicateKey || attempt === maxAttempts - 1) {
        throw err;
      }
    }
  }

  const eventsToCreate = [
    {
      incident: incident._id,
      actor: req.user._id,
      eventType: 'created',
      message: `Incident ${incident.incidentKey} opened (${incident.severity}) for ${incident.service}`,
      metadata: {
        severity: incident.severity,
        service: incident.service,
        environment: incident.environment,
      },
    },
  ];

  if (assigneeUser) {
    eventsToCreate.push({
      incident: incident._id,
      actor: req.user._id,
      eventType: 'assigned',
      message: `Assigned to ${assigneeUser.name}`,
      metadata: { assigneeId: assigneeUser._id.toString() },
    });
  }

  if (runbookDoc) {
    eventsToCreate.push({
      incident: incident._id,
      actor: req.user._id,
      eventType: 'runbook_linked',
      message: `Linked runbook: ${runbookDoc.title}`,
      metadata: { runbookId: runbookDoc._id.toString() },
    });
  }

  await IncidentEvent.insertMany(eventsToCreate);

  const populated = await populateIncidentQuery(Incident.findById(incident._id));
  res.status(201).json({ incident: enrichIncident(populated) });
});

export const getIncidentById = asyncHandler(async (req, res) => {
  const incident = await populateIncidentQuery(Incident.findById(req.params.id));
  if (!incident) {
    throw ApiError.notFound('Incident not found', 'INCIDENT_NOT_FOUND');
  }

  const events = await IncidentEvent.find({ incident: incident._id })
    .sort({ createdAt: 1 })
    .populate('actor', USER_PUBLIC_FIELDS);

  res.status(200).json({
    incident: enrichIncident(incident),
    events,
  });
});

export const updateIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) {
    throw ApiError.notFound('Incident not found', 'INCIDENT_NOT_FOUND');
  }

  const updates = req.body;
  const now = new Date();
  const eventsToCreate = [];

  if (updates.status !== undefined && updates.status !== incident.status) {
    if (!isValidTransition(incident.status, updates.status)) {
      throw ApiError.badRequest(
        `Invalid status transition from '${incident.status}' to '${updates.status}'`,
        'INVALID_STATUS_TRANSITION',
        {
          from: incident.status,
          to: updates.status,
          allowed: ALLOWED_TRANSITIONS[incident.status] || [],
        },
      );
    }

    const previousStatus = incident.status;
    incident.status = updates.status;

    if (updates.status !== 'open' && !incident.acknowledgedAt) {
      incident.acknowledgedAt = now;
    }
    if (updates.status === 'mitigated') {
      incident.mitigatedAt = now;
    }
    if (updates.status === 'resolved') {
      incident.resolvedAt = now;
    } else if (previousStatus === 'resolved' && updates.status === 'investigating') {
      incident.resolvedAt = null;
    }

    eventsToCreate.push({
      incident: incident._id,
      actor: req.user._id,
      eventType: 'status_changed',
      message: `Status changed from ${previousStatus} to ${updates.status}`,
      metadata: { from: previousStatus, to: updates.status },
    });
  }

  if (updates.severity !== undefined && updates.severity !== incident.severity) {
    const previousSeverity = incident.severity;
    incident.severity = updates.severity;
    incident.slaTargets = computeSlaTargets(updates.severity, incident.createdAt);

    eventsToCreate.push({
      incident: incident._id,
      actor: req.user._id,
      eventType: 'severity_changed',
      message: `Severity changed from ${previousSeverity} to ${updates.severity}`,
      metadata: { from: previousSeverity, to: updates.severity },
    });
  }

  if (updates.assignee !== undefined) {
    const currentAssigneeId = incident.assignee ? incident.assignee.toString() : null;
    const nextAssigneeId = updates.assignee || null;
    if (currentAssigneeId !== nextAssigneeId) {
      let assigneeUser = null;
      if (nextAssigneeId) {
        assigneeUser = await User.findById(nextAssigneeId).select(USER_PUBLIC_FIELDS);
        if (!assigneeUser) {
          throw ApiError.badRequest('Assignee user does not exist', 'INVALID_ASSIGNEE');
        }
      }
      incident.assignee = nextAssigneeId;
      eventsToCreate.push({
        incident: incident._id,
        actor: req.user._id,
        eventType: 'assigned',
        message: assigneeUser ? `Assigned to ${assigneeUser.name}` : 'Incident unassigned',
        metadata: { assigneeId: nextAssigneeId },
      });
    }
  }

  if (updates.linkedRunbook !== undefined) {
    const currentRunbookId = incident.linkedRunbook ? incident.linkedRunbook.toString() : null;
    const nextRunbookId = updates.linkedRunbook || null;
    if (currentRunbookId !== nextRunbookId) {
      let runbookDoc = null;
      if (nextRunbookId) {
        runbookDoc = await Runbook.findById(nextRunbookId).select('title');
        if (!runbookDoc) {
          throw ApiError.badRequest('Linked runbook does not exist', 'INVALID_RUNBOOK');
        }
      }
      incident.linkedRunbook = nextRunbookId;
      eventsToCreate.push({
        incident: incident._id,
        actor: req.user._id,
        eventType: 'runbook_linked',
        message: runbookDoc ? `Linked runbook: ${runbookDoc.title}` : 'Unlinked runbook',
        metadata: { runbookId: nextRunbookId },
      });
    }
  }

  if (updates.title !== undefined) incident.title = updates.title;
  if (updates.description !== undefined) incident.description = updates.description;
  if (updates.service !== undefined) incident.service = updates.service;
  if (updates.environment !== undefined) incident.environment = updates.environment;
  if (updates.resolutionSummary !== undefined) {
    incident.resolutionSummary = updates.resolutionSummary;
  }

  await incident.save();
  if (eventsToCreate.length > 0) {
    await IncidentEvent.insertMany(eventsToCreate);
  }

  const populated = await populateIncidentQuery(Incident.findById(incident._id));
  res.status(200).json({ incident: enrichIncident(populated) });
});

export const addIncidentNote = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id).select('_id');
  if (!incident) {
    throw ApiError.notFound('Incident not found', 'INCIDENT_NOT_FOUND');
  }

  const event = await IncidentEvent.create({
    incident: incident._id,
    actor: req.user._id,
    eventType: 'note_added',
    message: req.body.message,
  });

  await event.populate('actor', USER_PUBLIC_FIELDS);
  res.status(201).json({ event });
});

export const deleteIncident = asyncHandler(async (req, res) => {
  const incident = await Incident.findById(req.params.id);
  if (!incident) {
    throw ApiError.notFound('Incident not found', 'INCIDENT_NOT_FOUND');
  }

  await IncidentEvent.deleteMany({ incident: incident._id });
  await incident.deleteOne();

  res.status(200).json({ deleted: true, id: req.params.id });
});
