// A vendor module describes how some receipts differ from the generic rules.
//
// It is recognized by one of these:
//   header           matches one of the first lines of the receipt
//   matches          function that gets all lines
// It can have:
//   dateLine         optional, matches the line with the date of the purchase.
//                    Without it the last date on the receipt is used
// It has either rules for the rows:
//   totalLine        matches the total (first group: the amount). Rows from the
//                    total on are never products
//   isNonProductRow  tells whether a row above the total is not a product
//   productName      optional, cleans the name of a row
//   offerItems       optional, gets the rows above the total and returns those
//                    whose price is already in the row of an offer
// or, when the layout is too different, its own parser:
//   parseRows        gets all lines, returns {rows, printedTotal} or null if it
//                    can't read the receipt

import fuel from './fuel.js'
import hm from './hm.js'
import ikea from './ikea.js'
import ikeaInvoice from './ikea-invoice.js'
import kRyhma from './k-ryhma.js'
import kotipizza from './kotipizza.js'
import lidl from './lidl.js'
import sRyhma from './s-ryhma.js'

const VENDORS = [kRyhma, sRyhma, lidl, ikea, ikeaInvoice, hm, kotipizza, fuel]
const HEADER_LINES = 3

export function findVendor(text) {
    const lines = text.split('\n').filter(line => line.trim())
    const header = lines.slice(0, HEADER_LINES)
    return VENDORS.find(vendor => vendor.matches
        ? vendor.matches(lines)
        : header.some(line => vendor.header.test(line)))
}
