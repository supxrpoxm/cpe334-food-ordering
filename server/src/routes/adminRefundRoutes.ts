import { Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError } from '../lib/errors';
import { asyncHandler, paramString } from '../lib/http';
import { authenticate, authorize } from '../middleware/auth';
import {
  listAdminRefundRequests,
  resolveRefundRequestByAdmin,
} from '../services/refundService';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const refunds = await listAdminRefundRequests(req.query.status);
    res.status(200).json({
      success: true,
      data: refunds,
    });
  }),
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    const admin = req.user;

    if (!admin) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const refundId = paramString(req.params.id);
    const resolved = await resolveRefundRequestByAdmin({
      refundId,
      adminUserId: admin.userId,
      body: req.body,
    });

    res.status(200).json({
      success: true,
      data: resolved,
    });
  }),
);

export default router;
