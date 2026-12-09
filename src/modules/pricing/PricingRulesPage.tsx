import { useRef, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import FormDialog from '../../shared/ui/FormDialog'
import { useInventoryData, inventoryError } from '../inventory/api'
import { InventoryNotice } from '../inventory/components'
import {
  today,
  date,
  percentValid,
  type Rules,
  type Limits,
  type Category,
} from './model'
import SalesLimitCard from './SalesLimitCard'
import SuggestionRules from './SuggestionRules'
import './pricing.css'
export default function PricingRulesPage() {
  const [revision, setRevision] = useState(0),
    [tab, setTab] = useState('limits'),
    [notice, setNotice] = useState('')
  const rules = useInventoryData<Rules>(
      '/pricing/markup-rules',
      {},
      revision,
      tab === 'suggestions',
    ),
    limits = useInventoryData<Limits>(
      '/pricing/sales-limits',
      {},
      revision,
      tab === 'limits' || tab === 'tax',
    )
  const categories = useInventoryData<Category[]>(
    '/part-categories',
    {},
    0,
    tab === 'suggestions',
  )
  function saved() {
    setRevision((n) => n + 1)
    setNotice(tab === 'tax' ? 'Đã lưu thuế suất.' : 'Đã lưu cấu hình giá.')
  }
  return (
    <main className="dashboard-content pricing-page pricing-rules-page">
      <header>
        <h1>Quy tắc giá</h1>
      </header>
      <div className="pricing-tabs" role="tablist" aria-label="Quy tắc giá">
        <button
          role="tab"
          aria-selected={tab === 'limits'}
          onClick={() => {
            setTab('limits')
            setNotice('')
          }}
        >
          Ngưỡng chiết khấu và lãi tối thiểu
        </button>
        <button
          role="tab"
          aria-selected={tab === 'suggestions'}
          onClick={() => {
            setTab('suggestions')
            setNotice('')
          }}
        >
          Giá bán lẻ gợi ý
        </button>
        <button
          role="tab"
          aria-selected={tab === 'tax'}
          onClick={() => {
            setTab('tax')
            setNotice('')
          }}
        >
          Thuế
        </button>
      </div>
      {notice && (
        <p role="status" className="pricing-notice">
          {notice}
        </p>
      )}
      <InventoryNotice
        loading={rules.loading || limits.loading}
        error={rules.error || limits.error}
      />
      {tab === 'suggestions' && (
        <>
          <InventoryNotice
            loading={categories.loading}
            error={categories.error}
          />
          {rules.data && categories.data && (
            <SuggestionRules
              key={revision}
              config={rules.data.current ?? rules.data.scheduled}
              scheduled={rules.data.scheduled}
              categories={categories.data}
              onSaved={saved}
            />
          )}
        </>
      )}
      {tab === 'limits' && limits.data && (
        <div className="pricing-limit-grid">
          <SalesLimitCard
            title="Ngưỡng chiết khấu tối đa"
            type="DISCOUNT_THRESHOLD"
            limit={limits.data.discountThreshold}
            onSaved={saved}
          />
          <SalesLimitCard
            title="Lãi tối thiểu (%)"
            type="MINIMUM_MARGIN"
            limit={limits.data.minimumMargin}
            onSaved={saved}
          />
        </div>
      )}
      {tab === 'tax' && limits.data && (
        <div className="pricing-limit-grid">
          <SalesLimitCard
            title="Thuế GTGT (VAT) trên doanh thu"
            type="HKD_VAT_RATE"
            limit={limits.data.householdVatRate}
            onSaved={saved}
            showDefault
            help="Tỷ lệ % thuế GTGT tính trên doanh thu của hộ kinh doanh, áp dụng chung cho mọi cửa hàng."
            inputLabel="Thuế suất VAT mới (%)"
            saveLabel="Lưu thuế suất VAT"
            note="Mỗi đơn chốt VAT theo mức đang áp dụng vào lúc hoàn tất. Đơn đã hoàn tất giữ nguyên mức cũ."
          />
          <SalesLimitCard
            title="Thuế TNCN tạm nộp trên doanh thu"
            type="HKD_PIT_PREPAY_RATE"
            limit={limits.data.pitPrepayRate}
            onSaved={saved}
            showDefault
            help="Tỷ lệ % thuế TNCN tạm nộp tính trên phần doanh thu vượt ngưỡng miễn thuế."
            inputLabel="Tỷ lệ TNCN tạm nộp mới (%)"
            saveLabel="Lưu tỷ lệ TNCN"
            note="Chỉ dùng để ước tính thuế trong báo cáo thuế, không làm thay đổi giá hay tổng tiền đơn."
          />
        </div>
      )}
    </main>
  )
}
export function LimitEditor({
  type,
  onClose,
  onSaved,
}: {
  type: string
  onClose: () => void
  onSaved: () => void
}) {
  const [rate, setRate] = useState(''),
    [effective, setEffective] = useState(today()),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    lock = useRef(false),
    valid = percentValid(rate) && effective >= today()
  const limits = useInventoryData<Limits>('/pricing/sales-limits')
  const scheduled =
    type === 'DISCOUNT_THRESHOLD'
      ? limits.data?.discountThreshold.scheduled
      : limits.data?.minimumMargin.scheduled
  return (
    <FormDialog
      title={
        type === 'DISCOUNT_THRESHOLD'
          ? 'Đặt chiết khấu tối đa'
          : 'Đặt lãi tối thiểu'
      }
      formId="sales-limit"
      submitLabel="Lưu ngưỡng"
      busy={busy}
      submitDisabled={!valid}
      onClose={onClose}
    >
      <form
        id="sales-limit"
        className="pricing-dialog"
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
            onSaved()
          } catch (err) {
            setError(inventoryError(err))
          } finally {
            lock.current = false
            setBusy(false)
          }
        }}
      >
        {error && (
          <p className="pricing-negative" role="alert">
            {error}
          </p>
        )}
        <div className="pricing-grid">
          <label>
            Tỷ lệ (%) *
            <input
              required
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={rate}
              disabled={busy}
              onChange={(e) => setRate(e.target.value)}
            />
          </label>
          <label>
            Áp dụng từ *
            <input
              required
              type="date"
              min={today()}
              value={effective}
              disabled={busy}
              onChange={(e) => setEffective(e.target.value)}
            />
          </label>
        </div>
        {scheduled && effective < scheduled.effectiveFrom.slice(0, 10) && (
          <p className="pricing-notice">
            Mức {scheduled.rate}% đã hẹn từ {date(scheduled.effectiveFrom)} vẫn
            sẽ áp dụng vào ngày đó.
          </p>
        )}
        <p className="pricing-recap">
          Ngưỡng áp dụng toàn chuỗi. Lưu mới có thể thay thế lịch đã hẹn từ ngày
          áp dụng.
        </p>
      </form>
    </FormDialog>
  )
}
