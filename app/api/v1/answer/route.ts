import * as z from 'zod/v4';
import { apiJson, prepareQuestion, readApiBody, withApiKey } from '@/lib/api/publicApi';
import { answerTestQuestion } from '@/lib/chat/testAnswer';
import { logInfo } from '@/lib/logger';

export const maxDuration = 120;

const AnswerBody = z.object({
  question: z.string().trim().min(1).max(4000),
  corpus_id: z.string().optional(),
  history: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().max(8000) })).max(20).optional(),
});

export async function POST(request: Request) {
  return withApiKey(request, 'answer', async ({ admin, key }) => {
    const { question, corpus_id, history } = await readApiBody(request, AnswerBody);
    const corpus = await prepareQuestion(admin, key, corpus_id);
    const result = await answerTestQuestion(admin, { ...corpus, organizationId: key.organizationId }, question, history ?? []);
    logInfo('api.answer', { organizationId: key.organizationId, keyId: key.keyId, chatbotId: corpus.id, questionLength: question.length });
    return apiJson({ corpus_id: corpus.id, answer: result.answer, sources: result.sources, truncated: result.truncated, credits: result.trace.credits });
  });
}
