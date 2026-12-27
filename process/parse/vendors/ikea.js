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

export default {
    header: /^\W*IKEA\b/i,
    totalLine: new RegExp(`(?:^| )yhteensä ${AMOUNT}$`, 'i'),
    isNonProductRow: prod => /^IKEA jäsenedut/i.test(prod)
}
