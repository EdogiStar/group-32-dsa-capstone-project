export function createMockPaymentGateway() {
  return {
    async charge({ shouldDecline = false, cardNumber, amountCents }) {
      const normalized = String(cardNumber ?? '').replace(/[\s-]/g, '');
      return shouldDecline || normalized === '4000000000000002'
        ? { success: false, code: 'PAYMENT_DECLINED' }
        : { success: true, amountCents };
    },
    async refund({ amountCents, reference }) {
      return { success: true, amountCents, reference };
    },
  };
}
