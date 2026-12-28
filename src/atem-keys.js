// The keys on an ATEM that could carry Dryfly's fill and key: its downstream keys and each M/E's upstream keys,
// named as the switcher's panel names them, and whether the one Dryfly uses is on air.
// A key's id: "dsk:<index>" or "usk:<M/E index>:<key index>", all from 0.

/** Every key the switcher has: [{ id, name }]. */
function keysOf(state) {
  const video = state?.video ?? {};
  const mes = (video.mixEffects ?? []).map((me, m) => [me, m]).filter(([me]) => me);
  const several = mes.length > 1;
  return [
    ...(video.downstreamKeyers ?? []).flatMap((dsk, d) => (dsk ? [{ id: `dsk:${d}`, name: `DSK ${d + 1}` }] : [])),
    ...mes.flatMap(([me, m]) => (me.upstreamKeyers ?? []).flatMap((usk, k) => (usk ? [{ id: `usk:${m}:${k}`, name: `${several ? `M/E ${m + 1} ` : ""}Key ${k + 1}` }] : []))),
  ];
}

/** Whether the key with that id is on air: true, false, or null when the switcher has no such key. */
function keyOnAir(state, id) {
  const [kind, a, b] = String(id).split(":");
  const video = state?.video ?? {};
  const key = kind === "dsk" ? video.downstreamKeyers?.[a] : kind === "usk" ? video.mixEffects?.[a]?.upstreamKeyers?.[b] : null;
  return key ? Boolean(key.onAir) : null;
}

module.exports = { keysOf, keyOnAir };
