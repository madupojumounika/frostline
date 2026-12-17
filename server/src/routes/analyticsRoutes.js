import { Router } from 'express';
import { getAnalyticsSummary } from '../controllers/analyticsController.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/', authenticate, getAnalyticsSummary);

export default router;
