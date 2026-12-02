export function getTierViewModel(tier) {
  const soldOut = tier.seatsLeft === 0;
  return { soldOut, disabled: soldOut, maxQuantity: Math.min(10, tier.seatsLeft), availabilityLabel: soldOut ? 'Sold out' : `${tier.seatsLeft} seats left`, buttonLabel: soldOut ? 'Sold out' : 'Book tickets' };
}

export function isValidQuantity(quantity, seatsLeft) {
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= Math.min(10, seatsLeft);
}
