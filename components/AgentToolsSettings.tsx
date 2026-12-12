'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Toggle from '@/components/Toggle';
import type { AgentToolDef, AgentToolId } from '@/lib/agent/agentTools';
import { describeFailedResponse } from '@/lib/userErrors';

// Outils de l'agent d'un corpus privé (docs/roadmap.md item 85) : un
// interrupteur par outil. On enregistre la liste des outils désactivés.
export default function AgentToolsSettings({
  chatbotId,
  tools,
  initialDisabled,
  useDocuments,
  documentGenerationOn,
}: {
  chatbotId: string;
  /** Outils proposés pour ce type de corpus. */
  tools: AgentToolDef[];
  initialDisabled: string[];
  useDocuments: boolean;
  documentGenerationOn: boolean;
}) {
  const router = useRouter();
  const [disabled, setDisabled] = useState<Set<string>>(new Set(initialDisabled));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle(id: AgentToolId, on: boolean) {
    const next = new Set(disabled);
    if (on) next.delete(id);
    else next.add(id);
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/chatbots/${chatbotId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentToolsDisabled: Array.from(next) }),
      });
      if (!res.ok) {
        setError(describeFailedResponse(res.status, await res.text().catch(() => '')));
        return;
      }
      setDisabled(next);
      router.refresh();
    } catch {
      setError('Impossible de contacter le serveur.');
    } finally {
      setSaving(false);
    }
  }

  function hint(tool: AgentToolDef): string | null {
    if (tool.needsDocuments && !useDocuments) return 'Sans effet : ce corpus répond sans documents (onglet Comportement).';
    if (tool.id === 'tableaux' && !documentGenerationOn) return 'Activez aussi « Création de documents » ci-dessus pour enregistrer les tableaux.';
    return null;
  }

  return (
    <div className="space-y-4">
      {tools.map((tool) => {
        const note = hint(tool);
        return (
          <Toggle
            key={tool.id}
            id={`agent-tool-${tool.id}-${chatbotId}`}
            label={tool.label}
            description={
              <>
                {tool.description}
                {note && <span className="mt-0.5 block text-brass-700">{note}</span>}
              </>
            }
            checked={!disabled.has(tool.id)}
            disabled={saving}
            onChange={(on) => void toggle(tool.id, on)}
          />
        );
      })}
      {error && <p className="text-sm text-danger-600">{error}</p>}
    </div>
  );
}
