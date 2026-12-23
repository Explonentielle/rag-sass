import { describe, it, expect } from 'vitest';
import { listCapabilities, type CapabilityInput } from '@/lib/chat/corpusCapabilities';

const base: CapabilityInput = {
  use_case: 'site_widget',
  use_documents: true,
  allow_email_tool: false,
  allow_task_creation: false,
  use_ai_indexing: false,
  source_refresh: 'off',
  allow_lead_qualification: true,
  lead_webhook_url: null,
  allow_visitor_uploads: false,
  analyze_visitor_files: false,
  calendar_provider: null,
  generated_auto_memory: false,
  allow_document_generation: true,
  generated_auto_email: null,
};

const ids = (input: CapabilityInput) => listCapabilities(input, 'pme').map((c) => c.id);

describe('listCapabilities', () => {
  it('lists the visitor-facing capabilities only for a public corpus', () => {
    expect(ids(base)).toContain('lead_qualification');
    expect(ids(base)).not.toContain('tasks');
    expect(ids({ ...base, use_case: 'second_cerveau' })).not.toContain('lead_qualification');
    expect(ids({ ...base, use_case: 'second_cerveau' })).toContain('tasks');
  });

  it('shows extraction and export for an analyzer, without the chat-only capabilities', () => {
    const analyzer = ids({ ...base, use_case: 'paperwork_digitizer' });
    expect(analyzer).toEqual(expect.arrayContaining(['extraction', 'export']));
    // Un analyseur répond toujours à partir de ses documents : pas de réglage « documents ».
    expect(analyzer).not.toContain('documents');
    expect(analyzer).not.toContain('email');
  });

  it('reflects what is turned on', () => {
    const caps = listCapabilities({ ...base, allow_lead_qualification: false, source_refresh: 'weekly' }, 'pme');
    expect(caps.find((c) => c.id === 'lead_qualification')?.status).toBe('inactive');
    expect(caps.find((c) => c.id === 'source_refresh')?.status).toBe('active');
  });

  it('sets the visitor options and product cards directly in the Capabilities tab', () => {
    const caps = listCapabilities({ ...base, allow_visitor_uploads: true, show_product_cards: false }, 'pme');
    for (const id of ['visitor_uploads', 'visitor_file_reading', 'visitor_dictation', 'product_cards']) {
      expect(caps.find((c) => c.id === id)?.tab).toBeNull();
    }
    expect(caps.find((c) => c.id === 'visitor_uploads')?.status).toBe('active');
    expect(caps.find((c) => c.id === 'product_cards')?.status).toBe('inactive');
    expect(listCapabilities(base, 'pme').find((c) => c.id === 'product_cards')?.status).toBe('active');
    expect(listCapabilities(base, 'solo').find((c) => c.id === 'product_cards')?.status).toBe('locked');
    expect(ids({ ...base, use_case: 'second_cerveau' })).not.toContain('product_cards');
  });

  it('locks premium capabilities below their plan, whatever the stored flag', () => {
    const caps = listCapabilities({ ...base, analyze_visitor_files: true }, 'solo');
    expect(caps.find((c) => c.id === 'visitor_file_reading')?.status).toBe('locked');
    expect(caps.find((c) => c.id === 'webhook')?.status).toBe('locked');
  });

  it('names the lowest plan that includes a locked capability', () => {
    const caps = listCapabilities(base, 'free');
    expect(caps.find((c) => c.id === 'calendar')?.requiredPlan).toBe('solo');
    expect(caps.find((c) => c.id === 'webhook')?.requiredPlan).toBe('pme');
    expect(listCapabilities(base, 'pme').find((c) => c.id === 'webhook')?.requiredPlan).toBeUndefined();
  });
});
