import {after, before, beforeEach, test} from 'node:test'
import assert from 'node:assert/strict'
import {createApp} from '../routes.js'
import {formView} from '../views.js'

let signedIn, saved, renamed, renameFails, server, base

const google = {
    authUrl: () => 'https://accounts.google.com/test',
    isSignedIn: async () => signedIn,
    signIn: async code => {
        if (code != 'good') throw new Error('invalid_grant')
        signedIn = true
    },
    listReceipts: async () => [
        {id: 'a1', name: `"><img src=x>.pdf`, mimeType: 'application/pdf', createdTime: '2026-12-24T12:00:00Z'}
    ],
    getReceipt: async id => {
        if (id == 'missing') throw new Error('File not found')
        return {name: 'File_000.pdf', mimeType: 'application/pdf', content: Buffer.from('%PDF')}
    },
    markHandled: async (id, name) => {
        if (renameFails) throw new Error('Drive is down')
        renamed.push([id, name])
    }
}
const db = {
    getTypes: async () => ({'#Y Juusto "Extra"': '01.1', '#Y Saippua': '13.1'}),
    saveRows: async (date, rows) => { saved.push({date, rows}) }
}
let receiptText
const RECEIPT =
    'Kauppa\nOsoite\n24.12.2026\nJuusto "Extra" 5,00\nSaippua 2,00\nAlennus 0,50-\nYhteensä 6,50\n'

const extractText = async () => receiptText

before(async () => {
    server = createApp({google, db, extractText, settings: {tag: '#Y', fuelDescriptions: {petrol: 'petrol for the car'}}}).listen(0)
    await new Promise(resolve => server.once('listening', resolve))
    base = `http://localhost:${server.address().port}`
})
after(() => server.close())
beforeEach(t => {
    signedIn = true
    renameFails = false
    receiptText = RECEIPT
    saved = []
    renamed = []
    t.mock?.method(console, 'error', () => {})
})

const get = path => fetch(base + path, {redirect: 'manual'})
const insert = fields => fetch(`${base}/insert`, {method: 'POST', body: new URLSearchParams(fields)})
const receipt = [['id', 'a1'], ['filename', 'File_000.pdf'], ['date', '2026-12-24']]
const row = [['prod[]', '#Y Maito'], ['type[]', '01.2'], ['cost[]', '1.25'], ['other[]', ''], ['currency[]', '']]

test('without a Google session the main page offers sign-in', async () => {
    signedIn = false
    const response = await get('/main')
    assert.equal(response.status, 200)
    assert.match(await response.text(), /href="login"/)
    assert.equal((await get('/login')).headers.get('location'), 'https://accounts.google.com/test')
})

test('without a Google session the page parts answer 401 and nothing is saved', async () => {
    signedIn = false
    for (const path of ['/list', '/preview/a1', '/form/a1']) {
        assert.equal((await get(path)).status, 401, path)
    }
    assert.equal((await insert([...receipt, ...row])).status, 401)
    assert.deepEqual(saved, [])
})

test('returning from Google', async () => {
    signedIn = false
    for (const path of ['/token?error=access_denied', '/token?code=bad']) {
        const response = await get(path)
        assert.equal(response.status, 401)
        assert.match(await response.text(), /Kirjautuminen ei onnistunut/)
    }
    assert.equal((await get('/token?code=good')).headers.get('location'), './main')
})

test('file names are escaped in the list', async () => {
    assert.doesNotMatch(await (await get('/list')).text(), /<img/)
})

test('the form has the parsed rows with their categories', async () => {
    const html = await (await get('/form/a1')).text()
    assert.match(html, /name="date" type="date" value="2026-12-24"/)
    assert.match(html, /value="#Y Juusto &quot;Extra&quot;"/)
    assert.match(html, /data-printed="6.5"/)
    // the discount gets the category of the product above it
    assert.deepEqual([...html.matchAll(/value="([\d.]+)" selected/g)].map(m => m[1]), ['01.1', '13.1', '13.1'])
    assert.equal(html, await (await get('/form/a1')).text(), 'reloading gives the same form')
})

test('fuel gets the description in the settings', async () => {
    const fuel = name => `Asema\nOsoite\n${name}  50,00\n25.00L 2.000 EUR/L\nTotal 50,00 €`
    receiptText = fuel('95E10')
    let html = await (await get('/form/a1')).text()
    assert.match(html, /value="#Y petrol for the car"/)
    assert.match(html, /value="07.2" selected/)
    receiptText = fuel('Diesel')
    html = await (await get('/form/a1')).text()
    assert.match(html, /value="#Y Diesel"/, 'no description for diesel in the settings')
})

test('the settings are optional', () => {
    const html = formView({id: 'a', filename: 'a', rows: [{prod: 'Maito', cost: 1}], types: {}})
    assert.match(html, /value="Maito"/)
})

test('a failure gives an error instead of no response', async () => {
    assert.equal((await get('/form/missing')).status, 500)
})

test('insert saves the rows and renames a generic file name', async () => {
    const response = await insert([...receipt, ...row, ...row])
    assert.deepEqual(await response.json(), {message: 'Tallennettu 2 riviä'})
    assert.equal(saved[0].date, '2026-12-24')
    assert.deepEqual(saved[0].rows[1], {prod: '#Y Maito', type: '01.2', cost: '1.25', other: '', currency: ''})
    assert.deepEqual(renamed, [['a1', '2026-12-24-File_000.pdf']])
})

test('insert keeps all rows of a long receipt aligned', async () => {
    await insert([...receipt, ...Array(150).fill(row).flat()])
    assert.equal(saved[0].rows.length, 150)
})

test('insert needs a date and rows', async () => {
    assert.equal((await insert([['id', 'a1'], ['filename', 'x.pdf'], ...row])).status, 400)
    assert.equal((await insert(receipt)).status, 400)
    assert.deepEqual(saved, [])
})

test('a failed rename after saving is a warning, not an error', async () => {
    renameFails = true
    const response = await insert([...receipt, ...row])
    assert.equal(response.status, 200)
    assert.equal((await response.json()).warning, true)
    assert.equal(saved.length, 1)
})
