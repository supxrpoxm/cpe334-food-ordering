import { beforeEach, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import React from 'react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import authRoutes from '../src/routes/authRoutes';
import { prisma } from '../src/lib/prisma';
import { buildOrderConfirmation } from '../../client/app/order/confirmation';
import { OrderConfirmationSummary } from '../../client/app/orders/order-confirmation-summary';
import { ApiError } from '../src/lib/errors';

const doubles = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userUpsert: vi.fn(),
  categoryUpsert: vi.fn(),
  productUpsert: vi.fn(),
  disconnect: vi.fn(),
  bcryptHash: vi.fn(),
}));

vi.mock('../src/lib/prisma', () => ({
  prisma: { user: { findUnique: doubles.userFindUnique } },
}));

vi.mock('@prisma/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@prisma/client')>();
  return {
    ...actual,
    PrismaClient: class MockPrismaClient {
      category = { upsert: doubles.categoryUpsert };
      product = { upsert: doubles.productUpsert };
      user = { upsert: doubles.userUpsert };
      $disconnect = doubles.disconnect;
    },
  };
});

vi.mock('bcryptjs', () => ({
  default: { hash: doubles.bcryptHash, compare: vi.fn() },
}));

async function invokeMe(cookie?: string) {
  const route = authRoutes.stack.find((layer) => layer.route?.path === '/me')?.route;
  if (!route) throw new Error('GET /me route not found');
  const handler = route.stack[0].handle;
  const req = { headers: cookie ? { cookie } : {} } as Request;
  const response = {
    statusCode: 200,
    body: undefined as unknown,
    status(code: number) { this.statusCode = code; return this; },
    json(body: unknown) { this.body = body; return this; },
  } as unknown as Response & { statusCode: number; body: unknown };
  let nextError: unknown;
  await new Promise<void>((resolve) => {
    const next: NextFunction = (error?: unknown) => { nextError = error; resolve(); };
    const result = handler(req, response, next);
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      (result as Promise<unknown>).then(() => resolve(), (error) => { nextError = error; resolve(); });
    } else {
      queueMicrotask(resolve);
    }
  });
  return { response, error: nextError };
}

const orderId = '9ccac378-f23f-473b-95dd-dc1e50c9308f';
const customer = {
  id: '57efb17c-1b7e-4c09-b30c-4786b14ff630',
  email: 'customer-b@example.test',
  name: 'Customer B',
  role: 'CUSTOMER',
};

describe('CPE334 Lab 6 issue regression evidence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('REG-23-01 uses the created UUID, server status/total, and the order detail redirect', () => {
    const confirmation = buildOrderConfirmation({
      data: { id: orderId },
      status: 'PENDING',
      totalAmount: '178.00',
    });

    expect(confirmation).toEqual({
      orderId,
      status: 'PENDING',
      totalAmount: '178.00',
      detailHref: `/orders/${orderId}`,
    });

    const markup = renderToStaticMarkup(createElement(OrderConfirmationSummary, {
      orderId: confirmation.orderId,
      status: confirmation.status,
      totalAmount: confirmation.totalAmount,
    }));
    expect(markup).toContain(orderId);
    expect(markup).toContain('PENDING');
    expect(markup).toContain('฿178.00');
  });

  it('REG-23-02 retains the documented id and legacy orderId response fallbacks', () => {
    expect(buildOrderConfirmation({ id: orderId, status: 'PENDING', totalAmount: '178.00' }).orderId).toBe(orderId);
    expect(buildOrderConfirmation({ orderId, status: 'PENDING', totalAmount: '178.00' }).orderId).toBe(orderId);
  });

  it('REG-24-SEED-01 refreshes an existing seed user hash, name, and role', async () => {
    const originalEnvironment = {
      NODE_ENV: process.env.NODE_ENV,
      SEED_DEMO_DATA: process.env.SEED_DEMO_DATA,
      ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
      DEMO_USER_PASSWORD: process.env.DEMO_USER_PASSWORD,
      DEMO_USER_B_PASSWORD: process.env.DEMO_USER_B_PASSWORD,
    };
    process.env.NODE_ENV = 'test';
    process.env.SEED_DEMO_DATA = 'true';
    process.env.ADMIN_PASSWORD = randomBytes(24).toString('base64url');
    process.env.DEMO_USER_PASSWORD = randomBytes(24).toString('base64url');
    process.env.DEMO_USER_B_PASSWORD = randomBytes(24).toString('base64url');
    doubles.categoryUpsert.mockResolvedValue({ id: 'synthetic-category' });
    doubles.productUpsert.mockResolvedValue({});
    doubles.userUpsert.mockResolvedValue({});
    doubles.disconnect.mockResolvedValue(undefined);
    doubles.bcryptHash.mockResolvedValue('fixture-bcrypt-hash');

    try {
      vi.resetModules();
      await import('../prisma/seed');
      await vi.waitFor(() => expect(doubles.userUpsert).toHaveBeenCalledTimes(3));

      const customerBCall = doubles.userUpsert.mock.calls
        .map(([args]) => args as { where: { email: string }; update: Record<string, unknown> })
        .find(({ where }) => where.email === 'customer-b@example.com');
      expect(customerBCall?.update).toEqual({
        name: 'Demo Customer B',
        role: 'CUSTOMER',
        passwordHash: 'fixture-bcrypt-hash',
      });
      await vi.waitFor(() => expect(doubles.disconnect).toHaveBeenCalled());
    } finally {
      for (const [key, value] of Object.entries(originalEnvironment)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  it('REG-24-ME-01 returns the authenticated user identity and role from the access_token cookie', async () => {
    const jwtSecret = randomBytes(32).toString('hex');
    process.env.JWT_SECRET = jwtSecret;
    doubles.userFindUnique.mockResolvedValue(customer);
    const token = jwt.sign({ userId: customer.id, role: customer.role }, jwtSecret, { expiresIn: '5m' });

    const { response, error } = await invokeMe(`access_token=${token}`);

    expect(error).toBeUndefined();
    expect(response.statusCode).toBe(200);
    expect((response.body as { data: unknown }).data).toEqual(customer);
    expect((response.body as { data: Record<string, unknown> }).data).not.toHaveProperty('passwordHash');
    expect(doubles.userFindUnique).toHaveBeenCalledWith({
      where: { id: customer.id },
      select: { id: true, email: true, name: true, role: true },
    });
  });

  it('REG-24-ME-02 denies a missing access_token with UNAUTHENTICATED', async () => {
    const previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    try {
      const { error } = await invokeMe();
      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
      expect(doubles.userFindUnique).not.toHaveBeenCalled();
    } finally {
      if (previousSecret === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = previousSecret;
    }
  });
});
