// Turns the text extracted from a receipt into rows for the expense form.
// No I/O here: everything can be tested with plain strings.

import {AMOUNT, findAmounts} from './amounts.js'
import {isNonProductRow} from './rows.js'
import {findVendor} from './vendors/index.js'

const DATE_RE = /(\d{1,2})[\.\/](\d{1,2})[\.\/](\d{2,4})\s*(asti|saakka)?/
// For a line without trailing space. Anchored: otherwise long runs of spaces,
// common in text from PDF files, take seconds to reject
const ITEM_ROW_RE = /^(.*)\s+([-\d]*)[\.,](\d{2})(-?)[\s\d]*?[A-Z€]?$/
const GENERIC_TOTAL_LINE_RE = new RegExp(
    `^(?:yhteensä|yht\\.?|(?:loppu)?summa|totalt?|maksettava(?: yhteensä)?)[ :]+(?:EUR|€)? ?${AMOUNT} ?(?:EUR|€)?$`, 'i')
const MIN_ROW_LENGTH = 3

/**
 * @typedef {object} Row
 * @property {string} prod
 * @property {number} cost
 * @property {true|null} disabled  not a product (sum, payment, VAT) and not in the total
 * @property {string} [type]       category to suggest, if the product is new
 * @property {'petrol'|'diesel'} [fuel]
 */

/**
 * @param {string} text
 * @returns {{date: string|undefined, rows: Row[], total: number, printedTotal: number|null}}
 *   printedTotal is the total on the receipt: if it differs from total, some
 *   rows were probably misread
 */
export function parseReceipt(text) {
    const lines = clean(text).split('\n')
    const vendor = findVendor(text)
    const {rows, printedTotal} = vendor?.parseRows?.(lines) ?? parseRows(lines, vendor)
    const total = rows.reduce((sum, row) => row.disabled ? sum : sum + row.cost, 0)
    const dateLines = lines.filter(line => vendor?.dateLine?.test(line))
    return {date: findDate(dateLines) ?? findDate(lines), rows, total: Math.round(total * 100) / 100, printedTotal}
}

function parseRows(lines, vendor) {
    const [vendorTotal] = vendor?.totalLine ? findAmounts(lines, vendor.totalLine) : []
    const printed = vendorTotal ?? findAmounts(lines, GENERIC_TOTAL_LINE_RE)[0]
    // The vendor's rules need the total line to tell where the products end.
    // Without a known vendor or a total line, use the generic rules.
    const isNonProduct = vendorTotal
        ? (prod, index) => index >= vendorTotal.index || vendor.isNonProductRow(prod)
        : isNonProductRow
    const rows = lines.flatMap((line, index) => {
        const row = parseItemRow(line)
        if (!row) {
            return []
        }
        const disabled = isNonProduct(row.prod, index) || null
        return [{...row, index, disabled}]
    })
    const offerItems = new Set(vendorTotal
        ? vendor.offerItems?.(rows.filter(row => row.index < vendorTotal.index))
        : [])
    return {
        rows: rows.map(row => ({
            prod: vendor?.productName?.(row.prod) ?? row.prod,
            cost: row.cost,
            disabled: offerItems.has(row) || row.disabled
        })),
        printedTotal: printed?.amount ?? null
    }
}

// FIXME: without the g flag this removes only one character, usually the first
// line break (so the first two lines are joined), and \.-å is an
// accidental range. Kept as it was: a fix changes how receipts are parsed.
function clean(text) {
    return text.replace(/[^a-zA-Z0-9,\.-åäöÅÄÖ]/, '')
}

function parseItemRow(line) {
    const match = line.length >= MIN_ROW_LENGTH && line.trimEnd().match(ITEM_ROW_RE)
    if (!match) {
        return null
    }
    const [, name, whole, cents, trailingMinus] = match
    return {
        prod: name.trim(),
        cost: parseFloat(`${trailingMinus}${whole}.${cents}`)
    }
}

function findDate(lines) {
    let date
    for (const line of lines) {
        const match = line.match(DATE_RE)
        if (!match) {
            continue
        }
        const [, day, month, year, deadline] = match
        // "asti" and "saakka" (until) hint that this might not be the receipt date
        if (!deadline || !date) {
            const fullYear = year.length < 4 ? `20${year}` : year
            date = `${fullYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
        }
    }
    return date
}
