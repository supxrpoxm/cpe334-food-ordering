import { randomUUID } from 'node:crypto';
import { PaymentMethod, PaymentStatus } from '@prisma/client';

export type MockPaymentScenario = 'APPROVE' | 'DECLINE';

export type MockGatewayChargeRequest = {
  orderId: string;
  amount: string;
  method: PaymentMethod;
  scenario: MockPaymentScenario;
};

export type MockGatewayChargeResponse = {
  status: PaymentStatus;
  providerRef: string;
  failureReason: string | null;
};

export interface MockPaymentGatewayAdapter {
  charge(request: MockGatewayChargeRequest): MockGatewayChargeResponse;
}

export const defaultMockPaymentGateway: MockPaymentGatewayAdapter = {
  charge(request: MockGatewayChargeRequest): MockGatewayChargeResponse {
    const providerRef = `MOCK-PAY-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

    if (request.scenario === 'DECLINE') {
      return {
        status: PaymentStatus.FAILED,
        providerRef,
        failureReason: `Mock ${request.method} gateway declined transaction for order ${request.orderId}`,
      };
    }

    return {
      status: PaymentStatus.SUCCEEDED,
      providerRef,
      failureReason: null,
    };
  },
};
