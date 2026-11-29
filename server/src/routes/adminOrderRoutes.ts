import { OrderStatus, Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError, validationError } from '../lib/errors';
import {
  asyncHandler,
  isPlainObject,
  paramString,
} from '../lib/http';
import { prisma } from '../lib/prisma';
import { serializeOrder } from '../lib/serializers';
import { authenticate, authorize } from '../middleware/auth';
import {
  isOrderStatus,
  transitionOrderStatusByAdmin,
} from '../services/orderService';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.ADMIN));

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const rawStatus = req.query.status;
    let statusFilter: OrderStatus | undefined;

    if (typeof rawStatus === 'string' && rawStatus.trim() !== '') {
      const candidate = rawStatus.trim();

      if (!isOrderStatus(candidate)) {
        throw validationError('Invalid order status filter');
      }

      statusFilter = candidate;
    }

    const orders = await prisma.order.findMany({
      where: statusFilter ? { status: statusFilter } : {},
      include: { items: true },
      orderBy: { createdAt: 'desc' },
    });

    res.status(200).json({
      success: true,
      data: orders.map(serializeOrder),
    });
  }),
);

router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const admin = req.user;

    if (!admin) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const body = isPlainObject(req.body) ? req.body : {};
    const requestedStatus = body.status;

    if (
      typeof requestedStatus !== 'string' ||
      !isOrderStatus(requestedStatus)
    ) {
      throw validationError('Invalid order status');
    }

    const orderId = paramString(req.params.id);
    const result = await transitionOrderStatusByAdmin({
      orderId,
      adminUserId: admin.userId,
      nextStatus: requestedStatus,
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  }),
);

export default router;
