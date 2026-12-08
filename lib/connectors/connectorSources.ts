import type { ConnectionProvider, DocumentSourceProvider } from '@/types/database';
import { detectFileType, type SupportedFileType } from '@/lib/rag/extract';
import { DriveFileGoneError, downloadDriveFile, getDriveFile, planDriveFetch, MAX_DRIVE_FILE_BYTES } from '@/lib/connectors/googleDrive';

// Sources de documents externes (docs/roadmap.md item 80) : Google Drive,
// OneDrive, Dropbox, Notion. Pour chacune : parcourir, lire les
// métadonnées (pour la mise à jour quotidienne) et récupérer le contenu.
// Serveur uniquement.

export class SourceItemGoneError extends Error {}

const MAX_BYTES = MAX_DRIVE_FILE_BYTES;
const NOTION_VERSION = '2022-06-28';

export interface BrowserItem {
  id: string;
  name: string;
  kind: 'folder' | 'file' | 'page';
  modifiedTime: string | null;
  /** Format reconnu (fichier importable) ; null pour un dossier ou un format non pris en charge. */
  importable: boolean;
}

export interface SourceContent {
  filename: string;
  fileType: SupportedFileType;
  buffer: Buffer;
  modifiedTime: string;
}

/** Connexion nécessaire pour chaque source de document. */
export const SOURCE_CONNECTION: Record<Exclude<DocumentSourceProvider, 'generated' | 'mcp' | 'catalog'>, ConnectionProvider> = {
  google_drive: 'google',
  onedrive: 'microsoft',
  dropbox: 'dropbox',
  notion: 'notion',
};

/** Source de document correspondant à un fournisseur, pour les parcourables côté serveur. */
export const BROWSABLE_SOURCES: Partial<Record<ConnectionProvider, Exclude<DocumentSourceProvider, 'generated' | 'google_drive'>>> = {
  microsoft: 'onedrive',
  dropbox: 'dropbox',
  notion: 'notion',
};

function importableName(name: string): boolean {
  const type = detectFileType(name);
  return !!type && type !== 'audio';
}

async function api(url: string, token: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) },
    cache: 'no-store',
  });
  if (res.status === 404 || res.status === 409 || res.status === 410) throw new SourceItemGoneError(`${res.status}`);
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`${url.split('?')[0]} ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res;
}

async function readCapped(res: Response): Promise<Buffer> {
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_BYTES) throw new Error('too_large');
  return buffer;
}

// ---------------------------------------------------------------- OneDrive --

const GRAPH = 'https://graph.microsoft.com/v1.0';

interface GraphItem {
  id: string;
  name: string;
  folder?: unknown;
  file?: unknown;
  size?: number;
  lastModifiedDateTime?: string;
  deleted?: unknown;
}

function graphToItem(i: GraphItem): BrowserItem {
  return {
    id: i.id,
    name: i.name,
    kind: i.folder ? 'folder' : 'file',
    modifiedTime: i.lastModifiedDateTime ?? null,
    importable: !i.folder && importableName(i.name),
  };
}

async function listOneDrive(token: string, folderId: string | null, query: string | null): Promise<BrowserItem[]> {
  const select = '$select=id,name,folder,file,size,lastModifiedDateTime&$top=100';
  const url = query
    ? `${GRAPH}/me/drive/root/search(q='${encodeURIComponent(query.replace(/'/g, "''"))}')?${select}`
    : folderId
      ? `${GRAPH}/me/drive/items/${encodeURIComponent(folderId)}/children?${select}`
      : `${GRAPH}/me/drive/root/children?${select}`;
  const body = (await (await api(url, token)).json()) as { value?: GraphItem[] };
  return (body.value ?? []).map(graphToItem);
}

async function oneDriveMeta(token: string, id: string): Promise<GraphItem> {
  return (await (await api(`${GRAPH}/me/drive/items/${encodeURIComponent(id)}?$select=id,name,file,folder,size,lastModifiedDateTime,deleted`, token)).json()) as GraphItem;
}

// ----------------------------------------------------------------- Dropbox --

interface DropboxEntry {
  '.tag': 'file' | 'folder' | 'deleted';
  id?: string;
  name: string;
  server_modified?: string;
  size?: number;
}

function dropboxToItem(e: DropboxEntry): BrowserItem | null {
  if (e['.tag'] === 'deleted' || !e.id) return null;
  return {
    id: e.id,
    name: e.name,
    kind: e['.tag'] === 'folder' ? 'folder' : 'file',
    modifiedTime: e.server_modified ?? null,
    importable: e['.tag'] === 'file' && importableName(e.name),
  };
}

async function listDropbox(token: string, folderId: string | null, query: string | null): Promise<BrowserItem[]> {
  if (query) {
    const res = await api('https://api.dropboxapi.com/2/files/search_v2', token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, options: { max_results: 100 } }),
    });
    const body = (await res.json()) as { matches?: { metadata?: { metadata?: DropboxEntry } }[] };
    return (body.matches ?? [])
      .map((m) => (m.metadata?.metadata ? dropboxToItem(m.metadata.metadata) : null))
      .filter((i): i is BrowserItem => i !== null);
  }
  const res = await api('https://api.dropboxapi.com/2/files/list_folder', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderId ?? '', limit: 200 }),
  });
  const body = (await res.json()) as { entries?: DropboxEntry[] };
  return (body.entries ?? []).map(dropboxToItem).filter((i): i is BrowserItem => i !== null);
}

async function dropboxMeta(token: string, id: string): Promise<DropboxEntry> {
  const res = await api('https://api.dropboxapi.com/2/files/get_metadata', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: id }),
  });
  return (await res.json()) as DropboxEntry;
}

// ------------------------------------------------------------------ Notion --

interface NotionRichText {
  plain_text?: string;
}

interface NotionPage {
  id: string;
  object: string;
  archived?: boolean;
  in_trash?: boolean;
  last_edited_time?: string;
  properties?: Record<string, { type?: string; title?: NotionRichText[] }>;
}

function notionTitle(page: NotionPage): string {
  const titleProp = Object.values(page.properties ?? {}).find((p) => p.type === 'title');
  const title = (titleProp?.title ?? []).map((t) => t.plain_text ?? '').join('').trim();
  return title || 'Page sans titre';
}

function notionHeaders(): Record<string, string> {
  return { 'Notion-Version': NOTION_VERSION, 'Content-Type': 'application/json' };
}

async function listNotion(token: string, query: string | null): Promise<BrowserItem[]> {
  const res = await api('https://api.notion.com/v1/search', token, {
    method: 'POST',
    headers: notionHeaders(),
    body: JSON.stringify({
      ...(query ? { query } : {}),
      filter: { property: 'object', value: 'page' },
      sort: { direction: 'descending', timestamp: 'last_edited_time' },
      page_size: 50,
    }),
  });
  const body = (await res.json()) as { results?: NotionPage[] };
  return (body.results ?? [])
    .filter((p) => !p.archived && !p.in_trash)
    .map((p) => ({ id: p.id, name: notionTitle(p), kind: 'page', modifiedTime: p.last_edited_time ?? null, importable: true }));
}

async function notionPage(token: string, id: string): Promise<NotionPage> {
  return (await (await api(`https://api.notion.com/v1/pages/${encodeURIComponent(id)}`, token, { headers: notionHeaders() })).json()) as NotionPage;
}

interface NotionBlock {
  id: string;
  type: string;
  has_children?: boolean;
  [key: string]: unknown;
}

const MAX_NOTION_BLOCKS = 1500;

/** Texte d'une page Notion, en Markdown simple (titres, listes, paragraphes). */
export async function notionPageMarkdown(token: string, pageId: string): Promise<string> {
  const lines: string[] = [];
  let count = 0;

  async function walk(blockId: string, depth: number): Promise<void> {
    let cursor: string | undefined;
    do {
      const url = `https://api.notion.com/v1/blocks/${encodeURIComponent(blockId)}/children?page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`;
      const body = (await (await api(url, token, { headers: notionHeaders() })).json()) as {
        results?: NotionBlock[];
        has_more?: boolean;
        next_cursor?: string | null;
      };
      for (const block of body.results ?? []) {
        if (++count > MAX_NOTION_BLOCKS) return;
        const data = block[block.type] as { rich_text?: NotionRichText[]; title?: string } | undefined;
        const text = (data?.rich_text ?? []).map((t) => t.plain_text ?? '').join('');
        const indent = '  '.repeat(depth);
        switch (block.type) {
          case 'heading_1':
            lines.push(`# ${text}`);
            break;
          case 'heading_2':
            lines.push(`## ${text}`);
            break;
          case 'heading_3':
            lines.push(`### ${text}`);
            break;
          case 'bulleted_list_item':
          case 'to_do':
          case 'toggle':
            lines.push(`${indent}- ${text}`);
            break;
          case 'numbered_list_item':
            lines.push(`${indent}1. ${text}`);
            break;
          case 'child_page':
            lines.push(`## ${data?.title ?? ''}`);
            break;
          case 'divider':
            lines.push('---');
            break;
          default:
            if (text) lines.push(text);
        }
        if (block.type !== 'child_page') lines.push('');
        if (block.has_children && depth < 3 && block.type !== 'child_page') await walk(block.id, depth + 1);
      }
      cursor = body.has_more && body.next_cursor ? body.next_cursor : undefined;
    } while (cursor);
  }

  await walk(pageId, 0);
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// ----------------------------------------------------------- Interface commune --

export async function listItems(
  provider: ConnectionProvider,
  token: string,
  options: { folderId: string | null; query: string | null }
): Promise<BrowserItem[]> {
  if (provider === 'microsoft') return listOneDrive(token, options.folderId, options.query);
  if (provider === 'dropbox') return listDropbox(token, options.folderId, options.query);
  if (provider === 'notion') return listNotion(token, options.query);
  throw new Error(`listItems: ${provider} non parcourable côté serveur`);
}

/** Date de dernière modification, ou SourceItemGoneError si l'élément n'existe plus. */
export async function getModifiedTime(source: DocumentSourceProvider, token: string, id: string): Promise<string> {
  if (source === 'google_drive') {
    try {
      const file = await getDriveFile(token, id);
      if (file.trashed) throw new SourceItemGoneError('trashed');
      return file.modifiedTime;
    } catch (err) {
      if (err instanceof DriveFileGoneError) throw new SourceItemGoneError('drive');
      throw err;
    }
  }
  if (source === 'onedrive') {
    const meta = await oneDriveMeta(token, id);
    if (meta.deleted) throw new SourceItemGoneError('deleted');
    return meta.lastModifiedDateTime ?? new Date(0).toISOString();
  }
  if (source === 'dropbox') {
    const meta = await dropboxMeta(token, id);
    if (meta['.tag'] === 'deleted') throw new SourceItemGoneError('deleted');
    return meta.server_modified ?? new Date(0).toISOString();
  }
  if (source === 'notion') {
    const page = await notionPage(token, id);
    if (page.archived || page.in_trash) throw new SourceItemGoneError('archived');
    return page.last_edited_time ?? new Date(0).toISOString();
  }
  throw new Error(`getModifiedTime: source ${source} non prise en charge`);
}

export async function fetchContent(source: DocumentSourceProvider, token: string, id: string): Promise<SourceContent> {
  if (source === 'google_drive') {
    const file = await getDriveFile(token, id);
    const plan = planDriveFetch(file);
    if (plan.kind === 'unsupported') throw new Error(`unsupported: ${plan.reason}`);
    return {
      filename: plan.filename,
      fileType: plan.fileType,
      buffer: await downloadDriveFile(token, file, plan),
      modifiedTime: file.modifiedTime,
    };
  }
  if (source === 'onedrive') {
    const meta = await oneDriveMeta(token, id);
    const fileType = detectFileType(meta.name);
    if (!fileType || fileType === 'audio' || meta.folder) throw new Error('unsupported');
    if (meta.size && meta.size > MAX_BYTES) throw new Error('too_large');
    const res = await api(`${GRAPH}/me/drive/items/${encodeURIComponent(id)}/content`, token);
    return { filename: meta.name, fileType, buffer: await readCapped(res), modifiedTime: meta.lastModifiedDateTime ?? new Date().toISOString() };
  }
  if (source === 'dropbox') {
    const meta = await dropboxMeta(token, id);
    const fileType = detectFileType(meta.name);
    if (!fileType || fileType === 'audio' || meta['.tag'] !== 'file') throw new Error('unsupported');
    if (meta.size && meta.size > MAX_BYTES) throw new Error('too_large');
    const res = await api('https://content.dropboxapi.com/2/files/download', token, {
      method: 'POST',
      headers: { 'Dropbox-API-Arg': JSON.stringify({ path: id }) },
    });
    return { filename: meta.name, fileType, buffer: await readCapped(res), modifiedTime: meta.server_modified ?? new Date().toISOString() };
  }
  if (source === 'notion') {
    const page = await notionPage(token, id);
    const markdown = await notionPageMarkdown(token, id);
    if (!markdown) throw new Error('empty');
    const title = notionTitle(page);
    return {
      filename: `${title}.md`,
      fileType: 'md',
      buffer: Buffer.from(`# ${title}\n\n${markdown}`, 'utf8'),
      modifiedTime: page.last_edited_time ?? new Date().toISOString(),
    };
  }
  throw new Error(`fetchContent: source ${source} non prise en charge`);
}
