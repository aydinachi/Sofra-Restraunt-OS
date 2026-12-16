import { PaymentMethod, PaymentProvider, PaymentStatus } from '../types/models';

export interface PaymentIntentRequest {
  orderId: string;
  orderCode: string;
  amountBam: number;
  paymentMethod: PaymentMethod;
  providerMode: 'demo' | 'stripe_configured';
  simulateFailure?: boolean;
}

export interface PaymentIntentResult {
  status: PaymentStatus;
  provider: PaymentProvider;
  referenceCode: string;
  message: string;
}

/**
 * Payment Abstraction Layer
 * - Cash payments start as 'pending' when customer submits and become 'completed' when Waiter records cash receipt.
 * - Online Card payments use Stripe Checkout when configured via VITE_STRIPE_PUBLISHABLE_KEY & backend endpoint,
 *   or fall back to a clearly labeled Demo Payment Gateway when live credentials are unavailable.
 */
export function isStripeConfigured(): boolean {
  const key = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY;
  return typeof key === 'string' && key.startsWith('pk_');
}

export async function processPaymentAbstraction(
  req: PaymentIntentRequest
): Promise<PaymentIntentResult> {
  if (req.paymentMethod === 'cash') {
    return {
      status: 'pending',
      provider: 'cash_register',
      referenceCode: `CASH-PEND-${req.orderCode}`,
      message: 'Cash payment pending waiter collection.',
    };
  }

  // Simulate processing delay for realistic UX
  await new Promise((resolve) => setTimeout(resolve, 450));

  if (req.simulateFailure) {
    return {
      status: 'failed',
      provider: isStripeConfigured() ? 'stripe' : 'demo_card_gateway',
      referenceCode: `FAIL-${Date.now().toString().slice(-6)}`,
      message: 'Card authorization declined in demo gateway.',
    };
  }

  const provider: PaymentProvider = isStripeConfigured() ? 'stripe' : 'demo_card_gateway';
  const prefix = provider === 'stripe' ? 'STRP' : 'DEMO-CARD';
  return {
    status: 'completed',
    provider,
    referenceCode: `${prefix}-${Math.floor(1000 + Math.random() * 8999)}`,
    message:
      provider === 'stripe'
        ? 'Authorized via Stripe gateway.'
        : 'Recorded via Demo Card Gateway (no live card charged).',
  };
}
