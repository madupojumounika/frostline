import { Router } from 'express';
import {
  createEmergencyRequest,
  listEmergencyRequests,
  getEmergencyRequestById,
  evaluateRequestMatch,
  assignRequest,
  updateRequestStatus,
  getRequestAttachmentUrl,
} from '../controllers/requestController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadAttachment } from '../middleware/upload.js';
import { ROLES } from '../config/constants.js';
import {
  createRequestSchema,
  assignRequestSchema,
  updateRequestStatusSchema,
} from '../validators/requestValidators.js';

const router = Router();

router.use(authenticate);

function parseMultipartJsonFields(req, _res, next) {
  if (typeof req.body.requiredSupplies === 'string') {
    try {
      req.body.requiredSupplies = JSON.parse(req.body.requiredSupplies);
    } catch {
      req.body.requiredSupplies = {};
    }
  }
  next();
}

router.post(
  '/',
  uploadAttachment.single('attachment'),
  parseMultipartJsonFields,
  validate(createRequestSchema),
  createEmergencyRequest
);
router.get('/', listEmergencyRequests);
router.get('/:id', getEmergencyRequestById);
router.get('/:id/attachment', getRequestAttachmentUrl);
router.post('/:id/match', authorize(ROLES.ADMIN, ROLES.CITIZEN), evaluateRequestMatch);
router.post('/:id/assign', authorize(ROLES.ADMIN), validate(assignRequestSchema), assignRequest);
router.patch(
  '/:id/status',
  authorize(ROLES.ADMIN, ROLES.CITIZEN),
  validate(updateRequestStatusSchema),
  updateRequestStatus
);

export default router;
