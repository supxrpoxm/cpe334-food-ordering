import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  Role,
} from '@prisma/client';
import { ApiError, validationError } from '../lib/errors';
import { hasOwn, isPlainObject, isUuid } from '../lib/http';
import { prisma } from '../lib/prisma';
import {
  defaultMockPaymentGateway,
  type MockPaymentGatewayAdapter,
  type MockPaymentScenario,
} from './mockPaymentGateway';

const CLIENT_AMOUNT_FIELDS = [
  'amount',
  'totalAmount',
  'price',
  'unitPrice',
  'subtotal',
];

const ALLOWED_METHODS = Object.values(PaymentMethod) as string[];
const ALLOWED_SCENARIOS: readonly MockPaymentScenario[] = [
  'APPROVE',
  'DECLINE',
];

export type PaymentReceiptResult = {
  paymentId: string;
  orderId: string;
  providerRef: string;
  method: PaymentMethod;
  amount: string;
  paymentStatus: PaymentStatus;
  orderStatus: OrderStatus;
  createdAt: string;
};

export type SerializedPaymentRecord = {
  id: string;
  orderId: string;
  providerRef: string;
  method: PaymentMethod;
  amount: string;
  status: PaymentStatus;
  failureReason: string | null;
  createdAt: string;
};

function formatAmount(value: Prisma.Decimal): string {
  return new Prisma.Decimal(value).toFixed(2);
}

function parsePaymentMethod(raw: unknown): PaymentMethod {
  if (typeof raw !== 'string' || !ALLOWED_METHODS.includes(raw)) {
    throw validationError(
      `method must be one of: ${ALLOWED_METHODS.join(', ')}`,
    );
  }

  return raw as PaymentMethod;
}

function parseScenario(raw: unknown): MockPaymentScenario {
  if (raw === undefined || raw === null || raw === '') {
    return 'APPROVE';
  }

  if (
    typeof raw !== 'string' ||
    !(ALLOWED_SCENARIOS as readonly string[]).includes(raw)
  ) {
    throw validationError(
      `scenario must be one of: ${ALLOWED_SCENARIOS.join(', ')}`,
    );
  }

  return raw as MockPaymentScenario;
}

function parseIdempotencyKey(raw: unknown): string | null {
  if (raw === undefined || raw === null) {
    return null;
  }

  if (typeof raw !== 'string' || raw.trim() === '' || raw.trim().length > 128) {
    throw validationError(
      'idempotencyKey must be a non-empty string up to 128 characters',
    );
  }

  return raw.trim();
}

export async function payOrderWithMockGateway(
  input: {
    orderId: string;
    userId: string;
    body: unknown;
  },
  gateway: MockPaymentGatewayAdapter = defaultMockPaymentGateway,
): Promise<PaymentReceiptResult> {
  const { orderId, userId } = input;
  const body = isPlainObject(input.body) ? input.body : {};

  if (CLIENT_AMOUNT_FIELDS.some((field) => hasOwn(body, field))) {
    throw new ApiError(
      400,
      'CLIENT_AMOUNT_NOT_ALLOWED',
      'Payment amount is authoritative on the server and cannot be supplied by the client',
    );
  }

  if (hasOwn(body, 'status')) {
    throw validationError('status cannot be set by the client');
  }

  const method = parsePaymentMethod(body.method);
  const scenario = parseScenario(body.scenario);
  const idempotencyKey = parseIdempotencyKey(body.idempotencyKey);

  if (!isUuid(orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  type TxOutcome =
    | { kind: 'SUCCEEDED'; receipt: PaymentReceiptResult }
    | {
        kind: 'DECLINED';
        paymentId: string;
        providerRef: string;
        failureReason: string;
      };

  let outcome: TxOutcome;

  try {
    outcome = await prisma.$transaction(
      async (tx): Promise<TxOutcome> => {
        // Lock the target order row so concurrent pay/pay and pay/cancel
        // transactions serialize deterministically on this order.
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId} FOR UPDATE`;

        const order = await tx.order.findUnique({
          where: { id: orderId },
        });

        if (!order) {
          throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
        }

        if (order.userId !== userId) {
          throw new ApiError(
            403,
            'FORBIDDEN_RESOURCE',
            'You do not have access to this order',
          );
        }

        if (idempotencyKey !== null) {
          const existingPayment = await tx.payment.findUnique({
            where: {
              orderId_idempotencyKey: {
                orderId: order.id,
                idempotencyKey,
              },
            },
          });

          if (existingPayment) {
            if (existingPayment.status === PaymentStatus.SUCCEEDED) {
              return {
                kind: 'SUCCEEDED',
                receipt: {
                  paymentId: existingPayment.id,
                  orderId: existingPayment.orderId,
                  providerRef: existingPayment.providerRef,
                  method: existingPayment.method,
                  amount: formatAmount(existingPayment.amount),
                  paymentStatus: existingPayment.status,
                  orderStatus: order.status,
                  createdAt: existingPayment.createdAt.toISOString(),
                },
              };
            }

            return {
              kind: 'DECLINED',
              paymentId: existingPayment.id,
              providerRef: existingPayment.providerRef,
              failureReason:
                existingPayment.failureReason ?? 'Payment was declined',
            };
          }
        }

        if (order.status === OrderStatus.PAID) {
          throw new ApiError(
            409,
            'PAYMENT_ALREADY_PROCESSED',
            'Order has already been paid',
          );
        }

        if (order.status !== OrderStatus.PENDING) {
          throw new ApiError(
            400,
            'INVALID_STATUS_TRANSITION',
            `Cannot pay order in status ${order.status}; only PENDING orders can be paid`,
          );
        }

        const authoritativeAmount = new Prisma.Decimal(order.totalAmount);
        const gatewayResult = gateway.charge({
          orderId: order.id,
          amount: formatAmount(authoritativeAmount),
          method,
          scenario,
        });

        if (gatewayResult.status === PaymentStatus.FAILED) {
          const failedPayment = await tx.payment.create({
            data: {
              orderId: order.id,
              userId,
              method,
              status: PaymentStatus.FAILED,
              amount: authoritativeAmount,
              providerRef: gatewayResult.providerRef,
              idempotencyKey,
              failureReason:
                gatewayResult.failureReason ?? 'Mock payment gateway declined',
            },
          });

          return {
            kind: 'DECLINED',
            paymentId: failedPayment.id,
            providerRef: failedPayment.providerRef,
            failureReason:
              failedPayment.failureReason ?? 'Mock payment gateway declined',
          };
        }

        const updated = await tx.order.updateMany({
          where: {
            id: order.id,
            status: OrderStatus.PENDING,
          },
          data: {
            status: OrderStatus.PAID,
            updatedAt: new Date(),
          },
        });

        if (updated.count !== 1) {
          const latest = await tx.order.findUnique({
            where: { id: order.id },
            select: { status: true },
          });

          if (latest?.status === OrderStatus.PAID) {
            throw new ApiError(
              409,
              'PAYMENT_ALREADY_PROCESSED',
              'Order has already been paid',
            );
          }

          throw new ApiError(
            400,
            'INVALID_STATUS_TRANSITION',
            'Order is no longer in PENDING status',
          );
        }

        const payment = await tx.payment.create({
          data: {
            orderId: order.id,
            userId,
            method,
            status: PaymentStatus.SUCCEEDED,
            amount: authoritativeAmount,
            providerRef: gatewayResult.providerRef,
            idempotencyKey,
            failureReason: null,
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            previousStatus: OrderStatus.PENDING,
            newStatus: OrderStatus.PAID,
            changedById: userId,
          },
        });

        return {
          kind: 'SUCCEEDED',
          receipt: {
            paymentId: payment.id,
            orderId: payment.orderId,
            providerRef: payment.providerRef,
            method: payment.method,
            amount: formatAmount(payment.amount),
            paymentStatus: payment.status,
            orderStatus: OrderStatus.PAID,
            createdAt: payment.createdAt.toISOString(),
          },
        };
      },
      {
        maxWait: 10_000,
        timeout: 20_000,
      },
    );
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    throw new ApiError(
      500,
      'INTERNAL_ERROR',
      'Failed to process payment',
    );
  }

  if (outcome.kind === 'DECLINED') {
    throw new ApiError(402, 'PAYMENT_DECLINED', outcome.failureReason, {
      paymentId: outcome.paymentId,
      providerRef: outcome.providerRef,
      paymentStatus: PaymentStatus.FAILED,
      orderStatus: OrderStatus.PENDING,
    });
  }

  return outcome.receipt;
}

export async function getPaymentsForOrder(input: {
  orderId: string;
  actorUserId: string;
  actorRole: Role;
}): Promise<SerializedPaymentRecord[]> {
  const { orderId, actorUserId, actorRole } = input;

  if (!isUuid(orderId)) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, userId: true },
  });

  if (!order) {
    throw new ApiError(404, 'ORDER_NOT_FOUND', 'Order was not found');
  }

  if (actorRole !== Role.ADMIN && order.userId !== actorUserId) {
    throw new ApiError(
      403,
      'FORBIDDEN_RESOURCE',
      'You do not have access to this order',
    );
  }

  const payments = await prisma.payment.findMany({
    where: { orderId },
    orderBy: { createdAt: 'asc' },
  });

  return payments.map((payment) => ({
    id: payment.id,
    orderId: payment.orderId,
    providerRef: payment.providerRef,
    method: payment.method,
    amount: formatAmount(payment.amount),
    status: payment.status,
    failureReason: payment.failureReason,
    createdAt: payment.createdAt.toISOString(),
  }));
}
