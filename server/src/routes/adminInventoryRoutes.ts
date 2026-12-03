import { Role } from '@prisma/client';
import { Router } from 'express';
import { ApiError } from '../lib/errors';
import { asyncHandler } from '../lib/http';
import { authenticate, authorize } from '../middleware/auth';
import {
  createSupplier,
  listInventoryMovements,
  listLowStockProducts,
  listSuppliers,
  restockProductInventory,
} from '../services/inventoryService';

export const adminSupplierRouter = Router();
adminSupplierRouter.use(authenticate);
adminSupplierRouter.use(authorize(Role.ADMIN));

adminSupplierRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const suppliers = await listSuppliers();
    res.status(200).json({
      success: true,
      data: suppliers,
    });
  }),
);

adminSupplierRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const created = await createSupplier(req.body);
    res.status(201).json({
      success: true,
      data: created,
    });
  }),
);

export const adminInventoryRouter = Router();
adminInventoryRouter.use(authenticate);
adminInventoryRouter.use(authorize(Role.ADMIN));

adminInventoryRouter.get(
  '/low-stock',
  asyncHandler(async (req, res) => {
    const result = await listLowStockProducts(req.query.threshold);
    res.status(200).json({
      success: true,
      data: result.items,
      meta: {
        threshold: result.threshold,
        count: result.items.length,
      },
    });
  }),
);

adminInventoryRouter.post(
  '/restock',
  asyncHandler(async (req, res) => {
    const admin = req.user;

    if (!admin) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication is required');
    }

    const movement = await restockProductInventory({
      adminUserId: admin.userId,
      body: req.body,
    });

    res.status(201).json({
      success: true,
      data: movement,
    });
  }),
);

adminInventoryRouter.get(
  '/movements',
  asyncHandler(async (req, res) => {
    const movements = await listInventoryMovements({
      productId: req.query.productId,
      supplierId: req.query.supplierId,
    });

    res.status(200).json({
      success: true,
      data: movements,
    });
  }),
);
