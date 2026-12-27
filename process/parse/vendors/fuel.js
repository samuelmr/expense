// Fuel receipts of all brands. These layouts are known:
//
//   ABC                              St1 and Shell
//   BE 95 E10                        95E10 EXTRA            61,81
//   Litraa               13,60       34.59L     1.787 EUR/L
//   Hinta EUR/l          1,716       Given discount          0,35
//   YHTEENSÄ: EUR        23,34       VAT %  Without VAT  VAT  Total
//   MOBIILIMAKSU     23,34 EUR       24,00  49,85  11,96    61,81
//   EUR ALV 0%           18,60       Total                61,81 €
//   ALV EUR               4,74
//   Yhteensä:            23,34
//
// The total includes VAT, and the discount has already been subtracted:
// litres * price = total.

import {AMOUNT, findAmounts, parseAmount} from '../amounts.js'

// In screenshots OCR can read the St1 logo as "1st" or "15t"
const FUEL_RE = new RegExp(
    `^(?:[1l][s5]t )?((?:BE )?E?9[58](?: ?E\\d{1,2})?(?: [a-z+]+)?|diesel(?: [-+\\w]+)?)(?: ${AMOUNT} ?€?)?$`, 'i')
const UNIT_PRICE_RE = /(EUR|€) ?\/ ?([l|]|1?$)/i // OCR reads l as | or 1, or misses it
const TOTAL_LINE_RE = new RegExp(`^(?:EUR )?(?:yhteensä|total)[ :]+(?:EUR )?${AMOUNT} ?€?$`, 'i')
const CAR_USE = '07.2' // Yksityisajoneuvojen käyttö

const matchFuel = line => line.trim().replace(/\s+/g, ' ').match(FUEL_RE)

export default {
    matches: lines => lines.some(line => UNIT_PRICE_RE.test(line)) && lines.some(matchFuel),
    parseRows(lines) {
        const [, prod, amount] = lines.map(matchFuel).find(Boolean) ?? []
        const totals = findAmounts(lines, TOTAL_LINE_RE)
        if (!prod || !totals.length) {
            return null
        }
        // The amount is on the receipt twice. Use one as the price and the
        // other as the total, so that a misread amount gives a warning.
        const cost = amount ? parseAmount(amount) : totals[0].amount
        const fuel = /diesel/i.test(prod) ? 'diesel' : 'petrol'
        return {
            rows: [{prod, cost, disabled: null, type: CAR_USE, fuel}],
            printedTotal: totals.at(-1).amount
        }
    }
}
