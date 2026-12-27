// Invoices ("Lasku / Kuitti") for orders from IKEA's web shop. The receipts from
// the stores are different, see ikea.js.
//
//   Laskun päivämäärä: 9.7.2024
//   Toimituspäivä: 10.7.2024
//   Artikkelinumero  Artikkelin nimi ja kuvaus  Lukumäärä  Artikkelihinta  ALV-  Yhteensä
//   123.456.78       SÄNKY/POHJA valkoinen      1          249,00                   249,00
//   123.456.79       SÄNKY valkoinen            1          189,00          24 %     189,00
//   123.456.80       POHJA 70x200 mänty         2          30,00           24 %     60,00
//   Yhteensä    249,00
//
// A row without a VAT rate is a set. Its parts are on the rows below it and add
// up to its price, so only the parts are counted.

import {AMOUNT, findAmounts, parseAmount} from '../amounts.js'

const PRICE = String.raw`-?\d{1,3}(?: ?\d{3})*,\d{2}`
// Article number, name, quantity, unit price, VAT rate and price
const itemRe = name => new RegExp(
    String.raw`^\d{3}\.\d{3}\.\d{2} (${name}) (-?\d+) (${PRICE}) (\d+(?:[.,]\d+)? ?% )?(${PRICE})$`)
// "SOHVA 2 1 100,00" can be read as two for 1 100,00 or as one "SOHVA 2" for 100,00
const ITEM_RES = [itemRe('.+'), itemRe('.+?')]
const TOTAL_LINE_RE = new RegExp(`^yhteensä ${AMOUNT}$`, 'i')

function parseItem(line) {
    const text = line.trim().replace(/\s+/g, ' ')
    const items = ITEM_RES.map(re => text.match(re)).filter(Boolean)
        .map(([, prod, quantity, unitPrice, vat, price]) => ({
            row: {prod, cost: parseAmount(price), disabled: vat ? null : true},
            addsUp: Math.round(quantity * parseAmount(unitPrice) * 100) === Math.round(parseAmount(price) * 100)
        }))
    return (items.find(item => item.addsUp) ?? items[0])?.row
}

export default {
    matches: lines => lines.some(line => /\bIKEA Oy\b/.test(line)) && lines.some(parseItem),
    // The last date is the day of delivery
    dateLine: /laskun päivämäärä:/i,
    parseRows(lines) {
        const rows = lines.map(parseItem).filter(Boolean)
        const [total] = findAmounts(lines, TOTAL_LINE_RE)
        return rows.length ? {rows, printedTotal: total?.amount ?? null} : null
    }
}
