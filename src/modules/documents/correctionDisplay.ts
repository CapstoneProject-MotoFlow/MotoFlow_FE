import type { AdjustmentEffects } from './types'

export function paymentCorrectionDisplay(
  originalAmount: number | null | undefined,
  preview: AdjustmentEffects | undefined,
  paymentId: number,
) {
  const line = preview?.amountLines.find(
    (amountLine) => amountLine.paymentId === paymentId,
  )
  return {
    label: line ? 'Đang ghi' : 'Số tiền gốc',
    amount: line?.before ?? originalAmount,
    delta: line?.amountChange ?? null,
  }
}
