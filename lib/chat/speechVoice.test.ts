import { describe, expect, it } from 'vitest';
import { pickSpeechVoice, type VoiceLike } from './speechVoice';

const voice = (name: string, lang = 'fr-FR', extra: Partial<VoiceLike> = {}): VoiceLike => ({
  name,
  lang,
  localService: true,
  default: false,
  ...extra,
});

describe('pickSpeechVoice (roadmap V2 P6.10)', () => {
  it('prefers a natural voice over the old Windows desktop voice', () => {
    const hortense = voice('Microsoft Hortense - French (France)', 'fr-FR', { default: true });
    const denise = voice('Microsoft Denise Online (Natural) - French (France)', 'fr-FR', { localService: false });
    expect(pickSpeechVoice([hortense, denise])).toBe(denise);
  });

  it('prefers the Google voice of Chrome over a plain system voice', () => {
    const thomas = voice('Thomas');
    const google = voice('Google français');
    expect(pickSpeechVoice([thomas, google])).toBe(google);
  });

  it('prefers French from France over another French variant of the same kind', () => {
    const canada = voice('Amélie', 'fr-CA');
    const france = voice('Thomas', 'fr-FR');
    expect(pickSpeechVoice([canada, france])).toBe(france);
  });

  it('ignores voices that are not French', () => {
    const english = voice('Microsoft Aria Online (Natural) - English (United States)', 'en-US');
    expect(pickSpeechVoice([english])).toBeNull();
    expect(pickSpeechVoice([])).toBeNull();
  });

  it('accepts the underscore form some Android browsers give', () => {
    const android = voice('French France', 'fr_FR');
    expect(pickSpeechVoice([android])).toBe(android);
  });
});
