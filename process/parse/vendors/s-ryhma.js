// S-market, Prisma, Alepa and Sale.
//
// The price of a product already includes its discounts. The rows below it only
// explain the price:
//
//   KANAN SISÄFILEE MTON             4,99
//   NORM.                            5,99
//   KAMPANJA                        -1,00
//
// The discount can also be for members only: "S-Etu KAMPANJA", "S-Etu ALENNUS".
//
// In a multi-buy offer the offer row has the price:
//
//   2 * TASAERÄ 3 KPL / 1,00 €       2,00
//   KARAMELLI BERLIININMUNKKI
//   3 KPL 0,59 €/KPL                 1,77
//   MINIMUNKKI VALKOSUKLAA
//   3 KPL 0,59 €/KPL                 1,77
//   KAMPANJA                        -1,54

import {AMOUNT} from '../amounts.js'

const EXPLANATION_RE = /^(norm\.|(s-etu )?(kampanja|\S*alennus)( \d+ ?%)?|\d+ kpl [\d,.]+ ?€\/kpl)$/i

export default {
    header: /^\W*(S-market|Prisma|Alepa|Sale)\b/i,
    totalLine: new RegExp(`^(?:yhteensä|totalt) ${AMOUNT}$`, 'i'),
    isNonProductRow: prod => EXPLANATION_RE.test(prod.replace(/\s+/g, ' '))
}
