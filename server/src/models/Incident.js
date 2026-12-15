import mongoose from 'mongoose';

const slaTargetsSchema = new mongoose.Schema(
  {
    ackMinutes: { type: Number, required: true },
    resolveMinutes: { type: Number, required: true },
    ackDueAt: { type: Date, required: true },
    resolveDueAt: { type: Date, required: true },
  },
  { _id: false },
);

const incidentSchema = new mongoose.Schema(
  {
    incidentKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Incident title is required'],
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      required: [true, 'Incident description is required'],
      trim: true,
    },
    service: {
      type: String,
      required: [true, 'Service name is required'],
      trim: true,
      index: true,
    },
    environment: {
      type: String,
      enum: ['production', 'staging', 'dev'],
      default: 'production',
    },
    severity: {
      type: String,
      enum: ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['open', 'investigating', 'mitigated', 'resolved'],
      default: 'open',
      index: true,
    },
    assignee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    linkedRunbook: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Runbook',
      default: null,
    },
    slaTargets: {
      type: slaTargetsSchema,
      required: true,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    mitigatedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolutionSummary: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

incidentSchema.index({ status: 1, severity: 1, createdAt: -1 });
incidentSchema.index({ createdAt: -1 });
incidentSchema.index({ updatedAt: -1 });
incidentSchema.index({ 'slaTargets.ackDueAt': 1 });
incidentSchema.index({ 'slaTargets.resolveDueAt': 1 });

export const Incident = mongoose.model('Incident', incidentSchema);
