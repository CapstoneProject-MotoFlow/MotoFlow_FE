/**
 * File: modules/admin/pages/AdminTaxRulesPage.tsx
 * Loại: MÀN HÌNH — Quy tắc thuế (chỉ Admin).
 * Đường dẫn: /tax-rules.
 * Công dụng: Xem bộ quy tắc thuế hộ kinh doanh đang áp dụng, bộ đang hẹn, lịch sử thay đổi
 * (GET /api/v1/tax-rules) và cập nhật bộ quy tắc mới có ngày hiệu lực (POST /api/v1/tax-rules).
 */
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { isAxiosError } from 'axios'
import axiosClient from '../../../shared/api/axiosClient'
import ConfirmDialog from '../../../shared/ui/ConfirmDialog'
import FieldError from '../../../shared/ui/FieldError'
import PageHeader from '../../../shared/ui/PageHeader'
import { formatDateTime } from '../../../shared/utils/format'
import {
  TAX_RULES_CONFIRM_NOTE,
  TAX_RULES_LIMITATION_NOTE,
  bandRangeLabel,
  diffTaxRuleChanges,
  draftFromRuleSet,
  formatRuleDate,
  formatRuleMoney,
  formatRulePercent,
  MAX_PIT_BANDS,
  replacedSets,
  summarizePitBands,
  todayIso,
  validateTaxRuleDraft,
  type CreateTaxRuleRequest,
  type TaxRuleDraft,
  type TaxRuleErrors,
  type TaxRulesResponse,
  type TaxRuleState,
} from '../taxRules'
import '../admin.css'
import '../tax-rules.css'

const HISTORY_PREVIEW_COUNT = 3

const RULE_STATE_LABELS: Record<TaxRuleState, string> = {
  ACTIVE: 'Đang áp dụng',
  SCHEDULED: 'Sắp áp dụng',
  SUPERSEDED: 'Đã thay',
}

type TaxRulesApiError = {
  code?: string
  message?: string
  fieldErrors?: Record<string, string>
}

function apiErrorMessage(error: unknown): string {
  if (isAxiosError<TaxRulesApiError>(error)) {
    if (error.response?.status === 404) {
      return 'Chức năng cấu hình quy tắc thuế chưa sẵn sàng trên máy chủ (API /api/v1/tax-rules chưa được bật).'
    }
    const body = error.response?.data
    if (body?.message) {
      const fieldMessages = body.fieldErrors
        ? Object.values(body.fieldErrors).join(' ')
        : ''
      return fieldMessages ? `${body.message} ${fieldMessages}` : body.message
    }
  }
  return 'Không thể kết nối máy chủ. Vui lòng thử lại.'
}

export default function AdminTaxRulesPage() {
  const today = todayIso()
  const [data, setData] = useState<TaxRulesResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reloadTick, setReloadTick] = useState(0)

  const [draft, setDraft] = useState<TaxRuleDraft>(() =>
    draftFromRuleSet(null, today),
  )
  const [attempted, setAttempted] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState<CreateTaxRuleRequest | null>(null)
  const [showAllHistory, setShowAllHistory] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    axiosClient
      .get<TaxRulesResponse>('/tax-rules', { signal: controller.signal })
      .then((response) => {
        if (controller.signal.aborted) return
        setData(response.data)
        setDraft(draftFromRuleSet(response.data.current, todayIso()))
        setLoadError('')
        setLoading(false)
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setLoadError(apiErrorMessage(error))
        setLoading(false)
      })
    return () => controller.abort()
  }, [reloadTick])

  const reload = useCallback(() => {
    setLoading(true)
    setLoadError('')
    setReloadTick((value) => value + 1)
  }, [])

  const scheduled = data?.scheduled ?? null
  const history = data?.history ?? []
  const visibleHistory = showAllHistory
    ? history
    : history.slice(0, HISTORY_PREVIEW_COUNT)

  const validation = validateTaxRuleDraft(draft, today)
  const shownErrors: TaxRuleErrors = attempted
    ? validation.errors
    : { bandErrors: {} }

  function setField<K extends Exclude<keyof TaxRuleDraft, 'pitBands'>>(
    key: K,
    value: string,
  ) {
    setDraft((current) => ({ ...current, [key]: value }))
    setSubmitError('')
    setNotice('')
  }

  function setBandField(index: number, field: 'upTo' | 'rate', value: string) {
    setDraft((current) => ({
      ...current,
      pitBands: current.pitBands.map((band, i) =>
        i === index ? { ...band, [field]: value } : band,
      ),
    }))
    setSubmitError('')
    setNotice('')
  }

  /** Chèn một bậc mới ngay trước bậc cuối ("Trở lên"). */
  function addBand() {
    setDraft((current) => {
      const last = current.pitBands[current.pitBands.length - 1] ?? {
        upTo: '',
        rate: '',
      }
      const beforeLast = current.pitBands.slice(0, -1)
      return {
        ...current,
        pitBands: [...beforeLast, { upTo: '', rate: '' }, last],
      }
    })
  }

  function removeBand(index: number) {
    setDraft((current) => {
      if (current.pitBands.length <= 1) return current
      const nextBands = current.pitBands.filter((_, i) => i !== index)
      // Bậc cuối luôn là "Trở lên" (upTo rỗng).
      const lastIndex = nextBands.length - 1
      nextBands[lastIndex] = { ...nextBands[lastIndex], upTo: '' }
      return { ...current, pitBands: nextBands }
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setAttempted(true)
    setSubmitError('')
    if (!validation.payload) return
    setPending(validation.payload)
  }

  async function confirmSave() {
    if (!pending || busy) return
    setBusy(true)
    setSubmitError('')
    try {
      await axiosClient.post('/tax-rules', pending)
      setPending(null)
      setAttempted(false)
      setNotice(
        `Đã lưu bộ quy tắc thuế áp dụng từ ${formatRuleDate(pending.effectiveDate)}.`,
      )
      reload()
    } catch (error) {
      setPending(null)
      setSubmitError(apiErrorMessage(error))
    } finally {
      setBusy(false)
    }
  }

  const changes = pending ? diffTaxRuleChanges(data?.current, pending) : []
  const replaced = pending
    ? replacedSets(data?.current, data?.scheduled, pending.effectiveDate, today)
    : { scheduled: null, today: null }

  return (
    <main className="dashboard-content taxr-page">
      <PageHeader title="Quy tắc thuế" />

      <p className="taxr-limitation">{TAX_RULES_LIMITATION_NOTE}</p>

      {notice && (
        <p className="taxr-success" role="status">
          {notice}
        </p>
      )}

      {loadError ? (
        <div className="taxr-error" role="alert">
          <span>{loadError}</span>
          <button
            type="button"
            className="mf-btn mf-btn--secondary mf-btn--sm"
            onClick={reload}
          >
            Thử lại
          </button>
        </div>
      ) : loading && !data ? (
        <p role="status">Đang tải quy tắc thuế…</p>
      ) : (
        <>
          <div className="taxr-grid">
            <section className="taxr-panel" aria-label="Quy tắc đang áp dụng">
              <header>
                <h2>Đang áp dụng</h2>
                {scheduled && (
                  <span className="taxr-scheduled-badge">
                    Sắp áp dụng từ {formatRuleDate(scheduled.effectiveFrom)}
                  </span>
                )}
              </header>
              <div className="taxr-panel-body">
                {data?.current ? (
                  <>
                    <dl className="taxr-facts">
                      <div>
                        <dt>Thuế suất GTGT (VAT)</dt>
                        <dd>{formatRulePercent(data.current.vatRate)}</dd>
                      </div>
                      <div>
                        <dt>Tỷ lệ TNCN tạm nộp</dt>
                        <dd>{formatRulePercent(data.current.pitPrepayRate)}</dd>
                      </div>
                      <div>
                        <dt>Ngưỡng miễn thuế</dt>
                        <dd>{formatRuleMoney(data.current.exemptLimit)}</dd>
                      </div>
                      <div>
                        <dt>Ngưỡng khai GTGT theo tháng</dt>
                        <dd>
                          {formatRuleMoney(data.current.monthlyFilingLimit)}
                        </dd>
                      </div>
                      <div>
                        <dt>Ngày áp dụng</dt>
                        <dd>{formatRuleDate(data.current.effectiveFrom)}</dd>
                      </div>
                      <div>
                        <dt>Người đặt</dt>
                        <dd>{data.current.setByName || 'Dữ liệu khởi tạo'}</dd>
                      </div>
                    </dl>
                    {data.current.setAt && (
                      <p className="taxr-meta">
                        Cập nhật lúc: {formatDateTime(data.current.setAt)}
                        {data.current.note ? ` · ${data.current.note}` : ''}
                      </p>
                    )}
                    <div className="taxr-table-wrap">
                      <table className="taxr-table">
                        <thead>
                          <tr>
                            <th>Bậc</th>
                            <th>Mức doanh thu năm</th>
                            <th className="taxr-num">Thuế suất TNCN</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.current.pitBands.map((band, index) => (
                            <tr key={index}>
                              <td>Bậc {index + 1}</td>
                              <td>
                                {bandRangeLabel(data.current!.pitBands, index)}
                              </td>
                              <td className="taxr-num">
                                {formatRulePercent(band.rate)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <p className="taxr-meta">
                    Chưa có bộ quy tắc nào đang áp dụng.
                  </p>
                )}

                {scheduled && (
                  <div className="taxr-scheduled-box">
                    <strong>Bộ quy tắc đã hẹn áp dụng</strong>
                    <p>
                      Từ {formatRuleDate(scheduled.effectiveFrom)}: VAT{' '}
                      {formatRulePercent(scheduled.vatRate)}, TNCN tạm nộp{' '}
                      {formatRulePercent(scheduled.pitPrepayRate)}, miễn thuế{' '}
                      {formatRuleMoney(scheduled.exemptLimit)}, khai tháng{' '}
                      {formatRuleMoney(scheduled.monthlyFilingLimit)} ·{' '}
                      {summarizePitBands(scheduled.pitBands)}
                    </p>
                  </div>
                )}
              </div>
            </section>

            <section className="taxr-panel" aria-label="Cập nhật quy tắc mới">
              <header>
                <h2>Cập nhật quy tắc mới</h2>
              </header>
              <div className="taxr-panel-body">
                <form className="taxr-form" noValidate onSubmit={handleSubmit}>
                  <div className="taxr-form-grid">
                    <label className="taxr-field taxr-field--wide">
                      <span>
                        Ngày áp dụng<span className="taxr-required">*</span>
                      </span>
                      <input
                        type="date"
                        min={today}
                        value={draft.effectiveFrom}
                        disabled={busy}
                        onChange={(e) =>
                          setField('effectiveFrom', e.target.value)
                        }
                      />
                      <FieldError message={shownErrors.effectiveFrom} />
                    </label>

                    <label className="taxr-field">
                      <span>
                        Thuế suất GTGT (VAT, %)
                        <span className="taxr-required">*</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.vatRate}
                        disabled={busy}
                        onChange={(e) => setField('vatRate', e.target.value)}
                      />
                      <FieldError message={shownErrors.vatRate} />
                    </label>

                    <label className="taxr-field">
                      <span>
                        Tỷ lệ TNCN tạm nộp (%)
                        <span className="taxr-required">*</span>
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={draft.pitPrepayRate}
                        disabled={busy}
                        onChange={(e) =>
                          setField('pitPrepayRate', e.target.value)
                        }
                      />
                      <FieldError message={shownErrors.pitPrepayRate} />
                    </label>

                    <label className="taxr-field">
                      <span>
                        Ngưỡng miễn thuế (VND)
                        <span className="taxr-required">*</span>
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draft.exemptLimit}
                        disabled={busy}
                        onChange={(e) =>
                          setField('exemptLimit', e.target.value)
                        }
                      />
                      <FieldError message={shownErrors.exemptLimit} />
                    </label>

                    <label className="taxr-field">
                      <span>
                        Ngưỡng khai GTGT theo tháng (VND)
                        <span className="taxr-required">*</span>
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draft.monthlyFilingLimit}
                        disabled={busy}
                        onChange={(e) =>
                          setField('monthlyFilingLimit', e.target.value)
                        }
                      />
                      <FieldError message={shownErrors.monthlyFilingLimit} />
                    </label>
                  </div>

                  <div className="taxr-bands-section">
                    <div className="taxr-bands-head">
                      <h3>Biểu bậc thuế TNCN</h3>
                      <button
                        type="button"
                        className="mf-btn mf-btn--secondary mf-btn--sm"
                        disabled={
                          busy || draft.pitBands.length >= MAX_PIT_BANDS
                        }
                        title={
                          draft.pitBands.length >= MAX_PIT_BANDS
                            ? `Tối đa ${MAX_PIT_BANDS} bậc thuế TNCN.`
                            : undefined
                        }
                        onClick={addBand}
                      >
                        + Thêm bậc
                      </button>
                    </div>
                    <FieldError message={shownErrors.pitBands} />
                    <div className="taxr-table-wrap">
                      <table className="taxr-band-table">
                        <thead>
                          <tr>
                            <th>Bậc</th>
                            <th>Doanh thu năm đến (VND)</th>
                            <th>Thuế suất (%)</th>
                            <th aria-label="Thao tác" />
                          </tr>
                        </thead>
                        <tbody>
                          {draft.pitBands.map((band, index) => {
                            const last = index === draft.pitBands.length - 1
                            const bandError = shownErrors.bandErrors[index]
                            return (
                              <tr key={index}>
                                <td>Bậc {index + 1}</td>
                                <td>
                                  {last ? (
                                    <span className="taxr-band-last">
                                      Trở lên
                                    </span>
                                  ) : (
                                    <>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        className="taxr-band-input"
                                        aria-label={`Doanh thu đến bậc ${index + 1}`}
                                        value={band.upTo}
                                        disabled={busy}
                                        onChange={(e) =>
                                          setBandField(
                                            index,
                                            'upTo',
                                            e.target.value,
                                          )
                                        }
                                      />
                                      <FieldError message={bandError?.upTo} />
                                    </>
                                  )}
                                </td>
                                <td className="taxr-band-rate">
                                  <input
                                    type="text"
                                    inputMode="decimal"
                                    className="taxr-band-input"
                                    aria-label={`Thuế suất bậc ${index + 1}`}
                                    value={band.rate}
                                    disabled={busy}
                                    onChange={(e) =>
                                      setBandField(
                                        index,
                                        'rate',
                                        e.target.value,
                                      )
                                    }
                                  />
                                  <FieldError message={bandError?.rate} />
                                </td>
                                <td>
                                  {!last && draft.pitBands.length > 1 && (
                                    <button
                                      type="button"
                                      className="taxr-band-remove"
                                      disabled={busy}
                                      onClick={() => removeBand(index)}
                                    >
                                      Xóa
                                    </button>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <label className="taxr-field taxr-field--wide">
                    <span>Ghi chú / Căn cứ văn bản</span>
                    <textarea
                      maxLength={255}
                      value={draft.note}
                      disabled={busy}
                      placeholder="VD: Theo Nghị định / Luật TNCN mới..."
                      onChange={(e) => setField('note', e.target.value)}
                    />
                    <FieldError message={shownErrors.note} />
                  </label>

                  {submitError && <FieldError message={submitError} />}

                  <div className="taxr-form-actions">
                    <button
                      type="button"
                      className="mf-btn mf-btn--secondary"
                      disabled={busy}
                      onClick={() => {
                        setDraft(draftFromRuleSet(data?.current, todayIso()))
                        setAttempted(false)
                        setSubmitError('')
                      }}
                    >
                      Đặt lại theo mức đang áp dụng
                    </button>
                    <button
                      type="submit"
                      className="mf-btn mf-btn--primary"
                      disabled={busy}
                    >
                      {busy ? 'Đang lưu…' : 'Lưu quy tắc mới'}
                    </button>
                  </div>
                </form>
              </div>
            </section>
          </div>

          <section className="taxr-panel" aria-label="Lịch sử quy tắc thuế">
            <header>
              <h2>Lịch sử quy tắc thuế</h2>
              <span className="taxr-meta">{history.length} bản ghi</span>
            </header>
            {history.length === 0 ? (
              <div className="taxr-panel-body">
                <p className="taxr-meta">
                  Chưa có lịch sử cập nhật quy tắc thuế.
                </p>
              </div>
            ) : (
              <>
                <div className="taxr-table-wrap">
                  <table className="taxr-table taxr-history-table">
                    <thead>
                      <tr>
                        <th>Ngày áp dụng</th>
                        <th className="taxr-num">VAT</th>
                        <th className="taxr-num">TNCN tạm nộp</th>
                        <th className="taxr-num">Miễn thuế</th>
                        <th className="taxr-num">Khai tháng</th>
                        <th>Biểu bậc TNCN</th>
                        <th>Người đặt</th>
                        <th>Ghi chú</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleHistory.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <div className="taxr-history-effective">
                              <strong>
                                {formatRuleDate(item.effectiveFrom)}
                              </strong>
                              <span
                                className={`taxr-state taxr-state--${item.state.toLowerCase()}`}
                              >
                                {RULE_STATE_LABELS[item.state]}
                              </span>
                            </div>
                          </td>
                          <td className="taxr-num">
                            {formatRulePercent(item.vatRate)}
                          </td>
                          <td className="taxr-num">
                            {formatRulePercent(item.pitPrepayRate)}
                          </td>
                          <td className="taxr-num">
                            {formatRuleMoney(item.exemptLimit)}
                          </td>
                          <td className="taxr-num">
                            {formatRuleMoney(item.monthlyFilingLimit)}
                          </td>
                          <td className="taxr-history-bands">
                            <ul className="taxr-history-bands-list">
                              {item.pitBands.map((band, index) => (
                                <li key={index}>
                                  <span>
                                    {bandRangeLabel(item.pitBands, index)}:{' '}
                                  </span>
                                  <strong>
                                    {formatRulePercent(band.rate)}
                                  </strong>
                                </li>
                              ))}
                            </ul>
                          </td>
                          <td className="taxr-history-actor">
                            <div>{item.setByName || 'Dữ liệu khởi tạo'}</div>
                            {item.setAt && (
                              <div className="taxr-meta">
                                {formatDateTime(item.setAt)}
                              </div>
                            )}
                          </td>
                          <td className="taxr-history-note">
                            {item.note || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {history.length > HISTORY_PREVIEW_COUNT && (
                  <div className="taxr-history-footer">
                    <button
                      type="button"
                      className="mf-btn mf-btn--secondary mf-btn--sm"
                      onClick={() => setShowAllHistory((open) => !open)}
                    >
                      {showAllHistory
                        ? 'Thu gọn'
                        : `Xem tất cả (${history.length})`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {pending && (
        <ConfirmDialog
          title="Xác nhận cập nhật quy tắc thuế"
          confirmLabel="Xác nhận lưu"
          message={
            <>
              <p>Áp dụng từ ngày {formatRuleDate(pending.effectiveDate)}.</p>
              {changes.length > 0 ? (
                <ul className="taxr-confirm-list">
                  {changes.map((change) => (
                    <li key={change.label}>
                      <strong>{change.label}:</strong> {change.before} →{' '}
                      {change.after}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="taxr-meta">
                  Các tham số giữ nguyên so với bộ đang áp dụng.
                </p>
              )}
              {replaced.scheduled && (
                <p className="taxr-meta">
                  Lưu ý: bộ quy tắc đang hẹn áp dụng từ{' '}
                  {formatRuleDate(replaced.scheduled.effectiveFrom)} sẽ bị thay
                  bằng bộ này.
                </p>
              )}
              {replaced.today && (
                <p className="taxr-meta">
                  Lưu ý: bộ quy tắc đã lưu cho hôm nay sẽ bị thay bằng bộ này.
                </p>
              )}
              <p className="taxr-confirm-note">{TAX_RULES_CONFIRM_NOTE}</p>
            </>
          }
          onCancel={() => setPending(null)}
          onConfirm={confirmSave}
        />
      )}
    </main>
  )
}
