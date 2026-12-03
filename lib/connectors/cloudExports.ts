import type { SupabaseClient } from '@supabase/supabase-js';
import type { ConnectionProvider, Database } from '@/types/database';
import { getAccessToken } from '@/lib/connectors/connections';
import { markdownToNotionBlocks } from '@/lib/connectors/notionBlocks';
import { UserFacingError } from '@/lib/userErrors';

// Enregistrement des documents générés chez un fournisseur connecté
// (docs/roadmap.md item 83) : fichier PDF ou Word dans un dossier
// « Corpus.ai » (Drive, OneDrive, Dropbox), ou page Notion. Exige le droit
// « Enregistrer » du compte. Serveur uniquement.

type Client = SupabaseClient<Database>;

export const EXPORT_FOLDER = 'Corpus.ai';
// Version de l'API Notion qui connaît les sources de données (bases).
const NOTION_WRITE_VERSION = '2025-09-03';
const NOTION_BLOCKS_PER_REQUEST = 100;

export type FileExportProvider = Extract<ConnectionProvider, 'google' | 'microsoft' | 'dropbox'>;

export interface ExportFile {
  buffer: Buffer;
  filename: string;
  contentType: string;
}

async function check(res: Response, what: string): Promise<Response> {
  if (res.status === 401 || res.status === 403) {
    throw new UserFacingError(`Accès refusé par ${what}. Vérifiez les droits du compte depuis la page Connecteurs.`);
  }
  if (!res.ok) throw new Error(`${what} ${res.status}: ${(await res.text().catch(() => '')).slice(0, 300)}`);
  return res;
}

async function googleFolderId(token: string): Promise<string> {
  const q = `name='${EXPORT_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const found = await check(
    await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id)&pageSize=1`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    }),
    'Google Drive'
  );
  const existing = ((await found.json()) as { files?: { id: string }[] }).files?.[0]?.id;
  if (existing) return existing;
  const created = await check(
    await fetch('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: EXPORT_FOLDER, mimeType: 'application/vnd.google-apps.folder' }),
      cache: 'no-store',
    }),
    'Google Drive'
  );
  return ((await created.json()) as { id: string }).id;
}

/** Dropbox n'accepte que de l'ASCII dans l'en-tête Dropbox-API-Arg. */
function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

export async function saveFileToCloud(
  admin: Client,
  organizationId: string,
  provider: FileExportProvider,
  file: ExportFile
): Promise<{ url: string | null; label: string }> {
  const token = await getAccessToken(admin, organizationId, provider, 'files_write');

  if (provider === 'google') {
    const folderId = await googleFolderId(token);
    const boundary = `corpus${Date.now().toString(36)}`;
    const metadata = JSON.stringify({ name: file.filename, parents: [folderId] });
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Type: ${file.contentType}\r\n\r\n`),
      file.buffer,
      Buffer.from(`\r\n--${boundary}--`),
    ]);
    const res = await check(
      await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: new Uint8Array(body),
        cache: 'no-store',
      }),
      'Google Drive'
    );
    const json = (await res.json()) as { webViewLink?: string };
    return { url: json.webViewLink ?? null, label: `Google Drive, dossier ${EXPORT_FOLDER}` };
  }

  if (provider === 'microsoft') {
    const path = `${EXPORT_FOLDER}/${file.filename}`.split('/').map(encodeURIComponent).join('/');
    const res = await check(
      await fetch(`https://graph.microsoft.com/v1.0/me/drive/root:/${path}:/content?@microsoft.graph.conflictBehavior=rename`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': file.contentType },
        body: new Uint8Array(file.buffer),
        cache: 'no-store',
      }),
      'OneDrive'
    );
    const json = (await res.json()) as { webUrl?: string };
    return { url: json.webUrl ?? null, label: `OneDrive, dossier ${EXPORT_FOLDER}` };
  }

  await check(
    await fetch('https://content.dropboxapi.com/2/files/upload', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
        'Dropbox-API-Arg': asciiJson({ path: `/${EXPORT_FOLDER}/${file.filename}`, mode: 'add', autorename: true }),
      },
      body: new Uint8Array(file.buffer),
      cache: 'no-store',
    }),
    'Dropbox'
  );
  return { url: `https://www.dropbox.com/home/${encodeURIComponent(EXPORT_FOLDER)}`, label: `Dropbox, dossier ${EXPORT_FOLDER}` };
}

function notionHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'Notion-Version': NOTION_WRITE_VERSION, 'Content-Type': 'application/json' };
}

function plainTitle(rich: unknown): string {
  return Array.isArray(rich) ? rich.map((r) => (r as { plain_text?: string }).plain_text ?? '').join('').trim() : '';
}

export interface NotionDestination {
  id: string;
  kind: 'page' | 'data_source';
  name: string;
}

/** Pages et bases partagées avec Corpus.ai, où créer une page. */
export async function listNotionDestinations(admin: Client, organizationId: string, query: string | null): Promise<NotionDestination[]> {
  const token = await getAccessToken(admin, organizationId, 'notion', 'files_write');
  const res = await check(
    await fetch('https://api.notion.com/v1/search', {
      method: 'POST',
      headers: notionHeaders(token),
      body: JSON.stringify({ ...(query ? { query } : {}), page_size: 50, sort: { direction: 'descending', timestamp: 'last_edited_time' } }),
      cache: 'no-store',
    }),
    'Notion'
  );
  const results = ((await res.json()) as { results?: Record<string, unknown>[] }).results ?? [];
  return results
    .filter((r) => r.object === 'page' || r.object === 'data_source')
    .map((r) => {
      if (r.object === 'data_source') {
        return { id: String(r.id), kind: 'data_source' as const, name: plainTitle(r.title) || 'Base sans titre' };
      }
      const props = (r.properties ?? {}) as Record<string, { type?: string; title?: unknown }>;
      const titleProp = Object.values(props).find((p) => p.type === 'title');
      return { id: String(r.id), kind: 'page' as const, name: plainTitle(titleProp?.title) || 'Page sans titre' };
    });
}

/** Crée une page Notion (sous une page, ou comme entrée d'une base) avec le contenu du document. */
export async function createNotionPage(
  admin: Client,
  organizationId: string,
  destination: { id: string; kind: 'page' | 'data_source' },
  title: string,
  markdown: string
): Promise<{ url: string | null; label: string }> {
  const token = await getAccessToken(admin, organizationId, 'notion', 'files_write');
  const titleValue = { title: [{ type: 'text', text: { content: title.slice(0, 2000) } }] };

  let parent: Record<string, string>;
  let properties: Record<string, unknown>;
  if (destination.kind === 'data_source') {
    const ds = await check(
      await fetch(`https://api.notion.com/v1/data_sources/${encodeURIComponent(destination.id)}`, {
        headers: notionHeaders(token),
        cache: 'no-store',
      }),
      'Notion'
    );
    const props = ((await ds.json()) as { properties?: Record<string, { type?: string }> }).properties ?? {};
    const titleName = Object.entries(props).find(([, p]) => p.type === 'title')?.[0] ?? 'Name';
    parent = { type: 'data_source_id', data_source_id: destination.id };
    properties = { [titleName]: titleValue };
  } else {
    parent = { type: 'page_id', page_id: destination.id };
    properties = { title: titleValue };
  }

  const blocks = markdownToNotionBlocks(markdown);
  const created = await check(
    await fetch('https://api.notion.com/v1/pages', {
      method: 'POST',
      headers: notionHeaders(token),
      body: JSON.stringify({ parent, properties, children: blocks.slice(0, NOTION_BLOCKS_PER_REQUEST) }),
      cache: 'no-store',
    }),
    'Notion'
  );
  const page = (await created.json()) as { id: string; url?: string };

  for (let i = NOTION_BLOCKS_PER_REQUEST; i < blocks.length; i += NOTION_BLOCKS_PER_REQUEST) {
    await check(
      await fetch(`https://api.notion.com/v1/blocks/${encodeURIComponent(page.id)}/children`, {
        method: 'PATCH',
        headers: notionHeaders(token),
        body: JSON.stringify({ children: blocks.slice(i, i + NOTION_BLOCKS_PER_REQUEST) }),
        cache: 'no-store',
      }),
      'Notion'
    );
  }
  return { url: page.url ?? null, label: 'Notion' };
}
