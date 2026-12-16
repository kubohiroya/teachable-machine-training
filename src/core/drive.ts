// Google Drive destination: sign-in (Google Identity Services) and uploads with drive.file access.
// drive.file only sees files this page creates, so "same name = overwrite" works within those folders.
import { GDRIVE_CLIENT_ID } from '../config';
import { t } from '../i18n';
import { GDRIVE_SCOPE } from './constants';
import type { ModelFiles } from './modelFiles';
import type { GoogleTokenClient, GoogleTokenResponse } from './types';

interface AccessToken {
  access_token: string;
  exp: number;
}

interface PendingSignIn {
  resolve: (token: string) => void;
  reject: (error: Error) => void;
}

let token: AccessToken | null = null;
let client: GoogleTokenClient | null = null;
let pending: PendingSignIn | null = null;

export function gdriveSignedIn(): boolean {
  return !!(token && token.exp > Date.now());
}

/**
 * Must be called directly from a click handler (no await before it), or the browser blocks the popup.
 * Resolves with an access token. The first time, Google asks for consent; later it is silent.
 */
export function gdriveSignIn(): Promise<string> {
  if (token && token.exp > Date.now()) return Promise.resolve(token.access_token);
  if (GDRIVE_CLIENT_ID.startsWith('REPLACE_')) return Promise.reject(new Error(t('export.gdriveNotSet')));
  const gis = window.google;
  if (!gis) return Promise.reject(new Error(t('export.gdriveNoScript')));
  return new Promise<string>((resolve, reject) => {
    pending = { resolve, reject };
    if (!client) {
      client = gis.accounts.oauth2.initTokenClient({
        client_id: GDRIVE_CLIENT_ID,
        scope: GDRIVE_SCOPE,
        callback: (r: GoogleTokenResponse) => {
          const p = pending;
          pending = null;
          if (!p) return;
          if (r.error) {
            p.reject(new Error(t('export.gdriveAuthFailed', { error: r.error })));
          } else {
            token = { access_token: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 };
            p.resolve(token.access_token);
          }
        },
        error_callback: e => {
          const p = pending;
          pending = null;
          if (p) p.reject(new Error(t('export.gdriveAuthIncomplete', { type: e.type || 'error' })));
        }
      });
    }
    client.requestAccessToken({ prompt: '' });
  });
}

async function gApi<T>(url: string, opt: RequestInit, accessToken: string): Promise<T> {
  const r = await fetch(url, {
    ...opt,
    headers: { Authorization: 'Bearer ' + accessToken, ...((opt.headers as Record<string, string> | undefined) ?? {}) }
  });
  if (r.status === 401) token = null;
  if (!r.ok) throw new Error('Google Drive ' + r.status);
  return (await r.json()) as T;
}

/** Multipart upload: a JSON metadata part, then the file bytes. With an id, the existing file is overwritten. */
async function gdriveFile(name: string, mime: string, data: BlobPart, parent: string, accessToken: string, id: string | null): Promise<unknown> {
  const boundary = 'pose' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify(id ? { name } : { name, parents: [parent] });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`,
    data,
    `\r\n--${boundary}--`
  ]);
  const url = id
    ? `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=multipart&fields=id`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id';
  return gApi(url, {
    method: id ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body
  }, accessToken);
}

/** Id of the first non-trashed file matching a Drive query, or null. */
async function gdriveFind(q: string, accessToken: string): Promise<string | null> {
  const r = await gApi<{ files?: { id: string }[] }>(
    'https://www.googleapis.com/drive/v3/files?fields=files(id)&orderBy=createdTime%20desc&q=' + encodeURIComponent(q + ' and trashed=false'),
    {},
    accessToken
  );
  return r.files && r.files[0] ? r.files[0].id : null;
}

/** Writes the three model files into a folder named `name` and returns the folder id. Same name = overwrite. */
export async function gdriveUpload(name: string, art: ModelFiles, accessToken: string): Promise<string> {
  let folderId = await gdriveFind(`name='${name}' and mimeType='application/vnd.google-apps.folder'`, accessToken);
  if (!folderId) {
    const folder = await gApi<{ id: string }>('https://www.googleapis.com/drive/v3/files', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder' })
    }, accessToken);
    folderId = folder.id;
    // anyone with the link can read; files in the folder inherit this
    await gApi(`https://www.googleapis.com/drive/v3/files/${folderId}/permissions?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: 'reader', type: 'anyone' })
    }, accessToken);
  }
  const files: ReadonlyArray<readonly [string, string, BlobPart]> = [
    ['model.json', 'application/json', art.modelJson],
    ['weights.bin', 'application/octet-stream', art.weights],
    ['metadata.json', 'application/json', art.metadata]
  ];
  for (const [fname, mime, data] of files) {
    const existing = await gdriveFind(`'${folderId}' in parents and name='${fname}'`, accessToken);
    await gdriveFile(fname, mime, data, folderId, accessToken, existing);
  }
  return folderId;
}
