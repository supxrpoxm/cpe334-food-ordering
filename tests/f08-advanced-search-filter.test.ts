import { beforeEach, describe, expect, it } from 'vitest';
import { Role } from '@prisma/client';
import { api, errorCode } from './support/http';
import { authCookieFor } from './support/auth';
import {
  createCategory,
  createProduct,
  createUser,
  resetDatabase,
} from './support/db';

const PRODUCTS_V1_URL = '/api/v1/products';
const PRODUCTS_URL = '/api/products';

beforeEach(async () => {
  await resetDatabase();
});

async function seedCatalog() {
  const riceBowls = await createCategory('Rice Bowls');
  const noodles = await createCategory('Noodles');
  const drinks = await createCategory('Drinks');

  const chickenBowl = await createProduct({
    name: 'Grilled Chicken Rice Bowl',
    description: 'Tender grilled chicken over jasmine rice with vegetables.',
    price: '89.00',
    stockQuantity: 18,
    categoryId: riceBowls.id,
  });

  const basilPork = await createProduct({
    name: 'Basil Pork Rice',
    description: 'A comforting Thai basil stir-fry with rice.',
    price: '79.00',
    stockQuantity: 12,
    categoryId: riceBowls.id,
  });

  const crispyTofu = await createProduct({
    name: 'Crispy Tofu Rice Bowl',
    description: 'Crispy tofu stir-fry greens and mild sesame dressing.',
    price: '75.00',
    stockQuantity: 0,
    categoryId: riceBowls.id,
  });

  const padThai = await createProduct({
    name: 'Chicken Pad Thai',
    description: 'Rice noodles with chicken, egg, and crushed peanuts.',
    price: '95.00',
    stockQuantity: 14,
    categoryId: noodles.id,
  });

  const thaiTea = await createProduct({
    name: 'Thai Iced Tea',
    description: 'Traditional Thai tea served chilled.',
    price: '45.00',
    stockQuantity: 25,
    categoryId: drinks.id,
  });

  const limeSoda = await createProduct({
    name: 'Fresh Lime Soda',
    description: 'Fresh lime with sparkling water.',
    price: '40.00',
    stockQuantity: 20,
    categoryId: drinks.id,
  });

  const hiddenDrink = await createProduct({
    name: 'Archived Matcha Latte',
    description: 'Hidden seasonal stir-fry pairing drink.',
    price: '65.00',
    stockQuantity: 10,
    categoryId: drinks.id,
    isActive: false,
  });

  return {
    categories: { riceBowls, noodles, drinks },
    products: {
      chickenBowl,
      basilPork,
      crispyTofu,
      padThai,
      thaiTea,
      limeSoda,
      hiddenDrink,
    },
  };
}

describe('F-08 Advanced Catalog Search, Multi-Category Filter & Query Optimization', () => {
  it('STS-F08-01 filters active products across multiple categories via comma-separated ?categories and repeated ?category params', async () => {
    const { products } = await seedCatalog();

    const commaRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({ categories: 'rice bowls,drinks', limit: 20 });

    expect(commaRes.status).toBe(200);
    expect(commaRes.body.success).toBe(true);

    const commaNames = commaRes.body.data.map((p: { name: string }) => p.name).sort();
    expect(commaNames).toEqual(
      [
        products.chickenBowl.name,
        products.basilPork.name,
        products.crispyTofu.name,
        products.thaiTea.name,
        products.limeSoda.name,
      ].sort(),
    );
    expect(commaNames).not.toContain(products.padThai.name);
    expect(commaNames).not.toContain(products.hiddenDrink.name);
    expect(commaRes.body.pagination.totalItems).toBe(5);
    expect(commaRes.body.filters.categories).toEqual(['rice bowls', 'drinks']);

    const repeatedRes = await api().get(
      `${PRODUCTS_URL}?category=Rice%20Bowls&category=Drinks&limit=20`,
    );

    expect(repeatedRes.status).toBe(200);
    expect(repeatedRes.body.data).toHaveLength(5);
    expect(repeatedRes.body.pagination.totalItems).toBe(5);
  });

  it('STS-F08-02 searches across product name and description and composes with inStock and price range filters', async () => {
    const { products } = await seedCatalog();

    const combinedRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({
        search: 'stir-fry',
        inStock: 'true',
        minPrice: '50',
        maxPrice: '90',
      });

    expect(combinedRes.status).toBe(200);
    expect(combinedRes.body.success).toBe(true);
    expect(combinedRes.body.data).toHaveLength(1);
    expect(combinedRes.body.data[0]).toMatchObject({
      id: products.basilPork.id,
      name: products.basilPork.name,
      inStock: true,
    });
    expect(combinedRes.body.pagination.totalItems).toBe(1);
    expect(combinedRes.body.filters).toMatchObject({
      search: 'stir-fry',
      inStock: true,
      minPrice: 50,
      maxPrice: 90,
    });

    const outOfStockOnlyRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({ inStock: 'false' });

    expect(outOfStockOnlyRes.status).toBe(200);
    expect(outOfStockOnlyRes.body.data).toHaveLength(1);
    expect(outOfStockOnlyRes.body.data[0].id).toBe(products.crispyTofu.id);
  });

  it('STS-F08-03 supports deterministic sort modes and clamps pagination limit at 100', async () => {
    await seedCatalog();

    const priceAscPage1 = await api()
      .get(PRODUCTS_V1_URL)
      .query({ sort: 'price_asc', page: '1', limit: '2' });

    expect(priceAscPage1.status).toBe(200);
    expect(priceAscPage1.body.data.map((p: { price: string }) => p.price)).toEqual([
      '40.00',
      '45.00',
    ]);
    expect(priceAscPage1.body.pagination).toEqual({
      page: 1,
      limit: 2,
      totalItems: 6,
      totalPages: 3,
    });
    expect(priceAscPage1.body.filters.sort).toBe('price_asc');

    const priceDescCapped = await api()
      .get(PRODUCTS_V1_URL)
      .query({ sort: 'price_desc', limit: '200' });

    expect(priceDescCapped.status).toBe(200);
    expect(priceDescCapped.body.pagination.limit).toBe(100);
    expect(priceDescCapped.body.data.map((p: { price: string }) => p.price)).toEqual([
      '95.00',
      '89.00',
      '79.00',
      '75.00',
      '45.00',
      '40.00',
    ]);

    const nameAscRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({ sort: 'name_asc', limit: '20' });
    expect(nameAscRes.status).toBe(200);
    expect(nameAscRes.body.data.map((p: { name: string }) => p.name)).toEqual([
      'Basil Pork Rice',
      'Chicken Pad Thai',
      'Crispy Tofu Rice Bowl',
      'Fresh Lime Soda',
      'Grilled Chicken Rice Bowl',
      'Thai Iced Tea',
    ]);

    const nameDescRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({ sort: 'name_desc', limit: '20' });
    expect(nameDescRes.status).toBe(200);
    expect(nameDescRes.body.data[0].name).toBe('Thai Iced Tea');

    const newestRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({ sort: 'newest', limit: '20' });
    expect(newestRes.status).toBe(200);
    expect(newestRes.body.data).toHaveLength(6);
    expect(newestRes.body.filters.sort).toBe('newest');
  });

  it('STS-F08-04 returns active-only category counts at /api/v1/products/categories and /api/products/categories without colliding with /:id', async () => {
    await seedCatalog();

    const v1Res = await api().get(`${PRODUCTS_V1_URL}/categories`);
    expect(v1Res.status).toBe(200);
    expect(v1Res.body.success).toBe(true);
    expect(v1Res.body.data).toEqual([
      expect.objectContaining({ name: 'Drinks', productCount: 2 }),
      expect.objectContaining({ name: 'Noodles', productCount: 1 }),
      expect.objectContaining({ name: 'Rice Bowls', productCount: 3 }),
    ]);

    const aliasRes = await api().get(`${PRODUCTS_URL}/categories`);
    expect(aliasRes.status).toBe(200);
    expect(aliasRes.body.data).toHaveLength(3);
  });

  it('STS-F08-05 rejects invalid sort, negative or non-numeric prices, inverted price range, and invalid inStock with 400 VALIDATION_ERROR', async () => {
    await seedCatalog();

    const invalidQueries = [
      { sort: 'invalid_sort' },
      { minPrice: '-5' },
      { maxPrice: '-1' },
      { minPrice: 'abc' },
      { maxPrice: 'NaN' },
      { minPrice: '100', maxPrice: '50' },
      { inStock: 'maybe' },
    ];

    for (const query of invalidQueries) {
      const res = await api().get(PRODUCTS_V1_URL).query(query);
      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(errorCode(res)).toBe('VALIDATION_ERROR');
    }
  });

  it('STS-F08-06 preserves public/role read access, inactive-product exclusion, empty-state metadata, and F-01 product detail lookup', async () => {
    const { products } = await seedCatalog();
    const customer = await createUser({
      email: 'customer@example.com',
      role: Role.CUSTOMER,
    });
    const admin = await createUser({
      email: 'admin@example.com',
      role: Role.ADMIN,
    });

    for (const cookie of [
      undefined,
      authCookieFor(customer),
      authCookieFor(admin),
    ]) {
      const req = api().get(`${PRODUCTS_V1_URL}/categories`);
      if (cookie) req.set('Cookie', cookie);
      const res = await req;
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(3);
    }

    const emptyRes = await api()
      .get(PRODUCTS_V1_URL)
      .query({ search: 'nonexistent-dish-xyz' });

    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.success).toBe(true);
    expect(emptyRes.body.data).toEqual([]);
    expect(emptyRes.body.pagination).toMatchObject({
      page: 1,
      totalItems: 0,
      totalPages: 0,
    });
    expect(emptyRes.body.filters).toEqual({
      search: 'nonexistent-dish-xyz',
      categories: [],
      inStock: null,
      minPrice: null,
      maxPrice: null,
      sort: 'default',
    });

    const detailRes = await api().get(`${PRODUCTS_V1_URL}/${products.chickenBowl.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.id).toBe(products.chickenBowl.id);

    const hiddenDetailRes = await api().get(
      `${PRODUCTS_V1_URL}/${products.hiddenDrink.id}`,
    );
    expect(hiddenDetailRes.status).toBe(404);
    expect(errorCode(hiddenDetailRes)).toBe('PRODUCT_NOT_FOUND');
  });
});
