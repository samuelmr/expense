import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseReceipt} from '../parse/index.js'

// Made-up receipts that follow the layouts of real ones.
const products = receipt => receipt.rows.filter(row => !row.disabled).map(row => [row.prod, row.cost])

const K_RECEIPT = `           *K-CITYMARKET ESIMERKKI*
        Testikatu 1, 00100 Helsinki
K005   M012345/0001     17:08    20.10.2026

Testimaito 1l                      0,95
Testijogurtti 200g                 4,70
  2 KPL     2,35 €/KPL
PLUSSA-ETU                         0,70-
Broilerin file 1kg                14,40
KAMPANJA-ETU                       6,41-
PLUSSA-TASAERÄ 2 KPL/6,00 EUR
Electronic-vaaka                  10,00
                                ----------
YHTEENSÄ                          22,94

PLUSSA-EDUT YHTEENSÄ               7,11
PLUSSAA KERRYTTÄVÄT OSTOT         22,94
Ruokaostokset                     12,94
Debit/Veloitus                    22,94 EUR
ALV        VEROTON   VERO   VEROLLINEN
2 13,50%     20,21   2,73        22,94
YHTEENSÄ     20,21   2,73        22,94
Palvelemme
ma-pe 6.30-22
`

test('K: discounts are subtracted and nothing after the total counts', () => {
    const receipt = parseReceipt(K_RECEIPT)
    assert.deepEqual(products(receipt), [
        ['Testimaito 1l', 0.95],
        ['Testijogurtti 200g', 4.7],
        ['PLUSSA-ETU', -0.7],
        ['Broilerin file 1kg', 14.4],
        ['KAMPANJA-ETU', -6.41],
        ['Electronic-vaaka', 10]
    ])
    assert.equal(receipt.total, 22.94)
    assert.equal(receipt.date, '2026-10-20')
})

test('K: a receipt in Swedish', () => {
    const receipt = parseReceipt(`*K-Supermarket Exempel*
Testgatan 1
Testbanan        1,33
TOTALT           1,33
Må - Fre 7.30`)
    assert.deepEqual(products(receipt), [['Testbanan', 1.33]])
})

test('S: explanations of a price are not counted', () => {
    const receipt = parseReceipt(`PRISMA ESIMERKKI
Testiosuuskauppa
K004 M012345/0001        1.7.2026 13:17
------------------------------------------
TESTIKALA                          12,96
  1,309 KG     9,90 €/KG
  NORM.                            20,81
  KAMPANJA                         -7,85
TESTIMAILA                         22,48
  NORM.                            99,95
  KAMPANJA                        -25,00
  RIVIALENNUS 70 %                -52,47
TESTIJAUHIS 7,5%                    3,91
  NORM.                             5,59
  UNIIKKIALENNUS 30 %              -1,68
PULLONPALAUTUS                     -0,40
------------------------------------------
YHTEENSÄ                           38,95
Väärä hinta kassalla
TESTIMAILA                         22,48
BONUSTA KERRYTTÄVÄT OSTOT          38,95
`)
    assert.deepEqual(products(receipt), [
        ['TESTIKALA', 12.96],
        ['TESTIMAILA', 22.48],
        ['TESTIJAUHIS 7,5%', 3.91],
        ['PULLONPALAUTUS', -0.4]
    ])
    assert.equal(receipt.total, 38.95)
})

test('S: a multi-buy offer is counted once', () => {
    const receipt = parseReceipt(`ALEPA ESIMERKKI
Testiosuuskauppa
2 * TASAERÄ 3 KPL / 1,00 €          2,00
TESTIMUNKKI
  3 KPL     0,59 €/KPL              1,77
TOINEN MUNKKI
  3 KPL     0,59 €/KPL              1,77
  KAMPANJA                         -1,54
RIISIPIIRAKKA 6 KPL                 1,49
YHTEENSÄ                            3,49
`)
    assert.deepEqual(products(receipt), [['2 * TASAERÄ 3 KPL / 1,00 €', 2], ['RIISIPIIRAKKA 6 KPL', 1.49]])
})

test('without a total line the generic rules are used', () => {
    const receipt = parseReceipt(K_RECEIPT.replaceAll('YHTEENSÄ  ', 'YHTEEN5Ä  '))
    const counted = products(receipt).map(([prod]) => prod)
    assert.ok(counted.includes('Testimaito 1l'))
    assert.ok(!counted.includes('PLUSSAA KERRYTTÄVÄT OSTOT'))
    assert.ok(!counted.includes('KAMPANJA-ETU'))
})

test('a vendor is recognized only from the header', () => {
    const receipt = parseReceipt(`Muu kauppa
Testikatu 1
Puhelin
Prisma-kynä        2,00
Kampanja           1,00-
Yhteensä           1,00`)
    assert.deepEqual(products(receipt), [['Prisma-kynä', 2]])
})
