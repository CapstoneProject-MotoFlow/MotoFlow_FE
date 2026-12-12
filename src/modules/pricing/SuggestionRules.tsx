import { useEffect, useRef, useState } from 'react'
import axiosClient from '../../shared/api/axiosClient'
import SearchableFilter from '../../shared/ui/SearchableFilter'
import { inventoryError, useInventoryData } from '../inventory/api'
import { InventoryNotice } from '../inventory/components'
import type { Page } from '../inventory/types'
import { ListCard } from '../../shared/ui/list'
import {
  date,
  money,
  today,
  percentValid,
  flattenCategories,
  initialRounding,
  markupPayload,
  roundingNames,
  type Config,
  type Category,
  type Preview,
  type RoundingRule,
} from './model'

type ProductOption = { id: number; sku: string; partName: string }
type ProductRate = ProductOption & { rate: string }
const vehicleNames: Record<string, string> = {
  MOTORCYCLE: 'Xe máy',
  BICYCLE: 'Xe đạp',
  E_MOTORCYCLE: 'Xe máy điện',
  E_BICYCLE: 'Xe đạp điện',
}
export default function SuggestionRules({
  config,
  scheduled,
  categories,
  onSaved,
}: {
  config: Config | null
  scheduled?: Config | null
  categories: Category[]
  onSaved: () => void
}) {
  const flat = flattenCategories(categories),
    categoryRows = [
      ...flat,
      ...(config?.categories ?? [])
        .filter((c) => !flat.some((x) => x.id === c.categoryId))
        .map((c) => ({
          id: c.categoryId,
          categoryName: c.categoryName,
          vehicleType: c.vehicleType,
        })),
    ]
  const [rounding, setRounding] = useState<RoundingRule>(() =>
      initialRounding(config),
    ),
    [rates, setRates] = useState<Record<number, string>>(() =>
      Object.fromEntries(
        config?.categories.map((c) => [c.categoryId, String(c.markupRate)]) ??
          [],
      ),
    ),
    [products, setProducts] = useState<ProductRate[]>(
      () =>
        config?.products.map((p) => ({
          id: p.productId,
          sku: p.sku,
          partName: p.partName,
          rate: String(p.markupRate),
        })) ?? [],
    ),
    [search, setSearch] = useState<string | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    lock = useRef(false)
  const catalog = useInventoryData<Page<ProductOption>>(
    '/products',
    { q: search?.trim(), size: 10 },
    0,
    search !== null && !busy,
  )
  const productOptions = catalog.data?.items ?? []
  function chooseProduct(value: string) {
    const product = productOptions.find((part) => String(part.id) === value)
    if (!product) return
    setProducts((rows) =>
      rows.some((row) => row.id === product.id)
        ? rows
        : [...rows, { ...product, rate: '' }],
    )
    requestAnimationFrame(() =>
      document.getElementById('markup-rate-' + product.id)?.focus(),
    )
  }
  const valid =
    (Object.values(rates).some((v) => v !== '') || products.length > 0) &&
    Object.values(rates).every((v) => v === '' || percentValid(v, 999.99)) &&
    products.every((p) => percentValid(p.rate, 999.99))
  const payload = markupPayload(rounding, rates, products),
    key = JSON.stringify(payload)
  const [preview, setPreview] = useState<{
    key: string
    rows?: Preview[]
    error?: string
  }>()
  useEffect(() => {
    if (!valid) return
    const controller = new AbortController(),
      timer = setTimeout(() => {
        void axiosClient
          .post<Preview[]>('/pricing/markup-rules/preview', JSON.parse(key), {
            signal: controller.signal,
          })
          .then(({ data }) => {
            if (!controller.signal.aborted) setPreview({ key, rows: data })
          })
          .catch((e) => {
            if (!controller.signal.aborted)
              setPreview({ key, error: inventoryError(e) })
          })
      }, 400)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [key, valid])
  const shown = valid && preview?.key === key ? preview : undefined
  async function save() {
    if (!valid || lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await axiosClient.post('/pricing/markup-rules', {
        ...payload,
        effectiveDate: today(),
      })
      onSaved()
    } catch (e) {
      setError(inventoryError(e))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  return (
    <form
      className="pricing-suggestion-grid"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <fieldset className="pricing-suggestion-left" disabled={busy}>
        <section className="pricing-card">
          <div className="pricing-heading">
            <h2>
              <label htmlFor="suggestion-rounding">Làm tròn giá gợi ý</label>
            </h2>
            <div className="pricing-filter-choice">
              <select
                id="suggestion-rounding"
                value={rounding}
                onChange={(e) => setRounding(e.target.value as RoundingRule)}
              >
                {Object.entries(roundingNames).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>
        <section className="pricing-card">
          <div className="pricing-heading">
            <h2>Tỷ lệ cộng thêm theo nhóm hàng</h2>
            <span
              title="Phụ tùng ưu tiên tỷ lệ riêng, sau đó đến nhóm và nhóm cha gần nhất có tỷ lệ."
              className="pricing-help"
            >
              ⓘ
            </span>
          </div>
          <div className="pricing-table">
            <table>
        <ListCard
          title={
            <>
              Tỷ lệ cộng thêm theo nhóm hàng
              <span
                title="Phụ tùng ưu tiên tỷ lệ riêng, sau đó đến nhóm và nhóm cha gần nhất có tỷ lệ."
                className="pricing-help"
              >
                ⓘ
              </span>
            </>
          }
        >
          <div className="mf-table-scroll">
            <table className="mf-table mf-table--fit">
              <thead>
                <tr>
                  <th>Nhóm hàng</th>
                  <th>Loại xe</th>
                  <th className="mf-num">Tỷ lệ cộng thêm</th>
                </tr>
              </thead>
              <tbody>
                {categoryRows.map((c) => (
                  <tr key={c.id}>
                    <td>{c.categoryName}</td>
                    <td>{vehicleNames[c.vehicleType ?? ''] ?? '—'}</td>
                    <td className="mf-num">
                      <div className="pricing-inline-percent">
                        <input
                          aria-label={
                            'Tỷ lệ ' +
                            c.categoryName +
                            (c.vehicleType
                              ? ' · ' + vehicleNames[c.vehicleType]
                              : '')
                          }
                          type="number"
                          min="0"
                          max="999.99"
                          step="0.01"
                          placeholder="—"
                          value={rates[c.id] ?? ''}
                          onChange={(e) =>
                            setRates((p) => ({ ...p, [c.id]: e.target.value }))
                          }
                        />
                        <span>%</span>
                      </div>
                    </td>
                  </tr>
                ))}
                {!categoryRows.length && (
                  <tr>
                    <td colSpan={3} className="mf-table-empty">
                      Chưa có nhóm hàng.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </ListCard>
        <ListCard title="Riêng từng phụ tùng">
          <div className="pricing-product-filter">
            <SearchableFilter
              label="Tìm và thêm phụ tùng"
              searchPlaceholder="Tìm theo tên phụ tùng hoặc SKU…"
              value=""
              options={productOptions.map((part) => ({
                value: String(part.id),
                label: part.partName + ' · ' + part.sku,
              }))}
              disabled={busy}
              loading={catalog.loading}
              onSearch={setSearch}
              onChange={chooseProduct}
            />
            {catalog.error && <InventoryNotice error={catalog.error} />}
          </div>
          {products.map((p) => (
            <div key={p.id} className="pricing-override-row">
              <div className="pricing-override-part">
                <span>{p.partName}</span>
                <small>{p.sku}</small>
              </div>
              <div className="pricing-inline-percent">
                <input
                  id={'markup-rate-' + p.id}
                  aria-label={'Tỷ lệ riêng ' + p.partName}
                  required
                  type="number"
                  min="0"
                  max="999.99"
                  step="0.01"
                  value={p.rate}
                  onChange={(e) =>
                    setProducts((rows) =>
                      rows.map((x) =>
                        x.id === p.id ? { ...x, rate: e.target.value } : x,
                      ),
                    )
                  }
                />
                <span>%</span>
              </div>
              <button
                type="button"
                className="mf-btn mf-btn--sm mf-btn--secondary"
                onClick={() =>
                  setProducts((rows) => rows.filter((x) => x.id !== p.id))
                }
              >
                Bỏ
              </button>
            </div>
          ))}
        </ListCard>
      </fieldset>
      <div className="pricing-suggestion-right">
        <ListCard title="Xem trước giá gợi ý">
          <InventoryNotice loading={valid && !shown} error={shown?.error} />
          {!valid && (
            <p className="pricing-empty">Hoàn tất tỷ lệ để xem trước.</p>
          )}
          {shown?.rows && (
            <div className="mf-table-scroll">
              <table className="mf-table mf-table--fit">
                <thead>
                  <tr>
                    <th>Phụ tùng</th>
                    <th className="mf-num">
                      Giá nhập
                      <br />
                      gần nhất
                    </th>
                    <th className="mf-num">Gợi ý</th>
                    <th className="mf-num">Hiện hành</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.rows.map((p) => {
                    const diff =
                      p.suggestedPrice != null && p.currentPrice != null
                        ? p.suggestedPrice - p.currentPrice
                        : null
                    return (
                      <tr key={p.productId}>
                        <td>{p.partName}</td>
                        <td className="mf-num">
                          {money(p.latestPurchasePrice)}
                        </td>
                        <td className="mf-num">
                          <strong>{money(p.suggestedPrice)}</strong>
                          {diff != null && diff !== 0 && (
                            <small
                              className={
                                diff > 0
                                  ? 'pricing-positive'
                                  : 'pricing-negative'
                              }
                            >
                              {diff > 0 ? '+' : ''}
                              {money(diff)}
                              {p.currentPrice
                                ? ' (' +
                                  (diff > 0 ? '+' : '') +
                                  (
                                    (diff / p.currentPrice) *
                                    100
                                  ).toLocaleString('vi-VN', {
                                    maximumFractionDigits: 2,
                                  }) +
                                  '%)'
                                : ''}
                            </small>
                          )}
                        </td>
                        <td className="mf-num">{money(p.currentPrice)}</td>
                      </tr>
                    )
                  })}
                  {!shown.rows.length && (
                    <tr>
                      <td colSpan={4} className="mf-table-empty">
                        Chưa có phụ tùng để tính giá gợi ý.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </ListCard>
        <ListCard>
          <div className="pricing-rule-save">
            <button
              className="mf-btn mf-btn--primary"
              disabled={!valid || busy}
            >
              {busy ? 'Đang lưu…' : 'Lưu quy tắc'}
            </button>
            {error && (
              <p role="alert" className="pricing-negative">
                {error}
              </p>
            )}
            {!valid && (
              <p className="pricing-negative">
                Nhập tỷ lệ cộng thêm từ 0 đến 999,99%.
              </p>
            )}
            {scheduled && (
              <p className="pricing-notice">
                Bản đã hẹn từ {date(scheduled.effectiveFrom)} vẫn sẽ áp dụng vào
                ngày đó, thay thế cấu hình bạn đang lưu.
              </p>
            )}
            <p className="pricing-subtle">
              Quy tắc mới áp dụng ngay cho giá gợi ý.
            </p>
          </div>
        </ListCard>
      </div>
    </form>
  )
}
