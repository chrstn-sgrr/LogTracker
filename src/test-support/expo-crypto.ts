// Stand-in for expo-crypto under vitest: the real module loads React Native,
// which node cannot parse. Node's Web Crypto is the same RFC 4122 v4 source.
export const randomUUID = (): string => globalThis.crypto.randomUUID();
export const getRandomValues = (array: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> =>
  globalThis.crypto.getRandomValues(array);
