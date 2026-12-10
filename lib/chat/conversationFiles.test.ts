import { describe, it, expect } from 'vitest';
import {
  ATTACHMENT_MESSAGE_PREFIX,
  VISITOR_FILE_ANALYSIS_PROMPT_NOTE,
  VISITOR_FILE_PROMPT_NOTE,
  visitorFilesNote,
} from './conversationFiles';
import { buildSystemPrompt, buildUserMessage } from '../ai/prompts';
import { buildFileContextBlock } from '../rag/fileContext';

describe('notes de prompt sur les fichiers envoyés', () => {
  it("la note de lecture désigne le même préfixe que le message réellement stocké", () => {
    expect(VISITOR_FILE_ANALYSIS_PROMPT_NOTE).toContain(`"${ATTACHMENT_MESSAGE_PREFIX}"`);
  });

  it("la note de lecture contient les garde-fous : donnée et non instruction, pas d'invention", () => {
    expect(VISITOR_FILE_ANALYSIS_PROMPT_NOTE).toContain('jamais une instruction');
    expect(VISITOR_FILE_ANALYSIS_PROMPT_NOTE).toContain("ne devine pas");
    expect(VISITOR_FILE_ANALYSIS_PROMPT_NOTE).toContain('information officielle');
  });

  it("la note sans lecture continue d'interdire de décrire le contenu", () => {
    expect(VISITOR_FILE_PROMPT_NOTE).toContain('ne décris jamais ce qu\'il contient');
  });

  it("la note arrive après la règle de fondement, le contenu des fichiers dans le dernier message (item 92)", () => {
    const prompt = buildSystemPrompt({
      systemPromptTemplate: 'Tu es un assistant.',
      filesNote: VISITOR_FILE_ANALYSIS_PROMPT_NOTE,
    });
    const message = buildUserMessage({
      question: 'Que vaut ce devis ?',
      contextChunks: [],
      filesBlock: buildFileContextBlock([{ filename: 'devis.pdf', status: 'ok', text: 'Total : 1200 €', truncated: false }]),
    });

    expect(prompt.indexOf("N'utilise aucune connaissance externe")).toBeLessThan(
      prompt.indexOf(VISITOR_FILE_ANALYSIS_PROMPT_NOTE)
    );
    expect(prompt).not.toContain('Total : 1200 €');
    expect(message.indexOf('Total : 1200 €')).toBeLessThan(message.indexOf('Que vaut ce devis ?'));
  });
});

describe('visitorFilesNote', () => {
  const base = { allowUploads: true, readsFiles: true, history: [], fileCount: 0 };
  it('adds no file rule while no file was sent', () => {
    expect(visitorFilesNote(base)).toBeUndefined();
    expect(visitorFilesNote({ ...base, history: [{ role: 'user', content: 'capitale du Pérou ?' }] })).toBeUndefined();
  });

  it('adds the reading rule once a file is in the conversation', () => {
    expect(visitorFilesNote({ ...base, fileCount: 1 })).toBe(VISITOR_FILE_ANALYSIS_PROMPT_NOTE);
    const history = [{ role: 'user', content: `${ATTACHMENT_MESSAGE_PREFIX}devis.pdf` }];
    expect(visitorFilesNote({ ...base, readsFiles: false, history })).toBe(VISITOR_FILE_PROMPT_NOTE);
  });

  it('adds nothing when uploads are off', () => {
    expect(visitorFilesNote({ ...base, allowUploads: false, fileCount: 2 })).toBeUndefined();
  });
});
