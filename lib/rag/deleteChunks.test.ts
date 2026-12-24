import { beforeEach, describe, expect, it, vi } from 'vitest';

const deleteByQuery = vi.fn();
vi.mock('@elastic/elasticsearch', () => ({
  Client: class {
    deleteByQuery = deleteByQuery;
  },
}));
process.env.ELASTICSEARCH_URL ??= 'http://es.test';
const { deleteDocumentChunks } = await import('./elasticsearch');

beforeEach(() => deleteByQuery.mockReset());

describe('deleteDocumentChunks', () => {
  it('goes over the segments again when some changed meanwhile', async () => {
    deleteByQuery.mockResolvedValueOnce({ version_conflicts: 2 }).mockResolvedValueOnce({ version_conflicts: 0 });
    await deleteDocumentChunks('d1');
    expect(deleteByQuery).toHaveBeenCalledTimes(2);
    expect(deleteByQuery).toHaveBeenCalledWith(expect.objectContaining({ query: { term: { document_id: 'd1' } }, conflicts: 'proceed' }));
  });

  it('reports a deletion that never completes', async () => {
    deleteByQuery.mockResolvedValue({ version_conflicts: 1 });
    await expect(deleteDocumentChunks('d1')).rejects.toThrow('incomplète');
    expect(deleteByQuery).toHaveBeenCalledTimes(3);
  });
});
