"use client";

import { useEffect, useState } from "react";

export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!blob) return;
    let cancelled = false;
    const created = URL.createObjectURL(blob);
    queueMicrotask(() => {
      if (!cancelled) {
        setEntry({ blob, url: created });
      }
    });
    return () => {
      cancelled = true;
      URL.revokeObjectURL(created);
    };
  }, [blob]);

  return blob && entry?.blob === blob ? entry.url : null;
}
