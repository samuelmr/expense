// A vendor module describes how some receipts differ from the generic rules.
//
// It is recognized by one of these:
//   header           matches one of the first lines of the receipt
//   matches          function that gets all lines
// It has either rules for the rows:
//   totalLine        matches the total (first group: the amount). Rows from the
//                    total on are never products
//   isNonProductRow  tells whether a row above the total is not a product
//   productName      optional, cleans the name of a row
// or, when the layout is too different, its own parser:
//   parseRows        gets all lines, returns {rows, printedTotal} or null if it
//                    can't read the receipt

import fuel from './fuel.js'
import ikea from './ikea.js'
import kRyhma from './k-ryhma.js'
import sRyhma from './s-ryhma.js'

const VENDORS = [kRyhma, sRyhma, ikea, fuel]
const HEADER_LINES = 3

export function findVendor(text) {
    const lines = text.split('\n').filter(line => line.trim())
    const header = lines.slice(0, HEADER_LINES)
    return VENDORS.find(vendor => vendor.matches
        ? vendor.matches(lines)
        : header.some(line => vendor.header.test(line)))
}
