import { detectFileType, type SupportedFileType } from '@/lib/rag/extract';

// Lecture de fichiers Google Drive (docs/roadmap.md item 80) par l'API REST
// v3, avec un jeton d'accès fourni par l'appelant via getAccessToken (lib/connectors/connections.ts).

const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';

/** Au-delà, le fichier est refusé : même ordre de grandeur que l'upload direct. */
export const MAX_DRIVE_FILE_BYTES = 25 * 1024 * 1024;

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime: string;
  size?: string;
  trashed?: boolean;
}

export type DriveFetchPlan =
  | { kind: 'export'; exportMimeType: string; filename: string; fileType: SupportedFileType }
  | { kind: 'download'; filename: string; fileType: SupportedFileType }
  | { kind: 'unsupported'; reason: string };

// Les documents Google natifs n'ont pas de fichier téléchargeable : ils sont
// exportés dans un format que lib/rag/extract.ts sait lire.
const GOOGLE_EXPORTS: Record<string, { mimeType: string; extension: string }> = {
  'application/vnd.google-apps.document': {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extension: 'docx',
  },
  'application/vnd.google-apps.spreadsheet': {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
  },
  'application/vnd.google-apps.presentation': { mimeType: 'application/pdf', extension: 'pdf' },
};

/** Comment récupérer un fichier Drive, ou pourquoi il ne peut pas l'être. */
export function planDriveFetch(file: Pick<DriveFile, 'name' | 'mimeType'>): DriveFetchPlan {
  const exported = GOOGLE_EXPORTS[file.mimeType];
  if (exported) {
    const base = file.name.replace(/\.(docx|xlsx|pdf)$/i, '');
    const filename = `${base}.${exported.extension}`;
    const fileType = detectFileType(filename);
    if (!fileType) return { kind: 'unsupported', reason: 'Format non pris en charge.' };
    return { kind: 'export', exportMimeType: exported.mimeType, filename, fileType };
  }
  if (file.mimeType === 'application/vnd.google-apps.folder') {
    return { kind: 'unsupported', reason: 'Les dossiers ne peuvent pas être importés : sélectionnez les fichiers.' };
  }
  if (file.mimeType.startsWith('application/vnd.google-apps.')) {
    return { kind: 'unsupported', reason: 'Ce type de fichier Google ne peut pas être importé.' };
  }
  const fileType = detectFileType(file.name);
  if (!fileType) return { kind: 'unsupported', reason: 'Format non pris en charge.' };
  // Les enregistrements audio relèvent de la transcription de réunions,
  // soumise à son propre palier : ajout direct depuis le corpus uniquement.
  if (fileType === 'audio') {
    return { kind: 'unsupported', reason: "Les fichiers audio s'ajoutent depuis l'onglet Connaissances." };
  }
  return { kind: 'download', filename: file.name, fileType };
}

export class DriveFileGoneError extends Error {}

async function driveFetch(accessToken: string, url: string): Promise<Response> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' });
  if (res.status === 404 || res.status === 403) {
    throw new DriveFileGoneError(`Drive ${res.status}`);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Drive API ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res;
}

export async function getDriveFile(accessToken: string, fileId: string): Promise<DriveFile> {
  const fields = 'id,name,mimeType,modifiedTime,size,trashed';
  const res = await driveFetch(
    accessToken,
    `${DRIVE_API}/${encodeURIComponent(fileId)}?fields=${fields}&supportsAllDrives=true`
  );
  return (await res.json()) as DriveFile;
}

/** Contenu du fichier, exporté si c'est un document Google natif. */
export async function downloadDriveFile(
  accessToken: string,
  file: DriveFile,
  plan: Exclude<DriveFetchPlan, { kind: 'unsupported' }>
): Promise<Buffer> {
  if (plan.kind === 'download' && file.size && Number(file.size) > MAX_DRIVE_FILE_BYTES) {
    throw new Error('too_large');
  }
  const url =
    plan.kind === 'export'
      ? `${DRIVE_API}/${encodeURIComponent(file.id)}/export?mimeType=${encodeURIComponent(plan.exportMimeType)}`
      : `${DRIVE_API}/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  const res = await driveFetch(accessToken, url);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length > MAX_DRIVE_FILE_BYTES) throw new Error('too_large');
  return buffer;
}
