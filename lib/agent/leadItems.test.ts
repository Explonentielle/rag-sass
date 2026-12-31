import { describe, expect, it } from 'vitest';
import type { Lead } from '@/lib/agent/leadRecords';
import { idsByCorpus, isToContact, toLeadItem } from './leadItems';

const lead = (over: Partial<Lead>): Lead => ({ id: 'l1', kind: 'qualified', score: 'chaud', summary: 'Vélo', contact: '', createdAt: '2026-12-30T10:00:00Z', conversationId: 'v1', card: null, status: 'nouveau', crmSentAt: null, editable: true, ...over });

describe('toLeadItem', () => {
  it('is reachable with contact details or a callback request, not otherwise', () => {
    expect(toLeadItem(lead({}), 'c1')).toMatchObject({ chatbotId: 'c1', level: 'chaud', reachable: false });
    expect(toLeadItem(lead({ contact: 'marie@exemple.fr' }), 'c1').reachable).toBe(true);
    expect(toLeadItem(lead({ kind: 'callback', score: null }), 'c1')).toMatchObject({ level: 'callback', reachable: true });
  });

  it('prefers what the team wrote, and stops asking to contact someone already contacted', () => {
    const card = { name: 'Marie', company: 'Atelier M', email: 'marie@exemple.fr', phone: '', note: '' };
    const item = toLeadItem(lead({ card, status: 'contacte' }), 'c1');
    expect(item).toMatchObject({ name: 'Marie, Atelier M', contact: 'marie@exemple.fr', reachable: true });
    expect(isToContact(item)).toBe(false);
    expect(isToContact({ ...item, status: 'nouveau' })).toBe(true);
  });

  it('counts an unrated visitor as cold', () => {
    expect(toLeadItem(lead({ score: null }), 'c1').level).toBe('froid');
  });
});

describe('idsByCorpus', () => {
  it('splits a selection by corpus and ignores an unknown line', () => {
    const items = [{ id: 'a', chatbotId: 'c1' }, { id: 'b', chatbotId: 'c2' }, { id: 'c', chatbotId: 'c1' }];
    expect(idsByCorpus(items, ['a', 'b', 'c', 'x'])).toEqual([['c1', ['a', 'c']], ['c2', ['b']]]);
  });
});
