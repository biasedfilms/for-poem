const plain = value => value !== null && typeof value === 'object'
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

export async function encodeStored(value) {
  if (value instanceof Blob) {
    return { $forPoemBinary: 1, type: value.type, bytes: await value.arrayBuffer() };
  }
  if (Array.isArray(value)) return Promise.all(value.map(encodeStored));
  if (plain(value)) {
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await encodeStored(item)])));
  }
  return value;
}

export function decodeStored(value) {
  if (Array.isArray(value)) return value.map(decodeStored);
  if (plain(value)) {
    if (Object.keys(value).length === 3 && value.$forPoemBinary === 1
      && typeof value.type === 'string' && value.bytes instanceof ArrayBuffer) {
      return new Blob([value.bytes], { type: value.type });
    }
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decodeStored(item)]));
  }
  return value;
}
