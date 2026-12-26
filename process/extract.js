// Extracts text from a receipt file.

import * as pdfe from 'pdf-extract'
import {createWorker} from 'tesseract.js'
import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {dirname, join} from 'node:path'

const OCR_LANGUAGES = ['fin', 'eng']

export async function extractText(buffer, mimeType) {
    return mimeType == 'application/pdf' ? extractPdf(buffer) : extractImage(buffer)
}

async function extractPdf(buffer) {
    // pdf-extract only reads from disk
    const dir = await mkdtemp(join(tmpdir(), 'receipt-'))
    try {
        const path = join(dir, 'receipt.pdf')
        await writeFile(path, buffer)
        const data = await new Promise((resolve, reject) => {
            const processor = pdfe.default(path, {type: 'text'}, e => e && reject(toError(e)))
            processor.on('complete', resolve)
            processor.on('error', e => reject(toError(e)))
        })
        // it also leaves its single-page copies behind
        const [page] = data.single_page_pdf_file_paths
        if (page) {
            await rm(dirname(page), {recursive: true, force: true})
        }
        return data.text_pages.join('')
    }
    finally {
        await rm(dir, {recursive: true, force: true})
    }
}

async function extractImage(buffer) {
    const worker = await createWorker(OCR_LANGUAGES)
    try {
        const {data: {text}} = await worker.recognize(buffer)
        return text
    }
    finally {
        await worker.terminate()
    }
}

function toError(e) {
    return e instanceof Error ? e : new Error(typeof e?.error == 'string' ? e.error : JSON.stringify(e))
}
