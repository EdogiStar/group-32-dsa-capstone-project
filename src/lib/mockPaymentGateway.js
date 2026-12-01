export function createMockPaymentGateway() {
  return {
    async charge({ shouldDecline = false, amountCents }) {
      return shouldDecline ? { success: false, code: 'PAYMENT_DECLINED' } : { success: true, amountCents };
    },
  };
}
