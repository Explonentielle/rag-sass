import type { Metadata } from 'next';
import Link from 'next/link';
import { Card, Container } from '@/components/ui/Card';
import { Logo } from '@/components/ui/Logo';
import { getHealthReport } from '@/lib/monitoring/health';
import { publicStatus } from '@/lib/monitoring/publicStatus';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'État du service | Corpus.ai' };

export default async function StatusPage() {
  const status = publicStatus(await getHealthReport());
  const checkedAt = new Date().toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'long', timeStyle: 'short' });

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <Container className="flex h-16 items-center">
          <Link href="/">
            <Logo />
          </Link>
        </Container>
      </header>
      <Container className="max-w-2xl py-16">
        <h1 className="text-2xl font-semibold text-slate-900">
          {status.ok ? 'Tous les services fonctionnent' : 'Un service est perturbé'}
        </h1>
        <p className="mt-1 text-sm text-slate-500">Vérifié le {checkedAt}. Rechargez la page pour une nouvelle vérification.</p>
        <Card className="mt-6">
          <ul className="divide-y divide-slate-100">
            {status.services.map((s) => (
              <li key={s.label} className="flex items-center justify-between gap-4 p-5">
                <div>
                  <p className="font-medium text-slate-900">{s.label}</p>
                  <p className="text-sm text-slate-500">{s.detail}</p>
                </div>
                <span className={`flex-shrink-0 text-sm font-medium ${s.ok ? 'text-success-700' : 'text-danger-700'}`}>
                  {s.ok ? 'En service' : 'Perturbé'}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </Container>
    </div>
  );
}
