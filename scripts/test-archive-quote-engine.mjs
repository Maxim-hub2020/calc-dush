import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createServer } from 'vite'
const server = await createServer({ appType: 'custom', logLevel: 'silent', server: { middlewareMode: true, hmr: false } })
try {
  const { defaultCatalog } = await server.ssrLoadModule('/src/pricing.ts')
  const { defaultMirrorCatalog } = await server.ssrLoadModule('/src/mirrorPricing.ts')
  const { calculateQuote, createInitialForm } = await server.ssrLoadModule('/src/calculator.ts')
  const { createInitialMirrorForm, calculateMirrorQuote } = await server.ssrLoadModule('/src/mirrorCalculator.ts')
  const { calculateArchiveQuote } = await server.ssrLoadModule('/src/archiveQuoteEngine.ts')
  const mirror = { ...createInitialMirrorForm(defaultMirrorCatalog), width: 1305, height: 2205, options: [
    { id: 'bevel', serviceId: 'yugros-bevel-5-10', quantity: 1, manualQuantity: 21.06 },
  ] }
  const shower = createInitialForm(defaultCatalog)
  const request = { showerCatalog: defaultCatalog, mirrorCatalog: defaultMirrorCatalog,
    positions: [{ kind: 'mirror', form: mirror, quantity: 2, positionName: 'Панно' }, { kind: 'shower', form: shower }],
    number: '1234', delivery: { enabled: false, zone: 'inside', km: 0 } }
  const quote = calculateArchiveQuote(request)
  assert.equal(quote.items.length, 2)
  assert.equal(quote.result.total, calculateMirrorQuote(defaultMirrorCatalog, mirror).total * 2 + calculateQuote(defaultCatalog, shower).total)
  assert.equal(quote.items[0].serviceLines[0].quantity, 21.06)
  assert.throws(() => calculateArchiveQuote({ ...request, positions: [{ kind: 'mirror', form: { ...mirror, materialId: 'not-found' } }] }), /ID/)
  const run = (data) => {
    const result = spawnSync(process.execPath, ['scripts/archive-quote-engine.mjs'], { input: JSON.stringify(data), encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 })
    assert.equal(result.status, 0, result.stderr || String(result.error))
    return JSON.parse(result.stdout)
  }
  assert.equal(run({ action: 'calculate', request }).total, quote.result.total)
  const pdf = run({ action: 'pdf', quote })
  assert.equal(pdf.filename, '1234.pdf')
  assert.equal(Buffer.from(pdf.pdf, 'base64').subarray(0, 5).toString(), '%PDF-')
  console.log('PASS: shared engine, mixed multi-item quote, service quantities, native PDF')
} finally { await server.close() }
