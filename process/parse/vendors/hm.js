// H&M. The name of the product is on its own line, above the price:
//
//   Jersey Basic
//   1189715 XS Ruskea                 8,99
//   ============ Korjattu kuittirivi ============
//   Jersey Basic
//   1189715 XS Ruskea                 8,99
//   ================================================
//   Yhteensä                          8,99 €
//
// A corrected row (between the lines of =) is not in the total.

import {AMOUNT, findAmounts, parseAmount} from '../amounts.js'

const TOTAL_LINE_RE = new RegExp(`^yhteensä ${AMOUNT} ?€$`, 'i')
const ITEM_RE = new RegExp(`^\\d{6,7}( .*?)? ${AMOUNT}$`)
const CORRECTION_START_RE = /^=+ ?korjattu/i
const CORRECTION_END_RE = /^=+$/

export default {
    header: /^\W*H&M\b/i,
    // The last date is the last day for returns
    dateLine: /^\s*päivä:/i,
    parseRows(lines) {
        const [total] = findAmounts(lines, TOTAL_LINE_RE)
        if (!total) {
            return null
        }
        const rows = []
        let name = ''
        let corrected = false
        for (const line of lines.slice(0, total.index)) {
            const text = line.trim().replace(/\s+/g, ' ')
            const item = text.match(ITEM_RE)
            if (CORRECTION_START_RE.test(text)) {
                corrected = true
            }
            else if (CORRECTION_END_RE.test(text)) {
                corrected = false
            }
            else if (item) {
                const [, details = '', amount] = item
                rows.push({prod: `${name}${details}`, cost: parseAmount(amount), disabled: corrected || null})
            }
            else {
                name = text
            }
        }
        return rows.length ? {rows, printedTotal: total.amount} : null
    }
}
