// Turns the text extracted from a receipt into rows for the expense form.
// No I/O here: everything can be tested with plain strings.

import {isNonProductRow} from './rows.js'
import {findVendor} from './vendors/index.js'

const DATE_RE = /(\d{1,2})[\.\/](\d{1,2})[\.\/](\d{2,4})\s*(asti|saakka)?/
// For a line without trailing space. Anchored: otherwise long runs of spaces,
// common in text from PDF files, take seconds to reject
const ITEM_ROW_RE = /^(.*)\s+([-\d]*)[\.,](\d{2})(-?)[\s\d]*?[A-Z€]?$/
// Used with vendor rules, where the total line ends the products
const TOTAL_LINE_RE = /^\s*(?:yhteensä|totalt)\s+(-?[\d .]*\d[\.,]\d{2}-?)\s*$/i
// Used for other shops, only to check the result
const GENERIC_TOTAL_LINE_RE = /^\s*(?:yhteensä|yht\.?|(?:loppu)?summa|totalt?|maksettava(?: yhteensä)?)[\s:]+(?:EUR|€)?\s*(-?[\d .]*\d[\.,]\d{2}-?)\s*(?:EUR|€)?\s*$/i
const MIN_ROW_LENGTH = 3

/**
 * @param {string} text
 * @returns {{date: string|undefined, rows: {prod: string, cost: number, disabled: true|null}[], total: number, printedTotal: number|null}}
 *   disabled marks rows that are not products (sums, payments, VAT);
 *   they are not included in the total.
 *   printedTotal is the total on the receipt: if it differs from total, some
 *   rows were probably misread
 */
export function parseReceipt(text) {
    const rows = []
    let total = 0
    let date
    const lines = clean(text).split('\n')
    const vendor = findVendor(text)
    const vendorTotal = vendor && findTotal(lines, TOTAL_LINE_RE)
    const printed = vendorTotal ?? findTotal(lines, GENERIC_TOTAL_LINE_RE)
    // The vendor's rules need the total line to tell where the products end.
    // Without a known vendor or a total line, use the generic rules.
    const isNonProduct = vendorTotal
        ? (prod, index) => index >= vendorTotal.index || vendor.isNonProductRow(prod)
        : isNonProductRow
    for (const [index, line] of lines.entries()) {
        if (line.length < MIN_ROW_LENGTH) {
            continue
        }
        const row = parseItemRow(line)
        if (row) {
            const disabled = isNonProduct(row.prod, index) || null
            rows.push({...row, disabled})
            if (!disabled) {
                total += row.cost
            }
        }
        const found = parseDate(line)
        // "asti" and "saakka" (until) hint that this might not be the receipt date
        if (found && (!found.isDeadline || !date)) {
            date = found.date
        }
    }
    return {
        date,
        rows,
        total: Math.round(total * 100) / 100,
        printedTotal: printed?.amount ?? null
    }
}

function findTotal(lines, lineRe) {
    for (const [index, line] of lines.entries()) {
        const match = line.trim().replace(/\s+/g, ' ').match(lineRe)
        if (match) {
            return {index, amount: parseTotal(match[1])}
        }
    }
    return null
}

// "1 234,56", "1.234,56" and "5,00-"
function parseTotal(text) {
    const cents = parseInt(text.replace(/\D/g, ''), 10)
    return (text.includes('-') ? -cents : cents) / 100
}

// FIXME: without the g flag this removes only one character, usually the first
// line break (so the first two lines are joined), and \.-å is an
// accidental range. Kept as it was: a fix changes how receipts are parsed.
function clean(text) {
    return text.replace(/[^a-zA-Z0-9,\.-åäöÅÄÖ]/, '')
}

function parseItemRow(line) {
    const match = line.trimEnd().match(ITEM_ROW_RE)
    if (!match) {
        return null
    }
    const [, name, whole, cents, trailingMinus] = match
    return {
        prod: name.trim(),
        cost: parseFloat(`${trailingMinus}${whole}.${cents}`)
    }
}

function parseDate(line) {
    const match = line.match(DATE_RE)
    if (!match) {
        return null
    }
    const [, day, month, year, deadline] = match
    const fullYear = year.length < 4 ? `20${year}` : year
    return {
        date: `${fullYear}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`,
        isDeadline: Boolean(deadline)
    }
}
