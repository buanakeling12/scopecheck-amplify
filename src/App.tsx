import { useEffect, useMemo, useState } from 'react';
import {
  checkScope,
  generateHeaders,
  PREFLIGHT_ITEMS,
  type RuleStatus,
  type Verdict,
} from './scope';

const EXAMPLE_RULES = `# Example program scope (fictional)
example.com
*.example.com
https://api.example.com/v2
https://staging.example.com:8443
!internal.example.com`;

const EXAMPLE_TARGET = 'https://app.example.com/dashboard';

const VERDICT_LABEL: Record<Verdict, string> = {
  IN_SCOPE: 'IN SCOPE',
  OUT_OF_SCOPE: 'OUT OF SCOPE',
  AMBIGUOUS: 'AMBIGUOUS — do not test yet',
};

const STATUS_LABEL: Record<RuleStatus, string> = {
  match: 'MATCH',
  possible: 'POSSIBLE',
  'no-match': 'NO MATCH',
  invalid: 'INVALID RULE',
};

const CHECKLIST_KEY = 'scopecheck-preflight-v1';

function loadChecklist(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHECKLIST_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copy-btn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? 'Copied ✓' : 'Copy'}
    </button>
  );
}

export default function App() {
  const [rules, setRules] = useState('');
  const [target, setTarget] = useState('');
  const [handle, setHandle] = useState('');
  const [checked, setChecked] = useState<Record<string, boolean>>(loadChecklist);

  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(checked));
    } catch {
      /* storage unavailable — checklist still works for the session */
    }
  }, [checked]);

  const hasInput = rules.trim() !== '' || target.trim() !== '';
  const result = useMemo(
    () => (hasInput ? checkScope(rules, target) : null),
    [rules, target, hasInput],
  );

  const headerResult = useMemo(
    () => (handle.trim() ? generateHeaders(handle) : null),
    [handle],
  );

  const doneCount = PREFLIGHT_ITEMS.filter((i) => checked[i.id]).length;
  const progress = Math.round((doneCount / PREFLIGHT_ITEMS.length) * 100);

  return (
    <div className="page">
      <header className="hero">
        <h1>🎯 ScopeCheck</h1>
        <p>
          Paste a bug bounty program&apos;s in-scope assets and one target URL. ScopeCheck tells
          you <strong>IN SCOPE</strong>, <strong>OUT OF SCOPE</strong>, or{' '}
          <strong>AMBIGUOUS</strong> — with the exact rule that decided it. Everything runs in
          your browser; nothing is sent anywhere.
        </p>
      </header>

      <main>
        <section className="card" aria-labelledby="checker-title">
          <div className="card-head">
            <h2 id="checker-title">1. Scope checker</h2>
            <div className="actions">
              <button
                type="button"
                onClick={() => {
                  setRules(EXAMPLE_RULES);
                  setTarget(EXAMPLE_TARGET);
                }}
              >
                Load example
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setRules('');
                  setTarget('');
                }}
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid">
            <label className="field">
              <span>In-scope assets — one per line</span>
              <textarea
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                rows={9}
                spellCheck={false}
                placeholder={
                  'example.com\n*.example.com\nhttps://api.example.com/v2\nhttps://staging.example.com:8443\n!internal.example.com'
                }
              />
              <small>
                Bare host = any scheme/port/path, exact host only. <code>*.example.com</code>{' '}
                covers subdomains, not the apex. URL rules pin scheme (and default port). Prefix{' '}
                <code>!</code> for an out-of-scope carve-out. Lines starting with <code>#</code>{' '}
                are comments.
              </small>
            </label>

            <label className="field">
              <span>Target URL</span>
              <input
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                spellCheck={false}
                placeholder="https://app.example.com/dashboard"
              />
              <small>
                Use a full URL with <code>https://</code> for a firm verdict. Without a scheme,
                scheme/port-restricted rules can only be judged AMBIGUOUS.
              </small>
            </label>
          </div>

          {!result && (
            <p className="hint">
              Enter the asset list and a target — or hit <strong>Load example</strong> to see it
              work.
            </p>
          )}

          {result && (
            <div className={`verdict verdict-${result.verdict.toLowerCase()}`} role="status">
              <div className="verdict-label">{VERDICT_LABEL[result.verdict]}</div>
              <p>{result.summary}</p>
              {result.errors.map((e) => (
                <p key={e} className="msg-error">
                  ⚠ {e}
                </p>
              ))}
              {result.warnings.map((w) => (
                <p key={w} className="msg-warning">
                  ⚠ {w}
                </p>
              ))}
            </div>
          )}

          {result && result.rules.length > 0 && (
            <ul className="rule-list">
              {result.rules.map((r) => (
                <li key={`${r.line}-${r.raw}`} className={`rule rule-${r.status}`}>
                  <div className="rule-head">
                    <code>
                      L{r.line}: {r.raw}
                    </code>
                    <span className="chip">
                      {r.exclusion ? 'EXCLUSION · ' : ''}
                      {STATUS_LABEL[r.status]}
                    </span>
                  </div>
                  <ul className="reasons">
                    {r.reasons.map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-labelledby="headers-title">
          <h2 id="headers-title">2. Identification headers</h2>
          <p className="hint">
            Programs ask researchers to identify their traffic. Generate the headers for your
            handle and set them in your browser/proxy before testing.
          </p>
          <label className="field">
            <span>Researcher handle</span>
            <input
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              spellCheck={false}
              placeholder="your-handle"
            />
          </label>

          {headerResult && 'error' in headerResult && (
            <p className="msg-error">⚠ {headerResult.error}</p>
          )}

          {headerResult && 'headers' in headerResult && (
            <div className="header-outputs">
              {[
                headerResult.headers.hackerOne,
                headerResult.headers.bugcrowd,
                headerResult.headers.userAgent,
                `curl ${headerResult.headers.curlFlags} https://target.example/`,
              ].map((line) => (
                <div key={line} className="header-line">
                  <code>{line}</code>
                  <CopyButton text={line} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="checklist-title">
          <div className="card-head">
            <h2 id="checklist-title">3. Pre-flight checklist</h2>
            <button type="button" className="ghost" onClick={() => setChecked({})}>
              Reset
            </button>
          </div>
          <div
            className="progress"
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-bar" style={{ width: `${progress}%` }} />
          </div>
          <p className="hint">
            {doneCount}/{PREFLIGHT_ITEMS.length} done ({progress}%)
            {progress === 100 ? ' — clear to hunt. Stay in scope. 🐛' : ''}
          </p>
          <ul className="checklist">
            {PREFLIGHT_ITEMS.map((item) => (
              <li key={item.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={!!checked[item.id]}
                    onChange={(e) =>
                      setChecked((prev) => ({ ...prev, [item.id]: e.target.checked }))
                    }
                  />
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.detail}</small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer>
        <p>
          ScopeCheck is an assistant, not an authority: the program&apos;s own rules always win.
          An AMBIGUOUS verdict means clarify with the program before testing. No data leaves your
          browser — there is no backend, no account, and no tracking.
        </p>
      </footer>
    </div>
  );
}
