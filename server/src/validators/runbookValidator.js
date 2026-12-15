import { z } from 'zod';

const checklistItemSchema = z.object({
  stepOrder: z.coerce.number().int().min(1),
  title: z.string().trim().min(1, 'Checklist step title is required').max(200),
  command: z.string().trim().max(1000).optional().default(''),
});

export const createRunbookSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(200),
  service: z.string().trim().min(2, 'Service is required').max(100),
  severityScope: z.enum(['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4']).optional().default('SEV-2'),
  summary: z.string().trim().min(5, 'Summary must be at least 5 characters').max(600),
  markdownBody: z.string().trim().min(10, 'Runbook body must be at least 10 characters'),
  checklist: z.array(checklistItemSchema).optional().default([]),
  tags: z.array(z.string().trim().min(1).max(50)).optional().default([]),
});

export const updateRunbookSchema = z
  .object({
    title: z.string().trim().min(3).max(200).optional(),
    service: z.string().trim().min(2).max(100).optional(),
    severityScope: z.enum(['SEV-1', 'SEV-2', 'SEV-3', 'SEV-4']).optional(),
    summary: z.string().trim().min(5).max(600).optional(),
    markdownBody: z.string().trim().min(10).optional(),
    checklist: z.array(checklistItemSchema).optional(),
    tags: z.array(z.string().trim().min(1).max(50)).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided to update the runbook',
  });
