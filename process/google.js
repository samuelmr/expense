// Google sign-in and the receipt files in Drive.

import {google} from 'googleapis'

const SCOPES = ['https://www.googleapis.com/auth/drive']
const RECEIPT_TYPES = ['application/pdf', 'image/png', 'image/jpeg']

export function createGoogle({web}, {folder, handledPrefix}) {
    const client = new google.auth.OAuth2(web.client_id, web.client_secret, web.redirect_uris[0])
    const drive = google.drive({version: 'v3', auth: client})

    return {
        authUrl: () => client.generateAuthUrl({
            access_type: 'offline',
            // without this Google gives a refresh token only on the very first
            // sign-in, and later sessions stop working after an hour
            prompt: 'consent',
            scope: SCOPES.join(' ')
        }),
        async signIn(code) {
            const {tokens} = await client.getToken(code)
            client.setCredentials(tokens)
        },
        // Refreshes the access token when needed
        async isSignedIn() {
            try {
                return Boolean((await client.getAccessToken()).token)
            }
            catch (e) {
                if (client.credentials.access_token) {
                    console.warn(`Google session is no longer valid: ${e.message}`)
                }
                return false
            }
        },
        async listReceipts() {
            const types = RECEIPT_TYPES.map(type => `mimeType='${type}'`).join(' or ')
            const response = await drive.files.list({
                spaces: 'drive',
                q: `trashed != true and '${folder}' in parents and (${types}) and not name contains '${handledPrefix}'`,
                fields: 'files(id, name, mimeType, createdTime)',
                orderBy: 'createdTime'
            })
            return response.data.files
        },
        async getReceipt(fileId) {
            const [metadata, file] = await Promise.all([
                drive.files.get({fileId}),
                drive.files.get({fileId, alt: 'media'}, {responseType: 'arraybuffer'})
            ])
            return {
                name: metadata.data.name,
                mimeType: metadata.data.mimeType,
                content: Buffer.from(file.data)
            }
        },
        async markHandled(fileId, name) {
            await drive.files.update({
                fileId,
                resource: {name: handledPrefix + name},
                fields: 'id, name'
            })
        }
    }
}
