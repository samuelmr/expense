import {categories} from './categories.js'

const dateFormatter = new Intl.DateTimeFormat('fi-FI', {dateStyle: 'short', timeStyle: 'short'})

const ENTITIES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}
export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ENTITIES[c])
}

function page(body, head = '') {
    return `<!DOCTYPE html>
<html lang="fi">
<head>
 <meta charset="utf-8">
 <meta name="viewport" content="width=device-width, initial-scale=1">
 <title>Kuitit</title>
 <link rel="icon" href="favicon.ico">
 <link rel="stylesheet" href="style.css">
 ${head}
</head>
${body}
</html>`
}

export function signInPage(error) {
    return page(`<body class="sign-in">
 <main>
  <h1>Kuitit</h1>
  ${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
  <p>Kuitit luetaan Google Drivesta. Kirjaudu sisään nähdäksesi ne.</p>
  <a class="button primary" href="login">Kirjaudu Googlella</a>
 </main>
</body>`)
}

export function mainPage() {
    return page(`<body class="app">
 <nav id="list" aria-label="Kuitit"><p class="hint">Haetaan kuitteja…</p></nav>
 <section id="preview" aria-label="Esikatselu"><p class="hint">Valitse kuitti listasta.</p></section>
 <main id="form"></main>
 <div id="status" role="status" hidden></div>
</body>`, '<script type="module" src="app.js"></script>')
}

export function listView(files) {
    const items = files.map(({id, name, mimeType, createdTime}) => `
  <li><button type="button" data-id="${escapeHtml(id)}" data-type="${escapeHtml(mimeType)}">
   <span class="name">${escapeHtml(name)}</span>
   <time>${dateFormatter.format(new Date(createdTime))}</time>
  </button></li>`)
    return `<h1>Kuitit <span id="count">${files.length}</span></h1>
 ${files.length ? `<ul>${items.join('')}</ul>` : '<p class="hint">Ei käsiteltäviä kuitteja.</p>'}`
}

/**
 * @param {object} receipt
 * @param {object} settings  see settings-sample.json
 */
export function formView({id, filename, date, rows, total, printedTotal, types}, {tag = '', fuelDescriptions = {}} = {}) {
    let previousType
    const body = rows.map(row => {
        const prod = `${tag} ${fuelDescriptions[row.fuel] || row.prod}`.trim()
        let type = types[prod] ?? row.type
        if (row.cost < 0) {
            type = previousType // a discount or a refund belongs to the product above it
        }
        else if (type) {
            previousType = type
        }
        return rowView({...row, prod, type})
    })
    return `<form method="post" action="insert">
 <input name="id" type="hidden" value="${escapeHtml(id)}">
 <input name="filename" type="hidden" value="${escapeHtml(filename)}">
 <header>
  <label>Päivä <input name="date" type="date" value="${escapeHtml(date)}" required></label>
  <label>Tunniste <input id="tag" type="text" size="8" value="${escapeHtml(tag)}"></label>
  <button type="button" id="addtag">Lisää</button>
  <button type="button" id="removetag">Poista</button>
 </header>
 <div class="rows">
  ${rows.length ? '' : '<p class="hint">Kuitilta ei löytynyt rivejä.</p>'}
  <table${rows.length ? '' : ' hidden'}>
   <thead><tr>
    <th><span class="visually-hidden">Mukana</span></th>
    <th>Tuote</th><th>Tyyppi</th><th>Hinta</th>
    <th title="Alkuperäinen hinta">Alkup.</th><th title="Valuutta">Val.</th>
   </tr></thead>
   <tbody>${body.join('')}</tbody>
  </table>
 </div>
 <footer>
  <span>Yhteensä <output id="total">${escapeHtml(total)}</output></span>
  <p id="total-check" role="status" data-printed="${escapeHtml(printedTotal)}"></p>
  <button class="primary">Tallenna</button>
 </footer>
</form>`
}

function rowView({prod, cost, disabled, type}) {
    const off = disabled ? ' disabled' : ''
    return `
   <tr>
    <td><input type="checkbox" aria-label="Mukana"${disabled ? '' : ' checked'}></td>
    <td><input name="prod[]" aria-label="Tuote" value="${escapeHtml(prod)}" required${off}></td>
    <td><select name="type[]" aria-label="Tyyppi"${off}>${categoryOptions(type)}</select></td>
    <td><input name="cost[]" aria-label="Hinta" type="number" step="0.01" value="${escapeHtml(cost)}" required${off}></td>
    <td><input name="other[]" aria-label="Alkuperäinen hinta" type="number" step="0.01"${off}></td>
    <td><input name="currency[]" aria-label="Valuutta" maxlength="3"${off}></td>
   </tr>`
}

function categoryOptions(selected) {
    return categories.map(({label, options}) => `<optgroup label="${escapeHtml(label)}">${
        options.map(([id, name]) =>
            `<option value="${id}"${id == selected ? ' selected' : ''}>${escapeHtml(name)}</option>`).join('')
    }</optgroup>`).join('')
}
