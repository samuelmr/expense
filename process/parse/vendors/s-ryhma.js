// S-market, Prisma, Alepa and Sale.
//
// The price of a product already includes its discounts. The rows below it only
// explain the price:
//
//   KANAN SISÄFILEE MTON             4,99
//   NORM.                            5,99
//   KAMPANJA                        -1,00
//
// The discount can also be for members only: "S-Etu KAMPANJA", "S-Etu ALENNUS",
// "S-Etukortilla".
//
// In a multi-buy offer the offer row has the price:
//
//   2 * TASAERÄ 3 KPL / 1,00 €       2,00
//   KARAMELLI BERLIININMUNKKI
//   3 KPL 0,59 €/KPL                 1,77
//   MINIMUNKKI VALKOSUKLAA
//   3 KPL 0,59 €/KPL                 1,77
//   KAMPANJA                        -1,54
//
// The items of the offer can also be ordinary product rows. They and the
// discounts add up to the price of the offer:
//
//   TASAERÄ 2 KPL / 3,00 €           3,00
//   TUMMA RYPÄLE 500G                2,99
//   VIHREÄ RYPÄLE 500G               2,99
//   KAMPANJA                        -2,98

import {AMOUNT} from '../amounts.js'

const EXPLANATION_RE = /^(norm\.|(s-etu\s?)?(kampanja|\S*kortilla|\S*alennus)( \d+ ?%)?|\d+ kpl [\d,.]+ ?€\/kpl)$/i

const OFFER_RE = /^(\d+ ?\* ?)?(tasaerä|yhteishinta) /i

// The items of an offer end at the discount that brings their sum to the price
function itemsOfOffer(rows, offerIndex) {
    const price = Math.round(rows[offerIndex].cost * 100)
    let sum = 0
    for (let i = offerIndex + 1; i < rows.length && !OFFER_RE.test(rows[i].prod); i++) {
        sum += Math.round(rows[i].cost * 100)
        if (sum === price && rows[i].cost < 0) {
            return rows.slice(offerIndex + 1, i + 1)
        }
    }
    return []
}

export default {
    header: /^\W*(S-market|Prisma|Alepa|Sale)\b/i,
    totalLine: new RegExp(`^(?:yhteensä|totalt) ${AMOUNT}$`, 'i'),
    isNonProductRow: prod => EXPLANATION_RE.test(prod.replace(/\s+/g, ' ')),
    offerItems: rows => rows.flatMap((row, index) => OFFER_RE.test(row.prod) ? itemsOfOffer(rows, index) : [])
}
