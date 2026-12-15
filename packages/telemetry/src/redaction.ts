const REDACTED_VALUE = '[REDACTED]';

const SENSITIVE_KEY_PATTERN =
  /^(api[-_]?key|secret|token|password|passwd|pwd|authorization|auth[-_]?header|credential|private[-_]?key|access[-_]?key)$/i;

const CREDENTIAL_VALUE_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bsk-ant-[A-Za-z0-9_-]{16,}\b/g,
  /\bghp_[A-Za-z0-9]{20,}\b/g,
  /\bgho_[A-Za-z0-9]{20,}\b/g,
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]{12,}\b/gi,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
];

/**
 * Redacts common secret and credential patterns from a log message string.
 */
export function redactString(input: string): string {
  let output = input;
  for (const pattern of CREDENTIAL_VALUE_PATTERNS) {
    output = output.replace(pattern, REDACTED_VALUE);
  }
  return output;
}

function redactUnknown(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') {
    return redactString(value);
  }

  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactUnknown(item, seen));
  }

  const record = value as Record<string, unknown>;
  const sanitized: Record<string, unknown> = {};
  for (const [key, entryValue] of Object.entries(record)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = REDACTED_VALUE;
    } else {
      sanitized[key] = redactUnknown(entryValue, seen);
    }
  }
  return sanitized;
}

/**
 * Deep-clones and redacts sensitive keys and credential patterns from structured metadata.
 */
export function redactMetadata(
  metadata: Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (metadata === undefined) {
    return undefined;
  }
  const seen = new WeakSet<object>();
  return redactUnknown(metadata, seen) as Record<string, unknown>;
}
