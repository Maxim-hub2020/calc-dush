import type { Content, TableCell, TDocumentDefinitions } from 'pdfmake/interfaces'
import {
  getPublicProductPrice,
  getQuoteCustomer,
  getQuoteItemDetails,
  getQuoteItemQuantity,
  getQuoteItemTitle,
  getQuoteItems,
  getQuoteTotal,
  getQuoteVariants,
  getQuoteVariantTotals,
  isMirrorQuoteItem,
  money,
  shortMoney,
  type Quote,
  type QuoteItem,
  type QuoteVariantTotals,
} from './calculator'

const pdfColors = {
  accent: '#2384a6',
  accentSoft: '#e7f5fa',
  heading: '#142331',
  line: '#d7e3eb',
  muted: '#6d7d8a',
  surface: '#f4f8fb',
  text: '#405160',
}

const pdfLoadTimeoutMs = 20_000

const quoteDocumentLabel = (quoteNumber: string) => {
  const normalizedNumber = quoteNumber
    .trim()
    .replace(/^КП(?:\s*№)?[\s-]*/iu, '')
    .replace(/^№\s*/u, '')
    .trim()

  return `КП № ${normalizedNumber || 'без номера'}`
}

export const getQuotePdfFileName = (quote: Pick<Quote, 'number'>) => {
  const digits = String(quote.number ?? '').replace(/\D/g, '')
  return `${digits || '0'}.pdf`
}

const formatPdfDate = (date: string) =>
  new Intl.DateTimeFormat('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric',
  }).format(new Date(date))

const brandLogoSvg = (
  '<svg width="64" height="58" viewBox="0 0 64 58" xmlns="http://www.w3.org/2000/svg">'
  + '<path d="M7 50 L28 5 L37 5 L17 50 Z" fill="#1d252c"/>'
  + '<path d="M26 50 L43 12 L59 50 H48 L42 36 H29 L23 50 Z" fill="#5d6a73"/>'
  + '<path d="M12 40 H49" stroke="#ffffff" stroke-width="3" opacity="0.72"/>'
  + '</svg>'
)

type ContactKind = 'phone' | 'web' | 'instagram' | 'location'

const contactIconSvg = (kind: ContactKind) => {
  if (kind === 'phone') {
    return '<svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M6.5 3.5 L9 8 L7.5 10 C8.7 12.7 10.8 14.8 13.5 16 L15.5 14.5 L20 17 C20 19.2 18.2 21 16 21 C9.4 20.2 3.8 14.6 3 8 C3 5.8 4.8 4 6.5 3.5 Z" fill="none" stroke="#23313b" stroke-width="1.8" stroke-linejoin="round"/></svg>'
  }
  if (kind === 'web') {
    return '<svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><circle cx="12" cy="12" r="8.5" fill="none" stroke="#23313b" stroke-width="1.7"/><path d="M3.5 12 H20.5 M12 3.5 C15 6.8 15 17.2 12 20.5 M12 3.5 C9 6.8 9 17.2 12 20.5" fill="none" stroke="#23313b" stroke-width="1.4"/></svg>'
  }
  if (kind === 'instagram') {
    return '<svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5" fill="none" stroke="#23313b" stroke-width="1.7"/><circle cx="12" cy="12" r="4" fill="none" stroke="#23313b" stroke-width="1.7"/><circle cx="17.5" cy="6.8" r="1.1" fill="#23313b"/></svg>'
  }
  return '<svg width="18" height="18" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12 21 C16 16.4 19 13.4 19 9.5 A7 7 0 1 0 5 9.5 C5 13.4 8 16.4 12 21 Z" fill="none" stroke="#23313b" stroke-width="1.7"/><circle cx="12" cy="9.5" r="2.2" fill="none" stroke="#23313b" stroke-width="1.5"/></svg>'
}

const benefitIconSvg = (kind: 'time' | 'warranty' | 'delivery') => {
  if (kind === 'time') {
    return '<svg width="25" height="25" viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg"><circle cx="13" cy="14" r="8" fill="none" stroke="#263640" stroke-width="1.5"/><path d="M13 9 V14 L16.5 16 M10 3 H16 M13 3 V6" fill="none" stroke="#263640" stroke-width="1.5" stroke-linecap="round"/></svg>'
  }
  if (kind === 'warranty') {
    return '<svg width="25" height="25" viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg"><path d="M13 3 L21 7 V13 C21 18 17.5 21.5 13 23 C8.5 21.5 5 18 5 13 V7 Z" fill="none" stroke="#263640" stroke-width="1.5"/><path d="M10 13 L12 15 L16.5 10.5" fill="none" stroke="#263640" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  }
  return '<svg width="25" height="25" viewBox="0 0 26 26" xmlns="http://www.w3.org/2000/svg"><path d="M3 8 H16 V19 H3 Z M16 12 H21 L24 16 V19 H16 Z" fill="none" stroke="#263640" stroke-width="1.5" stroke-linejoin="round"/><circle cx="8" cy="20" r="2" fill="#ffffff" stroke="#263640" stroke-width="1.5"/><circle cx="20" cy="20" r="2" fill="#ffffff" stroke="#263640" stroke-width="1.5"/></svg>'
}

const contactRow = (kind: ContactKind, title: string, subtitle?: string): Content => {
  const stack: Content[] = [{ text: title, bold: true, color: pdfColors.heading, fontSize: 8.5 }]
  if (subtitle) stack.push({ text: subtitle, color: pdfColors.muted, fontSize: 7.5, margin: [0, 1, 0, 0] })
  return {
    columns: [
      { width: 20, svg: contactIconSvg(kind), fit: [15, 15], margin: [0, 1, 0, 0] },
      { width: '*', stack },
    ],
    columnGap: 4,
    margin: [0, 0, 0, 6],
  }
}

const itemParameterStack = (item: QuoteItem): Content[] => {
  const lines = getQuoteItemDetails(item).filter((line) => line.label.trim() || line.value.trim())
  const isInstallationLine = (label: string) => /^(?:монтаж|навеска)(?:$|[\s:])/iu.test(label.trim())
  let hasInstallation = !isMirrorQuoteItem(item) && Boolean(item.form.installation)
  const parameters = lines.flatMap((line): Content[] => {
    if (line.id === `${item.id}:installation` || isInstallationLine(line.label)) {
      hasInstallation = true
      return []
    }
    const isMirrorWork = isMirrorQuoteItem(item) && line.id.startsWith(`${item.id}:service:`)
    if (isMirrorWork) {
      return [{
        text: line.label.trim() || line.value.trim() || '—',
        bold: true,
        color: pdfColors.heading,
        margin: [0, 0, 0, 2],
      }]
    }
    return [{
      text: [
        { text: line.label.trim() ? `${line.label}: ` : '', color: pdfColors.text },
        { text: line.value || '—', bold: true, color: pdfColors.heading },
      ],
      margin: [0, 0, 0, 2],
    }]
  })
  if (hasInstallation) {
    parameters.push({
      text: [{ text: 'Монтаж: ', color: pdfColors.text }, { text: 'включён', bold: true, color: pdfColors.heading }],
      margin: [0, 0, 0, 2],
    })
  }
  return parameters.length ? parameters : [{ text: '—', color: pdfColors.muted }]
}

const tableHeaderCell = (text: string): TableCell => ({
  text,
  bold: true,
  alignment: 'center',
  color: pdfColors.heading,
  fillColor: '#f5f7f8',
  fontSize: 7.5,
  margin: [0, 4, 0, 4],
})

const buildQuoteTableRow = (item: QuoteItem, index: number): TableCell[] => {
  const price = getPublicProductPrice(item.result)
  const quantity = getQuoteItemQuantity(item)
  return [
    { text: String(index + 1), alignment: 'center', color: pdfColors.heading, margin: [0, 6, 0, 0] },
    {
      text: getQuoteItemTitle(item),
      alignment: 'left',
      bold: true,
      color: pdfColors.heading,
      margin: [2, 6, 2, 6],
    },
    { stack: itemParameterStack(item), margin: [0, 4, 0, 3] },
    { text: String(quantity), alignment: 'center', color: pdfColors.heading, margin: [0, 6, 0, 0] },
    { text: 'шт.', alignment: 'center', color: pdfColors.heading, margin: [0, 6, 0, 0] },
    { text: shortMoney(price), alignment: 'right', bold: true, color: pdfColors.heading, noWrap: true, margin: [0, 6, 0, 0] },
    { text: shortMoney(price * quantity), alignment: 'right', bold: true, color: pdfColors.heading, noWrap: true, margin: [0, 6, 0, 0] },
  ]
}

// Each product is one indivisible row in an outer one-column table. Its
// inner grid keeps the original column widths and styling. In the last row
// the entire price summary and closing block travel with the last product.
// The outer table repeats the column headings on every continuation page.
const quoteTableWidths = [20, 120, 142, 34, 38, 56, 58]

const buildItemGridRow = (cells: TableCell[]): Content => ({
  table: {
    widths: quoteTableWidths,
    body: [cells],
  },
  layout: {
    hLineWidth: () => 0.7,
    vLineWidth: () => 0.7,
    hLineColor: () => '#cfd8de',
    vLineColor: () => '#cfd8de',
    paddingLeft: () => 4,
    paddingRight: () => 4,
    paddingTop: () => 2,
    paddingBottom: () => 2,
  },
})

const buildItemsTable = (items: QuoteItem[], closing: Content[]): Content => {
  if (!items.length) return { stack: closing, unbreakable: true }
  return {
    table: {
      headerRows: 1,
      keepWithHeaderRows: 1,
      dontBreakRows: true,
      widths: ['*'],
      body: [
        [buildItemGridRow([
          tableHeaderCell('№'),
          tableHeaderCell('Наименование'),
          tableHeaderCell('Параметры'),
          tableHeaderCell('Кол-во'),
          tableHeaderCell('Ед. изм.'),
          tableHeaderCell('Цена, ₽'),
          tableHeaderCell('Сумма, ₽'),
        ])],
        ...items.map((item, index): TableCell[] => [{
          stack: [
            buildItemGridRow(buildQuoteTableRow(item, index)),
            ...(index === items.length - 1 ? closing : []),
          ],
        }]),
      ],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      paddingLeft: () => 0,
      paddingRight: () => 0,
      paddingTop: () => 0,
      paddingBottom: () => 0,
    },
  }
}

const buildSummaryBlock = (
  totals: QuoteVariantTotals,
  totalLabel: string,
): Content => {
  const summaryRows: TableCell[][] = [
    [
      { text: 'Стоимость изделий', color: pdfColors.text, margin: [0, 3, 0, 3] },
      { text: money(totals.product), alignment: 'right', color: pdfColors.heading, margin: [0, 3, 0, 3] },
    ],
    [
      { text: 'Доставка', color: pdfColors.text, margin: [0, 3, 0, 3] },
      { text: money(totals.delivery), alignment: 'right', color: pdfColors.heading, margin: [0, 3, 0, 3] },
    ],
  ]
  if (totals.discount > 0) {
    summaryRows.push([
      { text: 'Цена до скидки', color: pdfColors.muted, margin: [0, 3, 0, 3] },
      { text: money(totals.subtotal), alignment: 'right', color: pdfColors.muted, decoration: 'lineThrough', margin: [0, 3, 0, 3] },
    ])
  }

  return {
    columns: [
      { width: '34%', text: '' },
      {
        width: '*',
        stack: [
          {
            table: {
              widths: ['*', 88],
              body: summaryRows,
            },
            layout: 'noBorders',
          },
          {
            table: {
              widths: ['*', 88],
              body: [[
                { text: totals.discount > 0 ? 'Цена со скидкой' : totalLabel, bold: true, fontSize: 10, color: pdfColors.heading, fillColor: '#e7f0f4', margin: [8, 6, 0, 6] },
                { text: money(totals.total), alignment: 'right', bold: true, fontSize: 12, color: pdfColors.heading, fillColor: '#cfe3ec', margin: [0, 5, 8, 5] },
              ]],
            },
            layout: 'noBorders',
            margin: [0, 2, 0, 0],
          },
        ],
      },
    ],
    margin: [0, 7, 0, 0],
  }
}

const benefitBlock = (kind: 'time' | 'warranty' | 'delivery', title: string, value: string): Content => ({
  columns: [
    { width: 28, svg: benefitIconSvg(kind), fit: [22, 22], margin: [0, 1, 0, 0] },
    {
      width: '*',
      stack: [
        { text: title, color: pdfColors.muted, fontSize: 7.5 },
        { text: value, color: pdfColors.heading, fontSize: 8, margin: [0, 1, 0, 0] },
      ],
    },
  ],
  columnGap: 4,
})

export const buildQuotePdfDefinition = (quote: Quote): TDocumentDefinitions => {
  const items = getQuoteItems(quote)
  const variants = getQuoteVariants(quote)
  const customer = getQuoteCustomer(quote)
  const customerParts = [
    customer.clientName ? `Клиент: ${customer.clientName}` : '',
    customer.clientPhone ? `Телефон: ${customer.clientPhone}` : '',
  ].filter(Boolean)
  const singleQuoteTotals: QuoteVariantTotals = {
    product: quote.result.product + quote.result.installation,
    delivery: quote.result.delivery,
    subtotal: quote.result.subtotal,
    discount: quote.result.discount,
    total: getQuoteTotal(quote),
  }
  const itemById = new Map(items.map((item) => [item.id, item]))
  const closingContent: Content[] = [
      {
        columns: [
          { width: '*', stack: [benefitBlock('time', 'Срок изготовления:', '7-10 рабочих дней')] },
          { width: '*', stack: [benefitBlock('warranty', 'Гарантия на изделие:', '1 год')] },
          { width: '*', stack: [benefitBlock('delivery', 'Доставка и монтаж', 'по Ростову-на-Дону и области')] },
        ],
        columnGap: 14,
        margin: [0, 14, 0, 0],
      },
      {
        canvas: [{ type: 'line', x1: 0, y1: 0, x2: 535, y2: 0, lineWidth: 0.8, lineColor: pdfColors.line }],
        margin: [0, 11, 0, 8],
      },
      {
        text: 'Спасибо за обращение!',
        alignment: 'center',
        bold: true,
        color: pdfColors.heading,
        fontSize: 11,
      },
      {
        text: 'Мы ценим ваше доверие и всегда рады помочь!',
        alignment: 'center',
        color: pdfColors.muted,
        fontSize: 8.5,
        margin: [0, 2, 0, 0],
      },
  ]
  const activeVariants = variants.filter((variant) => variant.itemIds.some((itemId) => itemById.has(itemId)))
  const orderContent: Content[] = activeVariants.length > 0
    ? [
        {
          text: 'Варианты расчета',
          style: 'sectionTitle',
          margin: [0, 21, 0, 6],
        },
        ...activeVariants.flatMap((variant, variantIndex): Content[] => {
          const variantItems = variant.itemIds.flatMap((itemId) => {
            const item = itemById.get(itemId)
            return item ? [item] : []
          })
          if (variantItems.length === 0) return []
          return [
            {
              columns: [
                {
                  width: '*',
                  text: variant.title || `Вариант ${variantIndex + 1}`,
                  bold: true,
                  fontSize: 10,
                  color: pdfColors.heading,
                },
                {
                  width: 'auto',
                  text: `Вариант ${variantIndex + 1}`,
                  color: pdfColors.accent,
                  fontSize: 8,
                  bold: true,
                },
              ],
              margin: [0, variantIndex === 0 ? 0 : 13, 0, 5],
            },
            buildItemsTable(variantItems, [
              buildSummaryBlock(getQuoteVariantTotals(quote, variant), 'Итого по варианту'),
              ...(variantIndex === activeVariants.length - 1 ? closingContent : []),
            ]),
          ]
        }),
      ]
    : [
        {
          text: 'Состав и стоимость заказа',
          style: 'sectionTitle',
          margin: [0, 21, 0, 5],
        },
        buildItemsTable(items, [
          buildSummaryBlock(singleQuoteTotals, 'Итого к оплате'),
          ...closingContent,
        ]),
      ]

  return {
    pageSize: 'A4',
    pageMargins: [30, 28, 30, 28],
    info: {
      title: `${quoteDocumentLabel(quote.number)} - коммерческое предложение`,
      subject: `${items.length} поз. - ${items.map(getQuoteItemTitle).join(', ')}`,
      author: 'Амальгама',
    },
    defaultStyle: {
      font: 'Roboto',
      fontSize: 8,
      color: pdfColors.text,
      lineHeight: 1.15,
    },
    styles: {
      documentTitle: { fontSize: 16, bold: true, color: pdfColors.heading },
      sectionTitle: { fontSize: 10, bold: true, color: pdfColors.heading },
    },
    content: [
      {
        columns: [
          {
            width: '*',
            columns: [
              { width: 46, svg: brandLogoSvg, fit: [40, 40] },
              {
                width: '*',
                stack: [
                  { text: 'АМАЛЬГАМА', bold: true, color: pdfColors.heading, fontSize: 16, margin: [0, 5, 0, 0] },
                  { text: 'зеркала · душевые · мебель', color: pdfColors.heading, fontSize: 7, margin: [0, 2, 0, 0] },
                ],
              },
            ],
            columnGap: 5,
          },
          {
            width: 158,
            stack: [
              contactRow('phone', '8 929 819-16-84', 'WhatsApp / Telegram / Max'),
              contactRow('web', 'amalgama.cehcrm.ru'),
              contactRow('instagram', '@amalgama_rostov'),
              contactRow('location', 'Ростов-на-Дону и область'),
            ],
          },
        ],
        columnGap: 16,
      },
      {
        text: 'Коммерческое предложение',
        style: 'documentTitle',
        margin: [0, 3, 0, 0],
      },
      {
        text: `№ ${quote.number} от ${formatPdfDate(quote.createdAt)}`,
        color: pdfColors.heading,
        fontSize: 10,
        margin: [0, 3, 0, 0],
      },
      ...(customerParts.length ? [{ text: customerParts.join(' · '), color: pdfColors.text, margin: [0, 5, 0, 0] } as Content] : []),
      ...(customer.note ? [{ text: customer.note, color: pdfColors.muted, margin: [0, 3, 0, 0] } as Content] : []),
      ...orderContent,

    ],
    footer: (currentPage, pageCount) => ({
      text: pageCount > 1 ? `${quote.number} · ${currentPage} / ${pageCount}` : '',
      alignment: 'right',
      color: pdfColors.muted,
      fontSize: 7,
      margin: [30, 8, 30, 0],
    }),
  }
}

type PdfWorkerResponse = {
  blob?: Blob
  error?: string
}

export const createQuotePdfBlob = (quote: Quote) =>
  new Promise<Blob>((resolve, reject) => {
    const worker = new Worker(new URL('./quotePdf.worker.ts', import.meta.url), { type: 'module' })
    const timeoutId = window.setTimeout(() => {
      worker.terminate()
      reject(new Error('Превышено время формирования PDF'))
    }, pdfLoadTimeoutMs)

    const finish = () => {
      window.clearTimeout(timeoutId)
      worker.terminate()
    }

    worker.onmessage = (event: MessageEvent<PdfWorkerResponse>) => {
      finish()
      if (event.data.blob) {
        resolve(event.data.blob)
        return
      }
      reject(new Error(event.data.error || 'Не удалось сформировать PDF'))
    }

    worker.onerror = (event) => {
      finish()
      reject(new Error(event.message || 'Не удалось запустить модуль PDF'))
    }

    worker.postMessage(quote)
  })

export type QuotePdfPreview = {
  file?: File
  fileName: string
  title: string
  documentLabel: string
  url: string
  attachments?: Array<{
    fileName: string
    label: string
    url: string
  }>
}

export const shareQuotePdf = async (quote: Quote): Promise<QuotePdfPreview> => {
  const fileName = getQuotePdfFileName(quote)
  const title = `${quoteDocumentLabel(quote.number)} - коммерческое предложение`
  const blob = await createQuotePdfBlob(quote)
  const file = new File([blob], fileName, { type: 'application/pdf', lastModified: Date.now() })

  return { file, fileName, title, documentLabel: 'Коммерческое предложение', url: URL.createObjectURL(file) }
}
