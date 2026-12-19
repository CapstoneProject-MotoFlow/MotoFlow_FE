import { stockStatusLabels } from '../../shared/labels/status'
import { formatMoney } from '../../shared/utils/format'
import { Table } from './DocumentUi'
import type { AdjustmentEffects as Effects } from './types'

export default function AdjustmentEffects({ data }: { data: Effects }) {
  const applied = data.status === 'APPLIED'
  const closed = ['REJECTED', 'WITHDRAWN', 'CANCELLED'].includes(
    data.status ?? '',
  )
  const showValue = data.stockLines.some((line) => line.value != null)
  return (
    <>
      {!!data.stockLines.length && (
        <Table
          label="Ảnh hưởng tồn kho"
          headers={[
            'Phụ tùng',
            applied ? 'Trước điều chỉnh' : 'Hiện tại',
            'Chênh lệch',
            applied
              ? 'Sau điều chỉnh'
              : closed
                ? 'Nếu áp dụng'
                : 'Dự kiến sau điều chỉnh',
            ...(showValue ? ['Giá trị'] : []),
          ]}
        >
          {data.stockLines.map((line, index) => (
            <tr key={index}>
              <td>
                {line.partName}
                <small>
                  {line.sku} ·{' '}
                  {stockStatusLabels[line.stockStatus] ?? line.stockStatus}
                  {/* Mục 7 (PM 19/11): bỏ cột Lô; hàng xử lý theo lô (có hạn dùng) ghi lô ở dòng phụ. */}
                  {(line.manufacturerLotNo || line.lotId) &&
                    ' · Lô ' + (line.manufacturerLotNo || '#' + line.lotId)}
                </small>
              </td>
              <td>
                {line.currentQty == null
                  ? 'Không có dữ liệu'
                  : `${line.currentQty} ${line.baseUnit}`}
              </td>
              <td>
                {line.quantityChange} {line.baseUnit}
              </td>
              <td>
                {line.afterQty == null
                  ? 'Không có dữ liệu'
                  : `${line.afterQty} ${line.baseUnit}`}
              </td>
              {showValue && <td>{formatMoney(line.value)}</td>}
            </tr>
          ))}
        </Table>
      )}
      {!!data.amountLines.length && (
        <Table
          label="Ảnh hưởng số tiền"
          headers={[
            'Bản ghi',
            applied ? 'Trước điều chỉnh' : 'Đang ghi',
            'Chênh lệch',
            applied
              ? 'Sau điều chỉnh'
              : closed
                ? 'Nếu áp dụng'
                : 'Dự kiến sau điều chỉnh',
          ]}
        >
          {data.amountLines.map((line, index) => (
            <tr key={index}>
              <td>{line.label}</td>
              <td>
                {line.before == null
                  ? 'Không có dữ liệu'
                  : formatMoney(line.before)}
              </td>
              <td>{formatMoney(line.amountChange)}</td>
              <td>
                {line.after == null
                  ? 'Không có dữ liệu'
                  : formatMoney(line.after)}
              </td>
            </tr>
          ))}
        </Table>
      )}
      {!data.stockLines.length && !data.amountLines.length && (
        <p className="docs-muted">Chưa có dòng điều chỉnh.</p>
      )}
      {data.totalValue != null && (
        <p className="docs-total">
          Chênh lệch tiền <strong>{formatMoney(data.totalValue)}</strong>
        </p>
      )}
    </>
  )
}
