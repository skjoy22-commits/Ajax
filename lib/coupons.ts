/**
 * Calculates discounted price for a booking service when a valid promo coupon is applied.
 */
export function applyCouponDiscount(
  originalPrice: number,
  discountPercent: number
): { original: number; discountAmount: number; finalPrice: number } {
  const safeOriginal = Math.max(0, originalPrice);
  const safePct = Math.min(100, Math.max(0, discountPercent));
  const discountAmount = Math.round((safeOriginal * safePct) / 100);
  return {
    original: safeOriginal,
    discountAmount,
    finalPrice: Math.max(0, safeOriginal - discountAmount),
  };
}
