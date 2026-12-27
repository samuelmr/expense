import {readFileSync} from 'node:fs'
import authConfig from './config.json' with { type: 'json' }
import dbConfig from './db-config.json' with { type: 'json' }
import {createDb} from './db.js'
import {extractText} from './extract.js'
import {createGoogle} from './google.js'
import {createApp} from './routes.js'

const PORT = 5848

const google = createGoogle(authConfig, {
    folder: '1w7Pb_zCPXAr7Rblxhc53C34xfrvLwYHZ',
    handledPrefix: 'XprocessedX-'
})

// Personal preferences, see settings-sample.json
function readSettings() {
    try {
        return JSON.parse(readFileSync(new URL('settings.json', import.meta.url), 'utf8'))
    }
    catch (e) {
        if (e.code != 'ENOENT') {
            throw e
        }
        console.warn('No settings.json: products get no tag, and fuel has the name on the receipt')
        return {}
    }
}

createApp({google, db: createDb(dbConfig), extractText, settings: readSettings()}).listen(PORT, () => {
    console.log(`Listening to ${PORT}`)
})
