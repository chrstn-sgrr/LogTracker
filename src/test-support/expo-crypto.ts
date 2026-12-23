// Stand-in for expo-crypto under vitest: the real module loads React Native,
// which node cannot parse. Node's Web Crypto randomUUID is the same RFC 4122 v4 source.
export const randomUUID = (): string => globalThis.crypto.randomUUID();
