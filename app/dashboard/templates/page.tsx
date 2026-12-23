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

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Mes modèles de comportement</h2>
          <CreateTemplateForm organizationId={org.id} />
        </div>
        {(customTemplates ?? []).length === 0 ? (
          <Card className="flex flex-col items-center justify-center gap-2 border-dashed p-10 text-center">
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
                <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-600">
                  {t.template}
                </pre>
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
              <pre className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-600">
                {t.template}
              </pre>
            </Card>
          ))}
        </div>
      </section>

      {catalogTemplates && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Modèles de catalogue</h2>
          <p className="text-sm text-slate-500">
            Critères de recherche d'un catalogue produits, enregistrés avec « Enregistrer comme modèle » sous les critères d'un
            corpus. Ils sont proposés dans « Partir d'un modèle » à l'import de vos autres catalogues.
            {!canEditCatalogTemplates && ' Seuls les propriétaires et administrateurs de l’organisation peuvent les modifier.'}
          </p>
          {!catalogTemplates.available ? (
            <Card className="border-dashed p-10 text-center text-sm text-slate-500">{CATALOG_TEMPLATES_UNAVAILABLE}</Card>
          ) : catalogTemplates.templates.length === 0 ? (
            <Card className="flex flex-col items-center justify-center gap-2 border-dashed p-10 text-center">
              <p className="text-sm font-medium text-slate-600">Aucun modèle de catalogue</p>
              <p className="text-sm text-slate-500">
                Dans un corpus Catalogue produits, ouvrez les critères de recherche du catalogue, puis « Enregistrer comme modèle ».
              </p>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {catalogTemplates.templates.map((t) => (
                <Card key={t.id} className="p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <IconBadge size="sm" spacing="">
                        {ICONS.priceTag}
                      </IconBadge>
                      <h3 className="truncate font-semibold text-slate-900">{t.label}</h3>
                    </div>
                    {canEditCatalogTemplates && (
                      <div className="flex flex-shrink-0 items-center gap-2">
                        <EditCatalogTemplateButton template={t} orgTemplates={catalogTemplates.templates} />
                        <DeleteTemplateButton templateId={t.id} endpoint={`/api/catalog-templates/${t.id}`} />
                      </div>
                    )}
                  </div>
                  <ol className="mt-3 space-y-1 rounded-lg bg-slate-50 p-4 text-sm text-slate-600">
                    {t.fields.map((f) => (
                      <li key={f.key}>
                        <span className="font-medium text-slate-800">{f.label}</span> · {FIELD_TYPE_LABELS[f.type]}
                        {f.unit ? ` (${f.unit})` : ''}
                      </li>
                    ))}
                  </ol>
                </Card>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
