import type { TransactionType } from "@prisma/client";

// `totalAmount` is the cash an operation moves: fees raise what a purchase
// costs and lower what a sale pays out.

function feeSign(type: TransactionType): 1 | -1 {
  return type === "SELL" || type === "TRANSFER_OUT" ? -1 : 1;
}

/** Total amount of an operation from its shares, price and fees. */
export function totalFromPrice(
  type: TransactionType,
  shares: number,
  pricePerShare: number,
  fees = 0
): number {
  return shares * pricePerShare + feeSign(type) * fees;
}

/** Price per share implied by the total amount and fees. */
export function priceFromTotal(
  type: TransactionType,
  shares: number,
  totalAmount: number,
  fees = 0
): number {
  return (totalAmount - feeSign(type) * fees) / shares;
}
