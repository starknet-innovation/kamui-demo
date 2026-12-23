// A sensible screen for private data in a public config: names that suggest a secret, and values
// shaped like keys or tokens. Public identifiers (felts, URLs, OAuth client ids) pass.

const SECRET_NAME = /secret|token|private|passw|api[-_]?key|credential|mnemonic|seed/i;

const SECRET_VALUE: [string, RegExp][] = [
  ['PEM key', /-----BEGIN [A-Z ]*(PRIVATE|RSA|EC) KEY-----/],
  ['JWT', /^eyJ[\w-]+\.[\w-]+\.[\w-]*$/],
  ['Google API key', /AIza[\w-]{35}/],
  ['Google OAuth client secret', /GOCSPX-/],
  ['AWS access key', /\b(AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['Stripe-style key', /\b(sk|rk)_(live|test)_\w+/],
  ['URL with credentials', /^[a-z]+:\/\/[^/\s:@]+:[^/\s@]+@/i],
];

/** A long opaque token: 32+ chars of base64/base64url/alnum that is not 0x-hex (felts are public). */
const OPAQUE = /^(?!0x)[A-Za-z0-9+/_=-]{32,}$/;

export function findSecretLookingFields(value: unknown, path = ''): string[] {
  const found: string[] = [];
  if (value !== null && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      const childPath = path ? `${path}.${key}` : key;
      // The public config check pins the root sweepTokens field to public contract addresses.
      if (childPath !== 'sweepTokens' && SECRET_NAME.test(key)) found.push(`${childPath}: name looks private`);
      found.push(...findSecretLookingFields(child, childPath));
    }
  } else if (typeof value === 'string') {
    for (const [label, pattern] of SECRET_VALUE) if (pattern.test(value)) found.push(`${path}: value looks like a ${label}`);
    if (OPAQUE.test(value)) found.push(`${path}: value looks like an opaque token (${value.length} chars)`);
  }
  return found;
}
