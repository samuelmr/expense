import * as pdfe from 'pdf-extract'
import {createWorker} from 'tesseract.js'
import {createConnection} from 'mysql2/promise'
import {google} from 'googleapis'
// import {GoogleAuth} from 'google-auth-library'
import {writeFileSync, unlinkSync} from 'node:fs'

import express from 'express'

import authConfig from './config.json' with { type: 'json' };
import dbConfig from './db-config.json' with { type: 'json' };
import { config } from 'node:process'

const folderPre = '1w7Pb_zCPXAr7Rblxhc53C34xfrvLwYHZ'
const folderPost = '14FVqqH5V_dl9DIoIhHFMl9tUgnQCXceH'
const prefix = '#Y '

const PORT = 5848

const lang = ['fin', 'eng']

const SCOPES = ['https://www.googleapis.com/auth/drive']
// const driveBase = 'https://www.googleapis.com/drive/v3/files/'
const driveBase = 'https://drive.google.com/file/d'
const date_re = /(\d{1,2})[\.\/](\d{1,2})[\.\/](\d{2,4})\s*(asti|saakka)?/
const item_row_re = /\s*(.*)\s+([-\d]*)[\.,](\d{2})(-?)[\s\d]*?[A-Z€]?\s*$/
const sum_row_re = /(summa)|(yhteens)|(yht\.)|(totalt)|(plussaa kerrytt)|(som ger plussa)|(bonusta kerrytt)|(s-etualennukset)|(bonusostoihin)|(ruokaostokset)|(käyttötavaraostokset)|(korttimaksu)|(verkkomaksu)|(hinta eur\/l)|(k.teinen)|(tavarat)|(Given discount)|(maksun tiedot:)|(kampanja)|(norm\.)|(rivialennus)|(s-etu alennus)|(kokonaishinta oli)|(tit Plussa-kortilla)/i
const card_row_re = /(visa)|(electron)|(debit)|(credit)|(\*\*\*\*)/i
// const vat_row_re = /( alv )|(vero)|(veroton)|^(([A-Z]\s)?[\d\.\,\s]*\d{1,2},|\.\d{1,2}\s?%[\d\.\,\s]*$)/i
const vat_row_re = /(alv )|(alv-m..r.)|(vero)|(veroton)|^([A-Z]\s)?([\d\.\,\s\%x-]+)*$/i
// const vat_row_re = /(alv )|(alv-m..r.)|(vero)|(veroton)/i

// generic receipt file names
const dumbNames = [
    'File_000.pdf', // K-Ruoka, S-bonus
    'Tiedosto_000.pdf', // K-Ruoka, S-bonus (suomeksi)
    'File_000.png'  // St1 Way
]

const handledPrefix = 'XprocessedX-'

const clientSecret = authConfig.web.client_secret
const clientId = authConfig.web.client_id
const redirectUrl = authConfig.web.redirect_uris[0]
const auth = google.auth
const oauth2Client = new auth.OAuth2(clientId, clientSecret, redirectUrl)

let drive = null
let db = null

const parsedReceipts = {}

const app = express()
app.use(express.urlencoded({ extended: true }))
app.use(express.static('static'))
app.get('/', async (req, res) => {
    if (!oauth2Client.credentials.access_token) {
	authorize(res)
	return
    }
    res.redirect('./main')
})
app.get('/token', async (req, res) => {
    if(!req.query.code) {
        console.error(`Auth error! No code in ${JSON.stringify(req.query)}`)
    }
    // console.log(`Got token: ${req.query.code}`)
    const {tokens} = await oauth2Client.getToken(req.query.code);
    if (!tokens.access_token) {
        console.warn(`Invalid code. Re-authorizing...`)
        authorize(res) // possible infinite loop
	return
    }
    // console.log(`Got credentials: ${JSON.stringify(tokens)}`)
    Object.assign(oauth2Client.credentials, tokens)
    // console.log(oauth2Client.credentials)
    drive = google.drive({version: 'v3', auth: oauth2Client})
    res.redirect('./main')
})
app.get('/main', async (req, res) => {
    if (!oauth2Client.credentials.access_token) {
	authorize(res)
	return
    }
    db = await createConnection({
        host: dbConfig.host,
        user: dbConfig.user,
        password: dbConfig.password,
        database: dbConfig.database
    });
    frameset(res)
})
app.get('/list', async (req, res) => {
    receiptList(res)
})
app.get('/preview/:id', async (req, res) => {
    process(req.params.id, res)
})
app.get('/form/:id', async (req, res) => {
    form(req.params.id, res)
})
app.post('/insert', async (req, res) => {
    insert(req, res)
})
app.listen(PORT, () => {
    console.log(`Listening to ${PORT}`)
})

async function authorize(res) {
    const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: SCOPES.join(' ')
    })
    res.redirect(authUrl)
    // console.log(`Redirected to ${authUrl}`)
}

async function frameset(res) {
    const html = `
<html>
 <title>Process receipts</title>
 <link rel="preconnect" href="https://fonts.googleapis.com">
 <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
 <link href="https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700&display=swap" rel="stylesheet">
 <style>
  html, body {
    font-family: 'Lato',sans-serif;
    margin: 0;
    padding: 0;
  }
  body {
    background: linear-gradient(181deg, hsla(180, 10%, 15%, 0.1), hsla(180, 10%, 15%, 0.2));
  }
  iframe {
    border-width: 0;
    margin: 0;
    padding: 0;
  }
  #list {
    background-color: transparent;
    height: 6em;
    width: 100%;
  }
  #preview {
    float: left;
    height: 80%;
    width: calc(100% - 63em);
  }
  #form {
    background-color: transparent;
    float: right;
    height: 80%;
    min-width: 40em;
    width: 62em;
  }
 </style>
 <iframe id="list" name="list" src="/list"></iframe>
 <iframe id="preview" name="preview"></iframe>
 <iframe id="form" name="form"></iframe>
 <script>
  const preview = document.querySelector('#preview')
  const form = document.querySelector('#form')
  preview.onload = (e) => {
    if (preview.dataset.id) {
      form.src = '/form/' + preview.dataset.id
      // console.log('Updated form source to ' + form.src)
    }
  }
  form.onload = (e) => {
    const fileInput = form.contentWindow.document.body.querySelector('#filename')
    // console.log(form)
    // console.log(form.contentWindow)
    // console.log(form.contentWindow.document)
    // console.log(form.contentWindow.document.body)
    // console.log(fileInput)
    if (fileInput) {
      fileInput.value = preview.dataset.filename
      // console.log(fileInput.value)
    }
  }
 </script>
</html>`
    res.send(html)
}

async function receiptList(res) {
    // res.send(`<h1>Kuitit</h1>${accessToken}`)
    // res.json(oauth2Client.credentials)
    let response
    try {
        response = await drive.files.list({
            spaces: "drive",
            q: `trashed != true and '${folderPre}' in parents and (mimeType='application/pdf' or mimeType='image/png' or mimeType='image/jpeg') and not name contains '${handledPrefix}'`,
            fields: "files(id, name, createdTime)",
            orderBy: "createdTime"
        })
    }
    catch(e) {
        console.error(e);
        if (e.message == 'No refresh token is set.') {
            authorize(res) // possible infinite loop (?)
            return false
        }
    }
    const dateFormatter = new Intl.DateTimeFormat('fi-FI', {
        dateStyle: 'short',
        timeStyle: 'short'
    })
    const files = response?.data?.files
    // res.json(files)
    if (!files) {
      authorize(res) // possible infinite loop (?)
      return false
    }
    // console.log(`Found ${files.length} files`)
    let html = `
 <link rel="preconnect" href="https://fonts.googleapis.com">
 <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
 <link href="https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700&display=swap" rel="stylesheet">
 <style>
  body {
    font-family: 'Lato',sans-serif;
  }
  p {
    float: left;
    max-width: 8em;
  }
  ul {
    float: left;
    display: flex;
    flex-direction: row;
  }
  li {
    background-color: hsla(180, 10%, 100%, 0.9);
    border: 2px dashed #CCC;
    display: flex;
    flex-direction: column;
    link-style-type: none;
    margin: 0.5em;
    padding: 0.5em;
  }
  li:hover {
    border-style: inset;
  }
  li .time {
    font-size: small;
    flex 1;
  }
 </style>
 <script>
  function updateId(id, filename) {
   const preview = window.parent.document.querySelector('#preview')
   preview.dataset.id = id
   preview.dataset.filename = filename
  }
 </script>
`
    html += `<p>${files.length} receipt${files.length == 1 ? '' : 's'}: </p>`
    html += '<ul>'
    for (const file of files) {
        // const media = `${driveBase}/${file.id}?alt=media`
        // const url = `${driveBase}/${file.id}/view`
        const d = new Date(file.createdTime)
        html += `<li>
                  <a href="/preview/${file.id}" target="preview" onclick="updateId('${file.id}', '${file.name}')">${file.name}</a>
                  <span class="time">${dateFormatter.format(d)}</span>
                 </li>`
    }
    html += '</ul>'
    res.send(html)
}

async function process(id, res) {
    // const media = `${driveBase}/${file.id}?alt=media`
    try {
        const metadata = await drive.files.get({fileId: id })
	// console.log(metadata)
	const type = metadata.data.mimeType
	const ext = metadata.data.name.split('.').slice(-1)
        const file = await drive.files.get({
            fileId: id,
            alt: 'media',
        }, {
            responseType: 'arraybuffer'
        })
        // console.log(`Got ${id} from Drive`);
        // res.header
        const filePath = `/tmp/${id}.${ext}` // security issue in shared servers
        writeFileSync(filePath, Buffer.from(file.data))
        // console.log(`Wrote ${filePath}`)

	let content = ''
	if (type == 'application/pdf') {
            const opts = {type: 'text'}
	    await new Promise((resolve, reject) => {
		// console.log(`processing ${filePath}`)
		const processor = pdfe.default(filePath, opts, (e) => {
		    if (e) {
			console.error(e)
		    }
		})
	    
		processor.on('complete', (data) => {
		    // console.log(JSON.stringify(data))
		    // console.log(data.text_pages)
		    for (const page of data.text_pages) {
			content += page
		    }
		    // console.log(`Parsed ${filePath}`)
		    resolve()
		})
		processor.on('error', (err) => {
		    console.error(err)
		    reject()
		})
	    }).catch(e => {
		throw new Error(e)
	    })
	}
	else {
	    const worker = await createWorker(lang);
	    const { data: { text } } = await worker.recognize(filePath)
	    content = text
	    // console.log(`Parsed ${filePath}`)
	}
	// console.log(content)
	let total = 0
	const rows = []
        let prod, cost, disabled, date
        for (const row of content.replace(/[^a-zA-Z0-9,\.-åäöÅÄÖ]/, '').split('\n')) {
	    if (row.length < 3) {
		continue
	    }
            prod = cost = disabled = null
            let match = row.match(item_row_re)
            if (match) {
                prod = match[1].trim()
                cost = parseFloat(`${match[4]}${match[2]}.${match[3]}`)
		try {
                    if (prod.match(sum_row_re) ||
			prod.match(card_row_re) ||
			prod.match(vat_row_re)) {
			disabled = true
			console.log('disabled')
                    }
                // else if (prod.match(sum_row_re) || prod.match(vat_row_re)) {
                //     disabled = true
                // }
                    else {
			total += cost
                    }
		}
		catch (e) {
		    console.warn(`Failed to regex match '${prod}'`)
		}
                rows.push({prod, cost, disabled})
            }
            match = row.match(date_re)
            if (match) {
		// match[4] is a hint that this might not be a receipt date...
		if (!match[4] || !date) {
		    if (match[3].length < 4) {
			// 2 digit years to 4 digits
			match[3] = '20' + match[3]
		    }
                    date = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`
		}
            }
        }
        total = Math.round(total*100)/100
        parsedReceipts[id] = {date, rows, total}
        res.setHeader('content-type', type)
        // console.log(`Sending ${filePath}`)
        res.sendFile(filePath)
    }
    catch(e) {
        console.error(e);
        if (e.message == 'No refresh token is set.') {
            authorize(res) // possible infinite loop (?)
            unlinkSync(filePath)
            return false
        }
    }
}    

async function form(id, res) {
    if (!id) {
        res.send('<pre></pre>')
    }
    const filename = parsedReceipts[id]?.filename
    const date = parsedReceipts[id]?.date
    const total = parsedReceipts[id]?.total
    const rows = parsedReceipts[id]?.rows || []
    console.log(id, parsedReceipts[id])
    // console.log(rows)
    let html = `
<html>
 <title>Form</title>
 <link rel="preconnect" href="https://fonts.googleapis.com">
 <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
 <link href="https://fonts.googleapis.com/css2?family=Lato:wght@300;400;700&display=swap" rel="stylesheet">
 <style>
  html, body {
    background: transparent;
    font-family: 'Lato',sans-serif;
    margin: 0;
    padding: 0;
  }
/*  label[for="date"], input[type="date"] { */
  table {
   border-collapse: collapse;
   border-width: 0;
  }
  legend {
   background-color: #FFF;
   border-width: 0;
   position: sticky;
   top: 0;
  }
  tr, th, td {
   border-width: 0;
  }
  th {
   background-color: #FFF;
   position: sticky;
   text-align: left;
   top: 1.5em;
  }
  input[type="number"] {
   width: 11ex;
  }
 </style>
 <form method="post" action="/insert" onsubmit="send">
 <input name="id" type="hidden" value="${id}" />
 <input id="filename" name="filename" type="hidden" value="${filename}" />
 <table>
   <legend>
    <label for="date">Päivä:</label>
    <input name="date" id="date" type="date" value="${date}" />
    <label for="tag">Tunniste:</label>
    <input name="tag" id="tag" type="text" size="6" value="${prefix}" />
    <button id="addtag">Lisää</button>
    <button id="removetag">Poista</button>
   </legend>
   <tr>
    <th></th>
    <th>Tyyppi</th>
    <th>Tuotteet</th>
    <th>Hinta</th>
    <th>Alkup.</th>
    <th>Val.</th>
   </tr>
`
    const [typeRows, fields] = await db.execute(`SELECT * FROM ${dbConfig.typeTable}`);
    const types = {}
    let previousType
    for (const typeRow of typeRows) {
        types[typeRow.prod] = typeRow.type
    }
    // console.log(types)

    for (const row of rows) {
        row.prod = prefix + row.prod // insert default prefix to all items
        let tr = `
   <tr>
    <td><input type="checkbox" ${row.disabled ? '' : 'checked '}/></td>
    <td><select name="type[]"${row.disabled ? ' disabled' : ''}><optgroup label="Elintarvikkeet ja alkoholittomat juomat"><option value="01.1">Elintarvikkeet</option><option value="01.2">Alkoholittomat juomat</option></optgroup><optgroup label="Alkoholijuomat ja tupakka"><option value="02.1">Alkoholijuomat</option><option value="02.2">Tupakka</option></optgroup><optgroup label="Vaatetus ja jalkineet"><option value="03.1">Vaatetus</option><option value="03.2">Jalkineet</option></optgroup><optgroup label="Asuminen, vesi, s&auml;hk&ouml;, kaasu ja muut polttoaineet"><option value="04.1">Todelliset asumisvuokrat</option><option value="04.2">Laskennalliset asumisvuokrat</option><option value="04.3">Asuntojen huolto, korjaus ja turvallisuus</option><option value="04.4">Vesihuolto ja muut asumiseen liittyv&auml;t palvelut</option><option value="04.5">S&auml;hk&ouml;, kaasu ja muut polttoaineet</option><option value="04.6">Omistusasuminen</option></optgroup><optgroup label="Kalusteet, kotitalouskoneet ja tavanomainen kodinhoito"><option value="05.1">Huonekalut, kalusteet ja irtomatot</option><option value="05.2">Kodintekstiilit</option><option value="05.3">Kodinkoneet</option><option value="05.4">Lasitavarat, astiat ja taloustavarat</option><option value="05.5">Kodin ja puutarhan ty&ouml;kalut ja laitteet</option><option value="05.6">Kodinhoitotarvikkeet ja -palvelut</option></optgroup><optgroup label="Terveys"><option value="06.1">L&auml;&auml;kkeet ja terveystuotteet</option><option value="06.2">Avohoitopalvelut</option><option value="06.3">Sairaalapalvelut</option><option value="06.4">Muut terveyspalvelut</option></optgroup><optgroup label="Liikenne"><option value="07.1">Ajoneuvojen hankinta</option><option value="07.2">Yksityisajoneuvojen k&auml;ytt&ouml;</option><option value="07.3">Matkustajien kuljetuspalvelut</option><option value="07.4">Tavaroiden kuljetuspalvelut</option></optgroup><optgroup label="Informaatio ja viestint&auml;"><option value="08.1">Informaatio- ja viestint&auml;tekniset laitteet</option><option value="08.2">Ohjelmistot, pl. pelit</option><option value="08.3">Informaatio- ja viestint&auml;palvelut</option></optgroup><optgroup label="Kulttuuri ja vapaa-aika"><option value="09.1">Vapaa-aikaan liittyv&auml;t kestokulutustavarat</option><option value="09.2">Muut vapaa-ajan tuotteet</option><option value="09.3">Puutarhatarvikkeet ja lemmikkiel&auml;imet</option><option value="09.4">Vapaa-ajanpalvelut</option><option value="09.5">Kulttuuriesineet</option><option value="09.6">Kulttuuripalvelut</option><option value="09.7">Sanomalehdet, kirjat ja paperitavarat</option><option value="09.8">Valmismatkat</option></optgroup><optgroup label="Koulutus"><option value="10.1">Esiasteen ja alemman perusasteen koulutus</option><option value="10.2">Ylemm&auml;n perusasteen ja keskiasteen koulutus</option><option value="10.3">Keskiasteen j&auml;lkeinen koulutus, joka ei ole korkea-asteen koulutusta</option><option value="10.4">Korkea-asteen koulutus</option><option value="10.5">Tasoltaan m&auml;&auml;rittelem&auml;t&ouml;n koulutus</option></optgroup><optgroup label="Ravintola- ja majoituspalvelut"><option value="11.1">Ravitsemispalvelut</option><option value="11.2">Majoituspalvelut</option></optgroup><optgroup label="Vakuutus- ja rahoituspalvelut"><option value="12.1">Vakuutukset</option><option value="12.2">Rahoituspalvelut</option></optgroup><optgroup label="Henkil&ouml;kohtainen hygienia, sosiaaliturva ja muut tavarat ja palvelut"><option value="13.1">Henkil&ouml;kohtainen hygienia</option><option value="13.2">Henkil&ouml;kohtaiset tavarat</option><option value="13.3">Sosiaaliturva</option><option value="13.9">Muut palvelut</option></optgroup><optgroup label="Kulutusmenojen ulkopuoliset er&auml;t"><option value="99.1">Kulutusmenojen ulkopuoliset er&auml;t</option></optgroup></select></td>
    <td><input name="prod[]" size="35" value="${row.prod}" required ${row.disabled ? 'disabled ' : ''}/></td>
    <td><input name="cost[]" type="number" size="7" step="0.01" value="${row.cost}" required ${row.disabled ? 'disabled ' : ''}/></td>
    <td><input name="other[]" type="number" size="7" step="0.01" ${row.disabled ? 'disabled ' : ''}/></td>
    <td><input name="currency[]" type="text" maxlength="3" size="4" ${row.disabled ? 'disabled ' : ''}/></td>
   </tr>
`
        if (row.cost < 0) {
            tr = tr.replace(`<option value="${previousType}"`, `<option value="${previousType}" selected`)
        }
        else if (types[row.prod]) {
            tr = tr.replace(`<option value="${types[row.prod]}"`, `<option value="${types[row.prod]}" selected`)
            previousType = types[row.prod]
       }
        else {
            // console.log(`Unknown prod ${row.prod}`)
        }
        html += tr
    }
    html += `
  </table>
  <input id="total" type="number" value="${total}" step="0.01" readonly />
  <input type="submit" value="Tallenna" />
 </form>
 <script>
  async function send(e) {
    // e.preventDefault()
    // console.log(this.elements.length)
    // const rows
    
  }
  const cbs = document.querySelectorAll('input[type="checkbox"]')
  for (const cb of cbs) {
    cb.onchange = function() {
      const inputs = this.closest('tr').querySelectorAll('select, input:not([type="checkbox"]')
      for (const elem of inputs) {
        if (elem.name == 'cost[]') {
          const value = parseFloat(elem.value)
          let totalValue = parseFloat(this.form['total'].value.replace(',', '.'))
          totalValue += this.checked ? value : (0 - value)
          this.form['total'].value = Math.round(totalValue*100)/100
        }
        elem.disabled = !this.checked
      }
    }
  }
  const cis = document.querySelectorAll('input[name="cost[]"]')
  for (const ci of cis) {
    ci.onchange = function() {
      const diff = parseFloat(this.value) - parseFloat(this.defaultValue)
      let totalValue = parseFloat(this.form['total'].value) + diff
      this.form['total'].value = Math.round(totalValue*100)/100
      this.setAttribute('value', this.value)
    }
  }
  const tb = document.querySelector('#addtag')
  if (tb) {
    tb.onclick = (e) => {
      e.preventDefault()
      const tag = document.querySelector('#tag').value
      const descs = document.querySelectorAll('input[name="prod[]"]')
      for (const df of descs) {
        if (df.value.indexOf(tag) < 0 && df.closest('tr').querySelector('input[type="checkbox"]').checked) {
          df.value = tag + ' ' + df.value
        }
      }
    }
  }
  const rb = document.querySelector('#removetag')
  if (rb) {
    rb.onclick = (e) => {
      e.preventDefault()
      const tag = document.querySelector('#tag').value
      const descs = document.querySelectorAll('input[name="prod[]"]')
      for (const df of descs) {
        if (df.value.indexOf(tag) >= 0 && df.closest('tr').querySelector('input[type="checkbox"]').checked) {
          df.value = df.value.replace(tag, '').trim()
        }
      }
    }
  }
 </script>
</html>`
    res.send(html)
}

async function insert(req, res) {
    const id = req.body.id
    const date = req.body.date
    const filename = req.body.filename
    if (!date || !date.match(/^[\d-]+$/)) {
        const referer = req.header('Referer')
        const html = `
<h1>Kuitin päivä puuttuu</h1>
<a href="${referer}" onclick="history.back(); return false;">Takaisin</a>
`
        res.send(html)
        return false
    }
    const results = []
    const b = req.body
    for (let i=0; i< b.prod.length; i++) {
        if (b.cost[i] > 0) {
            const typeQuery = `REPLACE INTO ${dbConfig.typeTable} (prod, type) VALUES (?, ?)`
            const typeValues = [b.prod[i], b.type[i]]
            const typeResult = await db.execute(typeQuery, typeValues);
        }
        const insertQuery = `REPLACE INTO ${dbConfig.prodTable} (date, cost, prod, type, other, currency) VALUES (?, ?, ?, ?, ?, ?)`
        const values = [
            date,
            b.cost[i],
            b.prod[i],
            b.type[i],
            b.other[i] || null,
            b.currency[i] || null
        ]        
        const prodResult = await db.execute(insertQuery, values);
        results.push(prodResult)
    }
    let newName = filename
    if (dumbNames.includes(newName)) {
	newName = `${date}-${newName}`
    }
    const response = await drive.files.update({
        fileId: id,
        // addParents: folderPost,
        // removeParents: folderPre,
        // fields: 'id, parents'
	resource: {name: handledPrefix + newName},
        fields: 'id, name'
    })
    console.log(`Renamed ${filename} to ${handledPrefix + newName}`)
    // console.log(response)

    const html = `
    <h1>Syötetty ${results.length} riviä</h1>
    <p>Siirretty kuitti ${id} arkistoon</p>
    <script>
      const list = window.parent.document.querySelector('#list')
      console.log(list.contentWindow.document.body.querySelector)
      const a = list.contentWindow.document.body.querySelector('a[href="/preview/${id}"]')
      // a.disabled = true
      // a.target = '_blank'
      // a.onclick = (e) => { return true }
      a.parentNode.style.backgroundColor = '#EEE'
    </script>
    `
    res.send(html)
}
