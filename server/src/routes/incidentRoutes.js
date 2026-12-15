import { Router } from 'express';
import {
  addIncidentNote,
  createIncident,
  deleteIncident,
  getIncidentById,
  listIncidents,
  updateIncident,
} from '../controllers/incidentController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  addNoteSchema,
  createIncidentSchema,
  updateIncidentSchema,
} from '../validators/incidentValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/', listIncidents);
router.post('/', validate(createIncidentSchema), createIncident);
router.get('/:id', getIncidentById);
router.patch('/:id', validate(updateIncidentSchema), updateIncident);
router.post('/:id/notes', validate(addNoteSchema), addIncidentNote);
router.delete('/:id', deleteIncident);

export default router;
