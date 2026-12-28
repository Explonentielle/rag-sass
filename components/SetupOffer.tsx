import { buttonClass } from '@/components/ui/Button';
import { SETUP_FEE, SETUP_FEE_INCLUDES, SETUP_FEE_TITLE } from '@/lib/billing/plans';

/** Mise en route en option (roadmap V2 P1.3), même encadré sur l'accueil et la page Abonnement. */
export default function SetupOffer({
  contactUrl,
  heading: Heading,
  buttonClassName = buttonClass('primary', 'md'),
}: {
  contactUrl: string;
  heading: 'h2' | 'h3';
  buttonClassName?: string;
}) {
  return (
    <div className="relative flex flex-col gap-6 rounded-[18px] border-2 border-brand-200 bg-white px-5 py-7 sm:px-7 md:flex-row md:items-center md:justify-between md:gap-10">
      <span className="absolute -top-3 left-5 rounded-full bg-brass-200 px-3 py-0.5 text-xs font-semibold text-brand-950 sm:left-7">
        En option
      </span>
      <div className="min-w-0">
        <Heading className="font-display text-xl font-extrabold tracking-[-0.02em] text-slate-900 sm:text-2xl">{SETUP_FEE_TITLE}</Heading>
        <p className="mt-1 text-[15px] leading-6 text-slate-600">
          S’ajoute à votre abonnement si vous préférez ne rien configurer vous-même.
        </p>
        <ul className="mt-4 space-y-2 text-[15px] leading-6 text-slate-700">
          {SETUP_FEE_INCLUDES.map((item) => (
            <li key={item} className="flex gap-2.5">
              <svg viewBox="0 0 24 24" className="mt-1 h-4 w-4 flex-shrink-0 text-success-700" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m5 12 5 5 9-10" />
              </svg>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-shrink-0 flex-col gap-4 border-t border-slate-200 pt-5 md:w-60 md:border-l md:border-t-0 md:pl-10 md:pt-0">
        <p className="font-display text-[40px] font-extrabold leading-none tracking-[-0.03em] text-slate-900">
          {SETUP_FEE}
          <span className="mt-1.5 block text-sm font-semibold tracking-normal text-slate-500">payés une seule fois</span>
        </p>
        <a href={contactUrl} target="_blank" rel="noopener noreferrer" className={buttonClassName}>
          Nous contacter
        </a>
      </div>
    </div>
  );
}
