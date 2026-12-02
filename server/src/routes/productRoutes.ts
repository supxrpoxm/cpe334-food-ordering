import { Prisma } from '@prisma/client';
import { Router } from 'express';
import { ApiError, validationError } from '../lib/errors';
import {
  asyncHandler,
  isUuid,
  paramString,
  parsePositiveInt,
} from '../lib/http';
import { prisma } from '../lib/prisma';
import { serializeProduct } from '../lib/serializers';

const router = Router();

const ALLOWED_SORTS = [
  'default',
  'price_asc',
  'price_desc',
  'name_asc',
  'name_desc',
  'newest',
] as const;

type ProductSort = (typeof ALLOWED_SORTS)[number];

function isProductSort(value: string): value is ProductSort {
  return (ALLOWED_SORTS as readonly string[]).includes(value);
}

function parseCategoryList(
  rawCategory: unknown,
  rawCategories: unknown,
): string[] {
  const values: string[] = [];

  const collect = (input: unknown, splitCommas: boolean) => {
    if (typeof input === 'string') {
      const parts = splitCommas ? input.split(',') : [input];
      for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed !== '') {
          values.push(trimmed);
        }
      }
      return;
    }

    if (Array.isArray(input)) {
      for (const entry of input) {
        collect(entry, splitCommas);
      }
    }
  };

  collect(rawCategories, true);
  collect(rawCategory, false);

  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of values) {
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(name);
    }
  }

  return unique;
}

function parseOptionalBoolean(
  raw: unknown,
  fieldName: string,
): boolean | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw validationError(`${fieldName} must be "true" or "false"`);
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  if (trimmed === 'true') {
    return true;
  }

  if (trimmed === 'false') {
    return false;
  }

  throw validationError(`${fieldName} must be "true" or "false"`);
}

function parseOptionalPrice(
  raw: unknown,
  fieldName: string,
): number | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string') {
    throw validationError(`${fieldName} must be a non-negative number`);
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }

  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw validationError(`${fieldName} must be a non-negative number`);
  }

  return parsed;
}

function parseSort(raw: unknown): ProductSort {
  if (raw === undefined || raw === null) {
    return 'default';
  }

  if (typeof raw !== 'string') {
    throw validationError('Invalid sort parameter');
  }

  const trimmed = raw.trim();
  if (trimmed === '') {
    return 'default';
  }

  if (!isProductSort(trimmed)) {
    throw validationError(
      `Invalid sort value "${trimmed}". Allowed values: ${ALLOWED_SORTS.join(', ')}`,
    );
  }

  return trimmed;
}

function buildOrderBy(
  sort: ProductSort,
): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case 'price_asc':
      return [{ price: 'asc' }, { name: 'asc' }, { id: 'asc' }];
    case 'price_desc':
      return [{ price: 'desc' }, { name: 'asc' }, { id: 'asc' }];
    case 'name_asc':
      return [{ name: 'asc' }, { id: 'asc' }];
    case 'name_desc':
      return [{ name: 'desc' }, { id: 'asc' }];
    case 'newest':
      return [{ createdAt: 'desc' }, { id: 'asc' }];
    case 'default':
    default:
      return [{ createdAt: 'asc' }, { id: 'asc' }];
  }
}

router.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            products: {
              where: { isActive: true },
            },
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: categories.map((category) => ({
        id: category.id,
        name: category.name,
        productCount: category._count.products,
      })),
    });
  }),
);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const page = parsePositiveInt(req.query.page, 1);
    const requestedLimit = parsePositiveInt(req.query.limit, 10);
    const limit = Math.min(requestedLimit, 100);
    const search =
      typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categories = parseCategoryList(
      req.query.category,
      req.query.categories,
    );
    const inStock = parseOptionalBoolean(req.query.inStock, 'inStock');
    const minPrice = parseOptionalPrice(req.query.minPrice, 'minPrice');
    const maxPrice = parseOptionalPrice(req.query.maxPrice, 'maxPrice');
    const sort = parseSort(req.query.sort);

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      throw validationError('minPrice cannot be greater than maxPrice');
    }

    const where: Prisma.ProductWhereInput = {
      isActive: true,
    };

    if (search !== '') {
      where.OR = [
        {
          name: {
            contains: search,
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: search,
            mode: 'insensitive',
          },
        },
      ];
    }

    if (categories.length > 0) {
      where.category = {
        is: {
          OR: categories.map((name) => ({
            name: {
              equals: name,
              mode: 'insensitive',
            },
          })),
        },
      };
    }

    if (inStock === true) {
      where.stockQuantity = { gt: 0 };
    } else if (inStock === false) {
      where.stockQuantity = { lte: 0 };
    }

    if (minPrice !== null || maxPrice !== null) {
      where.price = {
        ...(minPrice !== null ? { gte: new Prisma.Decimal(minPrice) } : {}),
        ...(maxPrice !== null ? { lte: new Prisma.Decimal(maxPrice) } : {}),
      };
    }

    const orderBy = buildOrderBy(sort);

    const [totalItems, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: { category: true },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    const totalPages =
      totalItems === 0 ? 0 : Math.ceil(totalItems / limit);

    res.status(200).json({
      success: true,
      data: products.map(serializeProduct),
      pagination: {
        page,
        limit,
        totalItems,
        totalPages,
      },
      filters: {
        search,
        categories,
        inStock,
        minPrice,
        maxPrice,
        sort,
      },
    });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const productId = paramString(req.params.id);

    if (!isUuid(productId)) {
      throw new ApiError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found',
      );
    }

    const product = await prisma.product.findFirst({
      where: {
        id: productId,
        isActive: true,
      },
      include: { category: true },
    });

    if (!product) {
      throw new ApiError(
        404,
        'PRODUCT_NOT_FOUND',
        'Product was not found',
      );
    }

    res.status(200).json({
      success: true,
      data: serializeProduct(product),
    });
  }),
);

export default router;
