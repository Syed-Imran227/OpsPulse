import { Router } from 'express';
import {
  createRunbook,
  deleteRunbook,
  getRunbookById,
  listRunbooks,
  updateRunbook,
} from '../controllers/runbookController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { validate } from '../middleware/validateMiddleware.js';
import {
  createRunbookSchema,
  updateRunbookSchema,
} from '../validators/runbookValidator.js';

const router = Router();

router.use(requireAuth);

router.get('/', listRunbooks);
router.post('/', validate(createRunbookSchema), createRunbook);
router.get('/:id', getRunbookById);
router.patch('/:id', validate(updateRunbookSchema), updateRunbook);
router.delete('/:id', deleteRunbook);

export default router;
