const list = document.querySelector('#list')
const preview = document.querySelector('#preview')
const form = document.querySelector('#form')
const status = document.querySelector('#status')
let selectedId = null

async function request(url, options) {
    const response = await fetch(url, options)
    if (response.status == 401) {
        location.assign('main') // shows the sign-in page
        return new Promise(() => {}) // leaving the page
    }
    if (!response.ok) {
        throw new Error(await response.text())
    }
    return response
}

function showStatus(message, kind = 'ok') {
    status.textContent = message
    status.className = kind
    status.hidden = false
    clearTimeout(showStatus.timer)
    if (kind == 'ok') {
        showStatus.timer = setTimeout(() => { status.hidden = true }, 5000)
    }
}

function hint(text, className = 'hint') {
    const p = document.createElement('p')
    p.className = className
    p.textContent = text
    return p
}

const errorText = e => e instanceof TypeError ? 'Palvelimeen ei saada yhteyttä.' : e.message

async function loadList() {
    try {
        list.innerHTML = await (await request('list')).text()
    }
    catch (e) {
        list.replaceChildren(hint(errorText(e), 'error'))
    }
}

async function openReceipt(button) {
    const {id, type} = button.dataset
    selectedId = id
    status.hidden = true
    list.querySelector('[aria-current]')?.removeAttribute('aria-current')
    button.setAttribute('aria-current', 'true')

    const isImage = type.startsWith('image/')
    const viewer = document.createElement(isImage ? 'img' : 'iframe')
    viewer[isImage ? 'alt' : 'title'] = 'Kuitti'
    viewer.src = `preview/${encodeURIComponent(id)}`
    preview.replaceChildren(viewer)

    form.replaceChildren(hint('Luetaan kuittia…'))
    let content
    try {
        content = await (await request(`form/${encodeURIComponent(id)}`)).text()
    }
    catch (e) {
        if (selectedId == id) {
            form.replaceChildren(hint(errorText(e), 'error'))
        }
        return
    }
    if (selectedId == id) { // another receipt may have been opened meanwhile
        form.innerHTML = content
        updateTotal()
    }
}

function euros(amount, signDisplay = 'auto') {
    return Number(amount).toLocaleString('fi-FI', {style: 'currency', currency: 'EUR', signDisplay})
}

function updateTotal() {
    let total = 0
    for (const input of form.querySelectorAll('input[name="cost[]"]:enabled')) {
        total += parseFloat(input.value) || 0
    }
    form.querySelector('#total').textContent = euros(total)
    checkTotal(total)
}

// Warns when the selected rows do not add up to the total printed on the receipt
function checkTotal(total) {
    const check = form.querySelector('#total-check')
    const {printed} = check.dataset
    const difference = Math.round((total - parseFloat(printed)) * 100) / 100
    let message = ''
    if (printed == '') {
        message = 'Kuitin loppusummaa ei löytynyt, tarkista summa.'
    }
    else if (difference) {
        message = `Ei täsmää: kuitissa ${euros(printed)}, ero ${euros(difference, 'always')}.`
    }
    check.classList.toggle('mismatch', printed != '' && difference != 0)
    if (check.textContent != message) { // avoid announcing the same text again
        check.textContent = message
    }
}

function changeTag(change) {
    const tag = form.querySelector('#tag').value.trim()
    if (tag) {
        for (const input of form.querySelectorAll('input[name="prod[]"]:enabled')) {
            input.value = change(input.value, tag)
        }
    }
}

async function save(formElement) {
    const id = selectedId
    const body = new URLSearchParams(new FormData(formElement))
    const button = formElement.querySelector('footer button')
    button.disabled = true
    button.textContent = 'Tallennetaan…'
    try {
        const {message, warning} = await (await request('insert', {method: 'POST', body})).json()
        list.querySelector(`button[data-id="${CSS.escape(id)}"]`)?.closest('li').remove()
        list.querySelector('#count').textContent = list.querySelectorAll('li').length
        if (selectedId == id) {
            selectedId = null
            preview.replaceChildren(hint(list.querySelector('li') ? 'Valitse seuraava kuitti listasta.' : 'Kaikki kuitit on käsitelty.'))
            form.replaceChildren()
        }
        showStatus(message, warning ? 'warning' : 'ok')
    }
    catch (e) {
        showStatus(`Tallennus ei onnistunut: ${errorText(e)}`, 'error')
        button.disabled = false
        button.textContent = 'Tallenna'
    }
}

list.addEventListener('click', e => {
    const button = e.target.closest('button[data-id]')
    if (button) {
        openReceipt(button)
    }
})
form.addEventListener('click', e => {
    if (e.target.id == 'addtag') {
        changeTag((value, tag) => value.includes(tag) ? value : `${tag} ${value}`)
    }
    else if (e.target.id == 'removetag') {
        changeTag((value, tag) => value.replace(tag, '').trim())
    }
})
form.addEventListener('input', e => {
    if (e.target.type == 'checkbox') {
        for (const field of e.target.closest('tr').querySelectorAll('select, input:not([type="checkbox"])')) {
            field.disabled = !e.target.checked
        }
    }
    updateTotal()
})
form.addEventListener('submit', e => {
    e.preventDefault()
    save(e.target)
})

loadList()
