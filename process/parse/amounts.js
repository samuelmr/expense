// "1 234,56", "1.234,56" and "5,00-"
export const AMOUNT = String.raw`(-?[\d .]*\d[\.,]\d{2}-?)`

export function parseAmount(text) {
    const cents = parseInt(text.replace(/\D/g, ''), 10)
    return (text.includes('-') ? -cents : cents) / 100
}

/**
 * Finds the lines that match lineRe, where the first group is an AMOUNT.
 * Lines are matched without extra spaces.
 */
export function findAmounts(lines, lineRe) {
    return lines.flatMap((line, index) => {
        const match = line.trim().replace(/\s+/g, ' ').match(lineRe)
        return match ? [{index, amount: parseAmount(match[1])}] : []
    })
}
