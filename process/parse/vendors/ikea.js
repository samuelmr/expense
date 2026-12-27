// IKEA. The discounts on the rows are subtracted from the total, but the sum of
// member discounts above the products is only for information:
//
//   IKEA Jäsenedut/alennus             1.50
//   Tuotenumero  Tuotteen nimi  Määrä  Yhteensä  Summa  Alv
//   12345678     TUOTE musta    2.00   14.99     29.98  0
//   10-100_Family                                -2.30
//   Maksutapa    Summa          Tuotteiden määrä    2
//   VISA         27.68 EUR      Yhteensä            27.68

import {AMOUNT} from '../amounts.js'

// Article number, name, F for some products, quantity and unit price
const PRODUCT_RE = /^\d{8} (.+?)(?: F)? -?\d+\.\d{2} -?\d+\.\d{2}$/

export default {
    header: /^\W*IKEA\b/i,
    totalLine: new RegExp(`(?:^| )yhteensä ${AMOUNT}$`, 'i'),
    isNonProductRow: prod => /^IKEA jäsenedut/i.test(prod),
    // Only the name, so that the category is remembered for any quantity and price
    productName: prod => prod.replace(/\s+/g, ' ').replace(PRODUCT_RE, '$1')
}
