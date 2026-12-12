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
import {
  FilterBar,
  FilterField,
  ListCard,
  ListPage,
  StatusBadge,
} from '../../shared/ui/list'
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
          <p className="etax-kpi-sub">Tính đến {formatTaxDate(report.asOf)}</p>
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

      <ListCard
        title={<>Thuế ước tính theo quý · Năm {report.year}</>}
        actions={
          <span className="etax-panel-meta">
            Bấm vào từng quý để xem doanh thu và VAT theo cửa hàng
          </span>
        }
      >
        <div className="mf-table-scroll">
          <table className="mf-table etax-table">
            <thead>
              <tr>
                <th>Quý / Cửa hàng</th>
                <th className="mf-num">Doanh thu</th>
                <th className="mf-num">Doanh thu cộng dồn</th>
                <th className="mf-num">Thuế GTGT (VAT)</th>
                <th className="mf-num">TNCN tạm nộp</th>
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
                              <StatusBadge tone="muted">
                                Chưa bắt đầu
                              </StatusBadge>
                            )}
                          </span>
                        )}
                      </td>
                      <td className="mf-num">
                        {quarter.started
                          ? formatTaxMoney(quarter.revenue)
                          : '—'}
                      </td>
                      <td className="mf-num">
                        {quarter.started
                          ? formatTaxMoney(quarter.cumulativeRevenue)
                          : '—'}
                      </td>
                      <td className="mf-num">
                        {quarter.started ? formatTaxMoney(quarter.vat) : '—'}
                      </td>
                      <td className="mf-num">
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
                          <td className="mf-num">
                            {formatTaxMoney(store.revenue)}
                          </td>
                          <td className="mf-num">—</td>
                          <td className="mf-num">
                            {formatTaxMoney(store.vat)}
                          </td>
                          <td className="mf-num">—</td>
                        </tr>
                      ))}
                  </Fragment>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th>Tổng cả năm</th>
                <td className="mf-num">{formatTaxMoney(total.revenue)}</td>
                <td className="mf-num">{formatTaxMoney(total.revenue)}</td>
                <td className="mf-num">{formatTaxMoney(total.vat)}</td>
                <td className="mf-num">{formatTaxMoney(total.pitPrepay)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </ListCard>

      <div className="etax-bottom-grid">
        <ListCard
          title="Mốc ngưỡng doanh thu"
          actions={
            <span className="etax-panel-meta">
              Doanh thu hiện tại: {formatTaxMoney(total.revenue)}
            </span>
          }
        >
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
                    <StatusBadge tone={status.crossed ? 'success' : 'info'}>
                      {status.text}
                    </StatusBadge>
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
        </ListCard>

        <ListCard
          title="Quy tắc đang dùng"
          actions={
            <span className="etax-panel-meta">
              {`Áp dụng từ ${formatTaxDate(rules.effectiveFrom)} · Chỉ xem`}
            </span>
          }
        >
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
              <p className="etax-bands-title">
                Biểu bậc thuế suất TNCN theo doanh thu
              </p>
              <div className="mf-table-scroll">
                <table className="mf-table etax-bands-table">
                  <thead>
                    <tr>
                      <th>Bậc</th>
                      <th>Mức doanh thu năm</th>
                      <th className="mf-num">Thuế suất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.pitBands.map((band, index) => (
                      <tr key={index}>
                        <td>Bậc {index + 1}</td>
                        <td>{pitBandRangeLabel(rules.pitBands, index)}</td>
                        <td className="mf-num">
                          {formatTaxPercent(band.rate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </ListCard>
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
    <ListPage className="reports-page etax-page">
      <PageHeader title="Thuế ước tính" />
      <FilterBar label="Bộ lọc năm">
        <FilterField label="Năm báo cáo">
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
        </FilterField>
      </FilterBar>
      {state.data?.kind === 'ok' && (
        <p className="etax-as-of">
          Kỳ tính: 01/01/{state.data.report.year} –{' '}
          {formatTaxDate(state.data.report.asOf)}
        </p>
      )}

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
    </ListPage>
  )
}
