import mongoose from 'mongoose';

const checklistStepSchema = new mongoose.Schema(
  {
    stepOrder: {
      type: Number,
      required: true,
      min: 1,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    command: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: false },
);

const runbookSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Runbook title is required'],
      trim: true,
      maxlength: 200,
    },
    service: {
      type: String,
      required: [true, 'Service is required'],
      trim: true,
      index: true,
    },
    severityScope: {
      type: String,
      enum: ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'],
      default: 'SEV-2',
    },
    summary: {
      type: String,
      required: [true, 'Summary is required'],
      trim: true,
      maxlength: 600,
    },
    markdownBody: {
      type: String,
      required: [true, 'Runbook markdown body is required'],
    },
    checklist: {
      type: [checklistStepSchema],
      default: [],
    },
    tags: {
      type: [String],
      default: [],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

export const Runbook = mongoose.model('Runbook', runbookSchema);
