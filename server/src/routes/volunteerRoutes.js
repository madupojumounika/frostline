import { Router } from 'express';
import {
  getVolunteerDashboardData,
  updateVolunteerProfile,
  claimNearbyRequest,
  handleAssignmentAction,
} from '../controllers/volunteerController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ROLES } from '../config/constants.js';
import {
  updateVolunteerProfileSchema,
  assignmentActionSchema,
} from '../validators/volunteerValidators.js';

const router = Router();

router.use(authenticate, authorize(ROLES.VOLUNTEER, ROLES.ADMIN));

router.get('/me/dashboard', getVolunteerDashboardData);
router.patch('/me/profile', validate(updateVolunteerProfileSchema), updateVolunteerProfile);
router.post('/requests/:requestId/claim', claimNearbyRequest);
router.post(
  '/assignments/:assignmentId/:action',
  validate(assignmentActionSchema),
  handleAssignmentAction
);

export default router;
