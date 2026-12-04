import "server-only";

/**
 * Bunny Stream + Storage. Video never passes through Vercel: callers get short-lived signed
 * URLs and the browser or uploader talks to Bunny directly.
 *
 * Storage keys are immutable UUID paths, never game labels:
 *   finished files  `/{fixture_id}/{asset_id}.mp4`
 *   raw camera parts `raw/{fixture_id}/{part_file}` (uploaded before the joiner runs)
 */
export interface BunnyClient {
  /** Signed HLS playback URL for one Stream video, valid for `ttlSeconds`. */
  signedPlaybackUrl(videoId: string, ttlSeconds: number): Promise<string>;
  /** Signed one-off download URL for a Storage object. */
  signedDownloadUrl(storageKey: string, ttlSeconds: number, filename: string): Promise<string>;
  /** Signed upload target for a raw `_Part` file under `raw/{fixture_id}/`. */
  signedRawUploadUrl(fixtureId: string, partFile: string): Promise<string>;
}

export function storageKey(fixtureId: string, assetId: string): string {
  return `${fixtureId}/${assetId}.mp4`;
}

export function rawPartKey(fixtureId: string, partFile: string): string {
  if (!/^[A-Za-z0-9_.-]+$/.test(partFile)) throw new Error(`bad part file name "${partFile}"`);
  return `raw/${fixtureId}/${partFile}`;
}
