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

test('S: member discounts are not counted', () => {
    const receipt = parseReceipt(`S-MARKET ESIMERKKI
Testiosuuskauppa
TESTIKAHVI                          4,50
  NORM.                             6,00
  S-Etu ALENNUS                    -1,50
TESTITEE                            2,00
  NORM.                             4,00
  S-Etu ALENNUS 25 %               -1,00
  S-Etu KAMPANJA                   -1,00
YHTEENSÄ                            6,50
S-ETUALENNUKSET                    -3,50
`)
    assert.deepEqual(products(receipt), [['TESTIKAHVI', 4.5], ['TESTITEE', 2]])
    assert.equal(receipt.total, receipt.printedTotal)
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

test('IKEA: product names are cleaned and the sum of member discounts is not a product', () => {
    const receipt = parseReceipt(`Sähköinen kuitti
IKEA ESIMERKKI
Päivämäärä 2.3.2025
IKEA Jäsenedut/alennus    2.30
Tuotenumero Tuotteen nimi Määrä Yhteensä Summa Alv
12345678 TUOTE 365+ 24x32 musta 1.5 F     2.00  14.99   29.98 0
10-100_Family                               -2.30
Maksutapa  Summa              Tuotteiden määrä    2
VISA       27.68 EUR          Yhteensä        27.68
                              Vero             5.63
                              Veroton         22.05
SUMMA 27,68 EUR`)
    assert.deepEqual(products(receipt), [['TUOTE 365+ 24x32 musta 1.5', 29.98], ['10-100_Family', -2.3]])
    assert.equal(receipt.total, 27.68)
    assert.equal(receipt.printedTotal, 27.68)
})

const FUEL_RECEIPTS = {
    'ABC in Finnish': [`ABC Esimerkki
Testikatu 1
puh. 010 000 0000
Tosite: T83/4095 P2
10.11.2024 12.45.02
BE 95 E10
Litraa                 13,60
Hinta EUR/l            1,716
YHTEENSÄ: EUR          23,34
MOBIILIMAKSU           23,34 EUR
EUR ALV 0%             18,60
ALV %                  25,50
ALV EUR                 4,74
Yhteensä:              23,34
Bonusostoihin kirjattu 0173 23,34`, 'BE 95 E10', 23.34, 'petrol'],
    'ABC in English': [`ABC S-market Esimerkki
Testikatu 1
12.02.2026 10:58:46
E95
Litres 36,68
Price EUR/l 1,823
EUR TOTAL 66,87
EUR VAT 0% 53,28
VAT EUR 13,59
Total 66,87
Registered in Bonus purchases    66,87`, 'E95', 66.87, 'petrol'],
    'St1': [`St1 Esimerkki
Testikatu 1
14.04.2024 20:11
95E10 EXTRA 61,81

34.59L 1.787 EUR/L

Given discount 0,35
VAT % Without VAT VAT Total
24,00 49,85 11,96 61,81
Total 61,81 €`, '95E10 EXTRA', 61.81, 'petrol'],
    'St1, newer layout with OCR errors': [`St1 Esimerkki
Testikatu 1
25.07.2025 18:34
95 E10 59,68
38,78 | 1,539 €/|
Total: 59,68 €
Discount: 1,55 €
VAT % Before VAT VAT Total
25,5 47,55 12,13 59,68`, '95 E10', 59.68, 'petrol'],
    'diesel': [`St1 Esimerkki
Testikatu 1
10.07.2024 16:46
Diesel -20 18,56
10.38 L 1.788 EUR/L
Total 18,56 €`, 'Diesel -20', 18.56, 'diesel']
}
for (const [name, [text, prod, cost, fuel]] of Object.entries(FUEL_RECEIPTS)) {
    test(`fuel: ${name}`, () => {
        const receipt = parseReceipt(text)
        assert.deepEqual(receipt.rows, [{prod, cost, disabled: null, type: '07.2', fuel}])
        assert.equal(receipt.total, cost)
        assert.equal(receipt.printedTotal, cost)
    })
}

test('fuel: a misread amount shows as a difference', () => {
    const {total, printedTotal} = parseReceipt(FUEL_RECEIPTS.St1[0].replace('EXTRA 61,81', 'EXTRA 67,81'))
    assert.equal(total, 67.81)
    assert.equal(printedTotal, 61.81)
})
