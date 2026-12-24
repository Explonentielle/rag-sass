import * as z from 'zod/v4';
import { apiJson, prepareQuestion, readApiBody, withApiKey } from '@/lib/api/publicApi';
import { currentUsage, withUsageMeter } from '@/lib/ai/usageMeter';
import { recordUsageEvent } from '@/lib/billing/usage';
import { retrieveForQuestion } from '@/lib/rag/retrieve';
import { logInfo } from '@/lib/logger';

export const maxDuration = 60;

const SearchBody = z.object({ query: z.string().trim().min(1).max(2000), corpus_id: z.string().optional() });

export async function POST(request: Request) {
  return withApiKey(request, 'search', async ({ admin, key }) => {
    const { query, corpus_id } = await readApiBody(request, SearchBody);
    const corpus = await prepareQuestion(admin, key, corpus_id);
    return withUsageMeter(async () => {
      const { chunks } = await retrieveForQuestion({ client: admin, organizationId: key.organizationId, chatbotId: corpus.id, question: query });
      await recordUsageEvent({ organizationId: key.organizationId, chatbotId: corpus.id, kind: 'question', usage: currentUsage() });
      logInfo('api.search', { organizationId: key.organizationId, keyId: key.keyId, chatbotId: corpus.id, queryLength: query.length, chunks: chunks.length });
      return apiJson({
        corpus_id: corpus.id,
        results: chunks.map((c) => ({ document_id: c.document_id, document_name: c.document_filename, content: c.content })),
      });
    });
  });
}
