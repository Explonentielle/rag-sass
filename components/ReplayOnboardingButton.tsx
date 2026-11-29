'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import OnboardingTour, { type OnboardingChatbot } from '@/components/OnboardingTour';

export default function ReplayOnboardingButton({
  organizationId,
  existingChatbots,
  autoOpen = false,
}: {
  organizationId: string;
  existingChatbots: OnboardingChatbot[];
  /** Ouvre la visite dès l'affichage (lien « Revoir la visite guidée » de la barre latérale). */
  autoOpen?: boolean;
}) {
  const [show, setShow] = useState(autoOpen);

  return (
    <>
      <Button type="button" variant="secondary" size="sm" onClick={() => setShow(true)}>
        Revoir la présentation
      </Button>
      {show && (
        <OnboardingTour
          organizationId={organizationId}
          existingChatbots={existingChatbots}
          onClose={() => setShow(false)}
        />
      )}
    </>
  );
}
