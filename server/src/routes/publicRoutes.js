import { Router } from 'express';
import { getPublicNetworkOverview } from '../controllers/publicController.js';

const router = Router();

router.get('/overview', getPublicNetworkOverview);

export default router;
