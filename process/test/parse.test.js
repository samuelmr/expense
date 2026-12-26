import {test, describe} from 'node:test'
import assert from 'node:assert/strict'
import {parseReceipt} from '../parse/index.js'

// All receipts here are made up.
// Two header lines, because the first line break is lost (see known bugs)
const parseRow = line => parseReceipt(`Kauppa\nOsoite\n${line}`).rows[0]

test('parses a whole receipt', () => {
    const receipt = parseReceipt(`Esimerkkikauppa
Testikatu 1, 00100 Helsinki
24.12.2026 14:02
Maito 1l                1,25
Pantti palautus         0,40-
Ruisleipä               2,50 B
YHTEENSÄ                3,35
VISA **** 1234          3,35
ALV 14%                 0,41
`)
    assert.deepEqual(receipt, {
        date: '2026-12-24',
        rows: [
            {prod: 'Maito 1l', cost: 1.25, disabled: null},
            {prod: 'Pantti palautus', cost: -0.4, disabled: null},
            {prod: 'Ruisleipä', cost: 2.5, disabled: null},
            {prod: 'YHTEENSÄ', cost: 3.35, disabled: true},
            {prod: 'VISA **** 1234', cost: 3.35, disabled: true},
            {prod: 'ALV 14%', cost: 0.41, disabled: true}
        ],
        total: 3.35,
        printedTotal: 3.35
    })
})

test('returns an empty receipt for empty text', () => {
    assert.deepEqual(parseReceipt(''), {date: undefined, rows: [], total: 0, printedTotal: null})
})

test('rounds the total to cents', () => {
    assert.equal(parseReceipt('Kauppa\nOsoite\nTuote a 0,10\nTuote b 0,20').total, 0.3)
})

describe('printed total', () => {
    const printedTotal = line => parseReceipt(`Kauppa\nOsoite\n${line}`).printedTotal
    test('is read in different forms', () => {
        assert.equal(printedTotal('Yhteensä   12,50'), 12.5)
        assert.equal(printedTotal('SUMMA: 12.50 EUR'), 12.5)
        assert.equal(printedTotal('Total € 12.50'), 12.5)
        assert.equal(printedTotal('YHTEENSÄ 1 234,56'), 1234.56)
        assert.equal(printedTotal('YHTEENSÄ 1.234,56'), 1234.56)
        assert.equal(printedTotal('YHTEENSÄ 5,00-'), -5)
    })
    test('is not taken from other rows', () => {
        assert.equal(printedTotal('YHTEENSÄ 21,77 3,07 24,84'), null)
        assert.equal(printedTotal('Bonusta yhteensä 1,00'), null)
    })
    test('differs from the total when a row is misread', () => {
        const {total, printedTotal} = parseReceipt('Kauppa\nOsoite\nTelevisio 1 234,56\nYhteensä 1 234,56')
        assert.equal(total, 234.56)
        assert.equal(printedTotal, 1234.56)
    })
})

test('long runs of digits, dashes or spaces are parsed quickly', () => {
    const start = performance.now()
    parseReceipt(`Kauppa\nOsoite\n${'-'.repeat(30)}! 1,00\n${'1'.repeat(30)}! 1,00\na${' '.repeat(400)}b`)
    assert.ok(performance.now() - start < 1000)
})

describe('item rows', () => {
    test('accept a decimal point, a leading minus and a euro sign', () => {
        assert.equal(parseRow('Kahvi 3.95').cost, 3.95)
        assert.equal(parseRow('Alennus -1,00').cost, -1)
        assert.equal(parseRow('Kahvi 3,95 €').cost, 3.95)
    })
    test('need an amount at the end', () => {
        assert.equal(parseRow('Kiitos käynnistä'), undefined)
        assert.equal(parseRow('Omena 0,512 kg 1,99 EUR/kg'), undefined)
    })
})

describe('rows that are not products are disabled', () => {
    for (const prod of ['Summa', 'Yhteensä', 'Plussaa kerryttävät ostot', 'Bonusta kerryttävät ostot',
        'S-Etualennukset', 'Käteinen', 'Korttimaksu', 'Debit Mastercard', 'Veroton', '14,00 % 10,00']) {
        test(prod, () => assert.equal(parseRow(`${prod} 10,00`).disabled, true))
    }
})

describe('date', () => {
    const dateOf = text => parseReceipt(`Kauppa\nOsoite\n${text}`).date
    test('pads the day and month and completes the year', () => {
        assert.equal(dateOf('5.1.26 klo 14:02'), '2026-01-05')
        assert.equal(dateOf('05/01/2026'), '2026-01-05')
    })
    test('the last date wins', () => {
        assert.equal(dateOf('1.1.2026\n2.1.2026'), '2026-01-02')
    })
    test('a deadline does not replace a date, but is better than nothing', () => {
        assert.equal(dateOf('1.1.2026\nTarjous 31.1.2026 asti'), '2026-01-01')
        assert.equal(dateOf('Tarjous 31.1.2026 saakka'), '2026-01-31')
    })
})

// These record what the parser does today, not what it should do.
// Update the expectation when fixing the bug.
describe('known bugs', () => {
    test('the first line break is removed, joining the first two lines', () => {
        assert.equal(parseReceipt('Kauppa\nMaito 1,25').rows[0].prod, 'KauppaMaito')
    })
    test('a space as a thousands separator splits the amount', () => {
        assert.deepEqual(parseRow('Televisio 1 234,56'), {prod: 'Televisio 1', cost: 234.56, disabled: null})
    })
    test('a point as a thousands separator loses the row', () => {
        assert.equal(parseRow('Televisio 1.234,56'), undefined)
    })
    test('a minus on both sides gives NaN', () => {
        assert.equal(parseRow('Alennus -5,00-').cost, NaN)
    })
    test('some products are taken for payments or VAT', () => {
        assert.equal(parseRow('Electronic toothbrush 20,00').disabled, true)
        assert.equal(parseRow('Verotonta olutta 3,50').disabled, true)
    })
    test('impossible dates are accepted', () => {
        assert.equal(parseReceipt('99.99.2026').date, '2026-99-99')
    })
})
