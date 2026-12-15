import mongoose from 'mongoose';

const incidentEventSchema = new mongoose.Schema(
  {
    incident: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Incident',
      required: true,
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    eventType: {
      type: String,
      enum: [
        'created',
        'status_changed',
        'severity_changed',
        'note_added',
        'runbook_linked',
        'assigned',
      ],
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform: (_doc, ret) => {
        delete ret.__v;
        return ret;
      },
    },
  },
);

incidentEventSchema.index({ incident: 1, createdAt: 1 });

export const IncidentEvent = mongoose.model('IncidentEvent', incidentEventSchema);
