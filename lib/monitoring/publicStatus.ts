import type { CheckName, HealthReport } from '@/lib/monitoring/health';

// Page d'état publique (roadmap V2 G15) : ce que voit un client, sans nom de logiciel. La sauvegarde reste interne : elle ne coupe rien.
const SERVICES: { check: CheckName; label: string; detail: string }[] = [
  { check: 'supabase', label: 'Application et comptes', detail: 'Connexion, tableau de bord, conversations' },
  { check: 'elasticsearch', label: 'Réponses et recherche', detail: 'Assistants, widgets, recherche dans vos documents' },
  { check: 'ocr', label: 'Lecture des documents scannés', detail: 'Ajout d’images et de PDF sans texte' },
  { check: 'worker', label: 'Imports de catalogues', detail: 'Import et mise à jour des catalogues produits' },
];

export function publicStatus(report: HealthReport): { ok: boolean; services: { label: string; detail: string; ok: boolean }[] } {
  const services = SERVICES.map(({ check, label, detail }) => ({ label, detail, ok: report.checks[check] === 'ok' }));
  return { ok: services.every((s) => s.ok), services };
}
