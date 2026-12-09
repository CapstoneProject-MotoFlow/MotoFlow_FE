import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let server
let helpers
let EstimatedTaxView

before(async () => {
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    appType: 'custom',
  })
  helpers = await server.ssrLoadModule('/src/modules/reports/estimatedTax.ts')
  ;({ EstimatedTaxView } = await server.ssrLoadModule(
    '/src/modules/reports/EstimatedTaxPage.tsx',
  ))
})

after(async () => {
  await server?.close()
})

const sampleReport = {
  year: 2026,
  asOf: '2026-08-15',
  rules: {
    exemptLimit: 1_000_000_000,
    monthlyFilingLimit: 50_000_000_000,
    pitBands: [
      { revenueAbove: 1_000_000_000, rate: 15 },
      { revenueAbove: 3_000_000_000, rate: 17 },
      { revenueAbove: 50_000_000_000, rate: 20 },
    ],
    vatRateNow: 1,
    pitPrepayRateNow: 0.5,
    effectiveFrom: '2026-01-01',
  },
  quarters: [
    {
      quarter: 1,
      started: true,
      revenue: 600_000_000,
      cumulativeRevenue: 600_000_000,
      vat: 0,
      pitPrepay: 0,
      stores: [
        {
          storeId: 2,
          storeName: 'Nga Minh Cầu Giấy',
          revenue: 350_000_000,
          vat: 0,
        },
        {
          storeId: 3,
          storeName: 'Nga Minh Hà Đông',
          revenue: 250_000_000,
          vat: 0,
        },
      ],
    },
    {
      quarter: 2,
      started: true,
      revenue: 700_000_000,
      cumulativeRevenue: 1_300_000_000,
      vat: 13_000_000,
      pitPrepay: 1_500_000,
      stores: [
        {
          storeId: 2,
          storeName: 'Nga Minh Cầu Giấy',
          revenue: 400_000_000,
          vat: 7_500_000,
        },
        {
          storeId: 3,
          storeName: 'Nga Minh Hà Đông',
          revenue: 300_000_000,
          vat: 5_500_000,
        },
      ],
    },
    {
      quarter: 3,
      started: true,
      revenue: 200_000_000,
      cumulativeRevenue: 1_500_000_000,
      vat: 2_000_000,
      pitPrepay: 1_000_000,
      stores: [],
    },
    {
      quarter: 4,
      started: false,
      revenue: 0,
      cumulativeRevenue: 0,
      vat: 0,
      pitPrepay: 0,
      stores: [],
    },
  ],
  total: {
    revenue: 1_500_000_000,
    vat: 15_000_000,
    pitPrepay: 2_500_000,
    cost: 1_100_000_000,
    depositsForfeited: 5_000_000,
    estimatedIncome: 405_000_000,
    pitRate: 15,
    pitEstimate: 60_750_000,
    // Trường BE vẫn giữ nhưng FE tuyệt đối không hiển thị (chốt 09/12).
    toSettle: 58_250_000,
  },
  thresholds: [
    {
      amount: 1_000_000_000,
      kinds: ['VAT_EXEMPT'],
      crossedOn: '2026-05-12',
    },
    {
      amount: 3_000_000_000,
      kinds: ['PIT_BAND'],
      crossedOn: null,
    },
    {
      amount: 50_000_000_000,
      kinds: ['PIT_BAND', 'MONTHLY_FILING'],
      crossedOn: null,
    },
  ],
  ordersWithoutVat: 3,
}

test('computes remaining amount and progress to revenue threshold', () => {
  assert.equal(
    helpers.remainingToThreshold(1_000_000_000, 250_000_000),
    750_000_000,
  )
  assert.equal(helpers.remainingToThreshold(1_000_000_000, 1_200_000_000), 0)
  assert.equal(
    helpers.remainingToThreshold(1_000_000_000, -50_000),
    1_000_000_000,
  )
  assert.equal(helpers.thresholdProgressPercent(1_000_000_000, 250_000_000), 25)
  assert.equal(
    helpers.thresholdProgressPercent(1_000_000_000, 1_500_000_000),
    100,
  )
})

test('formats Vietnamese tax money, percentages, dates, thresholds and PIT bands', () => {
  assert.equal(helpers.formatTaxMoney(1_500_000), '1.500.000 ₫')
  assert.equal(helpers.formatTaxMoney(-200_000), '−200.000 ₫')
  assert.equal(helpers.formatTaxPercent(0.5), '0,5%')
  assert.equal(helpers.formatTaxPercent(1), '1%')
  assert.equal(helpers.formatTaxPercent(null), 'Miễn thuế (0%)')
  assert.equal(helpers.formatTaxDate('2026-05-12'), '12/05/2026')
  assert.deepEqual(
    helpers.thresholdStatusText(
      { amount: 1_000_000_000, kinds: ['VAT_EXEMPT'], crossedOn: '2026-05-12' },
      1_500_000_000,
    ),
    { crossed: true, text: 'Đã vượt ngày 12/05/2026' },
  )
  assert.deepEqual(
    helpers.thresholdStatusText(
      { amount: 3_000_000_000, kinds: ['PIT_BAND'], crossedOn: null },
      1_500_000_000,
    ),
    { crossed: false, text: 'Còn 1.500.000.000 ₫ nữa thì vượt' },
  )
  assert.equal(
    helpers.pitBandRangeLabel(sampleReport.rules.pitBands, 0),
    'Trên 1.000.000.000 ₫ đến 3.000.000.000 ₫',
  )
  assert.equal(
    helpers.pitBandRangeLabel(sampleReport.rules.pitBands, 1),
    'Trên 3.000.000.000 ₫ đến 50.000.000.000 ₫',
  )
  assert.equal(
    helpers.pitBandRangeLabel(sampleReport.rules.pitBands, 2),
    'Trên 50.000.000.000 ₫ (trở lên)',
  )
  assert.equal(helpers.pitBandRangeLabel(sampleReport.rules.pitBands, 3), '')
})

test('EstimatedTaxView renders KPIs, expandable quarters, thresholds, rules, warning and NEVER renders toSettle', () => {
  const html = renderToStaticMarkup(
    createElement(EstimatedTaxView, {
      report: sampleReport,
      expandedQuarters: new Set([2]),
      onToggleQuarter: () => {},
    }),
  )
  assert.match(html, /Doanh thu thuần/)
  assert.match(html, /1\.500\.000\.000 ₫/)
  assert.match(html, /Thuế GTGT \(VAT\) ước tính/)
  assert.match(html, /Thuế TNCN tạm nộp ước tính/)
  assert.match(html, /Thu nhập ước tính/)
  assert.match(html, /Thuế suất TNCN áp dụng/)
  assert.match(html, /Thuế TNCN cả năm ước tính/)
  assert.match(html, /60\.750\.000 ₫/)
  // Tuyệt đối không hiển thị toSettle (58.250.000 đ hay nhãn còn phải nộp/nộp thừa).
  assert.doesNotMatch(html, /58\.250\.000/)
  assert.doesNotMatch(html, /Còn phải nộp|Nộp thừa|toSettle/i)
  // Cảnh báo đơn thiếu VAT.
  assert.match(html, /Có 3 đơn hoàn tất hoặc điều chỉnh/)
  // Quý 2 đang mở rộng hiện cửa hàng; Quý 4 chưa bắt đầu hiện mờ.
  assert.match(html, /Nga Minh Cầu Giấy/)
  assert.match(html, /Nga Minh Hà Đông/)
  assert.match(html, /is-unstarted/)
  assert.match(html, /Chưa bắt đầu/)
  // Mốc ngưỡng và câu cố định.
  assert.match(html, /Đã vượt ngày 12\/05\/2026/)
  assert.match(html, /Còn 1\.500\.000\.000 ₫ nữa thì vượt/)
  assert.match(html, /Áp dụng từ 01\/01\/2026/)
  assert.match(
    html,
    /Số ước tính để tham khảo; việc nộp và quyết toán do kế toán thực hiện\./,
  )
})

test('EstimatedTaxView hides ordersWithoutVat alert when count is 0', () => {
  const html = renderToStaticMarkup(
    createElement(EstimatedTaxView, {
      report: { ...sampleReport, ordersWithoutVat: 0 },
      expandedQuarters: new Set(),
      onToggleQuarter: () => {},
    }),
  )
  assert.doesNotMatch(html, /chưa có dữ liệu thuế GTGT/)
})
