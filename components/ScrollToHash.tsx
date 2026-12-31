'use client';

import { useEffect } from 'react';

/** Contenu affiché en différé : l'ancre de l'adresse n'existait pas encore quand la page s'est ouverte. */
export default function ScrollToHash() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return null;
}
