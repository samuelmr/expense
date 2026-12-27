// Lidl e-receipts. They are pictures, so the text comes from OCR.
//
//   Cloetta Irtomakeiset             0,98  B
//      0,116 kg x   8,45 EUR/kg
//     Lidl Plus -säästösi           -0,30
//   Sun-Maid kivet. rusinoita        3,78  B
//      2 x 1,89
//   YHTEENSÄ                         4,46
//
// Discounts are subtracted. The savings are listed again below the total.

import {AMOUNT} from '../amounts.js'

const HEADER_RE = /^\W*Lidl Suomi\b/i
// OCR can read the logo as several lines
const HEADER_LINES = 8
const QUANTITY_RE = /^\d+ x$/i

export default {
    matches: lines => lines.slice(0, HEADER_LINES).some(line => HEADER_RE.test(line)),
    totalLine: new RegExp(`^yhteensä ${AMOUNT}$`, 'i'),
    isNonProductRow: prod => QUANTITY_RE.test(prod.replace(/\s+/g, ' '))
}
