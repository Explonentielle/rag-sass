import { LogoMark } from '@/components/ui/Logo';

// Règlement européen sur l'IA, article 50 (roadmap V2 P0.1) : toujours affiché, jamais désactivable.
export default function AiDisclosure({ showBranding, className = '' }: { showBranding?: boolean; className?: string }) {
  return (
    <p className={`text-center text-xs text-slate-500 ${className}`}>
      Vous échangez avec un assistant IA
      {showBranding && (
        <>
          {' · '}Propulsé par{' '}
          <a href="/" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 align-bottom font-medium hover:text-slate-600">
            <LogoMark reduced className="h-3.5 w-3.5" />
            Corpus.ai
          </a>
        </>
      )}
    </p>
  );
}
