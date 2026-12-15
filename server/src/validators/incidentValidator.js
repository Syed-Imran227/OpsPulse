import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const SEVERITIES = ['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4'];
export const STATUSES = ['open', 'investigating', 'mitigated', 'resolved'];
export const ENVIRONMENTS = ['production', 'staging', 'dev'];

export const createIncidentSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(5000),
  service: z.string().trim().min(2, 'Service name is required').max(100),
  environment: z.enum(ENVIRONMENTS).optional().default('production'),
  severity: z.enum(SEVERITIES),
  assignee: z.string().regex(objectIdRegex, 'Invalid assignee ID').nullable().optional(),
  linkedRunbook: z.string().regex(objectIdRegex, 'Invalid runbook ID').nullable().optional(),
});

export const updateIncidentSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    description: z.string().trim().min(5).max(5000).optional(),
    service: z.string().trim().min(2).max(100).optional(),
    environment: z.enum(ENVIRONMENTS).optional(),
    severity: z.enum(SEVERITIES).optional(),
    status: z.enum(STATUSES).optional(),
    assignee: z.string().regex(objectIdRegex, 'Invalid assignee ID').nullable().optional(),
    linkedRunbook: z.string().regex(objectIdRegex, 'Invalid runbook ID').nullable().optional(),
    resolutionSummary: z.string().trim().max(3000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update the incident',
  });

export const addNoteSchema = z.object({
  message: z.string().trim().min(1, 'Note message cannot be empty').max(2000),
});
