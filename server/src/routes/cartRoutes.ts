import { Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError, validationError } from '../lib/errors';
import {
  asyncHandler,
  hasOwn,
  isPlainObject,
  paramString,
} from '../lib/http';
import { authenticate, authorize } from '../middleware/auth';
import {
  addCartItemForCustomer,
  checkoutCartForCustomer,
  clearCartForCustomer,
  getCartForCustomer,
  removeCartItemForCustomer,
  updateCartItemForCustomer,
} from '../services/cartService';
import { assertNoClientPrice } from '../services/orderService';

const router = Router();

router.use(authenticate);
router.use(authorize(Role.CUSTOMER));

function assertOwnUserId(
  body: Record<string, unknown>,
  authenticatedUserId: string,
): void {
  if (body.userId !== undefined && body.userId !== authenticatedUserId) {
    throw new ApiError(
      403,
      'FORBIDDEN_RESOURCE',
      'You cannot access or modify another user cart',
    );
  }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const cart = await getCartForCustomer(user.userId);
    res.status(200).json({ success: true, data: cart });
  }),
);

router.post(
  '/items',
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const body = isPlainObject(req.body) ? req.body : {};
    assertOwnUserId(body, user.userId);
    assertNoClientPrice(body);

    const cart = await addCartItemForCustomer({
      userId: user.userId,
      productId: body.productId,
      quantity: body.quantity,
    });

    res.status(200).json({ success: true, data: cart });
  }),
);

router.patch(
  '/items/:productId',
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const body = isPlainObject(req.body) ? req.body : {};
    assertOwnUserId(body, user.userId);
    assertNoClientPrice(body);

    const productId = paramString(req.params.productId);
    const cart = await updateCartItemForCustomer({
      userId: user.userId,
      productId,
      quantity: body.quantity,
    });

    res.status(200).json({ success: true, data: cart });
  }),
);

router.delete(
  '/items/:productId',
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const productId = paramString(req.params.productId);
    const cart = await removeCartItemForCustomer({
      userId: user.userId,
      productId,
    });

    res.status(200).json({ success: true, data: cart });
  }),
);

router.delete(
  '/',
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const cart = await clearCartForCustomer(user.userId);
    res.status(200).json({ success: true, data: cart });
  }),
);

router.post(
  '/checkout',
  asyncHandler(async (req, res) => {
    const user = req.user;

    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const body = isPlainObject(req.body) ? req.body : {};
    assertOwnUserId(body, user.userId);
    assertNoClientPrice(body);

    if (hasOwn(body, 'status')) {
      throw validationError('status cannot be set by the client');
    }

    const order = await checkoutCartForCustomer(user.userId);

    res.status(201).json({
      success: true,
      data: {
        id: order.orderId,
        userId: order.userId,
        status: order.status,
        totalAmount: order.totalAmount,
        items: order.items,
        createdAt: order.createdAt,
      },
    });
  }),
);

export default router;
