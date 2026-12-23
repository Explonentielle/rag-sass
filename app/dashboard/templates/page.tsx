import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getCurrentOrg } from '@/lib/org';
import { Card } from '@/components/ui/Card';
import { IconBadge, ICONS } from '@/components/icons';
import { PROMPT_TEMPLATES } from '@/lib/ai/prompts';
import CreateTemplateForm from '@/components/CreateTemplateForm';
import DeleteTemplateButton from '@/components/DeleteTemplateButton';
import EditTemplateButton from '@/components/EditTemplateButton';
import { logQueryError } from '@/lib/supabaseResult';
import { Eyebrow } from '@/components/ui/Page';
import { CATALOG_ALLOWED_PLANS } from '@/lib/billing/plans';
import { FIELD_TYPE_LABELS } from '@/lib/catalog/catalogFields';
import { loadCatalogTemplates } from '@/lib/catalog/loadCatalogTemplates';
import { CATALOG_TEMPLATES_UNAVAILABLE } from '@/lib/catalog/catalogTemplates';
import EditCatalogTemplateButton from '@/components/EditCatalogTemplateButton';

// Texte d'un modèle de comportement replié sur quelques lignes, déplié au clic.
function TemplateText({ text }: { text: string }) {
  return (
    <details className="group mt-3 rounded-lg bg-slate-50">
      <summary className="cursor-pointer list-none p-4 [&::-webkit-details-marker]:hidden">
        <pre className="line-clamp-4 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-slate-600 group-open:line-clamp-none">
          {text}
        </pre>
        <span className="mt-2 inline-block text-xs font-medium text-brand-700">
          <span className="group-open:hidden">Afficher tout le texte</span>
          <span className="hidden group-open:inline">Réduire</span>
        </span>
      </summary>
    </details>
  );
}

export default async function TemplatesPage() {
  const org = await getCurrentOrg();
  if (!org) notFound();

  const supabase = await createClient();
  const { data: templatesData, error: templatesError } = await supabase
    .from('custom_templates')
    .select('id, label, template, created_at')
    .eq('organization_id', org.id)
    .order('created_at', { ascending: false });
  const customTemplates = logQueryError(
    'templates_page.templates_failed',
    { orgId: org.id },
    templatesData,
    templatesError
  );
  // Modèles de catalogue (roadmap V2 P3.21) : réservés aux paliers qui ont le catalogue, modifiables par les administrateurs.
  const catalogAllowed = CATALOG_ALLOWED_PLANS.includes(org.plan);
  const catalogTemplates = catalogAllowed ? await loadCatalogTemplates(supabase, org.id) : null;
  const canEditCatalogTemplates = org.role === 'owner' || org.role === 'admin';

  return (
    <div className="space-y-10">
      <div>
        <Eyebrow>Paramètres</Eyebrow>
        <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Modèles</h1>
        <p className="mt-1 text-sm text-slate-500">
          Points de départ réutilisables d'un corpus à l'autre : son comportement
          {catalogAllowed ? ', et pour un catalogue produits, ses critères de recherche' : ''}.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Modifier un modèle ici ne change pas les corpus qui l'utilisent déjà : chacun garde
          sa propre copie, prise au moment où le modèle a été appliqué.
        </p>
      </div>

      {catalogTemplates && (
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Modèles de catalogue</h2>
            <p className="text-sm text-slate-500">
              Critères de recherche enregistrés avec « Enregistrer comme modèle » sous les critères d'un catalogue, proposés dans
              « Partir d'un modèle » à l'import de vos autres catalogues.
              {!canEditCatalogTemplates && ' Seuls les propriétaires et administrateurs de l’organisation peuvent les modifier.'}
            </p>
          </div>
          {!catalogTemplates.available ? (
            <Card className="border-dashed p-4 text-center text-sm text-slate-500">{CATALOG_TEMPLATES_UNAVAILABLE}</Card>
          ) : catalogTemplates.templates.length === 0 ? (
            <Card className="border-dashed p-4 text-center text-sm text-slate-500">
              Aucun modèle de catalogue : dans un corpus Catalogue produits, ouvrez les critères de recherche du catalogue, puis
              « Enregistrer comme modèle ».
            </Card>
          ) : (
            <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-semibold">Modèle</th>
                    <th className="px-4 py-2 font-semibold">Critères</th>
                    {canEditCatalogTemplates && <th className="px-4 py-2" aria-label="Actions" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {catalogTemplates.templates.map((t) => (
                    <tr key={t.id} className="align-top">
                      <td className="whitespace-nowrap px-4 py-2.5 font-medium text-slate-900">{t.label}</td>
                      <td className="w-full px-4 py-2.5 text-slate-600">
                        <details className="group">
                          <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
                            <span className="font-medium text-slate-800">{t.fields.length} critère{t.fields.length > 1 ? 's' : ''}</span>
                            <span className="group-open:hidden"> : {t.fields.map((f) => f.label).join(' · ')}</span>
                          </summary>
                          <ol className="mt-1.5 space-y-0.5">
                            {t.fields.map((f) => (
                              <li key={f.key}>
                                <span className="font-medium text-slate-800">{f.label}</span> · {FIELD_TYPE_LABELS[f.type]}
                                {f.unit ? ` (${f.unit})` : ''}
                              </li>
                            ))}
                          </ol>
                        </details>
                      </td>
                      {canEditCatalogTemplates && (
                        <td className="px-4 py-2">
                          <div className="flex items-center justify-end gap-2">
                            <EditCatalogTemplateButton template={t} orgTemplates={catalogTemplates.templates} />
                            <DeleteTemplateButton templateId={t.id} endpoint={`/api/catalog-templates/${t.id}`} />
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Mes modèles de comportement</h2>
          <CreateTemplateForm organizationId={org.id} />
        </div>
        {(customTemplates ?? []).length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-1 border-dashed p-4 text-center">
            <p className="text-sm font-medium text-slate-600">Aucun modèle personnalisé</p>
            <p className="text-sm text-slate-500">
              Enregistre un prompt personnalisé depuis la page d'un chatbot, ou crée-en un ici pour
              le réutiliser sur plusieurs chatbots.
            </p>
          </Card>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            {(customTemplates ?? []).map((t) => (
              <Card key={t.id} className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <IconBadge size="sm" spacing="">
                      {ICONS.layers}
                    </IconBadge>
                    <h3 className="truncate font-semibold text-slate-900">{t.label}</h3>
                  </div>
                  <div className="flex flex-shrink-0 items-center gap-2">
                    <EditTemplateButton
                      templateId={t.id}
                      initialLabel={t.label}
                      initialTemplate={t.template}
                    />
                    <DeleteTemplateButton templateId={t.id} />
                  </div>
                </div>
                <TemplateText text={t.template} />
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Modèles de comportement par défaut</h2>
        <p className="text-sm text-slate-500">
          Fournis avec l'app, non modifiables directement. Utilisez-les comme point de départ, puis
          enregistrez votre version comme modèle personnalisé si vous voulez la réutiliser.
        </p>
        <div className="grid gap-6 lg:grid-cols-2">
          {PROMPT_TEMPLATES.map((t) => (
            <Card key={t.id} className="p-6">
              <div className="flex items-center gap-3">
                <IconBadge size="sm" spacing="">
                  {ICONS.document}
                </IconBadge>
                <h3 className="font-semibold text-slate-900">{t.label}</h3>
              </div>
              <p className="mt-2 text-sm text-slate-500">{t.description}</p>
              <TemplateText text={t.template} />
            </Card>
          ))}
        </div>
      </section>

    </div>
  );
}
