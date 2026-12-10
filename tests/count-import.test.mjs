import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ts from 'typescript'
const { outputText } = ts.transpileModule(
  readFileSync(
    new URL('../src/modules/inventory/countImport.ts', import.meta.url),
    'utf8',
  ),
  {
    compilerOptions: {
      module: ts.ModuleKind.ESNext,
      target: ts.ScriptTarget.ES2022,
    },
  },
)
const { countTemplateRows, mapCountSheet } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)
const lines = [
  { id: 1, productId: 7, sku: 'A', lotCode: 'L-1' },
  { id: 2, productId: 7, sku: 'A', lotCode: 'L-2' },
  { id: 3, productId: 8, sku: 'B', lotCode: null },
]
test('quantity import matches SKU and lot, retains zero and notes', () => {
  assert.deepEqual(
    mapCountSheet(
      [
        ['SKU', 'Mã lô', 'Số đếm', 'Ghi chú'],
        ['A', 'L-2', 0, 'Đếm lại'],
        ['B', '', 5, ''],
      ],
      lines,
      'quantity',
    ),
    [
      { id: 2, value: '0', note: 'Đếm lại' },
      { id: 3, value: '5', note: '' },
    ],
  )
})
test('ambiguous lots, unknown SKUs and duplicates reject the entire import', () => {
  for (const rows of [
    [['A', 2]],
    [['X', 2]],
    [
      ['B', 2],
      ['B', 3],
    ],
  ])
    assert.throws(() =>
      mapCountSheet([['SKU', 'Số đếm'], ...rows], lines, 'quantity'),
    )
})
test('invalid numbers and excessive notes never enter count inputs', () => {
  for (const value of ['', null, -1, 1.5, 2147483648, 'abc'])
    assert.throws(() =>
      mapCountSheet(
        [
          ['SKU', 'Số đếm'],
          ['B', value],
        ],
        lines,
        'quantity',
      ),
    )
  assert.throws(() =>
    mapCountSheet(
      [
        ['SKU', 'Số đếm', 'Ghi chú'],
        ['B', 1, 'a'.repeat(256)],
      ],
      lines,
      'quantity',
    ),
  )
})
test('opening costs map once per product even when it has several lots', () => {
  assert.deepEqual(
    mapCountSheet(
      [
        ['SKU', 'Giá vốn'],
        ['A', 1],
        ['B', 12000],
      ],
      lines,
      'cost',
    ),
    [
      { id: 7, value: '1', note: '' },
      { id: 8, value: '12000', note: '' },
    ],
  )
  assert.throws(() =>
    mapCountSheet(
      [
        ['SKU', 'Giá vốn'],
        ['A', 1],
        ['A', 2],
      ],
      lines,
      'cost',
    ),
  )
})
test('empty sheets and missing required columns are rejected', () => {
  for (const rows of [
    [],
    [['SKU', 'Số đếm']],
    [
      ['SKU', 'Giá vốn'],
      ['B', 2],
    ],
  ])
    assert.throws(() => mapCountSheet(rows, lines, 'quantity'))
})

test('R-20 opening cost imports reject zero while counts still allow zero', () => {
  for (const value of [0, '0', '00'])
    assert.throws(
      () =>
        mapCountSheet(
          [
            ['SKU', 'Giá vốn'],
            ['B', value],
          ],
          lines,
          'cost',
        ),
      /Dòng 2: Giá vốn phải lớn hơn 0\./,
    )
  for (const value of [-1, 1.5])
    assert.throws(() =>
      mapCountSheet(
        [
          ['SKU', 'Giá vốn'],
          ['B', value],
        ],
        lines,
        'cost',
      ),
    )
  assert.deepEqual(
    mapCountSheet(
      [
        ['SKU', 'Số đếm'],
        ['B', 0],
      ],
      lines,
      'quantity',
    ),
    [{ id: 3, value: '0', note: '' }],
  )
  assert.throws(
    () =>
      mapCountSheet(
        [
          ['SKU', 'Giá vốn'],
          ['A', 1],
          ['B', 0],
        ],
        lines,
        'cost',
      ),
    /Dòng 3: Giá vốn phải lớn hơn 0\./,
  )
})

test('the count template lists every SKU and lot, and a filled template maps back to its lines', () => {
  const template = countTemplateRows(lines)
  assert.deepEqual(template, [
    ['SKU', 'Mã lô', 'Số đếm'],
    ['A', 'L-1', ''],
    ['A', 'L-2', ''],
    ['B', '', ''],
  ])
  const filled = template.map((row, index) =>
    index === 0 ? row : [row[0], row[1], String(index * 10)],
  )
  assert.deepEqual(mapCountSheet(filled, lines, 'quantity'), [
    { id: 1, value: '10', note: '' },
    { id: 2, value: '20', note: '' },
    { id: 3, value: '30', note: '' },
  ])
})

const { mapOpeningSheet, openingTemplateRows, readExpiryCell } = await import(
  'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64')
)

test('opening import reads SKU, expiry date, counted and damaged quantities', () => {
  assert.deepEqual(
    mapOpeningSheet([
      ['SKU', 'Hạn sử dụng', 'Số đếm', 'Số hỏng'],
      ['A', new Date(Date.UTC(2027, 4, 31)), 10, 1],
      ['A', '15/06/2027', '4', ''],
      ['B', '', 0, null],
      [null, null, null, null],
    ]),
    [
      { sku: 'A', expiryDate: '2027-05-31', countedQty: '10', damagedQty: '1' },
      { sku: 'A', expiryDate: '2027-06-15', countedQty: '4', damagedQty: '0' },
      { sku: 'B', expiryDate: '', countedQty: '0', damagedQty: '0' },
    ],
  )
})

test('opening import rejects bad rows with their row number', () => {
  const head = ['SKU', 'Hạn sử dụng', 'Số đếm', 'Số hỏng']
  assert.throws(() => mapOpeningSheet([['SKU', 'Số đếm']]), /Hạn sử dụng/)
  assert.throws(
    () => mapOpeningSheet([head, ['A', '31/02/2027', 1, 0]]),
    /Dòng 2: Hạn sử dụng/,
  )
  assert.throws(
    () => mapOpeningSheet([head, ['A', '', '', 0]]),
    /Dòng 2: Số đếm/,
  )
  assert.throws(
    () => mapOpeningSheet([head, ['A', '', 2, 3]]),
    /Dòng 2: Số hỏng không được lớn hơn/,
  )
  assert.throws(
    () =>
      mapOpeningSheet([
        head,
        ['A', '2027-01-01', 1, 0],
        ['a', '01/01/2027', 2, 0],
      ]),
    /Dòng 3: Trùng SKU/,
  )
  assert.throws(() => mapOpeningSheet([head]), /không có dòng dữ liệu/)
})

test('IT-FE06-49 opening import stops at the first unknown SKU row and includes its row number', () => {
  const head = ['SKU', 'Hạn sử dụng', 'Số đếm', 'Số hỏng']
  const known = new Set(['A', 'B'])
  assert.throws(
    () =>
      mapOpeningSheet(
        [
          head,
          ['UNKNOWN-1', '', 5, 0],
          ['A', '', 'bad-qty', 0],
        ],
        known,
      ),
    /^Error: Dòng 2: Không tìm thấy phụ tùng đang kinh doanh có SKU UNKNOWN-1\.$/,
  )
  assert.throws(
    () =>
      mapOpeningSheet(
        [
          head,
          ['a', '', 5, 0],
          [null, null, null, null],
          ['MISSING-2', '', 1, 0],
        ],
        known,
      ),
    /^Error: Dòng 4: Không tìm thấy phụ tùng đang kinh doanh có SKU MISSING-2\.$/,
  )
})

test('opening template keeps the rows already typed', () => {
  assert.deepEqual(
    openingTemplateRows([
      { sku: 'A', expiryDate: '2027-05-31', countedQty: '3', damagedQty: '0' },
    ]),
    [
      ['SKU', 'Hạn sử dụng', 'Số đếm', 'Số hỏng'],
      ['A', '2027-05-31', '3', '0'],
    ],
  )
  assert.equal(readExpiryCell('2027-13-01'), null)
})
