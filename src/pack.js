// The learner's record as stored in Firestore: gzip-compressed JSON in one field.
// Stored field by field, every number of every card gets two index entries, and Firestore refuses documents with more
// than 40,000 of them (about 1,500 reviewed cards). Compressed, 4,000 cards also stay far below the 1 MiB document limit.
// v: 3 on purpose: app versions from before this change don't read such a record as an empty one.
export const PACKED = 3;
const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export const pack = (S) => pipe(new TextEncoder().encode(JSON.stringify(S)), new CompressionStream("gzip"));
export const unpack = async (bytes) => JSON.parse(new TextDecoder().decode(await pipe(bytes, new DecompressionStream("gzip"))));
/** Reads a stored record, compressed or in the old field-by-field form. `z` is a Firestore Bytes (browser) or a Buffer (server). */
export async function readRecord(d) {
  if (!d || d.v !== PACKED) return d || null;
  return unpack(d.z.toUint8Array ? d.z.toUint8Array() : new Uint8Array(d.z));
}
