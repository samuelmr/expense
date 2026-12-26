// A vendor module describes how the receipts of one group of shops differ:
//   header           matches one of the first lines of the receipt
//   isNonProductRow  tells whether a row above the total is not a product
// Rows from the total on are never products.

import kRyhma from './k-ryhma.js'
import sRyhma from './s-ryhma.js'

const VENDORS = [kRyhma, sRyhma]
const HEADER_LINES = 3

export function findVendor(text) {
    const header = text.split('\n').filter(line => line.trim()).slice(0, HEADER_LINES)
    return VENDORS.find(vendor => header.some(line => vendor.header.test(line)))
}
