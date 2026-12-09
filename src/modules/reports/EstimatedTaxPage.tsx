/**
 * File: modules/reports/EstimatedTaxPage.tsx
 * Loại: MÀN HÌNH — Thuế ước tính (chỉ Owner).
 * Đường dẫn: /reports/estimated-tax.
 * Công dụng: Hiển thị số thuế GTGT và TNCN ước tính theo năm từ GET /api/v1/reports/estimated-tax?year=,
 * bảng 4 quý (mở rộng từng quý theo cửa hàng), mốc ngưỡng doanh thu và bộ quy tắc thuế đang áp dụng (chỉ đọc).
 * Không hiển thị toSettle theo chốt 09/12/2026.
 */
import { Fragment, useCallback, useState } from 'react'
import { isAxiosError } from 'axios'
import axiosClient from '../../shared/api/axiosClient'
import Icon from '../../shared/ui/Icon'
import PageHeader from '../../shared/ui/PageHeader'
import { defaultTo, useLoad } from './reportData'
import {
  ESTIMATED_TAX_DISCLAIMER,
  formatTaxDate,
  formatTaxMoney,
  formatTaxPercent,
  pitBandRangeLabel,
  taxYearOptions,
  thresholdKindsLabel,
  thresholdProgressPercent,
  thresholdStatusText,
  type EstimatedTaxReport,
} from './estimatedTax'
import './reports.css'
import './estimated-tax.css'

type LoadedEstimate =
  | { kind: 'ok'; report: EstimatedTaxReport }
  | { kind: 'msg374'; message: string }

/** Khối nội dung Thuế ước tính (tách thuần để kiểm thử SSR không cần gọi API). */
export function EstimatedTaxView({
  report,
  expandedQuarters,
  onToggleQuarter,
}: {
  report: EstimatedTaxReport
  expandedQuarters: ReadonlySet<number>
  onToggleQuarter: (quarter: number) => void
}) {
  const { total, rules } = report
  return (
    <>
      {report.ordersWithoutVat > 0 && (
        <div className="etax-warning" role="alert">
          <Icon name="alert" />
          <span>
            Có {report.ordersWithoutVat} đơn hoàn tất hoặc điều chỉnh trong năm
            chưa có dữ liệu thuế GTGT, nên số thuế GTGT ước tính chưa bao gồm
            các đơn này.
          </span>
        </div>
      )}

      <section className="etax-kpis" aria-label="Tổng hợp thuế ước tính">
        <article className="etax-kpi">
          <span className="etax-kpi-label">Doanh thu thuần</span>
          <strong className="etax-kpi-value">
            {formatTaxMoney(total.revenue)}
          </strong>
          <p className="etax-kpi-sub">
            Tính đến {formatTaxDate(report.asOf)}
          </p>
        </article>
        <article className="etax-kpi">
          <span className="etax-kpi-label">Thuế GTGT (VAT) ước tính</span>
          <strong className="etax-kpi-value">
            {formatTaxMoney(total.vat)}
          </strong>
          <p className="etax-kpi-sub">
            Áp dụng khi doanh thu vượt {formatTaxMoney(rules.exemptLimit)}
          </p>
        </article>
        <article className="etax-kpi">
          <span className="etax-kpi-label">Thuế TNCN tạm nộp ước tính</span>
          <strong className="etax-kpi-value">
            {formatTaxMoney(total.pitPrepay)}
          </strong>
          <p className="etax-kpi-sub">
            Tỷ lệ hiện hành {formatTaxPercent(rules.pitPrepayRateNow)}
          </p>
        </article>
        <article className="etax-kpi">
          <span className="etax-kpi-label">Thu nhập ước tính</span>
          <strong className="etax-kpi-value">
            {formatTaxMoney(total.estimatedIncome)}
          </strong>
          <p className="etax-kpi-sub">
            Giá vốn {formatTaxMoney(total.cost)}
            {total.depositsForfeited > 0
              ? ` · Cọc bị mất +${formatTaxMoney(total.depositsForfeited)}`
              : ''}
          </p>
        </article>
        <article className="etax-kpi">
          <span className="etax-kpi-label">Thuế suất TNCN áp dụng</span>
          <strong className="etax-kpi-value">
            {formatTaxPercent(total.pitRate)}
          </strong>
          <p className="etax-kpi-sub">Theo bậc doanh thu cả năm</p>
        </article>
        <article className="etax-kpi">
          <span className="etax-kpi-label">Thuế TNCN cả năm ước tính</span>
          <strong className="etax-kpi-value">
            {formatTaxMoney(total.pitEstimate)}
          </strong>
          <p className="etax-kpi-sub">Ước tính trên thu nhập chịu thuế</p>
        </article>
      </section>

      <section className="etax-panel" aria-label="Chi tiết theo quý">
        <header>
          <h2>Thuế ước tính theo quý · Năm {report.year}</h2>
          <span className="etax-panel-meta">
            Bấm vào từng quý để xem doanh thu và VAT theo cửa hàng
          </span>
        </header>
        <div className="report-table-wrap">
          <table className="etax-table">
            <thead>
              <tr>
                <th>Quý / Cửa hàng</th>
                <th>Doanh thu</th>
                <th>Doanh thu cộng dồn</th>
                <th>Thuế GTGT (VAT)</th>
                <th>TNCN tạm nộp</th>
              </tr>
            </thead>
            <tbody>
              {report.quarters.map((quarter) => {
                const expandable = quarter.started && quarter.stores.length > 0
                const open = expandable && expandedQuarters.has(quarter.quarter)
                return (
                  <Fragment key={quarter.quarter}>
                    <tr
                      className={
                        'etax-quarter-row' +
                        (quarter.started ? '' : ' is-unstarted')
                      }
                    >
                      <td>
                        {expandable ? (
                          <button
                            type="button"
                            className="etax-quarter-toggle"
                            aria-expanded={open}
                            onClick={() => onToggleQuarter(quarter.quarter)}
                          >
                            <span className="etax-caret" aria-hidden="true">
                              {open ? '▾' : '▸'}
                            </span>
                            Quý {quarter.quarter}
                          </button>
                        ) : (
                          <span>
                            Quý {quarter.quarter}
                            {!quarter.started && (
                              <span className="etax-unstarted-tag">
                                Chưa bắt đầu
                              </span>
                            )}
                          </span>
                        )}
                      </td>
                      <td>
                        {quarter.started
                          ? formatTaxMoney(quarter.revenue)
                          : '—'}
                      </td>
                      <td>
                        {quarter.started
                          ? formatTaxMoney(quarter.cumulativeRevenue)
                          : '—'}
                      </td>
                      <td>
                        {quarter.started ? formatTaxMoney(quarter.vat) : '—'}
                      </td>
                      <td>
                        {quarter.started
                          ? formatTaxMoney(quarter.pitPrepay)
                          : '—'}
                      </td>
                    </tr>
                    {open &&
                      quarter.stores.map((store) => (
                        <tr
                          key={`${quarter.quarter}-${store.storeId}`}
                          className="etax-store-row"
                        >
                          <td>{store.storeName}</td>
                          <td>{formatTaxMoney(store.revenue)}</td>
                          <td>—</td>
                          <td>{formatTaxMoney(store.vat)}</td>
                          <td>—</td>
                        </tr>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th>Tổng cả năm</th>
                <td>{formatTaxMoney(total.revenue)}</td>
                <td>{formatTaxMoney(total.revenue)}</td>
                <td>{formatTaxMoney(total.vat)}</td>
                <td>{formatTaxMoney(total.pitPrepay)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <div className="etax-bottom-grid">
        <section className="etax-panel" aria-label="Mốc ngưỡng doanh thu">
          <header>
            <h2>Mốc ngưỡng doanh thu</h2>
            <span className="etax-panel-meta">
              Doanh thu hiện tại: {formatTaxMoney(total.revenue)}
            </span>
          </header>
          <div className="etax-thresholds">
            {report.thresholds.map((threshold) => {
              const status = thresholdStatusText(threshold, total.revenue)
              const percent = thresholdProgressPercent(
                threshold.amount,
                total.revenue,
              )
              return (
                <div key={threshold.amount} className="etax-threshold-item">
                  <div className="etax-threshold-head">
                    <span className="etax-threshold-amount">
                      Mốc {formatTaxMoney(threshold.amount)}
                    </span>
                    <span
                      className={`etax-threshold-badge etax-threshold-badge--${status.crossed ? 'crossed' : 'pending'}`}
                    >
                      {status.text}
                    </span>
                  </div>
                  <p className="etax-threshold-kinds">
                    {thresholdKindsLabel(threshold.kinds)}
                  </p>
                  <div className="etax-progress" aria-hidden="true">
                    <div
                      className={
                        'etax-progress-bar' +
                        (status.crossed ? ' is-crossed' : '')
                      }
                      style={{ width: `${percent}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        <section className="etax-panel" aria-label="Quy tắc đang dùng">
          <header>
            <h2>Quy tắc đang dùng</h2>
            <span className="etax-panel-meta">
              {rules.effectiveFrom
                ? `Áp dụng từ ${formatTaxDate(rules.effectiveFrom)}`
                : 'Chỉ xem · Quản trị viên cấu hình'}
            </span>
          </header>
          <div className="etax-rules-body">
            <dl className="etax-rules-facts">
              <div>
                <dt>Thuế suất GTGT (VAT)</dt>
                <dd>{formatTaxPercent(rules.vatRateNow)}</dd>
              </div>
              <div>
                <dt>Tỷ lệ TNCN tạm nộp</dt>
                <dd>{formatTaxPercent(rules.pitPrepayRateNow)}</dd>
              </div>
              <div>
                <dt>Ngưỡng miễn thuế</dt>
                <dd>{formatTaxMoney(rules.exemptLimit)}</dd>
              </div>
              <div>
                <dt>Ngưỡng khai GTGT theo tháng</dt>
                <dd>{formatTaxMoney(rules.monthlyFilingLimit)}</dd>
              </div>
            </dl>
            <div>
              <p className="etax-bands-title">Biểu bậc thuế suất TNCN theo doanh thu</p>
              <table className="etax-bands-table">
                <thead>
                  <tr>
                    <th>Bậc</th>
                    <th>Mức doanh thu năm</th>
                    <th>Thuế suất</th>
                  </tr>
                </thead>
                <tbody>
                  {rules.pitBands.map((band, index) => (
                    <tr key={index}>
                      <td>Bậc {index + 1}</td>
                      <td>{pitBandRangeLabel(rules.pitBands, index)}</td>
                      <td>{formatTaxPercent(band.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>

      <p className="etax-disclaimer">{ESTIMATED_TAX_DISCLAIMER}</p>
    </>
  )
}

export default function EstimatedTaxPage() {
  const currentYear = Number(defaultTo().slice(0, 4))
  const [year, setYear] = useState(currentYear)
  const [expanded, setExpanded] = useState<Set<number>>(() => new Set())
  const years = taxYearOptions(currentYear)

  const load = useCallback(
    async (signal: AbortSignal): Promise<LoadedEstimate> => {
      try {
        const { data } = await axiosClient.get<EstimatedTaxReport>(
          '/reports/estimated-tax',
          { params: { year }, signal },
        )
        return { kind: 'ok', report: data }
      } catch (error) {
        if (
          isAxiosError<{ code?: string; message?: string }>(error) &&
          error.response?.data?.code === 'MSG374'
        ) {
          return {
            kind: 'msg374',
            message:
              error.response.data.message ||
              `Chưa có quy tắc thuế áp dụng cho năm ${year}.`,
          }
        }
        throw error
      }
    },
    [year],
  )

  const state = useLoad(`estimated-tax:${year}`, load)

  function toggleQuarter(quarter: number) {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(quarter)) next.delete(quarter)
      else next.add(quarter)
      return next
    })
  }

  return (
    <main className="reports-page etax-page">
      <PageHeader title="Thuế ước tính" />
      <section className="etax-toolbar" aria-label="Bộ lọc năm">
        <label className="etax-year-control">
          <span>Năm báo cáo</span>
          <select
            value={year}
            onChange={(event) => {
              setYear(Number(event.target.value))
              setExpanded(new Set())
            }}
          >
            {years.map((item) => (
              <option key={item} value={item}>
                Năm {item}
              </option>
            ))}
          </select>
        </label>
        {state.data?.kind === 'ok' && (
          <p className="etax-as-of">
            Kỳ tính: 01/01/{state.data.report.year} –{' '}
            {formatTaxDate(state.data.report.asOf)}
          </p>
        )}
      </section>

      {state.loading ? (
        <div className="report-state" role="status">
          Đang tải số liệu thuế ước tính…
        </div>
      ) : state.error ? (
        <div className="report-error" role="alert">
          <span>{state.error}</span>
          <button
            type="button"
            className="mf-btn mf-btn--secondary mf-btn--sm"
            onClick={state.reload}
          >
            Thử lại
          </button>
        </div>
      ) : state.data?.kind === 'msg374' ? (
        <section className="etax-info-empty" role="status">
          <p>{state.data.message}</p>
          {year !== currentYear && (
            <button
              type="button"
              className="mf-btn mf-btn--secondary mf-btn--sm"
              onClick={() => setYear(currentYear)}
            >
              Xem năm {currentYear}
            </button>
          )}
        </section>
      ) : state.data?.kind === 'ok' ? (
        <EstimatedTaxView
          report={state.data.report}
          expandedQuarters={expanded}
          onToggleQuarter={toggleQuarter}
        />
      ) : null}
    </main>
  )
}
