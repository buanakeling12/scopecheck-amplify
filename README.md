# 🎯 ScopeCheck

**A workplace-efficiency tool for bug bounty hunters.** Paste a program's in-scope
asset list and one target URL; ScopeCheck answers **IN SCOPE**, **OUT OF SCOPE**,
or **AMBIGUOUS** — and shows exactly which rule decided it and why. It also
generates researcher identification headers and provides a pre-flight hunt
checklist.

Built for the AWS Amplify hackathon as a fully static site: no backend, no
account, no tracking, no cost. **Everything runs in your browser** — scope
lists and targets you paste never leave your machine.

## Why

Testing an out-of-scope asset is the fastest way to get a report rejected, an
account warned, or worse. Program scope lists mix exact domains, wildcards,
URLs with paths/ports, and carve-outs, and the edge cases are where mistakes
happen:

- `*.example.com` covers subdomains — **not** the apex `example.com`.
- `example.com` covers that exact host — **not** `app.example.com`.
- `https://api.example.com/v2` does not cover `/v2beta`, plain `http://`, or
  port `8443`.
- A target typed without a scheme can't prove a scheme/port-restricted rule.

ScopeCheck encodes those rules strictly: when it cannot be sure, it says
**AMBIGUOUS — do not test yet** instead of guessing.

## Features

1. **Scope checker** — one asset per line:
   - `example.com` — exact host, any scheme/port/path
   - `*.example.com` — any subdomain at any depth, not the apex
   - `https://example.com` — scheme pinned, default port only
   - `https://example.com:8443/app` — scheme + explicit port + path prefix
   - `example.com/app`, `*.example.com/admin` — path prefix (segment boundary:
     `/api` matches `/api/users`, never `/apixyz`)
   - `!internal.example.com` — out-of-scope carve-out (exclusion). A more
     specific rule wins; equal-specificity in/out conflicts are AMBIGUOUS.
   - `# comment` lines and blank lines are ignored; inline ` # comments` work.
   - IDN names and punycode are equivalent (`münchen.de` =
     `xn--mnchen-3ya.de`), via the platform `URL` constructor. Case and a
     trailing dot are ignored. Exact IPv4 rules work.
   - Every rule gets a per-rule verdict (MATCH / POSSIBLE / NO MATCH / INVALID
     RULE) with human-readable reasons. A malformed rule line blocks a
     confident OUT OF SCOPE verdict, because the broken rule might have been
     the one covering the target.
   - **Load example** button with fictional `example.com` data.
2. **Identification header generator** — enter your researcher handle, get
   copy-ready `X-HackerOne-Handle`, `X-Bugcrowd-Handle`, a `User-Agent`
   string, and a `curl` flag set. Handles are validated so they can never
   smuggle spaces or line breaks into a header.
3. **Pre-flight checklist** — 8 checkable items (re-read rules, target in
   scope, ID header set, own accounts only, no destructive testing, minimal
   data proof, duplicate check, stop conditions) with progress bar. State is
   kept in `localStorage` on your device only.

## Run locally

Requires Node.js 18+ (developed on Node 24).

```bash
npm ci          # or: npm install
npm run dev     # dev server with hot reload
npm test        # unit tests (vitest)
npm run build   # type-check + production build into dist/
npm run preview # serve the production build locally
```

## Deploy to AWS Amplify Hosting

The app is a static Vite build, so it fits Amplify Hosting's free tier. An
`amplify.yml` build spec is included (`npm ci` → `npm run build` → publish
`dist/`).

Option A — connect a Git repository (recommended):

1. Push this folder to a GitHub/GitLab/Bitbucket repo.
2. In the AWS console, open **Amplify → Create new app → Host web app** and
   connect the repository and branch.
3. Amplify auto-detects the included `amplify.yml`. Confirm and deploy.
4. Every push to the branch redeploys automatically.

Option B — manual deploy: run `npm run build`, then in Amplify choose
**Deploy without Git** and upload the contents of `dist/` (or a zip of it).

No environment variables, secrets, or backend resources are needed.

## Architecture

```
src/
  scope.ts       Pure matching engine + header generator + checklist data.
                 No DOM, no React — fully unit-testable.
  scope.test.ts  40 vitest cases: exact/wildcard/apex, scheme, explicit and
                 default ports, path-prefix boundaries, ambiguity (missing
                 scheme, wildcard target, malformed rules, in/out conflicts),
                 exclusions vs specificity, IDN/punycode, header validation.
  App.tsx        React UI: checker, header generator, checklist.
  styles.css     Hand-written responsive CSS (no UI framework).
  main.tsx       Entry point.
amplify.yml      Amplify Hosting build spec.
```

The engine parses rules and target into normalized structures (host via the
`URL` constructor for IDN/punycode; explicit port read from the raw text
because `URL` drops default ports), evaluates each rule independently with
reasons, then resolves the verdict by specificity: exact host > wildcard,
longer path prefix > shorter, scheme/port pins add weight. Possible-but-
unprovable matches and equal-specificity conflicts resolve to AMBIGUOUS.

## Honest limitations

- **The program's rules always win.** ScopeCheck implements common scope
  conventions; if a program defines wildcards, ports, or paths differently,
  follow the program. AMBIGUOUS means clarify before testing.
- Wildcards match subdomains at **any depth** (`a.b.example.com`). Some
  programs intend a single label — check their wording.
- No public-suffix list: `*.co.uk`-style bases are not specially rejected
  (only single-label bases like `*.com` are). Paste rules as the program
  wrote them.
- Web scope only: non-http(s) schemes, mobile app package IDs, CIDR ranges,
  and source-code repositories are out of scope for this tool (pun intended)
  and are reported as errors rather than guessed.
- Path matching is a literal, case-sensitive prefix on a `/` boundary; it
  does not resolve redirects, rewrites, or encoded-path tricks a server
  might apply.
- The checklist is a reminder aid, not legal advice or a safe-harbor
  guarantee.

## Privacy

No analytics, no network calls, no storage of your scope data. The only
persisted state is checklist progress in your browser's `localStorage`.
Example data is fictional (`example.com`).

## License

MIT — use it, fork it, stay in scope.
