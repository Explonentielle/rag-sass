import { apiJson, describeCorpus, listApiCorpora, withApiKey } from '@/lib/api/publicApi';

export async function GET(request: Request) {
  return withApiKey(request, 'corpora', async ({ admin, key }) => apiJson({ corpora: (await listApiCorpora(admin, key)).map(describeCorpus) }));
}
