import { useState } from 'react'
import { HeadButton } from './CardHead'
import TransferAction from './TransferAction'
import { redispatchChoices } from './transferRules'

type Choice = ReturnType<typeof redispatchChoices>[number]

export default function RedispatchAction({
  orderId,
  choices,
  primary,
  onSaved,
}: {
  orderId: number
  choices: Choice[]
  primary: boolean
  onSaved: (message: string) => void
}) {
  // Keep the version seen when opening the dialog, even if a live refresh updates the order.
  const [selected, setSelected] = useState<Choice>()
  const [quantity, setQuantity] = useState('')
  const qty = Number(quantity)
  function choose(line: Choice) {
    setSelected(line)
    setQuantity(String(line.pending))
  }
  const current = choices.find((choice) => choice.caseId === selected?.caseId)
  const stale =
    !current ||
    current.expectedRedispatchedQty !== selected?.expectedRedispatchedQty ||
    current.pending !== selected?.pending
  const valid =
    selected && Number.isInteger(qty) && qty > 0 && qty <= selected.pending
  return (
    <>
      {choices.length > 0 && (
        <HeadButton
          action={{
            key: 'redispatch',
            label: 'Xác nhận xuất bù',
            icon: 'truck',
            primary,
            onClick: () => choose(choices[0]),
          }}
        />
      )}
      {selected && (
        <TransferAction
          title="Xác nhận xuất bù hàng giao sai"
          path={`/transfer-orders/${orderId}/discrepancies/${selected.caseId}/redispatch`}
          disabled={stale || !valid}
          payload={() => ({
            quantity: qty,
            expectedRedispatchedQty: selected.expectedRedispatchedQty,
          })}
          onClose={() => setSelected(undefined)}
          onSaved={() => {
            setSelected(undefined)
            onSaved(
              `Đã xác nhận xuất bù ${qty} × ${selected.sku}. Kho nhận có thể lập phiếu khi hàng đến.`,
            )
          }}
        >
          <label>
            Phụ tùng cần gửi đúng mã
            <select
              value={selected.caseId}
              onChange={(event) => {
                const choice = choices.find(
                  (item) => item.caseId === Number(event.target.value),
                )
                if (choice) choose(choice)
              }}
            >
              {choices.map((item) => (
                <option key={item.caseId} value={item.caseId}>
                  {item.sku} · {item.partName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Số lượng đã gửi bù (tối đa {selected.pending})
            <input
              type="number"
              min={1}
              max={selected.pending}
              step={1}
              required
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </label>
          {stale ? (
            <p role="alert">
              Số lượng đã thay đổi. Đóng hộp thoại và kiểm tra lại lệnh.
            </p>
          ) : (
            !valid && (
              <p role="alert">Nhập số nguyên từ 1 đến {selected.pending}.</p>
            )
          )}
          <p className="tf-note">
            Chỉ xác nhận khi đã gửi đúng mã {selected.sku}. Kho nguồn đã trừ số
            hàng này khi xuất lệnh gốc. Thao tác này không trừ tồn lần nữa.
          </p>
        </TransferAction>
      )}
    </>
  )
}
