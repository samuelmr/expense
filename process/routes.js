import express from 'express'
import {fileURLToPath} from 'node:url'
import {parseReceipt} from './parse/index.js'
import {formView, listView, mainPage, signInPage} from './views.js'

// generic receipt file names, made unique with the date
const GENERIC_NAMES = [
    'File_000.pdf', // K-Ruoka, S-bonus
    'Tiedosto_000.pdf', // K-Ruoka, S-bonus (in Finnish)
    'File_000.png' // St1 Way
]

export function createApp({google, db, extractText, settings}) {
    const app = express()
    app.use(express.urlencoded({extended: true}))
    app.use(express.static(fileURLToPath(new URL('static', import.meta.url))))

    // Pages: show the sign-in page when there is no valid Google session
    app.get('/', (req, res) => res.redirect('./main'))
    app.get('/main', async (req, res) => {
        res.send(await google.isSignedIn() ? mainPage() : signInPage())
    })
    app.get('/login', (req, res) => res.redirect(google.authUrl()))
    app.get('/token', async (req, res) => {
        try {
            if (!req.query.code) {
                throw new Error(`no code, error: ${req.query.error}`)
            }
            await google.signIn(req.query.code)
        }
        catch (e) {
            console.error('Google sign-in failed:', e.message)
            res.status(401).send(signInPage('Kirjautuminen ei onnistunut. Yritä uudelleen.'))
            return
        }
        res.redirect('./main')
    })

    // Parts of the main page, loaded by static/app.js, which goes to the
    // sign-in page on 401. A redirect to Google would not work here.
    const signedIn = async (req, res, next) => {
        if (await google.isSignedIn()) {
            next()
        }
        else {
            res.status(401).send('Google-kirjautuminen on vanhentunut.')
        }
    }
    app.get('/list', signedIn, async (req, res) => {
        res.send(listView(await google.listReceipts()))
    })
    app.get('/preview/:id', signedIn, async (req, res) => {
        const {mimeType, content} = await google.getReceipt(req.params.id)
        res.type(mimeType).send(content)
    })
    app.get('/form/:id', signedIn, async (req, res) => {
        const {id} = req.params
        const [{name, mimeType, content}, types] = await Promise.all([google.getReceipt(id), db.getTypes()])
        const receipt = parseReceipt(await extractText(content, mimeType))
        res.send(formView({id, filename: name, types, ...receipt}, settings))
    })
    app.post('/insert', signedIn, async (req, res) => {
        const {id, date, filename, prod = [], cost, type, other, currency} = req.body ?? {}
        if (!id || !filename) {
            res.status(400).send('Kuitin tiedot puuttuvat')
            return
        }
        if (!date?.match(/^[\d-]+$/)) {
            res.status(400).send('Kuitin päivä puuttuu')
            return
        }
        if (!prod.length) {
            res.status(400).send('Yhtään riviä ei ole valittu')
            return
        }
        await db.saveRows(date, prod.map((name, i) => ({
            prod: name, cost: cost[i], type: type[i], other: other[i], currency: currency[i]
        })))
        const saved = `Tallennettu ${prod.length} ${prod.length == 1 ? 'rivi' : 'riviä'}`
        try {
            await google.markHandled(id, GENERIC_NAMES.includes(filename) ? `${date}-${filename}` : filename)
        }
        catch (e) {
            // The rows are in the database: an error here would invite saving them twice
            console.error(`Renaming ${id} failed:`, e)
            res.json({message: `${saved}, mutta kuittia ei voitu merkitä käsitellyksi. Älä tallenna sitä uudelleen.`, warning: true})
            return
        }
        res.json({message: saved})
    })

    app.use((err, req, res, next) => {
        console.error(`${req.method} ${req.path} failed:`, err)
        if (res.headersSent) {
            next(err)
            return
        }
        res.status(500).send('Palvelinvirhe. Katso lisätietoja palvelimen lokista.')
    })
    return app
}
