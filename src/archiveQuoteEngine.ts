import { calculateQuote, createInitialForm, createQuote, getQuoteTotal, normalizeQuoteCustomer, normalizeQuoteDelivery, updateQuoteManually, type CalculatorForm, type ManualQuotePatch, type Quote, type QuoteDraftItem, type QuoteCustomer, type QuoteDelivery } from './calculator'
import { calculateMirrorQuote, createInitialMirrorForm, type MirrorForm } from './mirrorCalculator'
import { mergeCatalog, mergeMirrorCatalog } from './storage'
import type { PricingCatalog } from './pricing'
import type { MirrorPricingCatalog } from './mirrorPricing'

export type EnginePosition = { kind: 'mirror'; form: Partial<MirrorForm>; quantity?: number; positionName?: string }
  | { kind: 'shower'; form: Partial<CalculatorForm>; quantity?: number }
export type EngineRequest = {
  showerCatalog: PricingCatalog
  mirrorCatalog: MirrorPricingCatalog
  positions: EnginePosition[]
  delivery?: Partial<QuoteDelivery>
  customer?: Partial<QuoteCustomer>
  number?: string
}

const finite = (value: unknown, min: number, max: number, name: string) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error('Недопустимое значение: ' + name)
  return value
}
const known = <T extends { id: string }>(list: T[], id: unknown, name: string): T => {
  const match = list.find((value) => value.id === id)
  if (!match) throw new Error('Неизвестный ID: ' + name)
  return match
}
const validateShared = (form: Pick<MirrorForm, 'discountEnabled' | 'discountPercent' | 'designerEnabled'>) => {
  finite(form.discountPercent, 0, 100, 'discountPercent')
  if (typeof form.discountEnabled !== 'boolean' || typeof form.designerEnabled !== 'boolean') throw new Error('Условия скидки/дизайнера должны быть boolean')
}
export const calculateArchiveQuote = (request: EngineRequest): Quote => {
  if (!request.showerCatalog?.constructions?.length || !request.mirrorCatalog?.materials?.length) throw new Error('Сначала настройте каталог компании')
  const shower = mergeCatalog(request.showerCatalog)
  const mirror = mergeMirrorCatalog(request.mirrorCatalog)
  if (!Array.isArray(request.positions) || request.positions.length < 1 || request.positions.length > 50) throw new Error('Укажите от 1 до 50 позиций')
  const customer = normalizeQuoteCustomer(request.customer)
  const delivery = normalizeQuoteDelivery(request.delivery)
  if (request.delivery?.km !== undefined) finite(request.delivery.km, 0, 2000, 'delivery.km')
  const drafts = request.positions.map((position): QuoteDraftItem => {
    const quantity = finite(position.quantity ?? 1, 1, 999, 'quantity')
    if (!Number.isInteger(quantity)) throw new Error('Количество должно быть целым')
    if (position.kind === 'mirror') {
      const input = position.form
      known(mirror.materials, input.materialId, 'materialId')
      finite(input.width, 70, 2070, 'width')
      finite(input.height, 100, 3140, 'height')
      const form: MirrorForm = { ...createInitialMirrorForm(mirror), ...input, clientName: '', clientPhone: '', note: '' }
      validateShared(form)
      if (!Array.isArray(form.options) || !Array.isArray(form.groups)) throw new Error('Некорректные работы зеркала')
      if (form.options.length > 100 || form.groups.length > 30) throw new Error('Слишком много работ')
      form.options = form.options.map((option, index) => {
        known(mirror.services, option.serviceId, 'serviceId')
        finite(option.quantity, 0, 10000, 'option.quantity')
        if (option.manualQuantity !== undefined) finite(option.manualQuantity, 0, 10000, 'option.manualQuantity')
        return { ...option, id: option.id || 'option-' + index }
      })
      form.groups = form.groups.map((selection, index) => {
        const group = known(mirror.groups, selection.groupId, 'groupId')
        for (const [id, value] of Object.entries(selection.itemQuantities ?? {})) {
          known(group.items, id, 'groupItemId')
          finite(value, 0, 10000, 'groupItemQuantity')
        }
        return { ...selection, id: selection.id || 'group-' + index }
      })
      const result = calculateMirrorQuote(mirror, form)
      if (Object.keys(result.errors).length) throw new Error(JSON.stringify(result.errors))
      return { kind: 'mirror', form, result, quantity, positionName: position.positionName }
    }
    if (position.kind !== 'shower') throw new Error('Неизвестный тип изделия')
    const input = position.form
    const construction = known(shower.constructions, input.constructionId, 'constructionId')
    const glass = known(shower.glass, input.glassId, 'glassId')
    if (glass.thickness !== 6 && glass.thickness !== 8) throw new Error('Только стекло 6 или 8 мм')
    known(shower.hardware, input.hardwareId, 'hardwareId')
    known(shower.hardwareClass, input.hardwareClassId, 'hardwareClassId')
    for (const field of construction.fields) finite(input.dimensions?.[field.key], 1, 20000, field.key)
    if (input.productionDesign !== undefined || input.productionPriceAdjustment !== undefined) throw new Error('Нестандартную производственную конфигурацию проверьте отдельно; ручную корректировку цены не принимаем')
    const form: CalculatorForm = { ...createInitialForm(shower), ...input, delivery: false, deliveryZone: 'inside', deliveryKm: 0, clientName: '', clientPhone: '', note: '' }
    validateShared(form)
    const result = calculateQuote(shower, form)
    if (Object.keys(result.errors).length) throw new Error(JSON.stringify(result.errors))
    return { kind: 'shower', form, result, quantity }
  })
  return createQuote(shower, mirror, drafts, delivery, customer, request.number ?? '')
}

export const archiveQuoteTotal = getQuoteTotal
export const editArchiveQuoteManually = (quote: Quote, patch: ManualQuotePatch) => updateQuoteManually(quote, patch)
