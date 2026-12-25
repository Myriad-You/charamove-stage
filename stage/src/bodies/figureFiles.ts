// What is read of a Charamove figure's package before its player is loaded (modelCheck.ts checks an import with it).

/** the playback document in a package's JSON: a rig manifest holds it in anime25dPlayback; a bare one is it */
export function playbackIn(json: unknown): unknown {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null
  const held = (json as { anime25dPlayback?: unknown }).anime25dPlayback
  return held ?? ((json as { kind?: unknown; layers?: unknown }).layers ? json : null)
}

/** the version of a playback written for a later player than one that reads `versions`; null when it isn't one */
export function newerPlayback(playback: unknown, versions: readonly number[]): number | null {
  const version = (playback as { version?: unknown } | null)?.version
  return typeof version === 'number' && version > Math.max(...versions) ? version : null
}
