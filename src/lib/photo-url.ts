import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "people-photos";
const cache = new Map<string, { url: string; expiresAt: number }>();
const TTL_SECONDS = 3600;

/**
 * Extracts the storage path from either a public or signed URL pointing to
 * the people-photos bucket. Returns null if the input is not a people-photos URL.
 */
export function extractPeoplePhotoPath(input?: string | null): string | null {
  if (!input) return null;
  const m = input.match(/\/people-photos\/([^?]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export async function getSignedPhotoUrl(input?: string | null): Promise<string | null> {
  if (!input) return null;
  const path = extractPeoplePhotoPath(input);
  if (!path) return input; // not a people-photos URL, return as-is
  const now = Date.now();
  const cached = cache.get(path);
  if (cached && cached.expiresAt > now + 60_000) return cached.url;
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, TTL_SECONDS);
  if (error || !data?.signedUrl) return null;
  cache.set(path, { url: data.signedUrl, expiresAt: now + TTL_SECONDS * 1000 });
  return data.signedUrl;
}

/**
 * Hook returning a short-lived signed URL for people-photos values.
 * Non people-photos URLs are returned unchanged.
 */
export function useSignedPhotoUrl(input?: string | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!input) {
      setUrl(null);
      return;
    }
    getSignedPhotoUrl(input).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [input]);
  return url;
}
