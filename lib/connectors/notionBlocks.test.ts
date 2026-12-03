import { describe, it, expect } from 'vitest';
import { markdownToNotionBlocks, toRichText } from '@/lib/connectors/notionBlocks';
import { parseNotionId } from '@/lib/connectors/notionIds';

describe('markdownToNotionBlocks', () => {
  it('maps headings, lists, bold text and dividers', () => {
    const blocks = markdownToNotionBlocks('## Décisions\n\n- Budget **validé**\n1. Relancer\n\n---\n\nFin');
    expect(blocks.map((b) => b.type)).toEqual(['heading_2', 'bulleted_list_item', 'numbered_list_item', 'divider', 'paragraph']);
    expect(blocks[1].bulleted_list_item).toEqual({
      rich_text: [
        { type: 'text', text: { content: 'Budget ' } },
        { type: 'text', text: { content: 'validé' }, annotations: { bold: true } },
      ],
    });
  });

  it('splits text longer than the 2 000-character API limit', () => {
    const parts = toRichText([{ text: 'a'.repeat(4500), bold: false }]);
    expect(parts.map((p) => p.text.content.length)).toEqual([2000, 2000, 500]);
  });
});

describe('parseNotionId', () => {
  it('reads the id at the end of a Notion link', () => {
    expect(parseNotionId('https://www.notion.so/acme/Compte-rendu-9cc741698dd741048b36ed952ac44bd0?pvs=4')).toBe(
      '9cc74169-8dd7-4104-8b36-ed952ac44bd0'
    );
  });

  it('accepts a dashed id and rejects anything else', () => {
    expect(parseNotionId('9cc74169-8dd7-4104-8b36-ed952ac44bd0')).toBe('9cc74169-8dd7-4104-8b36-ed952ac44bd0');
    expect(parseNotionId('https://example.com/page')).toBeNull();
  });
});
