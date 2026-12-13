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

  return (
    <div className="space-y-10">
      <div className="flex items-center justify-between">
        <div>
          <Eyebrow>Paramètres</Eyebrow>
          <h1 className="mt-2 font-display text-[2rem] font-extrabold leading-[1.1] tracking-[-0.035em] text-slate-900 sm:text-[2.5rem]">Modèles de comportement</h1>
          <p className="mt-1 text-sm text-slate-500">
            Points de départ pour le comportement de vos chatbots, applicables depuis la page de
            chaque chatbot.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Modifier un modèle ici ne change pas les corpus qui l'utilisent déjà : chacun garde
            sa propre copie, prise au moment où le modèle a été appliqué.
          </p>
        </div>
        <CreateTemplateForm organizationId={org.id} />
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Mes modèles</h2>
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
        <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-slate-900">Modèles par défaut</h2>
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
    </div>
  );
}
