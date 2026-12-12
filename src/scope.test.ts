import { describe, expect, it } from 'vitest';
import { checkScope, generateHeaders, parseRule, parseTarget, PREFLIGHT_ITEMS } from './scope';

const verdict = (rules: string, target: string) => checkScope(rules, target).verdict;

describe('exact domain rules', () => {
  it('matches the exact host', () => {
    expect(verdict('example.com', 'https://example.com/login')).toBe('IN_SCOPE');
  });

  it('does not cover subdomains', () => {
    expect(verdict('example.com', 'https://app.example.com/')).toBe('OUT_OF_SCOPE');
  });

  it('does not match a lookalike suffix host', () => {
    expect(verdict('example.com', 'https://example.com.evil.com/')).toBe('OUT_OF_SCOPE');
    expect(verdict('example.com', 'https://evilexample.com/')).toBe('OUT_OF_SCOPE');
  });

  it('bare host rule allows any scheme, port and path', () => {
    expect(verdict('example.com', 'http://example.com:8080/anything')).toBe('IN_SCOPE');
  });

  it('is case-insensitive and ignores a trailing dot', () => {
    expect(verdict('EXAMPLE.com.', 'https://Example.COM./')).toBe('IN_SCOPE');
  });
});

describe('wildcard rules', () => {
  it('matches a subdomain', () => {
    expect(verdict('*.example.com', 'https://app.example.com/')).toBe('IN_SCOPE');
  });

  it('matches multi-level subdomains', () => {
    expect(verdict('*.example.com', 'https://a.b.example.com/')).toBe('IN_SCOPE');
  });

  it('does NOT match the apex', () => {
    const result = checkScope('*.example.com', 'https://example.com/');
    expect(result.verdict).toBe('OUT_OF_SCOPE');
    expect(result.rules[0].reasons.join(' ')).toMatch(/apex/);
  });

  it('matches the apex when an apex rule also exists', () => {
    expect(verdict('*.example.com\nexample.com', 'https://example.com/')).toBe('IN_SCOPE');
  });

  it('does not match other domains', () => {
    expect(verdict('*.example.com', 'https://app.example.org/')).toBe('OUT_OF_SCOPE');
    expect(verdict('*.example.com', 'https://app.example.com.evil.com/')).toBe('OUT_OF_SCOPE');
  });

  it('rejects malformed wildcards as invalid rules', () => {
    expect('error' in parseRule('*example.com', 1)).toBe(true);
    expect('error' in parseRule('*.com', 1)).toBe(true);
    expect('error' in parseRule('*.203.0.113.10', 1)).toBe(true);
  });
});

describe('URL rules: scheme, port, path', () => {
  it('scheme must match exactly (http vs https)', () => {
    expect(verdict('https://example.com', 'https://example.com/')).toBe('IN_SCOPE');
    expect(verdict('https://example.com', 'http://example.com/')).toBe('OUT_OF_SCOPE');
    expect(verdict('http://example.com', 'https://example.com/')).toBe('OUT_OF_SCOPE');
  });

  it('URL rule without a port means the default port only', () => {
    expect(verdict('https://example.com', 'https://example.com:443/')).toBe('IN_SCOPE');
    expect(verdict('https://example.com', 'https://example.com:8443/')).toBe('OUT_OF_SCOPE');
  });

  it('explicit port must match', () => {
    expect(verdict('https://example.com:8443', 'https://example.com:8443/')).toBe('IN_SCOPE');
    expect(verdict('https://example.com:8443', 'https://example.com/')).toBe('OUT_OF_SCOPE');
    expect(verdict('example.com:8080', 'http://example.com:8080/')).toBe('IN_SCOPE');
    expect(verdict('example.com:8080', 'http://example.com:9090/')).toBe('OUT_OF_SCOPE');
  });

  it('path prefix matches on a segment boundary', () => {
    expect(verdict('https://api.example.com/v2', 'https://api.example.com/v2')).toBe('IN_SCOPE');
    expect(verdict('https://api.example.com/v2', 'https://api.example.com/v2/users')).toBe('IN_SCOPE');
    expect(verdict('https://api.example.com/v2', 'https://api.example.com/v2beta')).toBe('OUT_OF_SCOPE');
    expect(verdict('https://api.example.com/v2', 'https://api.example.com/v1/users')).toBe('OUT_OF_SCOPE');
  });

  it('host+path rule without scheme allows any scheme but restricts path', () => {
    expect(verdict('example.com/app', 'http://example.com/app/home')).toBe('IN_SCOPE');
    expect(verdict('example.com/app', 'https://example.com/other')).toBe('OUT_OF_SCOPE');
  });

  it('wildcard + path combines both restrictions', () => {
    expect(verdict('*.example.com/admin', 'https://app.example.com/admin/panel')).toBe('IN_SCOPE');
    expect(verdict('*.example.com/admin', 'https://app.example.com/public')).toBe('OUT_OF_SCOPE');
  });
});

describe('ambiguous cases', () => {
  it('target without scheme vs scheme-restricted rule is AMBIGUOUS', () => {
    const result = checkScope('https://example.com', 'example.com/login');
    expect(result.verdict).toBe('AMBIGUOUS');
    expect(result.summary).toMatch(/full URL/);
  });

  it('target without scheme/port vs explicit-port rule is AMBIGUOUS', () => {
    expect(verdict('example.com:8443', 'example.com')).toBe('AMBIGUOUS');
  });

  it('target without scheme still matches a bare host rule firmly', () => {
    expect(verdict('example.com', 'example.com/login')).toBe('IN_SCOPE');
    expect(verdict('*.example.com', 'app.example.com')).toBe('IN_SCOPE');
  });

  it('a wildcard target is AMBIGUOUS', () => {
    expect(verdict('*.example.com', '*.example.com')).toBe('AMBIGUOUS');
  });

  it('malformed rule blocks a confident OUT verdict', () => {
    const result = checkScope('not a host!!\nother.example.org', 'https://example.com/');
    expect(result.verdict).toBe('AMBIGUOUS');
    expect(result.rules.some((r) => r.status === 'invalid')).toBe(true);
  });

  it('malformed rule does not downgrade a firm IN match, but warns', () => {
    const result = checkScope('example.com\nbogus rule here', 'https://example.com/');
    expect(result.verdict).toBe('IN_SCOPE');
    expect(result.warnings.join(' ')).toMatch(/could not be parsed/);
  });

  it('empty rules or empty target are reported, not guessed', () => {
    expect(checkScope('', 'https://example.com/').verdict).toBe('AMBIGUOUS');
    expect(checkScope('example.com', '').errors.length).toBeGreaterThan(0);
    expect(checkScope('example.com', '   ').verdict).toBe('AMBIGUOUS');
  });

  it('unsupported target scheme is an error, not IN', () => {
    const result = checkScope('example.com', 'ftp://example.com/file');
    expect(result.verdict).toBe('AMBIGUOUS');
    expect(result.errors.join(' ')).toMatch(/ftp/);
  });
});

describe('exclusions and specificity', () => {
  it('exact exclusion beats wildcard inclusion', () => {
    const rules = '*.example.com\n!internal.example.com';
    expect(verdict(rules, 'https://internal.example.com/')).toBe('OUT_OF_SCOPE');
    expect(verdict(rules, 'https://app.example.com/')).toBe('IN_SCOPE');
  });

  it('exact inclusion beats wildcard exclusion', () => {
    const rules = 'app.example.com\n!*.example.com';
    expect(verdict(rules, 'https://app.example.com/')).toBe('IN_SCOPE');
  });

  it('equal-specificity in/out conflict is AMBIGUOUS', () => {
    const rules = 'example.com\n!example.com';
    const result = checkScope(rules, 'https://example.com/');
    expect(result.verdict).toBe('AMBIGUOUS');
    expect(result.summary).toMatch(/Conflict/);
  });

  it('exclusion alone means OUT', () => {
    expect(verdict('!example.com', 'https://example.com/')).toBe('OUT_OF_SCOPE');
  });
});

describe('IDN / punycode', () => {
  it('unicode rule matches punycode target', () => {
    expect(verdict('münchen.de', 'https://xn--mnchen-3ya.de/')).toBe('IN_SCOPE');
  });

  it('punycode rule matches unicode target', () => {
    expect(verdict('xn--mnchen-3ya.de', 'https://münchen.de/')).toBe('IN_SCOPE');
  });

  it('wildcard IDN base works', () => {
    expect(verdict('*.münchen.de', 'https://app.xn--mnchen-3ya.de/')).toBe('IN_SCOPE');
  });
});

describe('parsing details', () => {
  it('ignores blank lines and comments', () => {
    const rules = '# production scope\n\nexample.com # main site\n';
    const result = checkScope(rules, 'https://example.com/');
    expect(result.verdict).toBe('IN_SCOPE');
    expect(result.rules).toHaveLength(1);
  });

  it('per-rule explanations name the matched rule and line', () => {
    const result = checkScope('other.example.org\n*.example.com', 'https://app.example.com/');
    expect(result.verdict).toBe('IN_SCOPE');
    expect(result.summary).toMatch(/line 2/);
    expect(result.rules[1].status).toBe('match');
    expect(result.rules[0].status).toBe('no-match');
  });

  it('IP exact rule matches, other IPs do not', () => {
    expect(verdict('203.0.113.10', 'http://203.0.113.10:8080/')).toBe('IN_SCOPE');
    expect(verdict('203.0.113.10', 'http://203.0.113.11/')).toBe('OUT_OF_SCOPE');
  });

  it('userinfo in target is flagged and host is judged after @', () => {
    const parsed = parseTarget('https://example.com@evil.example.net/');
    expect('target' in parsed && parsed.target.host).toBe('evil.example.net');
    expect(verdict('example.com', 'https://example.com@evil.example.net/')).toBe('OUT_OF_SCOPE');
  });

  it('out-of-range port is invalid', () => {
    expect('error' in parseTarget('https://example.com:99999/')).toBe(true);
  });
});

describe('identification headers', () => {
  it('generates HackerOne, Bugcrowd and User-Agent strings', () => {
    const result = generateHeaders('researcher-1');
    expect('headers' in result).toBe(true);
    if ('headers' in result) {
      expect(result.headers.hackerOne).toBe('X-HackerOne-Handle: researcher-1');
      expect(result.headers.bugcrowd).toBe('X-Bugcrowd-Handle: researcher-1');
      expect(result.headers.userAgent).toContain('bug-bounty-researcher:researcher-1');
      expect(result.headers.curlFlags).toContain('-H "X-HackerOne-Handle: researcher-1"');
    }
  });

  it('strips a leading @ and rejects header-unsafe handles', () => {
    const ok = generateHeaders('@researcher_1');
    expect('headers' in ok && ok.headers.handle).toBe('researcher_1');
    expect('error' in generateHeaders('bad handle')).toBe(true);
    expect('error' in generateHeaders('bad\r\nInjected: 1')).toBe(true);
    expect('error' in generateHeaders('')).toBe(true);
  });
});

describe('pre-flight checklist data', () => {
  it('has unique ids and non-empty labels', () => {
    const ids = PREFLIGHT_ITEMS.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(PREFLIGHT_ITEMS.every((i) => i.label.length > 0 && i.detail.length > 0)).toBe(true);
  });
});
