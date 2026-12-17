import { Router } from 'express';
import {
  listResourceCenters,
  getResourceCenterById,
  createResourceCenter,
  updateResourceCenter,
  updateCenterInventory,
  verifyResourceCenter,
  getCenterIncomingRequests,
  decideCenterAllocation,
} from '../controllers/resourceController.js';
import { authenticate, optionalAuth, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../config/constants.js';
import {
  createCenterSchema,
  updateCenterSchema,
  updateInventorySchema,
  verifyCenterSchema,
  centerRequestDecisionSchema,
} from '../validators/resourceValidators.js';

const router = Router();

router.get('/', optionalAuth, listResourceCenters);
router.get('/:id', optionalAuth, getResourceCenterById);

router.post(
  '/',
  authenticate,
  authorize(ROLES.PROVIDER, ROLES.ADMIN),
  validate(createCenterSchema),
  createResourceCenter
);

router.patch(
  '/:id',
  authenticate,
  authorize(ROLES.PROVIDER, ROLES.ADMIN),
  validate(updateCenterSchema),
  updateResourceCenter
);

router.patch(
  '/:id/inventory',
  authenticate,
  authorize(ROLES.PROVIDER, ROLES.ADMIN),
  validate(updateInventorySchema),
  updateCenterInventory
);

router.patch(
  '/:id/verify',
  authenticate,
  authorize(ROLES.ADMIN),
  validate(verifyCenterSchema),
  verifyResourceCenter
);

router.get(
  '/:id/requests',
  authenticate,
  authorize(ROLES.PROVIDER, ROLES.ADMIN),
  getCenterIncomingRequests
);

router.post(
  '/:id/requests/:requestId/decision',
  authenticate,
  authorize(ROLES.PROVIDER, ROLES.ADMIN),
  validate(centerRequestDecisionSchema),
  decideCenterAllocation
);

export default router;
