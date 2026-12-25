// The address of a file of public/ that changes under the same name: see tools/public-hashes.ts.
declare const __PUBLIC_HASHES__: Record<string, string>;

const HASHES: Record<string, string> =
  typeof __PUBLIC_HASHES__ === 'object' ? __PUBLIC_HASHES__ : {};

export const publicUrl = (url: string): string => (HASHES[url] ? `${url}?c=${HASHES[url]}` : url);
