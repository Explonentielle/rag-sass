'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CopyableCode } from '@/components/ui/CopyableCode';
import { bubbleEmbedSnippet, searchEmbedSnippet, DEFAULT_SEARCH_PLACEHOLDER } from '@/lib/chat/embedSearch';
import { CART_CHANGED_SNIPPET, CART_PURCHASED_SNIPPET, cartReminderSnippet } from '@/lib/chat/cartReminder';
import { isInstallMode, normalizeSiteAddress, webmasterInstructions, withWwwVariants, type InstallMode } from '@/lib/chat/installGuide';

// Onglet Installer en parcours guidé (roadmap V2 P6.22) : en ligne ou non, où l'afficher, sur quel site, comment le poser.

const MODES: { value: InstallMode; title: string; body: string; badge?: string }[] = [
  {
    value: 'bubble',
    title: 'Une bulle en bas de vos pages',
    body: 'Un bouton de discussion en bas à droite de toutes vos pages. Le visiteur l’ouvre quand il a une question.',
    badge: 'Recommandé',
  },
  {
    value: 'search',
    title: 'Une barre de recherche dans une page',
    body: 'Un champ posé dans la page, à la place du moteur de recherche de votre site. La réponse et les produits s’affichent dessous.',
  },
];

async function patchChatbot(chatbotId: string, body: Record<string, unknown>): Promise<string | null> {
  try {
    const res = await fetch(`/api/chatbots/${chatbotId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const data = await res.json().catch(() => ({}));
    return data.error || 'Erreur lors de la sauvegarde.';
  } catch {
    return 'Impossible de contacter le serveur. Vérifiez votre connexion et réessayez.';
  }
}

function Step({ n, title, description, children }: { n: number; title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700">{n}</span>
        <div>
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-slate-500">{description}</p>}
        </div>
      </div>
      <div className="sm:pl-10">{children}</div>
    </section>
  );
}

function Guide({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-slate-900 [&::-webkit-details-marker]:hidden">
        {title}
        <span className="text-slate-400 group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <ol className="list-decimal space-y-1.5 border-t border-slate-100 px-4 py-3 pl-9 text-sm text-slate-600">{children}</ol>
    </details>
  );
}

export default function InstallGuide({
  chatbotId,
  origin,
  initialIsPublic,
  initialAllowedOrigins,
}: {
  chatbotId: string;
  origin: string;
  initialIsPublic: boolean;
  initialAllowedOrigins: string[];
}) {
  const router = useRouter();
  const storageKey = `corpus-install-mode:${chatbotId}`;

  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [publicSaving, setPublicSaving] = useState(false);
  const [publicError, setPublicError] = useState<string | null>(null);

  const [mode, setMode] = useState<InstallMode>('bubble');
  useEffect(() => {
    // Choix gardé sur cet appareil : il ne change rien au widget, seulement au code affiché.
    const stored = window.localStorage.getItem(storageKey);
    if (isInstallMode(stored)) setMode(stored);
  }, [storageKey]);
  function chooseMode(next: InstallMode) {
    setMode(next);
    window.localStorage.setItem(storageKey, next);
  }

  const [sites, setSites] = useState<string[]>(initialAllowedOrigins.length > 0 ? initialAllowedOrigins : ['']);
  const [sitesSaving, setSitesSaving] = useState(false);
  const [sitesSaved, setSitesSaved] = useState(true);
  const [sitesError, setSitesError] = useState<string | null>(null);
  const savedSites = initialAllowedOrigins;

  const [webmasterCopied, setWebmasterCopied] = useState(false);

  async function togglePublic(next: boolean) {
    setPublicSaving(true);
    setPublicError(null);
    const error = await patchChatbot(chatbotId, { isPublic: next });
    setPublicSaving(false);
    if (error) {
      setPublicError(error);
      return;
    }
    setIsPublic(next);
    router.refresh();
  }

  async function saveSites() {
    const typed = sites.map((s) => s.trim()).filter(Boolean);
    const normalized = typed.map(normalizeSiteAddress);
    const bad = typed.find((_, i) => normalized[i] === null);
    if (bad) {
      setSitesError(`« ${bad} » n’est pas une adresse de site. Exemple : monsite.fr`);
      return;
    }
    const origins = withWwwVariants(normalized as string[]);
    setSitesSaving(true);
    setSitesError(null);
    const error = await patchChatbot(chatbotId, { allowedOrigins: origins });
    setSitesSaving(false);
    if (error) {
      setSitesError(error);
      return;
    }
    setSites(origins.length > 0 ? origins : ['']);
    setSitesSaved(true);
    router.refresh();
  }

  const code = mode === 'bubble' ? bubbleEmbedSnippet(origin, chatbotId) : searchEmbedSnippet(origin, chatbotId);

  async function copyWebmaster() {
    try {
      await navigator.clipboard.writeText(webmasterInstructions(mode, code));
      setWebmasterCopied(true);
      setTimeout(() => setWebmasterCopied(false), 2000);
    } catch {
      // Copie bloquée par le navigateur : le code reste copiable au-dessus.
    }
  }

  return (
    <div className="space-y-10">
      <Card className={`flex flex-wrap items-center justify-between gap-4 p-5 ${isPublic ? 'border-success-200 bg-success-50' : ''}`}>
        <div>
          <p className="font-medium text-slate-900">{isPublic ? 'Votre assistant est en ligne' : 'Votre assistant est hors ligne'}</p>
          <p className="text-sm text-slate-600">
            {isPublic
              ? 'Il répond aux visiteurs des sites où il est installé.'
              : 'Il ne s’affiche sur aucun site. Mettez-le en ligne quand vous êtes prêt : vous pouvez l’installer avant.'}
          </p>
          {publicError && <p className="mt-1 text-sm text-danger-600">{publicError}</p>}
        </div>
        <Button variant={isPublic ? 'secondary' : 'primary'} size="sm" disabled={publicSaving} onClick={() => void togglePublic(!isPublic)}>
          {publicSaving ? 'Enregistrement...' : isPublic ? 'Mettre hors ligne' : 'Mettre en ligne'}
        </Button>
      </Card>

      <Step n={1} title="Où voulez-vous l’afficher ?">
        <div role="radiogroup" aria-label="Forme de l’assistant" className="grid gap-3 sm:grid-cols-2">
          {MODES.map((m) => {
            const selected = m.value === mode;
            return (
              <button
                key={m.value}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => chooseMode(m.value)}
                className={`rounded-xl border-2 bg-white p-4 text-left transition ${selected ? 'border-slate-900' : 'border-slate-200 hover:border-slate-300'}`}
              >
                <span className="flex items-center gap-2 font-medium text-slate-900">
                  <span aria-hidden className={`flex h-4 w-4 items-center justify-center rounded-full border-2 ${selected ? 'border-slate-900' : 'border-slate-300'}`}>
                    {selected && <span className="h-2 w-2 rounded-full bg-slate-900" />}
                  </span>
                  {m.title}
                  {m.badge && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">{m.badge}</span>}
                </span>
                <span className="mt-1 block text-sm text-slate-500">{m.body}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">Les deux peuvent cohabiter : il suffit de poser les deux codes. Son apparence se règle dans l’onglet Personnaliser.</p>
      </Step>

      <Step n={2} title="Sur quel site ?" description="Votre assistant ne s’affichera que sur ces sites : personne ne pourra le copier ailleurs.">
        <Card className="space-y-3 p-5">
          {sites.map((site, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                value={site}
                onChange={(e) => {
                  setSites(sites.map((s, j) => (j === i ? e.target.value : s)));
                  setSitesSaved(false);
                  setSitesError(null);
                }}
                placeholder="monsite.fr"
                aria-label={`Adresse du site ${i + 1}`}
                className="w-full max-w-md rounded-lg border border-slate-400 px-3 py-2 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
              />
              {sites.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setSites(sites.filter((_, j) => j !== i));
                    setSitesSaved(false);
                  }}
                  className="text-sm text-slate-500 hover:text-danger-600"
                >
                  Retirer
                </button>
              )}
            </div>
          ))}
          <button type="button" onClick={() => setSites([...sites, ''])} className="text-sm font-medium text-brand-700 hover:text-brand-800">
            + Ajouter un autre site
          </button>
          <p className="text-xs text-slate-500">
            Tapez simplement l’adresse, par exemple monsite.fr : la version avec « www » est ajoutée d’elle-même.
            {savedSites.length === 0 && ' Pour l’instant, aucun site n’est indiqué : n’importe quel site peut afficher votre assistant.'}
          </p>
          {sitesError && <p className="text-sm text-danger-600">{sitesError}</p>}
          <Button size="sm" onClick={() => void saveSites()} disabled={sitesSaving || sitesSaved}>
            {sitesSaving ? 'Enregistrement...' : sitesSaved ? 'Enregistré' : 'Enregistrer'}
          </Button>
        </Card>
      </Step>

      <Step
        n={3}
        title="Ajoutez-le à votre site"
        description={
          mode === 'bubble'
            ? 'Copiez ce code et collez-le une seule fois, juste avant la fin de vos pages (balise </body>).'
            : 'Copiez ce code et collez-le à l’endroit de la page où la barre doit apparaître.'
        }
      >
        <div className="space-y-4">
          <CopyableCode code={code} />

          <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">Quelqu’un s’occupe de votre site ?</span> Envoyez-lui un message tout prêt, avec le code.
            </p>
            <Button variant="secondary" size="sm" onClick={() => void copyWebmaster()}>
              {webmasterCopied ? 'Message copié ✓' : 'Copier le message pour votre webmaster'}
            </Button>
          </Card>

          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-900">Pas à pas selon votre site</p>
            {mode === 'bubble' ? (
              <>
                <Guide title="WordPress">
                  <li>Dans l’administration, menu Extensions, puis Ajouter : installez et activez l’extension « WPCode ».</li>
                  <li>Menu Code Snippets, puis Header &amp; Footer.</li>
                  <li>Collez le code dans la case « Footer », puis Enregistrer.</li>
                </Guide>
                <Guide title="Wix">
                  <li>Dans le tableau de bord du site : Paramètres, puis Code personnalisé (il faut un forfait Premium et un domaine connecté).</li>
                  <li>Ajouter du code personnalisé : collez le code, choisissez « Toutes les pages » et l’emplacement « Corps - fin ».</li>
                  <li>Appliquer, puis publiez le site.</li>
                </Guide>
                <Guide title="Shopify">
                  <li>Boutique en ligne, puis Thèmes : sur le thème actif, menu « … », puis Modifier le code.</li>
                  <li>Ouvrez le fichier theme.liquid (dossier Layout).</li>
                  <li>Collez le code juste avant la ligne &lt;/body&gt;, puis Enregistrer.</li>
                </Guide>
              </>
            ) : (
              <>
                <Guide title="WordPress">
                  <li>Ouvrez la page dans l’éditeur, là où la barre doit apparaître.</li>
                  <li>Ajoutez un bloc « HTML personnalisé » et collez le code.</li>
                  <li>Mettez à jour la page.</li>
                </Guide>
                <Guide title="Wix">
                  <li>Dans l’éditeur : Ajouter, puis Intégrer du code, puis « Intégrer HTML ».</li>
                  <li>Choisissez « Code », collez le code, puis placez l’élément et agrandissez-le en hauteur.</li>
                  <li>Publiez le site.</li>
                </Guide>
                <Guide title="Shopify">
                  <li>Boutique en ligne, puis Thèmes, puis Personnaliser, sur la page voulue.</li>
                  <li>Ajoutez une section « Liquid personnalisé » et collez le code.</li>
                  <li>Enregistrez.</li>
                </Guide>
              </>
            )}
          </div>

          {mode === 'bubble' && (
            <Guide title="Boutique en ligne : relancer un panier oublié (nouveau, en test)">
              <li>
                Quand un visiteur a rempli son panier puis ne fait plus rien pendant 4 minutes, une petite bulle lui propose de l’aide,
                une seule fois par panier. Remplacez votre code par celui-ci :
                <CopyableCode code={cartReminderSnippet(origin, chatbotId)} />
              </li>
              <li>
                À chaque changement du panier, votre site doit appeler :
                <CopyableCode code={`<script>\n${CART_CHANGED_SNIPPET}\n</script>`} />
              </li>
              <li>
                Sur la page de confirmation de commande :
                <CopyableCode code={`<script>\n${CART_PURCHASED_SNIPPET}\n</script>`} />
              </li>
              <li>
                Facultatif : <code className="rounded bg-slate-100 px-1 font-mono text-xs">data-cart-message=&quot;Un doute sur {'{produit}'} ?&quot;</code>{' '}
                change le texte. <code className="rounded bg-slate-100 px-1 font-mono text-xs">data-cart-return=&quot;on&quot;</code> relance aussi au
                retour du visiteur : le panier est alors retenu 7 jours dans son navigateur, ce qui peut demander son accord (cookies).
              </li>
            </Guide>
          )}

          <details className="text-sm text-slate-600">
            <summary className="cursor-pointer font-medium text-slate-700">Options avancées</summary>
            <ul className="mt-2 list-disc space-y-1.5 pl-5">
              {mode === 'search' && (
                <li>
                  Texte du champ : ajoutez <code className="rounded bg-slate-100 px-1 font-mono text-xs">data-placeholder=&quot;Rechercher un séjour&quot;</code>{' '}
                  avant <code className="rounded bg-slate-100 px-1 font-mono text-xs">&gt;&lt;/script&gt;</code> pour remplacer « {DEFAULT_SEARCH_PLACEHOLDER} ».
                </li>
              )}
              <li>
                Cadre intégré dans une page plutôt qu’une bulle, et autres options :{' '}
                <Link href="/dashboard/docs#widget" className="font-medium text-brand-700 hover:text-brand-800">
                  voir l’aide
                </Link>
                .
              </li>
            </ul>
          </details>
        </div>
      </Step>
    </div>
  );
}
