'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { describeFailedResponse } from '@/lib/userErrors';

// Sélecteur de fichiers Google Drive (Google Picker) : l'utilisateur choisit
// ses fichiers dans l'interface de Google, ce qui accorde à l'application
// l'accès à ces fichiers seulement (droit `drive.file`).

interface PickerDoc {
  id: string;
}
interface PickerResponse {
  action: string;
  docs?: PickerDoc[];
}
interface PickerApi {
  Action: { PICKED: string; CANCEL: string };
  Feature: { MULTISELECT_ENABLED: string };
  ViewId: { DOCS: string };
  DocsView: new (viewId: string) => { setIncludeFolders(v: boolean): unknown; setSelectFolderEnabled(v: boolean): unknown };
  PickerBuilder: new () => PickerBuilder;
}
interface PickerBuilder {
  setAppId(id: string): PickerBuilder;
  setOAuthToken(token: string): PickerBuilder;
  setDeveloperKey(key: string): PickerBuilder;
  addView(view: unknown): PickerBuilder;
  enableFeature(feature: string): PickerBuilder;
  setLocale(locale: string): PickerBuilder;
  setTitle(title: string): PickerBuilder;
  setCallback(cb: (data: PickerResponse) => void): PickerBuilder;
  build(): { setVisible(v: boolean): void };
}
interface GapiWindow {
  gapi?: { load(name: string, cb: () => void): void };
  google?: { picker?: PickerApi };
}

let pickerReady: Promise<PickerApi> | null = null;

function loadPicker(): Promise<PickerApi> {
  if (pickerReady) return pickerReady;
  pickerReady = new Promise<PickerApi>((resolve, reject) => {
    const w = window as unknown as GapiWindow;
    const onGapi = () => w.gapi!.load('picker', () => (w.google?.picker ? resolve(w.google.picker) : reject(new Error('picker'))));
    if (w.gapi) return onGapi();
    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.onload = onGapi;
    script.onerror = () => {
      pickerReady = null;
      reject(new Error('script'));
    };
    document.head.appendChild(script);
  });
  return pickerReady;
}

interface ImportResult {
  name: string;
  ok: boolean;
  message?: string;
}

export default function DriveImportButton({
  chatbotId,
  connected,
}: {
  chatbotId: string;
  connected: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ImportResult[] | null>(null);

  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_API_KEY;
  const appId = process.env.NEXT_PUBLIC_GOOGLE_APP_ID;

  if (!apiKey || !appId) return null;

  if (!connected) {
    return (
      <Link href="/dashboard/connecteurs" className="text-sm font-medium text-brand-700 hover:text-brand-800">
        Importer depuis Google Drive : connecter un compte →
      </Link>
    );
  }

  async function importFiles(fileIds: string[]) {
    setBusy(true);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}/connector-import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'google_drive', itemIds: fileIds }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      const body = (await res.json()) as { results: ImportResult[] };
      setResults(body.results);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.');
    } finally {
      setBusy(false);
    }
  }

  async function openPicker() {
    setError(null);
    setResults(null);
    setBusy(true);
    try {
      const tokenRes = await fetch('/api/connectors/google/token', { cache: 'no-store' });
      if (!tokenRes.ok) {
        setError(describeFailedResponse(tokenRes.status, await tokenRes.text().catch(() => '')));
        setBusy(false);
        return;
      }
      const { accessToken } = (await tokenRes.json()) as { accessToken: string };
      const picker = await loadPicker();
      const view = new picker.DocsView(picker.ViewId.DOCS);
      view.setIncludeFolders(true);
      view.setSelectFolderEnabled(false);
      setBusy(false);
      new picker.PickerBuilder()
        .setAppId(appId!)
        .setOAuthToken(accessToken)
        .setDeveloperKey(apiKey!)
        .addView(view)
        .enableFeature(picker.Feature.MULTISELECT_ENABLED)
        .setLocale('fr')
        .setTitle('Choisissez les fichiers à importer')
        .setCallback((data) => {
          if (data.action === picker.Action.PICKED && data.docs?.length) {
            void importFiles(data.docs.map((d) => d.id));
          }
        })
        .build()
        .setVisible(true);
    } catch {
      setBusy(false);
      setError("Le sélecteur Google n'a pas pu s'ouvrir. Vérifiez qu'aucun bloqueur ne l'empêche, puis réessayez.");
    }
  }

  const failed = results?.filter((r) => !r.ok) ?? [];
  const imported = results?.filter((r) => r.ok).length ?? 0;

  return (
    <div className="space-y-2">
      <Button type="button" variant="secondary" size="sm" onClick={() => void openPicker()} disabled={busy}>
        {busy ? 'Import en cours…' : 'Importer depuis Google Drive'}
      </Button>
      {results && (
        <div className="text-sm">
          {imported > 0 && (
            <p className="text-success-700">
              {imported} fichier{imported > 1 ? 's' : ''} importé{imported > 1 ? 's' : ''}, indexation en cours.
            </p>
          )}
          {failed.map((f) => (
            <p key={f.name} className="text-brass-700">
              {f.name} : {f.message}
            </p>
          ))}
        </div>
      )}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
