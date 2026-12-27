// K-Citymarket, K-Supermarket and K-Market.
//
//   Creme Bonjour 200g maustamaton   4,70
//   2 KPL 2,35 €/KPL                         no amount at the end: not a row
//   PLUSSA-ETU                       0,70-   discounts are subtracted
//   KAMPANJA-ETU                     1,57-
//   ----------
//   YHTEENSÄ                         ...     TOTALT on Swedish receipts

import {AMOUNT} from '../amounts.js'

export default {
    header: /^\W*K-(citymarket|supermarket|market)\b/i,
    totalLine: new RegExp(`^(?:yhteensä|totalt) ${AMOUNT}$`, 'i'),
    // Every row above the total counts, also the discounts
    isNonProductRow: () => false
}
