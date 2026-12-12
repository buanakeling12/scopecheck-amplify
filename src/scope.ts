/**
 * ScopeCheck engine — pure, client-side scope matching for bug bounty hunters.
 *
 * Semantics (deliberately strict: when in doubt, the answer is AMBIGUOUS,
 * never a guessed IN SCOPE):
 *
 * Rules, one per line:
 *   example.com                    bare host: any scheme, any port, any path,
 *                                  exact host only (no subdomains)
 *   *.example.com                  wildcard: any subdomain at any depth,
 *                                  but NOT the apex (example.com itself)
 *   https://example.com            URL rule: that scheme, default port only
 *   https://example.com:8443/app   URL rule: scheme + explicit port + path
 *   example.com/app                host + path prefix, any scheme/port
 *   *.example.com/admin            wildcard host + path prefix
 *   !internal.example.com          exclusion (out-of-scope carve-out)
 *   # comment                      ignored, as are blank lines
 *
 * Matching rules:
 * - Path rules are prefix matches on a path-segment boundary:
 *   /api matches /api and /api/users, never /apixyz.
 * - A rule with a scheme only matches that scheme (http != https).
 * - A target typed without a scheme cannot prove scheme/port rules, so a
 *   host match against such a rule is "possible" -> AMBIGUOUS, not IN.
 * - Exclusions beat inclusions only when they are at least as specific.
 *   Equal-specificity in/out conflicts are AMBIGUOUS (ask the program).
 * - A malformed rule line blocks a confident OUT OF SCOPE verdict, because
 *   the broken rule might have been the one covering the target.
 * - Hostnames are normalized through the URL constructor, so IDN names and
 *   their punycode forms (münchen.de vs xn--mnchen-3ya.de) match, case and
 *   a trailing dot are ignored.
 */

export type Verdict = 'IN_SCOPE' | 'OUT_OF_SCOPE' | 'AMBIGUOUS';

export type RuleStatus = 'match' | 'possible' | 'no-match' | 'invalid';

export interface ParsedTarget {
  raw: string;
  /** Normalized (punycode, lowercase, no trailing dot) hostname. */
  host: string;
  /** Scheme as typed, or null when the user omitted it. */
  scheme: 'http' | 'https' | null;
  /** Explicit port as typed, or null. */
  explicitPort: number | null;
  /** explicitPort, else the scheme default, else null (unknown). */
  effectivePort: number | null;
  path: string;
  isWildcard: boolean;
  warnings: string[];
}

export interface ParsedRule {
  raw: string;
  line: number;
  exclusion: boolean;
  wildcard: boolean;
  /** Normalized host; for wildcards this is the base domain. */
  host: string;
  scheme: 'http' | 'https' | null;
  explicitPort: number | null;
  /** Port this rule allows: explicit, else scheme default, else null = any. */
  allowedPort: number | null;
  /** Normalized path prefix, or null = any path. */
  pathPrefix: string | null;
}

export interface RuleResult {
  raw: string;
  line: number;
  exclusion: boolean;
  status: RuleStatus;
  /** Higher = more specific. Only meaningful for match/possible. */
  specificity: number;
  reasons: string[];
}

export interface ScopeResult {
  verdict: Verdict;
  summary: string;
  target: ParsedTarget | null;
  rules: RuleResult[];
  /** Problems with the inputs themselves (empty target, bad format, ...). */
  errors: string[];
  warnings: string[];
}

const DEFAULT_PORT: Record<'http' | 'https', number> = { http: 80, https: 443 };

/** Normalize a hostname via the URL constructor (IDN -> punycode, lowercase). */
function normalizeHost(host: string): string | null {
  const trimmed = host.trim().replace(/\.$/, '');
  if (!trimmed) return null;
  try {
    // Bracketed IPv6 keeps its brackets in .hostname in some engines; strip.
    const parsed = new URL(`https://${trimmed}/`);
    const name = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
    return name || null;
  } catch {
    return null;
  }
}

function isIpv4(host: string): boolean {
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

function isValidHostShape(host: string): boolean {
  if (host === 'localhost') return true;
  if (isIpv4(host)) return host.split('.').every((o) => Number(o) <= 255);
  if (host.includes(':')) return true; // IPv6 literal, URL constructor validated it
  // DNS name: labels of letters/digits/hyphens, at least one dot.
  return /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host);
}

/** Split "authority" into host + explicit port, handling [IPv6]:port. */
function splitAuthority(authority: string): { host: string; port: number | null } | null {
  if (authority.startsWith('[')) {
    const close = authority.indexOf(']');
    if (close === -1) return null;
    const host = authority.slice(0, close + 1);
    const rest = authority.slice(close + 1);
    if (rest === '') return { host, port: null };
    if (!/^:\d+$/.test(rest)) return null;
    return { host, port: Number(rest.slice(1)) };
  }
  const match = /^([^:]+)(?::(\d+))?$/.exec(authority);
  if (!match) return null;
  return { host: match[1], port: match[2] ? Number(match[2]) : null };
}

interface SplitInput {
  scheme: 'http' | 'https' | null;
  unsupportedScheme: string | null;
  host: string;
  explicitPort: number | null;
  path: string;
  hasUserinfo: boolean;
}

/**
 * Parse "host", "host:port/path", "https://host:port/path" style input.
 * The explicit port is read from the raw text because the URL constructor
 * silently drops default ports (https://x:443 -> port "").
 */
function splitInput(input: string): SplitInput | { error: string } {
  let rest = input.trim();
  if (!rest) return { error: 'Input is empty.' };
  if (/\s/.test(rest)) return { error: `"${input}" contains spaces — enter a single host or URL.` };

  let scheme: 'http' | 'https' | null = null;
  let unsupportedScheme: string | null = null;
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(rest);
  if (schemeMatch) {
    const s = schemeMatch[1].toLowerCase();
    if (s === 'http' || s === 'https') scheme = s;
    else unsupportedScheme = s;
    rest = rest.slice(schemeMatch[0].length);
  }

  // Strip query/fragment for scope purposes; they never widen scope.
  rest = rest.split(/[?#]/)[0];

  const slash = rest.indexOf('/');
  const authority = slash === -1 ? rest : rest.slice(0, slash);
  const path = slash === -1 ? '/' : rest.slice(slash) || '/';
  if (!authority) return { error: `"${input}" has no host.` };

  let hasUserinfo = false;
  let hostPort = authority;
  if (authority.includes('@')) {
    hasUserinfo = true;
    hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  }

  const split = splitAuthority(hostPort);
  if (!split) return { error: `"${input}" has a malformed host/port.` };
  if (split.port !== null && (split.port < 1 || split.port > 65535)) {
    return { error: `Port ${split.port} in "${input}" is out of range (1-65535).` };
  }

  const host = normalizeHost(split.host);
  if (!host) return { error: `"${split.host}" is not a valid hostname.` };

  return { scheme, unsupportedScheme, host, explicitPort: split.port, path, hasUserinfo };
}

function normalizePathPrefix(path: string): string | null {
  if (!path || path === '/') return null;
  // /api/ and /api mean the same prefix here.
  return path.replace(/\/+$/, '') || null;
}

export function parseTarget(input: string): { target: ParsedTarget } | { error: string } {
  const raw = input.trim();
  if (!raw) return { error: 'Enter a target URL or host to check.' };

  const isWildcard = raw.startsWith('*.') || raw.includes('://*.');
  const cleaned = raw.replace('://*.', '://').replace(/^\*\./, '');
  const split = splitInput(cleaned);
  if ('error' in split) return { error: split.error };
  if (split.unsupportedScheme) {
    return {
      error: `Scheme "${split.unsupportedScheme}://" is not http/https — ScopeCheck only evaluates web scope. Ask the program about non-web assets.`,
    };
  }
  if (!isValidHostShape(split.host)) {
    return { error: `"${split.host}" does not look like a valid domain or IP address.` };
  }

  const warnings: string[] = [];
  if (split.hasUserinfo) {
    warnings.push('Target contains userinfo (user@host); scope was judged on the host after the "@".');
  }
  if (split.scheme === null) {
    warnings.push('Target has no scheme, so scheme/port-restricted rules cannot be fully verified.');
  }

  return {
    target: {
      raw,
      host: split.host,
      scheme: split.scheme,
      explicitPort: split.explicitPort,
      effectivePort:
        split.explicitPort ?? (split.scheme ? DEFAULT_PORT[split.scheme] : null),
      path: split.path,
      isWildcard,
      warnings,
    },
  };
}

export function parseRule(
  rawLine: string,
  line: number,
): { rule: ParsedRule } | { error: string } {
  let text = rawLine.trim();
  // Inline comment: "example.com # production"
  const commentAt = text.search(/\s#/);
  if (commentAt !== -1) text = text.slice(0, commentAt).trim();

  let exclusion = false;
  if (text.startsWith('!')) {
    exclusion = true;
    text = text.slice(1).trim();
    if (!text) return { error: 'Exclusion "!" with nothing after it.' };
  }

  let wildcard = false;
  const wildcardAt = text.includes('://*.') ? text.indexOf('://*.') + 3 : text.startsWith('*.') ? 0 : -1;
  if (wildcardAt !== -1) {
    wildcard = true;
    text = text.slice(0, wildcardAt) + text.slice(wildcardAt + 2);
  } else if (text.includes('*')) {
    return { error: `Wildcard must be written as "*.example.com" (got "${rawLine.trim()}").` };
  }

  const split = splitInput(text);
  if ('error' in split) return { error: split.error };
  if (split.unsupportedScheme) {
    return { error: `Scheme "${split.unsupportedScheme}://" is not http/https; rule ignored as unparseable.` };
  }
  if (split.hasUserinfo) return { error: 'Rules must not contain userinfo (user@host).' };
  if (!isValidHostShape(split.host)) {
    return { error: `"${split.host}" does not look like a valid domain or IP address.` };
  }
  if (wildcard && (isIpv4(split.host) || split.host.includes(':') || split.host === 'localhost')) {
    return { error: 'Wildcard rules cannot apply to IP addresses or localhost.' };
  }
  if (wildcard && !split.host.includes('.')) {
    return { error: `Wildcard base "${split.host}" is too broad — it needs a registrable domain like "*.example.com".` };
  }

  return {
    rule: {
      raw: rawLine.trim(),
      line,
      exclusion,
      wildcard,
      host: split.host,
      scheme: split.scheme,
      explicitPort: split.explicitPort,
      allowedPort: split.explicitPort ?? (split.scheme ? DEFAULT_PORT[split.scheme] : null),
      pathPrefix: normalizePathPrefix(split.path),
    },
  };
}

function hostMatches(rule: ParsedRule, targetHost: string): { ok: boolean; reason: string } {
  if (rule.wildcard) {
    if (targetHost === rule.host) {
      return {
        ok: false,
        reason: `Wildcard "*.${rule.host}" covers subdomains only — the apex "${rule.host}" itself is not covered.`,
      };
    }
    if (targetHost.endsWith(`.${rule.host}`)) {
      return { ok: true, reason: `"${targetHost}" is a subdomain of "*.${rule.host}".` };
    }
    return { ok: false, reason: `"${targetHost}" is not a subdomain of "*.${rule.host}".` };
  }
  if (targetHost === rule.host) {
    return { ok: true, reason: `Exact host match: "${rule.host}".` };
  }
  if (targetHost.endsWith(`.${rule.host}`)) {
    return {
      ok: false,
      reason: `Rule "${rule.host}" is an exact host — it does not cover subdomain "${targetHost}".`,
    };
  }
  return { ok: false, reason: `Host "${targetHost}" != rule host "${rule.host}".` };
}

function evaluateRule(rule: ParsedRule, target: ParsedTarget): RuleResult {
  const reasons: string[] = [];
  const host = hostMatches(rule, target.host);
  reasons.push(host.reason);
  if (!host.ok) {
    return { raw: rule.raw, line: rule.line, exclusion: rule.exclusion, status: 'no-match', specificity: 0, reasons };
  }

  let possible = false;
  let failed = false;

  // Scheme
  if (rule.scheme) {
    if (target.scheme === null) {
      possible = true;
      reasons.push(`Rule requires ${rule.scheme}:// but the target was typed without a scheme — cannot verify.`);
    } else if (target.scheme !== rule.scheme) {
      failed = true;
      reasons.push(`Scheme mismatch: rule is ${rule.scheme}://, target is ${target.scheme}://.`);
    } else {
      reasons.push(`Scheme matches (${rule.scheme}).`);
    }
  }

  // Port
  if (rule.allowedPort !== null) {
    if (target.effectivePort === null) {
      possible = true;
      reasons.push(`Rule allows port ${rule.allowedPort} only, but the target has no scheme/port to verify against.`);
    } else if (target.effectivePort !== rule.allowedPort) {
      failed = true;
      reasons.push(`Port mismatch: rule allows ${rule.allowedPort}, target uses ${target.effectivePort}.`);
    } else {
      reasons.push(`Port matches (${rule.allowedPort}).`);
    }
  } else if (target.effectivePort !== null) {
    reasons.push('Rule has no scheme/port restriction, so any port is allowed.');
  }

  // Path prefix (segment boundary)
  if (rule.pathPrefix) {
    const p = rule.pathPrefix;
    if (target.path === p || target.path.startsWith(`${p}/`)) {
      reasons.push(`Path "${target.path}" is under rule prefix "${p}".`);
    } else {
      failed = true;
      reasons.push(`Path "${target.path}" is outside rule prefix "${p}" (prefix must end on a "/" boundary).`);
    }
  }

  // Specificity: exact host > wildcard, longer path > shorter, scheme/port pin adds a little.
  const specificity =
    (rule.wildcard ? 100 : 200) +
    (rule.pathPrefix ? rule.pathPrefix.length : 0) +
    (rule.scheme ? 5 : 0) +
    (rule.explicitPort !== null ? 5 : 0);

  return {
    raw: rule.raw,
    line: rule.line,
    exclusion: rule.exclusion,
    status: failed ? 'no-match' : possible ? 'possible' : 'match',
    specificity,
    reasons,
  };
}

/**
 * Main entry point: rules text (one asset per line) + one target.
 */
export function checkScope(rulesText: string, targetInput: string): ScopeResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsedTarget = parseTarget(targetInput);
  if ('error' in parsedTarget) {
    return {
      verdict: 'AMBIGUOUS',
      summary: parsedTarget.error,
      target: null,
      rules: [],
      errors: [parsedTarget.error],
      warnings,
    };
  }
  const target = parsedTarget.target;
  warnings.push(...target.warnings);

  const lines = rulesText.split('\n');
  const ruleResults: RuleResult[] = [];
  let ruleCount = 0;
  let invalidCount = 0;

  lines.forEach((rawLine, i) => {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    ruleCount += 1;
    const parsed = parseRule(rawLine, i + 1);
    if ('error' in parsed) {
      invalidCount += 1;
      ruleResults.push({
        raw: trimmed,
        line: i + 1,
        exclusion: trimmed.startsWith('!'),
        status: 'invalid',
        specificity: 0,
        reasons: [parsed.error],
      });
      return;
    }
    ruleResults.push(evaluateRule(parsed.rule, target));
  });

  if (ruleCount === 0) {
    const msg = 'No scope rules provided — paste the program\'s in-scope asset list (one per line).';
    return { verdict: 'AMBIGUOUS', summary: msg, target, rules: [], errors: [msg], warnings };
  }

  const best = (list: RuleResult[]) =>
    list.length ? list.reduce((a, b) => (b.specificity > a.specificity ? b : a)) : null;

  const inMatches = ruleResults.filter((r) => !r.exclusion && r.status === 'match');
  const outMatches = ruleResults.filter((r) => r.exclusion && r.status === 'match');
  const possibles = ruleResults.filter((r) => r.status === 'possible');
  const bestIn = best(inMatches);
  const bestOut = best(outMatches);

  const finish = (verdict: Verdict, summary: string): ScopeResult => ({
    verdict,
    summary,
    target,
    rules: ruleResults,
    errors,
    warnings,
  });

  if (target.isWildcard) {
    return finish(
      'AMBIGUOUS',
      'The target itself is a wildcard (*.…) — scope can only be judged for a concrete host. Pick a real subdomain and check again.',
    );
  }

  if (bestIn && bestOut) {
    if (bestOut.specificity > bestIn.specificity) {
      return finish(
        'OUT_OF_SCOPE',
        `Excluded by "${bestOut.raw}" (line ${bestOut.line}), which is more specific than the in-scope rule "${bestIn.raw}". Do not test.`,
      );
    }
    if (bestIn.specificity > bestOut.specificity) {
      return finish(
        'IN_SCOPE',
        `Matched in-scope rule "${bestIn.raw}" (line ${bestIn.line}), which is more specific than the exclusion "${bestOut.raw}". Still re-read the program rules before testing.`,
      );
    }
    return finish(
      'AMBIGUOUS',
      `Conflict: in-scope rule "${bestIn.raw}" and exclusion "${bestOut.raw}" are equally specific. Do not test until the program clarifies.`,
    );
  }

  if (bestOut) {
    return finish(
      'OUT_OF_SCOPE',
      `Excluded by "${bestOut.raw}" (line ${bestOut.line}). Do not test.`,
    );
  }

  if (bestIn) {
    if (invalidCount > 0) {
      warnings.push(`${invalidCount} rule line(s) could not be parsed — fix them; a broken exclusion could change this verdict.`);
    }
    return finish(
      'IN_SCOPE',
      `Matched in-scope rule "${bestIn.raw}" (line ${bestIn.line}). Still re-read the program rules before testing.`,
    );
  }

  if (possibles.length > 0) {
    const p = possibles[0];
    return finish(
      'AMBIGUOUS',
      `Host matches "${p.raw}" (line ${p.line}) but scheme/port cannot be verified from the target as typed. Re-enter the target as a full URL (with https://) to get a firm verdict.`,
    );
  }

  if (invalidCount > 0) {
    return finish(
      'AMBIGUOUS',
      `No rule matched, but ${invalidCount} rule line(s) could not be parsed — one of them might cover this target. Fix the highlighted lines before trusting an OUT OF SCOPE verdict.`,
    );
  }

  return finish(
    'OUT_OF_SCOPE',
    'No in-scope rule covers this target. Do not test it under this program.',
  );
}

/* ------------------------------------------------------------------ */
/* Identification header generator                                     */
/* ------------------------------------------------------------------ */

export interface IdentificationHeaders {
  handle: string;
  hackerOne: string;
  bugcrowd: string;
  userAgent: string;
  /** Ready-to-paste curl flags. */
  curlFlags: string;
}

const HANDLE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

export function generateHeaders(
  handleInput: string,
): { headers: IdentificationHeaders } | { error: string } {
  const handle = handleInput.trim().replace(/^@/, '');
  if (!handle) return { error: 'Enter your researcher handle.' };
  if (!HANDLE_RE.test(handle)) {
    return {
      error:
        'Handle may only contain letters, digits, dot, underscore and hyphen (max 64 chars), starting with a letter or digit. Header values must never contain spaces or line breaks.',
    };
  }
  const userAgent = `Mozilla/5.0 (compatible; ScopeCheck/1.0; +bug-bounty-researcher:${handle})`;
  return {
    headers: {
      handle,
      hackerOne: `X-HackerOne-Handle: ${handle}`,
      bugcrowd: `X-Bugcrowd-Handle: ${handle}`,
      userAgent: `User-Agent: ${userAgent}`,
      curlFlags: `-H "X-HackerOne-Handle: ${handle}" -H "X-Bugcrowd-Handle: ${handle}" -A "${userAgent}"`,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Pre-flight checklist                                                */
/* ------------------------------------------------------------------ */

export interface ChecklistItem {
  id: string;
  label: string;
  detail: string;
}

export const PREFLIGHT_ITEMS: ChecklistItem[] = [
  {
    id: 'rules-reread',
    label: 'Re-read the program rules today',
    detail: 'Scope, exclusions and safe-harbor terms change. Check the live program page, not a cached copy.',
  },
  {
    id: 'target-in-scope',
    label: 'Target confirmed IN SCOPE above',
    detail: 'AMBIGUOUS means do not test yet — clarify with the program first.',
  },
  {
    id: 'identification-header',
    label: 'Identification header set on every request',
    detail: 'X-HackerOne-Handle / X-Bugcrowd-Handle / User-Agent with your handle, including in your proxy.',
  },
  {
    id: 'own-accounts',
    label: 'Testing only with my own accounts and data',
    detail: 'Prove impact with accounts you control. Stop at the minimal proof for cross-account issues.',
  },
  {
    id: 'no-destructive',
    label: 'No DoS, brute-force storms, or destructive payloads',
    detail: 'Respect rate limits. No social engineering, no physical testing, unless the program explicitly allows it.',
  },
  {
    id: 'data-minimal',
    label: 'No exfiltration of other users\' data',
    detail: 'If you stumble on real user data, stop, note the minimum needed to report, and disclose.',
  },
  {
    id: 'duplicate-check',
    label: 'Checked for known / duplicate reports',
    detail: 'Search disclosed reports and program FAQs before investing hours in a known issue.',
  },
  {
    id: 'stop-conditions',
    label: 'Stop conditions clear',
    detail: 'Know what makes you halt immediately: production impact, real user data, scope ambiguity, program notice.',
  },
];
