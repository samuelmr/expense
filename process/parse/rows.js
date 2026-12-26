// Generic rules for rows that have an amount but are not products. Used when
// there is no vendor module for the receipt.

const SUM_ROW_RE = /(summa)|(yhteens)|(yht\.)|(totalt)|(plussaa kerrytt)|(som ger plussa)|(bonusta kerrytt)|(s-etualennukset)|(bonusostoihin)|(ruokaostokset)|(käyttötavaraostokset)|(korttimaksu)|(verkkomaksu)|(hinta eur\/l)|(k.teinen)|(tavarat)|(Given discount)|(maksun tiedot:)|(kampanja)|(norm\.)|(rivialennus)|(s-etu alennus)|(kokonaishinta oli)|(tit Plussa-kortilla)/i
const CARD_ROW_RE = /(visa)|(electron)|(debit)|(credit)|(\*\*\*\*)/i
// FIXME: the nested quantifier makes this exponentially slow on long runs of
// digits or dashes followed by something else
const VAT_ROW_RE = /(alv )|(alv-m..r.)|(vero)|(veroton)|^([A-Z]\s)?([\d\.\,\s\%x-]+)*$/i

export function isNonProductRow(prod) {
    return SUM_ROW_RE.test(prod) || CARD_ROW_RE.test(prod) || VAT_ROW_RE.test(prod)
}
