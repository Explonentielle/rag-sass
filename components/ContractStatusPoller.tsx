'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { pollDocumentUntilDone } from '@/lib/documents/clientDocumentUpload';

const POLL_TIMEOUT_MS = 5 * 60 * 1000;

// Renders nothing: mounted while a document is still 'pending'/'processing'
// by AnalysisTab in app/dashboard/chatbots/[id]/_tabs/UseTab.tsx (one instance per
// pending document, docs/roadmap.md item 24), polls its status (same
// pattern as components/DocumentUploader.tsx) and refreshes the server page
// once it's done, which picks up both the new status and whatever field
// extraction was attempted alongside it (documents.extracted_fields, set by
// lib/rag/ingest.ts before the document flips to 'indexed', see
// processDocument's Promise.all).
export default function ContractStatusPoller({ documentId }: { documentId: string }) {
  const router = useRouter();
  const startedRef = useRef(false);

  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    // Intervalle croissant, une requête par tour (lib/documents/statusPolling.ts).
    pollDocumentUntilDone(documentId, Date.now() + POLL_TIMEOUT_MS, () => router.refresh());
  }, [documentId, router]);

  return null;
}
