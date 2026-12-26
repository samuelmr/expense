import {createPool} from 'mysql2/promise'

export function createDb({host, user, password, database, typeTable, prodTable}) {
    const pool = createPool({host, user, password, database})

    return {
        // The category last used for each product, {prod: type}
        async getTypes() {
            const [rows] = await pool.execute(`SELECT * FROM ${typeTable}`)
            return Object.fromEntries(rows.map(row => [row.prod, row.type]))
        },
        async saveRows(date, rows) {
            for (const {prod, type, cost, other, currency} of rows) {
                if (cost > 0) {
                    await pool.execute(`REPLACE INTO ${typeTable} (prod, type) VALUES (?, ?)`, [prod, type])
                }
                await pool.execute(
                    `REPLACE INTO ${prodTable} (date, cost, prod, type, other, currency) VALUES (?, ?, ?, ?, ?, ?)`,
                    [date, cost, prod, type, other || null, currency || null])
            }
        }
    }
}
