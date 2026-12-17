import { Router } from 'express';
import {
  getAdminOverview,
  triggerEscalationSweep,
  getActivityLogs,
} from '../controllers/adminController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { ROLES } from '../config/constants.js';

const router = Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/overview', getAdminOverview);
router.post('/escalate-sweep', triggerEscalationSweep);
router.get('/activity-logs', getActivityLogs);

export default router;
