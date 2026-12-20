// What is read of a Myriad figure's package before its player is loaded (modelCheck.ts checks an import with it).

/** the playback document in a package's JSON: a rig manifest holds it in anime25dPlayback; a bare one is it */
export function playbackIn(json: unknown): unknown {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null
  const held = (json as { anime25dPlayback?: unknown }).anime25dPlayback
  return held ?? ((json as { kind?: unknown; layers?: unknown }).layers ? json : null)
}
