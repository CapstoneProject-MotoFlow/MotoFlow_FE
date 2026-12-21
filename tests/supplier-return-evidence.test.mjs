import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let server, CaseTimeline, client, originalGet

before(async () => {
  server = await createServer({
    configFile: false,
    server: { middlewareMode: true, ws: false, watch: null },
    appType: 'custom',
    plugins: [
      {
        name: 'capture-evidence-button',
        enforce: 'pre',
        transform(_source, id) {
          if (!id.replaceAll('\\', '/').endsWith('/shared/ui/PhotoButton.tsx')) return
          return 'export const buttons = []; export default function Capture(props) { buttons.push(props); return null }'
        },
      },
    ],
  })
  ;({ CaseTimeline } = await server.ssrLoadModule(
    '/src/modules/suppliers/discrepancy/CaseActionDialog.tsx',
  ))
  client = (await server.ssrLoadModule('/src/shared/api/axiosClient.ts')).default
  originalGet = client.get
})

after(async () => {
  if (client) client.get = originalGet
  await server?.close()
})

function evidence(id, url, fileName = 'evidence.png') {
  return { id, fileName, downloadUrl: url }
}

async function openHistory() {
  const { buttons } = await server.ssrLoadModule('/src/shared/ui/PhotoButton.tsx')
  buttons.length = 0
  const events = [
    {
      id: 7,
      type: 'SUPPLIER_RETURN',
      quantity: 2,
      occurredAt: '2026-12-20T08:15:00',
      evidence: [evidence(1, 'old-image'), evidence(2, 'old-file', 'proof.pdf')],
    },
  ]
  const html = renderToStaticMarkup(createElement(CaseTimeline, { caseId: 17, events }))
  assert.match(html, /Mở tệp 1/)
  assert.equal(buttons.length, 1)
  return buttons[0]
}

test('supplier return history reloads only the selected event’s photos each time it opens', async () => {
  let reads = 0
  client.get = async (path) => {
    assert.equal(path, '/discrepancy-cases/17')
    reads++
    const events = [
      { id: 8, evidence: [evidence(5, 'another-event')] },
      {
        id: 7,
        evidence: [
          evidence(1, 'new-' + reads),
          evidence(2, 'pdf', 'proof.pdf'),
          evidence(3, null),
          evidence(4, 'second-image', 'PHOTO.JPG'),
        ],
      },
    ]
    return { data: { events } }
  }
  const button = await openHistory()
  assert.equal(reads, 0)
  assert.deepEqual(await button.loadImages(), [{ src: 'new-1' }, { src: 'second-image' }])
  assert.deepEqual(await button.loadImages(), [{ src: 'new-2' }, { src: 'second-image' }])
})

test('missing events and denied refreshes never reuse an old private URL', async () => {
  const button = await openHistory()
  client.get = async () => ({ data: { events: [{ id: 8, evidence: [evidence(1, 'other')] }] } })
  assert.deepEqual(await button.loadImages(), [])
  client.get = async () => { throw new Error('forbidden') }
  await assert.rejects(button.loadImages(), /forbidden/)
})
