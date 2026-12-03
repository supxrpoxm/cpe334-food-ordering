import { Role } from '@prisma/client';
import { Router } from 'express';
import { asyncHandler } from '../lib/http';
import { authenticate, authorize } from '../middleware/auth';
import { getAdminSalesAnalyticsSummary } from '../services/analyticsService';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN));

router.get(
  '/summary',
  asyncHandler(async (req, res) => {
    const summary = await getAdminSalesAnalyticsSummary({
      from: req.query.from,
      to: req.query.to,
    });

    res.status(200).json({
      success: true,
      data: summary,
    });
  }),
);

export default router;
