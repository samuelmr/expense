// Order confirmations from Kotipizza, saved from e-mail:
//
//   Tuote                ALV       Yhteensä
//   Zorbas               13,5 %     13,90 €
//   Kana Kotzone         13,5 %     13,80 €
//   + barbequekastike x 1
//   Alennukset:                      3,20 €
//   Yhteensä:                       27,70 €
//
// The discount has already been subtracted from the prices.
// Confirmations from 2023 have another layout and use the generic rules.

import {AMOUNT, findAmounts, parseAmount} from '../amounts.js'

const ITEM_RE = new RegExp(`^(.+?) \\d+(?:[.,]\\d+)? ?% ${AMOUNT} ?€$`)
const TOTAL_LINE_RE = new RegExp(`^yhteensä: ${AMOUNT} ?€$`, 'i')

export default {
    header: /\bkotipizza\b/i,
    parseRows(lines) {
        const [total] = findAmounts(lines, TOTAL_LINE_RE)
        const rows = lines.slice(0, total?.index ?? 0).flatMap(line => {
            const item = line.trim().replace(/\s+/g, ' ').match(ITEM_RE)
            return item ? [{prod: item[1], cost: parseAmount(item[2]), disabled: null}] : []
        })
        return rows.length ? {rows, printedTotal: total.amount} : null
    }
}
