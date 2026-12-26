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

createApp({google, db: createDb(dbConfig), extractText}).listen(PORT, () => {
    console.log(`Listening to ${PORT}`)
})
