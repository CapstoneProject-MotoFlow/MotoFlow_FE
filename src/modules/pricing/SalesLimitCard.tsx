import { useRef, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import { ListCard, StatusBadge } from '../../shared/ui/list'
import { ruleStateTones, statusTone } from '../../shared/labels/statusTones'
import { inventoryError } from '../inventory/api'
import { date, percentValid, stateNames, today, type Limit } from './model'
export default function SalesLimitCard({
  title,
  type,
  limit,
  onSaved,
}: {
  title: string
  type: string
  limit: Limit
  onSaved: () => void
}) {
  const [rate, setRate] = useState(''),
    [effective, setEffective] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [all, setAll] = useState(false),
    lock = useRef(false)
  const valid = percentValid(rate) && effective >= today(),
    margin = type === 'MINIMUM_MARGIN'
  return (
    <ListCard
      title={
        <>
          {title}
          {margin && (
            <span
              className="pricing-help"
              title="Lãi tối thiểu (%) so với giá vốn bình quân."
              aria-label="Lãi tối thiểu (%) so với giá vốn bình quân."
            >
              ⓘ
            </span>
          )}
        </>
      }
      className="pricing-limit-card"
    >
      <div className="pricing-limit-body">
        <div className="pricing-current-limit">
          <strong>{limit.current ? limit.current.rate + '%' : '—'}</strong>
          <span>
            {limit.current
              ? 'đang áp dụng từ ' + date(limit.current.effectiveFrom)
              : 'Chưa thiết lập'}
          </span>
          {limit.scheduled && (
            <StatusBadge tone="info">
              {limit.scheduled.rate}% từ {date(limit.scheduled.effectiveFrom)}
            </StatusBadge>
          )}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!valid || lock.current) return
            lock.current = true
            setBusy(true)
            setError('')
            try {
              await axiosClient.put('/pricing/sales-limits', {
                limitType: type,
                rate: Number(rate),
                effectiveDate: effective,
              })
              setRate('')
              setEffective('')
              onSaved()
            } catch (err) {
              setError(inventoryError(err))
            } finally {
              lock.current = false
              setBusy(false)
            }
          }}
        >
          <div className="pricing-limit-inputs">
            <label>
              {margin ? 'Lãi tối thiểu mới (%)' : 'Ngưỡng mới'} <span>*</span>
              <div className="pricing-percent-input">
                <input
                  aria-label={margin ? 'Lãi tối thiểu mới (%)' : 'Ngưỡng mới'}
                  required
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={rate}
                  disabled={busy}
                  onChange={(e) => setRate(e.target.value)}
                />
                <span>%</span>
              </div>
            </label>
            <label>
              Áp dụng từ <span>*</span>
              <input
                aria-label={'Áp dụng từ · ' + title}
                required
                type="date"
                min={today()}
                value={effective}
                disabled={busy}
                onChange={(e) => setEffective(e.target.value)}
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="pricing-negative">
              {error}
            </p>
          )}
          {limit.scheduled &&
            effective &&
            effective < limit.scheduled.effectiveFrom.slice(0, 10) && (
              <p className="pricing-notice">
                Mức {limit.scheduled.rate}% đã hẹn từ{' '}
                {date(limit.scheduled.effectiveFrom)} vẫn sẽ áp dụng vào ngày
                đó.
              </p>
            )}
          <button className="mf-btn mf-btn--primary" disabled={!valid || busy}>
            {busy ? 'Đang lưu…' : margin ? 'Lưu lãi tối thiểu' : 'Lưu ngưỡng'}
          </button>
        </form>
      </div>
      <div className="mf-table-scroll">
        <table className="mf-table mf-table--fit">
          <thead>
            <tr>
              <th>Mức</th>
              <th>Áp dụng</th>
              <th>Người đặt</th>
            </tr>
          </thead>
          <tbody>
            {(all ? limit.history : limit.history.slice(0, 3)).map((v) => (
              <tr key={v.id}>
                <td>
                  <strong>{v.rate}%</strong>
                </td>
                <td>
                  <div className="mf-badges">
                    {date(v.effectiveFrom)}
                    {v.effectiveTo && <> – {date(v.effectiveTo)}</>}
                    {v.state !== 'SUPERSEDED' && (
                      <StatusBadge tone={statusTone(ruleStateTones, v.state)}>
                        {v.state === 'SCHEDULED'
                          ? 'Sắp áp dụng'
                          : (stateNames[v.state] ?? v.state)}
                      </StatusBadge>
                    )}
                  </div>
                </td>
                <td>
                  {v.setByName}
                  <small>
                    {date(v.setAt)} · {v.setAt.slice(11, 16)}
                  </small>
                </td>
              </tr>
            ))}
            {!limit.history.length && (
              <tr>
                <td colSpan={3} className="mf-table-empty">
                  Chưa có lịch sử thay đổi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {limit.history.length > 3 && (
        <div className="pricing-history-footer">
          <button
            type="button"
            className="mf-btn mf-btn--link"
            onClick={() => setAll((v) => !v)}
          >
            {all
              ? 'Thu gọn'
              : 'Xem tất cả ' + limit.history.length + ' lần thay đổi'}
          </button>
        </div>
      )}
    </ListCard>
  )
}
