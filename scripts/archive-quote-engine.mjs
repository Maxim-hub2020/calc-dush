import { createServer } from 'vite'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const root = fileURLToPath(new URL('../', import.meta.url))
const server = await createServer({ root, appType: 'custom', logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null } })
try {
  let input = ''
  for await (const chunk of process.stdin) {
    input += chunk
    if (Buffer.byteLength(input) > 4000000) throw new Error('Слишком большой запрос')
  }
  const data = JSON.parse(input)
  const engine = await server.ssrLoadModule('/src/archiveQuoteEngine.ts')
  if (data.action === 'calculate') {
    const quote = engine.calculateArchiveQuote(data.request)
    process.stdout.write(JSON.stringify({ quote, total: engine.archiveQuoteTotal(quote) }))
  } else if (data.action === 'manual') {
    const quote = engine.editArchiveQuoteManually(data.quote, data.patch)
    process.stdout.write(JSON.stringify({ quote, total: engine.archiveQuoteTotal(quote) }))
  } else if (data.action === 'pdf') {
    const { buildQuotePdfDefinition, getQuotePdfFileName } = await server.ssrLoadModule('/src/quotePdf.ts')
    const pdfMake = require('pdfmake/build/pdfmake.js')
    const fonts = require('pdfmake/build/vfs_fonts.js')
    pdfMake.addVirtualFileSystem(fonts)
    const buffer = await pdfMake.createPdf(buildQuotePdfDefinition(data.quote)).getBuffer()
    process.stdout.write(JSON.stringify({ filename: getQuotePdfFileName(data.quote), pdf: Buffer.from(buffer).toString('base64') }))
  } else throw new Error('Неизвестная операция')
} catch (error) {
  process.stderr.write(error instanceof Error ? error.message : 'Ошибка расчёта')
  process.exitCode = 1
} finally {
  await server.close()
}
