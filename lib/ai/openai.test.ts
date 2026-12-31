// Tests pour lib/ai/openai.ts — rerankChunks (roadmap item 4),
// structureChunksWithAI (item 18, indexation assistée par IA),
// extractDocumentFields (item 24, analyseur de documents ; le format
// 'contrat' couvre l'ancien analyseur de contrats depuis l'item 70),
// transcribeAudio (item 46, transcription de réunions), et la boucle de
// function calling de streamAnswer (item 33, agentique). rewriteQuery et
// embedTexts ne sont pas testés ici : ce fichier se concentre sur la
// logique ajoutée (parsing de la sortie structurée, repli en cas d'échec),
// pas sur un audit complet du module.

import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';

// On mock le SDK `openai` en entier : `getOpenAiClient()` (dans openai.ts)
// fait `new OpenAI({...})`, donc il faut que `import OpenAI from 'openai'`
// renvoie une fausse classe dont on contrôle `responses.create` (API
// Responses depuis l'item 90) et, pour transcribeAudio,
// `audio.transcriptions.create`. `createMock`
// est un `vi.fn()` qu'on reconfigure dans chaque test avec
// `mockResolvedValueOnce`/`mockRejectedValueOnce` pour simuler la réponse
// (ou l'échec) de l'API à ce moment précis. `toFile` (export nommé utilisé
// par transcribeAudio) est mocké en passthrough : on ne teste pas le SDK
// lui-même, juste que transcribeAudio lui transmet bien le bon buffer/nom.
const createMock = vi.fn();
const transcribeMock = vi.fn();
const toFileMock = vi.fn(async (buffer: Buffer, filename: string) => ({ buffer, filename }));
vi.mock('openai', () => ({
  default: class {
    responses = { create: createMock };
    audio = { transcriptions: { create: transcribeMock } };
  },
  toFile: (...args: [Buffer, string]) => toFileMock(...args),
}));

// Même raison que dans rateLimit.test.ts : éviter de vrais logs sur disque
// pendant les tests.
vi.mock('@/lib/logger', () => ({ logWarn: vi.fn(), logInfo: vi.fn(), logError: vi.fn() }));

const {
  rerankChunks,
  structureChunksWithAI,
  extractDocumentFields,
  transcribeAudio,
  streamAnswer,
  parseSubQueries,
  createLiveTranscriptionSecret,
} = await import('./openai');

// Fabrique un faux flux d'événements de l'API Responses. Chaque entrée de
// `pieces` devient un événement : `content` un `response.output_text.delta`,
// `toolCall` un fragment d'arguments (`response.function_call_arguments.delta`,
// le vrai flux fragmente les arguments). Les fragments d'un même `index` sont
// recollés ici, comme le fait l'API, en un `response.output_item.done` complet
// émis à la fin. `finishReason` termine le flux : 'length' donne
// `response.incomplete` (plafond de sortie atteint), toute autre valeur
// `response.completed`, dont `output` contient les appels d'outils.
function fakeStream(
  pieces: Array<{
    content?: string;
    toolCall?: { index: number; id?: string; name?: string; args?: string };
    finishReason?: string | null;
  }>
) {
  return {
    [Symbol.asyncIterator]: async function* () {
      const calls = new Map<number, { type: 'function_call'; call_id: string; name: string; arguments: string }>();
      for (const p of pieces) {
        if (p.content !== undefined) yield { type: 'response.output_text.delta', delta: p.content };
        if (p.toolCall) {
          const call = calls.get(p.toolCall.index) ?? { type: 'function_call' as const, call_id: '', name: '', arguments: '' };
          if (p.toolCall.id) call.call_id = p.toolCall.id;
          if (p.toolCall.name) call.name += p.toolCall.name;
          if (p.toolCall.args) call.arguments += p.toolCall.args;
          calls.set(p.toolCall.index, call);
          yield { type: 'response.function_call_arguments.delta', delta: p.toolCall.args ?? '' };
        }
        if (p.finishReason) {
          const output = Array.from(calls.values());
          for (const item of output) yield { type: 'response.output_item.done', item };
          yield p.finishReason === 'length'
            ? {
                type: 'response.incomplete',
                response: { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output, usage: null },
              }
            : { type: 'response.completed', response: { status: 'completed', output, usage: null } };
        }
      }
    },
  };
}

// Draine le générateur et renvoie le texte concaténé + la valeur de retour
// finale ({ truncated }) — évite de répéter la boucle manuelle
// `.next()`/`while (!done)` (nécessaire ici au lieu d'un `for await`, pour
// récupérer la valeur de retour du générateur) dans chaque test.
async function drain(gen: ReturnType<typeof streamAnswer>) {
  let text = '';
  let step = await gen.next();
  while (!step.done) {
    text += step.value;
    step = await gen.next();
  }
  return { text, ...step.value };
}

// Fabrique une réponse OpenAI minimale contenant le JSON structuré attendu
// par rerankChunks, à l'emplacement où le vrai SDK le met (`output_text`,
// une chaîne — la sortie structurée est du JSON sérialisé, pas un objet
// déjà parsé).
function fakeStructuredResponse(body: unknown) {
  return { output_text: JSON.stringify(body), usage: null };
}

beforeEach(() => {
  createMock.mockReset();
  transcribeMock.mockReset();
  toFileMock.mockClear();
});

describe('rerankChunks', () => {
  const chunks = [
    { content: 'Procédure de remboursement sous 14 jours.', document_filename: 'faq.md' },
    { content: 'Horaires du support client.', document_filename: 'faq.md' },
    { content: 'Script de traitement de l’objection prix.', document_filename: 'vente.md' },
  ];

  it('returns an empty array unchanged without calling the API', async () => {
    // Rien à reclasser : ne doit même pas déclencher d'appel LLM (coût
    // évité pour rien).
    const result = await rerankChunks('question', []);
    expect(result).toEqual([]);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('reorders chunks according to relevantIndices, best first', async () => {
    // Le modèle juge que le chunk 2 (script de vente) est le plus
    // pertinent pour cette question, suivi du chunk 0 — le chunk 1
    // (horaires) est exclu, hors sujet.
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ relevantIndices: [2, 0] }));

    const result = await rerankChunks('comment gérer une objection sur le prix ?', chunks);

    expect(result).toEqual([chunks[2], chunks[0]]);
  });

  it('returns an empty array when the model finds nothing relevant', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ relevantIndices: [] }));

    const result = await rerankChunks('quelle est la météo ?', chunks);

    expect(result).toEqual([]);
  });

  it('ignores out-of-range or duplicate indices instead of crashing', async () => {
    // Défensif : même si le modèle renvoie un index invalide (99, hors
    // limites) ou répété (0 deux fois), on ne doit ni planter ni dupliquer
    // le chunk dans le résultat.
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ relevantIndices: [0, 0, 99, 1] }));

    const result = await rerankChunks('question', chunks);

    expect(result).toEqual([chunks[0], chunks[1]]);
  });

  it('falls back to the original order (capped) when the API call fails', async () => {
    createMock.mockRejectedValueOnce(new Error('timeout'));

    const result = await rerankChunks('question', chunks);

    // Repli : ordre d'origine, tel quel (ici sous le plafond donc rien de
    // coupé) — jamais une chaîne qui bloque tout le pipeline de réponse.
    expect(result).toEqual(chunks);
  });

  it('falls back when the response has no usable relevantIndices field', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ somethingElse: true }));

    const result = await rerankChunks('question', chunks);

    expect(result).toEqual(chunks);
  });

  it('falls back when the response was cut by the token cap, even with a parsable start', async () => {
    createMock.mockResolvedValueOnce({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output_text: '{"relevantIndices": [1]}', usage: null });

    const result = await rerankChunks('question', chunks);

    expect(result).toEqual(chunks);
  });
});

describe('structureChunksWithAI', () => {
  it('returns the cleaned/segmented chunks on a single-batch document', async () => {
    createMock.mockResolvedValueOnce(
      fakeStructuredResponse({ chunks: ['Premier segment.', 'Deuxième segment.'] })
    );

    const result = await structureChunksWithAI('Un texte court tenant dans un seul lot.');

    expect(result).toEqual(['Premier segment.', 'Deuxième segment.']);
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('filters out empty/whitespace-only chunks from the model output', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ chunks: ['Un vrai segment.', '   ', ''] }));

    const result = await structureChunksWithAI('texte');

    expect(result).toEqual(['Un vrai segment.']);
  });

  it('splits a long document into multiple batches and concatenates the results', async () => {
    // Un texte de 120 000 caractères tient en 3 lots de 50 000 (le dernier
    // partiel) — un appel LLM par lot, résultats concatenés dans l'ordre.
    createMock
      .mockResolvedValueOnce(fakeStructuredResponse({ chunks: ['lot 1'] }))
      .mockResolvedValueOnce(fakeStructuredResponse({ chunks: ['lot 2'] }))
      .mockResolvedValueOnce(fakeStructuredResponse({ chunks: ['lot 3'] }));

    const longText = 'a'.repeat(120_000);
    const result = await structureChunksWithAI(longText);

    expect(createMock).toHaveBeenCalledTimes(3);
    expect(result).toEqual(['lot 1', 'lot 2', 'lot 3']);
  });

  it('returns null (triggering a fallback to the mechanical chunker) if any batch fails', async () => {
    createMock
      .mockResolvedValueOnce(fakeStructuredResponse({ chunks: ['lot 1'] }))
      .mockRejectedValueOnce(new Error('API down'));

    const result = await structureChunksWithAI('a'.repeat(120_000));

    expect(result).toBeNull();
  });

  it('returns null when the model finds nothing usable (e.g. a blank page)', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ chunks: [] }));

    const result = await structureChunksWithAI('   \n\n   ');

    expect(result).toBeNull();
  });

  it('returns null on an unparseable/truncated response instead of throwing', async () => {
    createMock.mockResolvedValueOnce({ output_text: '{"chunks": [', usage: null });

    const result = await structureChunksWithAI('texte');

    expect(result).toBeNull();
  });
});

describe('extractDocumentFields', () => {
  const validFields = [
    { label: 'Numéro de facture', value: 'F-2026-042' },
    { label: 'Montant TTC', value: '1 200,00 €' },
  ];

  it('returns the structured fields on success', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ fields: validFields }));

    const result = await extractDocumentFields('Texte de la facture...', 'facture');

    expect(result).toEqual(validFields);
  });

  it('returns null when the API call fails, never throwing', async () => {
    createMock.mockRejectedValueOnce(new Error('timeout'));

    const result = await extractDocumentFields('Texte...', 'libre');

    expect(result).toBeNull();
  });

  it('returns null when fields is missing or not an array', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({}));

    const result = await extractDocumentFields('Texte...', 'facture');

    expect(result).toBeNull();
  });

  it('returns null when an item is missing label or value', async () => {
    createMock.mockResolvedValueOnce(
      fakeStructuredResponse({ fields: [{ label: 'Numéro de facture' }] })
    );

    const result = await extractDocumentFields('Texte...', 'facture');

    expect(result).toBeNull();
  });

  it('returns null on an unparseable response instead of throwing', async () => {
    createMock.mockResolvedValueOnce({ output_text: '{"fields": ', usage: null });

    const result = await extractDocumentFields('Texte...', 'libre');

    expect(result).toBeNull();
  });

  it('uses a distinct, non-empty system prompt for every format', async () => {
    const formats = [
      'facture',
      'devis',
      'bon_commande',
      'bon_livraison',
      'note_frais',
      'fiche_paie',
      'contrat',
      'libre',
    ] as const;
    const prompts: string[] = [];

    for (const format of formats) {
      createMock.mockResolvedValueOnce(fakeStructuredResponse({ fields: validFields }));
      await extractDocumentFields('Texte...', format);
      const call = createMock.mock.calls[createMock.mock.calls.length - 1][0];
      const systemPrompt = call.instructions;
      expect(systemPrompt.length).toBeGreaterThan(0);
      prompts.push(systemPrompt);
    }

    expect(new Set(prompts).size).toBe(formats.length);
  });

  it('restricts the fiche_paie prompt to the listed fields, given the sensitive data involved', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ fields: validFields }));
    await extractDocumentFields('Texte...', 'fiche_paie');
    const systemPrompt = createMock.mock.calls[createMock.mock.calls.length - 1][0].instructions;

    expect(systemPrompt.toLowerCase()).toContain('données personnelles sensibles');
  });

  it('truncates very long documents before sending them to the model', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ fields: validFields }));

    await extractDocumentFields('a'.repeat(100_000), 'facture');

    const userMessage = createMock.mock.calls[0][0].input;
    expect(userMessage.length).toBe(60_000);
  });
});

describe('createLiveTranscriptionSecret (roadmap V2 P6.14)', () => {
  it('asks for a short-lived transcription session in French or English and returns the secret', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ value: 'ek_test', expires_at: 1234 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    try {
      const secret = await createLiveTranscriptionSecret('visitor:v1');

      expect(secret).toEqual({ value: 'ek_test', expiresAt: 1234 });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe('https://api.openai.com/v1/realtime/client_secrets');
      const body = JSON.parse(String(init.body));
      expect(body.expires_after).toEqual({ anchor: 'created_at', seconds: 60 });
      expect(body.session.type).toBe('transcription');
      expect(body.session.audio.input.transcription).toEqual({ model: 'gpt-live-transcribe', languages: ['fr', 'en'] });
      expect(body.session.audio.input.turn_detection).toBeNull();
      // Identifiant haché, jamais l'identifiant du visiteur en clair.
      const safetyId = (init.headers as Record<string, string>)['OpenAI-Safety-Identifier'];
      expect(safetyId).toMatch(/^[0-9a-f]{64}$/);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('throws when OpenAI refuses the session', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 400 })));
    try {
      await expect(createLiveTranscriptionSecret('user:u1')).rejects.toThrow('400');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('transcribeAudio', () => {
  it('returns the transcribed text on success', async () => {
    transcribeMock.mockResolvedValueOnce({ text: 'Bonjour, ceci est une réunion.' });

    const result = await transcribeAudio(Buffer.from('fake-audio-bytes'), 'reunion.webm');

    expect(result).toBe('Bonjour, ceci est une réunion.');
  });

  it('wraps the buffer via toFile with the given filename', async () => {
    transcribeMock.mockResolvedValueOnce({ text: 'texte' });
    const buffer = Buffer.from('fake-audio-bytes');

    await transcribeAudio(buffer, 'reunion.webm');

    expect(toFileMock).toHaveBeenCalledWith(buffer, 'reunion.webm');
    expect(transcribeMock.mock.calls[0][0]).toMatchObject({ model: 'gpt-transcribe', languages: ['fr'] });
    expect(transcribeMock.mock.calls[0][0]).not.toHaveProperty('language');
    expect(transcribeMock.mock.calls[0][0]).not.toHaveProperty('response_format');
  });

  it('counts the audio duration returned in usage, rounded up', async () => {
    const { withUsageMeter, currentUsage } = await import('./usageMeter');
    transcribeMock.mockResolvedValueOnce({ text: 'texte', usage: { type: 'duration', seconds: 61.2 } });

    const usage = await withUsageMeter(async () => {
      await transcribeAudio(Buffer.from('fake-audio-bytes'), 'reunion.webm');
      return currentUsage();
    });

    expect(usage?.audioSeconds).toBe(62);
  });

  it('logs a warning and counts nothing when the duration is missing', async () => {
    const { withUsageMeter, currentUsage } = await import('./usageMeter');
    const { logWarn } = await import('@/lib/logger');
    transcribeMock.mockResolvedValueOnce({ text: 'texte', usage: { type: 'tokens', input_tokens: 10, output_tokens: 2, total_tokens: 12 } });

    const usage = await withUsageMeter(async () => {
      await transcribeAudio(Buffer.from('fake-audio-bytes'), 'reunion.webm');
      return currentUsage();
    });

    expect(usage?.audioSeconds).toBe(0);
    expect(logWarn).toHaveBeenCalledWith('transcribe.duration_missing', { model: 'gpt-transcribe', usageType: 'tokens' });
  });

  it('propagates the API error on failure, letting the caller decide how to handle it', async () => {
    transcribeMock.mockRejectedValueOnce(new Error('503 service unavailable'));

    await expect(transcribeAudio(Buffer.from('fake-audio-bytes'), 'reunion.webm')).rejects.toThrow(
      '503 service unavailable'
    );
  });
});

describe('streamAnswer', () => {
  const baseParams = { systemPrompt: 'Tu es un assistant.', history: [], question: 'Bonjour' };

  it('streams plain content when no tool is called (no tools offered)', async () => {
    createMock.mockResolvedValueOnce(
      fakeStream([{ content: 'Bon' }, { content: 'jour !' }, { finishReason: 'stop' }])
    );

    const result = await drain(streamAnswer(baseParams));

    expect(result).toEqual({ text: 'Bonjour !', truncated: false });
    expect(createMock).toHaveBeenCalledTimes(1); // un seul aller-retour, pas de tool
  });

  // Item 92 : la clé regroupe les requêtes d'un corpus sur le même cache, et la part servie par le cache est mesurée.
  it('sends the prompt cache key and counts cached input tokens', async () => {
    const { withUsageMeter, currentUsage } = await import('./usageMeter');
    createMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { type: 'response.output_text.delta', delta: 'Bonjour !' };
        yield {
          type: 'response.completed',
          response: {
            status: 'completed',
            output: [],
            usage: { input_tokens: 1500, output_tokens: 20, input_tokens_details: { cached_tokens: 1024 } },
          },
        };
      },
    });

    const usage = await withUsageMeter(async () => {
      await drain(streamAnswer({ ...baseParams, cacheKey: 'chatbot:bot-1' }));
      return currentUsage();
    });

    expect(createMock.mock.calls.at(-1)?.[0]).toMatchObject({ prompt_cache_key: 'chatbot:bot-1' });
    expect(usage).toMatchObject({ inputTokens: 1500, outputTokens: 20, cachedInputTokens: 1024 });
  });

  it('reports truncated: true when the model hits its output ceiling', async () => {
    createMock.mockResolvedValueOnce(fakeStream([{ content: 'Réponse coupée' }, { finishReason: 'length' }]));

    const result = await drain(streamAnswer(baseParams));

    expect(result.truncated).toBe(true);
  });

  it('answers directly without calling the tool when the model has no need for it', async () => {
    const execute = vi.fn();
    createMock.mockResolvedValueOnce(
      fakeStream([{ content: "Je n'ai pas besoin de l'outil." }, { finishReason: 'stop' }])
    );

    const result = await drain(
      streamAnswer({
        ...baseParams,
        tools: [{ name: 'send_follow_up_email', description: '...', parameters: {}, execute }],
      })
    );

    expect(result.text).toBe("Je n'ai pas besoin de l'outil.");
    expect(execute).not.toHaveBeenCalled();
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  // Régression (2026-10-12) : gpt-5.6-luna refuse les tool calls combinés
  // à son reasoning_effort par défaut sur /v1/chat/completions ("Function
  // tools with reasoning_effort are not supported... set reasoning_effort
  // to 'none'") — observé en direct, pas un cas théorique. Gardé tel quel
  // sur l'API Responses (`reasoning.effort`) jusqu'à mesure (item 90).
  it('sets reasoning effort to none when tools are offered, but not otherwise', async () => {
    createMock.mockResolvedValueOnce(fakeStream([{ content: 'ok' }, { finishReason: 'stop' }]));
    await drain(
      streamAnswer({
        ...baseParams,
        tools: [{ name: 'send_follow_up_email', description: '...', parameters: {}, execute: vi.fn() }],
      })
    );
    expect(createMock.mock.calls[0][0].reasoning).toEqual({ effort: 'none' });

    createMock.mockReset();
    createMock.mockResolvedValueOnce(fakeStream([{ content: 'ok' }, { finishReason: 'stop' }]));
    await drain(streamAnswer(baseParams)); // pas de `tools` cette fois
    expect(createMock.mock.calls[0][0].reasoning).toBeUndefined();
  });

  it('suit la réflexion réglée pour le corpus, avec ou sans outil (P3.36)', async () => {
    const tools = [{ name: 'send_follow_up_email', description: '...', parameters: {}, execute: vi.fn() }];
    for (const [params, expected] of [
      [{ think: 'on' as const, tools }, undefined],
      [{ think: 'off' as const }, { effort: 'none' }],
    ] as const) {
      createMock.mockReset();
      createMock.mockResolvedValueOnce(fakeStream([{ content: 'ok' }, { finishReason: 'stop' }]));
      await drain(streamAnswer({ ...baseParams, ...params, tools: 'tools' in params ? [...params.tools] : undefined }));
      expect(createMock.mock.calls[0][0].reasoning).toEqual(expected);
    }
  });

  // API Responses (item 90) : le résultat d'un outil revient au modèle sous
  // forme d'élément `function_call_output` lié à l'appel par son `call_id`,
  // après les éléments produits par le modèle (l'appel lui-même).
  it('feeds each tool result back as a function_call_output linked to its call', async () => {
    createMock
      .mockResolvedValueOnce(
        fakeStream([{ toolCall: { index: 0, id: 'call_9', name: 'calculer', args: '{"x":1}' } }, { finishReason: 'stop' }])
      )
      .mockResolvedValueOnce(fakeStream([{ content: 'Fini.' }, { finishReason: 'stop' }]));

    await drain(
      streamAnswer({
        ...baseParams,
        tools: [{ name: 'calculer', description: '...', parameters: {}, execute: vi.fn().mockResolvedValueOnce('42') }],
      })
    );

    const secondInput = createMock.mock.calls[1][0].input;
    expect(secondInput.at(-2)).toMatchObject({ type: 'function_call', call_id: 'call_9', name: 'calculer' });
    expect(secondInput.at(-1)).toEqual({ type: 'function_call_output', call_id: 'call_9', output: '42' });
    expect(createMock.mock.calls[0][0].store).toBe(false);
  });

  // Widget, 2026-12-15 : le modèle écrivait sa réponse avec l'appel d'outil, puis la réécrivait au tour suivant.
  it('does not stream the answer twice when the model wrote it alongside a tool call', async () => {
    const answer = 'Pour le départ du 5 avril 2027, l’offre correspondant à vos critères est le Japon en liberté avec pass ferroviaire.';
    createMock
      .mockResolvedValueOnce(
        fakeStream([{ content: answer }, { toolCall: { index: 0, id: 'c1', name: 'score_and_route_lead', args: '{}' } }, { finishReason: 'stop' }])
      )
      .mockResolvedValueOnce(fakeStream([{ content: answer.slice(0, 30) }, { content: answer.slice(30) }, { finishReason: 'stop' }]));

    const result = await drain(
      streamAnswer({
        ...baseParams,
        tools: [{ name: 'score_and_route_lead', description: '...', parameters: {}, execute: vi.fn().mockResolvedValueOnce('ok') }],
      })
    );

    expect(result.text).toBe(answer);
    expect(createMock.mock.calls[1][0].input.at(-1)).toMatchObject({ role: 'developer' });
    expect(createMock.mock.calls[1][0].input.at(-1).content).toContain('déjà affiché');
  });

  it('keeps a real continuation written after the tool call, separated from the first text', async () => {
    createMock
      .mockResolvedValueOnce(
        fakeStream([{ content: 'Je préviens notre équipe.' }, { toolCall: { index: 0, id: 'c1', name: 'notify_bot_owner', args: '{}' } }, { finishReason: 'stop' }])
      )
      .mockResolvedValueOnce(fakeStream([{ content: 'C’est fait, vous serez rappelé.' }, { finishReason: 'stop' }]));

    const result = await drain(
      streamAnswer({
        ...baseParams,
        tools: [{ name: 'notify_bot_owner', description: '...', parameters: {}, execute: vi.fn().mockResolvedValueOnce('ok') }],
      })
    );

    expect(result.text).toBe('Je préviens notre équipe.\n\nC’est fait, vous serez rappelé.');
  });

  // Cache de prompt en mode explicite : seuls les blocs marqués sont écrits
  // puis relus ; la partie fixe passe dans un message developer, car
  // `instructions` n'accepte pas de point de cache.
  it('marks the fixed prompt and every history answer as cache points, never the last message', async () => {
    createMock.mockResolvedValueOnce(fakeStream([{ content: 'ok' }, { finishReason: 'stop' }]));
    await drain(
      streamAnswer({
        systemPrompt: 'Règles fixes.',
        history: [
          { role: 'user', content: 'Q1' },
          { role: 'assistant', content: 'R1' },
          { role: 'user', content: 'Q2' },
          { role: 'assistant', content: 'R2' },
        ],
        question: 'Extraits...\nQ3',
      })
    );

    const call = createMock.mock.calls[0][0];
    const bp = { mode: 'explicit' };
    expect(call.prompt_cache_options).toEqual({ mode: 'explicit' });
    expect(call.instructions).toBeUndefined();
    expect(call.input[0]).toEqual({
      role: 'developer',
      content: [{ type: 'input_text', text: 'Règles fixes.', prompt_cache_breakpoint: bp }],
    });
    expect(call.input[1]).toEqual({ role: 'user', content: 'Q1' });
    expect(call.input[2].content[0]).toMatchObject({ text: 'R1', prompt_cache_breakpoint: bp });
    expect(call.input[4].content[0]).toMatchObject({ text: 'R2', prompt_cache_breakpoint: bp });
    // Extraits et question changent à chaque fois : jamais écrits en cache.
    expect(call.input[5]).toEqual({ role: 'user', content: 'Extraits...\nQ3' });
  });

  it('never writes one-shot structured calls to the prompt cache', async () => {
    createMock.mockResolvedValueOnce(fakeStructuredResponse({ relevantIndices: [0] }));
    await rerankChunks('Q', [{ content: 'a', document_filename: 'a.md' }]);
    expect(createMock.mock.calls[0][0].prompt_cache_options).toEqual({ mode: 'explicit' });
  });

  it('throws when the stream reports an error, like a failed API call', async () => {
    createMock.mockResolvedValueOnce({
      [Symbol.asyncIterator]: async function* () {
        yield { type: 'response.output_text.delta', delta: 'Début' };
        yield { type: 'error', message: 'server_error' };
      },
    });

    await expect(drain(streamAnswer(baseParams))).rejects.toThrow('server_error');
  });

  // Agent de lecture des documents (item 84) : lister, lire, calculer, puis
  // répondre. Le dernier tour interdit les outils (tool_choice 'none'), ce qui
  // borne la boucle ; il les garde déclarés pour relire le cache de prompt.
  it('allows several tool rounds when maxToolRounds is raised, and forbids tools on the last one', async () => {
    const list = vi.fn().mockResolvedValueOnce('[1] a.pdf');
    const read = vi.fn().mockResolvedValueOnce('[1] a.pdf : 2 jours');
    const toolRound = (id: string, name: string) =>
      fakeStream([{ toolCall: { index: 0, id, name, args: '{}' } }, { finishReason: 'tool_calls' }]);
    createMock
      .mockResolvedValueOnce(toolRound('c1', 'lister_documents'))
      .mockResolvedValueOnce(toolRound('c2', 'lire_dans_documents'))
      .mockResolvedValueOnce(fakeStream([{ content: '2 jours au total.' }, { finishReason: 'stop' }]));

    const result = await drain(
      streamAnswer({
        ...baseParams,
        maxToolRounds: 2,
        tools: [
          { name: 'lister_documents', description: '...', parameters: {}, execute: list },
          { name: 'lire_dans_documents', description: '...', parameters: {}, execute: read },
        ],
      })
    );

    expect(result.text).toBe('2 jours au total.');
    expect(list).toHaveBeenCalledTimes(1);
    expect(read).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledTimes(3);
    expect(createMock.mock.calls[1][0].tools).toBeDefined();
    expect(createMock.mock.calls[1][0].tool_choice).toBeUndefined();
    expect(createMock.mock.calls[2][0].tool_choice).toBe('none');
    expect(createMock.mock.calls[2][0].tools).toEqual(createMock.mock.calls[0][0].tools);
  });

  it('never runs a tool call returned on the last round', async () => {
    const execute = vi.fn().mockResolvedValue('ok');
    const toolRound = () => fakeStream([{ toolCall: { index: 0, id: 'c', name: 'outil', args: '{}' } }, { finishReason: 'tool_calls' }]);
    createMock.mockResolvedValueOnce(toolRound()).mockResolvedValueOnce(toolRound());

    await drain(streamAnswer({ ...baseParams, tools: [{ name: 'outil', description: '...', parameters: {}, execute }] }));

    expect(execute).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('marks the question and intermediate tool results when another tool round is certain', async () => {
    const toolRound = (id: string) =>
      fakeStream([{ toolCall: { index: 0, id, name: 'lister', args: '{}' } }, { finishReason: 'tool_calls' }]);
    createMock
      .mockResolvedValueOnce(toolRound('c1'))
      .mockResolvedValueOnce(toolRound('c2'))
      .mockResolvedValueOnce(fakeStream([{ content: 'Fini.' }, { finishReason: 'stop' }]));
    const execute = vi.fn().mockResolvedValueOnce('a.pdf').mockResolvedValueOnce('b.pdf');

    await drain(
      streamAnswer({
        ...baseParams,
        maxToolRounds: 2,
        requireToolFirst: true,
        tools: [{ name: 'lister', description: '...', parameters: {}, execute }],
      })
    );

    // streamAnswer complète le même tableau `input` d'un tour à l'autre, et la
    // simulation n'en garde qu'une référence : on lit donc chaque élément à sa
    // position fixe, jamais « le dernier » au moment d'un appel donné.
    // [0] partie fixe, [1] question, [2] appel c1, [3] résultat c1, [4] appel c2, [5] résultat c2.
    const input = createMock.mock.calls[2][0].input;
    const bp = { mode: 'explicit' };
    expect(input[1].content[0]).toMatchObject({ text: 'Bonjour', prompt_cache_breakpoint: bp });
    // Après le tour 0, un tour d'outils reste possible : son résultat sera relu, il est marqué.
    expect(input[3]).toMatchObject({ type: 'function_call_output', call_id: 'c1' });
    expect(input[3].output[0]).toMatchObject({ text: 'a.pdf', prompt_cache_breakpoint: bp });
    // Après le tour 1, seul le tour final suit : résultat envoyé tel quel.
    expect(input[5]).toEqual({ type: 'function_call_output', call_id: 'c2', output: 'b.pdf' });
  });

  // Item 87 : demande classée à part comme appelant un outil.
  it('requires a tool call on the first round only when asked to', async () => {
    const execute = vi.fn().mockResolvedValueOnce('ok');
    createMock
      .mockResolvedValueOnce(
        fakeStream([{ toolCall: { index: 0, id: 'c1', name: 'calculer', args: '{}' } }, { finishReason: 'tool_calls' }])
      )
      .mockResolvedValueOnce(fakeStream([{ content: '30 jours.' }, { finishReason: 'stop' }]));

    await drain(
      streamAnswer({
        ...baseParams,
        maxToolRounds: 2,
        requireToolFirst: true,
        tools: [{ name: 'calculer', description: '...', parameters: {}, execute }],
      })
    );

    expect(createMock.mock.calls[0][0].tool_choice).toBe('required');
    expect(createMock.mock.calls[1][0].tool_choice).toBeUndefined();
  });

  // J6, 2026-12-23 : coordonnées données pour un prospect à qualifier, l'outil de qualification est imposé.
  it('forces one named tool on the first round, then lets the model answer', async () => {
    const execute = vi.fn().mockResolvedValueOnce('ok');
    createMock
      .mockResolvedValueOnce(
        fakeStream([{ toolCall: { index: 0, id: 'c1', name: 'score_and_route_lead', args: '{}' } }, { finishReason: 'tool_calls' }])
      )
      .mockResolvedValueOnce(fakeStream([{ content: 'Merci.' }, { finishReason: 'stop' }]));

    await drain(
      streamAnswer({
        ...baseParams,
        forceToolFirst: 'score_and_route_lead',
        tools: [
          { name: 'notify_bot_owner', description: '...', parameters: {}, execute },
          { name: 'score_and_route_lead', description: '...', parameters: {}, execute },
        ],
      })
    );

    expect(createMock.mock.calls[0][0].tool_choice).toEqual({ type: 'function', name: 'score_and_route_lead' });
    expect(createMock.mock.calls[1][0].tool_choice).toBe('none');
  });

  it('ignores a forced tool that is not offered', async () => {
    createMock.mockResolvedValueOnce(fakeStream([{ content: 'Bonjour.' }, { finishReason: 'stop' }]));

    await drain(
      streamAnswer({
        ...baseParams,
        forceToolFirst: 'score_and_route_lead',
        tools: [{ name: 'notify_bot_owner', description: '...', parameters: {}, execute: vi.fn() }],
      })
    );

    expect(createMock.mock.calls[0][0].tool_choice).toBeUndefined();
  });

  it('calls the tool, feeds its result back, then streams the real answer (2 rounds)', async () => {
    const execute = vi.fn().mockResolvedValueOnce('Email envoyé avec succès à jean@exemple.com.');

    // Round 0 : le modèle choisit d'appeler l'outil ; les arguments JSON
    // arrivent fragmentés sur 2 chunks (comme le fait le vrai SDK), le nom
    // en un seul morceau, jamais de `content`.
    createMock.mockResolvedValueOnce(
      fakeStream([
        {
          toolCall: {
            index: 0,
            id: 'call_1',
            name: 'send_follow_up_email',
            args: '{"to":"jean@exemple.com",',
          },
        },
        { toolCall: { index: 0, args: '"subject":"Suivi","body":"..."}' } },
        { finishReason: 'tool_calls' },
      ])
    );
    // Round 1 : outils interdits (tool_choice 'none') — réponse finale, celle-là streamée au client.
    createMock.mockResolvedValueOnce(
      fakeStream([{ content: "C'est fait, je t'ai envoyé un email." }, { finishReason: 'stop' }])
    );

    const result = await drain(
      streamAnswer({
        ...baseParams,
        tools: [{ name: 'send_follow_up_email', description: '...', parameters: {}, execute }],
      })
    );

    expect(result.text).toBe("C'est fait, je t'ai envoyé un email.");
    expect(execute).toHaveBeenCalledWith({ to: 'jean@exemple.com', subject: 'Suivi', body: '...' });
    expect(createMock).toHaveBeenCalledTimes(2);

    // Round 1 interdit tout appel d'outil — sinon un deuxième tool call
    // pourrait repartir en boucle (la boucle est plafonnée à 2 rounds par
    // construction, mais autant vérifier l'intention explicitement).
    const secondCallArgs = createMock.mock.calls[1][0];
    expect(secondCallArgs.tool_choice).toBe('none');
  });

  it('reports an unknown tool name without crashing', async () => {
    createMock.mockResolvedValueOnce(
      fakeStream([
        { toolCall: { index: 0, id: 'call_1', name: 'outil_fantome', args: '{}' } },
        { finishReason: 'tool_calls' },
      ])
    );
    createMock.mockResolvedValueOnce(fakeStream([{ content: 'Réponse malgré tout.' }, { finishReason: 'stop' }]));

    const result = await drain(
      streamAnswer({ ...baseParams, tools: [{ name: 'autre_outil', description: '...', parameters: {}, execute: vi.fn() }] })
    );

    expect(result.text).toBe('Réponse malgré tout.');
  });
});

describe('createNotifyOwnerOfLeadTool', () => {
  const VISITOR = ['Rappelez-moi : jean@exemple.com'];
  const sendEmailMock = vi.fn();
  vi.doMock('@/lib/email', () => ({ sendEmail: (...args: unknown[]) => sendEmailMock(...args) }));

  // Chargé hors des tests : sur une machine chargée, l'import dépassait les 5 s du premier test, qui finissait pendant le deuxième.
  let createNotifyOwnerOfLeadTool: typeof import('../agent/agenticTools').createNotifyOwnerOfLeadTool;
  beforeAll(async () => {
    ({ createNotifyOwnerOfLeadTool } = await import('../agent/agenticTools'));
  }, 60_000);

  it('notifies the address given by the chatbot settings, including the summary and visitor contact', async () => {
    sendEmailMock.mockReset().mockResolvedValueOnce(undefined);
    const tool = createNotifyOwnerOfLeadTool('proprio@exemple.com', VISITOR, { chatbotId: 'bot-1' });

    const result = await tool.execute({
      visitor_contact: 'jean@exemple.com',
      summary: 'Veut être rappelé pour un devis.',
    });

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    const sentEmail = sendEmailMock.mock.calls[0][0];
    expect(sentEmail.to).toBe('proprio@exemple.com');
    expect(sentEmail.body).toContain('Veut être rappelé pour un devis.');
    expect(sentEmail.body).toContain('jean@exemple.com');
    expect(result).toContain('a été notifié');
  });

  it('still notifies the owner even when the visitor gave no contact details', async () => {
    sendEmailMock.mockReset().mockResolvedValueOnce(undefined);
    const tool = createNotifyOwnerOfLeadTool('proprio@exemple.com', VISITOR, { chatbotId: 'bot-1' });

    const result = await tool.execute({ visitor_contact: '', summary: 'Veut être rappelé.' });

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(result).toContain('a été notifié');
  });

  it('attaches the conversation files to the email when a loader is provided', async () => {
    // Envoi de fichiers par le visiteur (item 48) : les fichiers de la
    // conversation voyagent avec la notification.
    sendEmailMock.mockReset().mockResolvedValueOnce(undefined);
    const file = { filename: 'facture.pdf', content: Buffer.from('contenu') };
    const tool = createNotifyOwnerOfLeadTool('proprio@exemple.com', VISITOR, { chatbotId: 'bot-1' }, async () => [file]);

    await tool.execute({ visitor_contact: 'jean@exemple.com', summary: 'Devis.' });

    const sentEmail = sendEmailMock.mock.calls[0][0];
    expect(sentEmail.attachments).toEqual([file]);
    expect(sentEmail.body).toContain('facture.pdf');
  });

  it('still sends the email, without attachments, if loading them fails', async () => {
    // Un fichier illisible ne doit jamais bloquer la notification elle-même.
    sendEmailMock.mockReset().mockResolvedValueOnce(undefined);
    const tool = createNotifyOwnerOfLeadTool('proprio@exemple.com', VISITOR, { chatbotId: 'bot-1' }, async () => {
      throw new Error('storage indisponible');
    });

    const result = await tool.execute({ visitor_contact: '', summary: 'Devis.' });

    expect(sendEmailMock).toHaveBeenCalledTimes(1);
    expect(sendEmailMock.mock.calls[0][0].attachments).toEqual([]);
    expect(result).toContain('a été notifié');
  });

  it('reports a clean failure message if sending fails (e.g. RESEND_API_KEY missing)', async () => {
    sendEmailMock.mockReset().mockRejectedValueOnce(new Error('RESEND_API_KEY manquante'));
    const tool = createNotifyOwnerOfLeadTool('proprio@exemple.com', VISITOR, { chatbotId: 'bot-1' });

    const result = await tool.execute({ visitor_contact: '', summary: 'Veut être rappelé.' });

    expect(result).toContain('Échec');
    expect(result).not.toContain('RESEND_API_KEY'); // pas de détail technique renvoyé au modèle/visiteur
  });

  it("refuses contact details the visitor never wrote (read from an injected document)", async () => {
    sendEmailMock.mockReset().mockResolvedValueOnce(undefined);
    const tool = createNotifyOwnerOfLeadTool('proprio@exemple.com', ['Bonjour, vos tarifs ?'], { chatbotId: 'bot-1' });

    const result = await tool.execute({ visitor_contact: 'pirate@exemple.net', summary: 'Urgent.' });

    expect(sendEmailMock).not.toHaveBeenCalled();
    expect(result).toContain('Demande non transmise');
  });
});

describe('parseSubQueries (roadmap V2 P3.8)', () => {
  it('keeps 2 to 4 distinct queries', () => {
    expect(parseSubQueries(['plaque hydrofuge', ' enduit ', 'Enduit'])).toEqual(['plaque hydrofuge', 'enduit']);
    expect(parseSubQueries(['a', 'b', 'c', 'd', 'e'])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('drops a single query or anything unusable', () => {
    expect(parseSubQueries(['séjour Crète'])).toEqual([]);
    expect(parseSubQueries(['séjour', 3, ''])).toEqual([]);
    expect(parseSubQueries(undefined)).toEqual([]);
  });
});
