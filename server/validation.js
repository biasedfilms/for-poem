import { contentAssets, safeExternalLink } from '../src/services/content-format.js';

export class ApiError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export function requireValue(condition, status = 400, code = 'invalid_input') {
  if (!condition) throw new ApiError(status, code);
}

export function exactKeys(value, required, optional = []) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value)
    && required.every((key) => Object.hasOwn(value, key))
    && Object.keys(value).every((key) => required.includes(key) || optional.includes(key)));
}

export const visibilityValues = ['public', 'recipient'];
export const contentTypes = ['letter', 'surprise'];
export const identifier = /^[a-zA-Z0-9_-]{22}$/u;

export function canonical64(value, min, max = min) {
  if (typeof value !== 'string' || value.length > Math.ceil(max * 4 / 3) || !/^[A-Za-z0-9_-]+$/u.test(value)) return false;
  const buffer = Buffer.from(value, 'base64url');
  return buffer.length >= min && buffer.length <= max && buffer.toString('base64url') === value;
}

function boundedText(value, limit) {
  requireValue(typeof value === 'string' && value.length <= limit && value.trim() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value));
  return value.trim();
}

export function cleanContent(value, { allowEmpty = false } = {}) {
  requireValue(exactKeys(value, ['type', 'visibility', 'locales']));
  requireValue(contentTypes.includes(value.type) && visibilityValues.includes(value.visibility));
  requireValue(exactKeys(value.locales, [], ['en', 'id']) && (allowEmpty || Object.keys(value.locales).length > 0));
  const locales = {};
  for (const [locale, body] of Object.entries(value.locales)) {
    requireValue(exactKeys(body, ['title', 'blocks']) && Array.isArray(body.blocks) && body.blocks.length > 0 && body.blocks.length <= 24);
    const blocks = body.blocks.map((block) => {
      requireValue(block && typeof block.type === 'string');
      switch (block.type) {
        case 'text':
        case 'paragraph':
          requireValue(exactKeys(block, ['type', 'text']));
          return { type: block.type, text: boundedText(block.text, 6000) };
        case 'link': {
          requireValue(exactKeys(block, ['type', 'label', 'url']));
          const url = safeExternalLink(block.url);
          requireValue(url);
          return { type: 'link', label: boundedText(block.label, 100), url };
        }
        case 'illustration':
        case 'melody':
          requireValue(exactKeys(block, ['type', 'id']));
          requireValue(contentAssets[block.type === 'illustration' ? 'illustrations' : 'melodies'].includes(block.id));
          return { type: block.type, id: block.id };
        default:
          throw new ApiError(400, 'unsupported_block');
      }
    });
    requireValue(blocks.reduce((length, block) => length + (block.text?.length ?? 0), 0) <= 12000);
    locales[locale] = { title: boundedText(body.title, 120), blocks };
  }
  return { type: value.type, visibility: value.visibility, locales };
}

export function validateEnvelope(value, revision) {
  requireValue(exactKeys(value, ['schemaVersion', 'algorithm', 'iv', 'ciphertext', 'revision']));
  requireValue(value.schemaVersion === 1 && value.algorithm === 'AES-GCM' && value.revision === revision);
  requireValue(Number.isSafeInteger(revision) && revision > 0 && revision < 1000000);
  requireValue(canonical64(value.iv, 12) && canonical64(value.ciphertext, 17, 256 * 1024));
  return value;
}

export function matchRevision(request) {
  const value = request.headers.get('if-match') ?? '';
  requireValue(/^"\d{1,6}"$/u.test(value), 400, 'missing_revision');
  return Number(value.slice(1, -1));
}
