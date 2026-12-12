# ScopeCheck: A Small Tool That Answers One Expensive Question

## Project overview

ScopeCheck is a workplace-efficiency app for bug bounty hunters. You paste a program's in-scope asset list, enter one target URL, and it answers **IN SCOPE**, **OUT OF SCOPE**, or **AMBIGUOUS** — and shows which rule decided the answer and why, rule by rule, in plain language.

The app has three parts. The main one is the scope checker, which understands exact hosts, wildcards, scheme and port pins, path prefixes, and out-of-scope exclusions. The second is an identification header generator: enter a researcher handle and it produces copy-ready `X-HackerOne-Handle` and `X-Bugcrowd-Handle` headers, a `User-Agent` string, and a matching `curl` flag set. The third is an eight-item pre-flight checklist (re-read rules, confirm target, identification header, own accounts only, no destructive testing, minimal-data proof, duplicate check, stop conditions) with a progress bar.

ScopeCheck is a fully static, client-side app built with React, TypeScript, and Vite for AWS Amplify Hosting. There is no backend, no account, and no tracking. Everything runs in the browser, so scope lists and targets you paste never leave your machine; only checklist progress is stored, in your own browser's `localStorage`.

## The problem it solves

Testing an out-of-scope asset is one of the fastest ways to get a report rejected, an account warned, or worse. Scope lists look simple until you read them closely: programs mix exact domains, wildcards, URLs with paths and ports, and carve-outs for excluded assets. The mistakes live in the edge cases.

A wildcard like `*.example.com` covers subdomains, but not the apex `example.com`. An exact rule like `example.com` covers that host, but not `app.example.com`. A rule pinned to `https://api.example.com/v2` should not quietly cover `/v2beta`, plain HTTP, or port `8443`. And a target typed without a scheme cannot prove it satisfies a rule requiring HTTPS on the default port.

Before this, checking meant re-reading the program page and reasoning through each line by hand, usually right before a test — exactly when you least want a subtle mistake. ScopeCheck turns that mental checklist into code that answers carefully every time, and explains itself.

## The "aha" moment

My aha moment was realizing the most valuable verdict is not IN or OUT — it is AMBIGUOUS.

My first instinct was a binary checker. But writing test cases, I kept hitting situations where confidence would be dishonest: a target without a scheme might match an HTTPS-only rule or might not; a malformed rule line might have been the one covering the target; an in-scope rule and an equally specific exclusion genuinely conflict.

So ScopeCheck is deliberately strict: when it cannot be sure, it says **AMBIGUOUS — do not test yet**. Each rule gets its own verdict — MATCH, POSSIBLE, NO MATCH, or INVALID RULE — with a human-readable reason, and the final answer is resolved by specificity: exact hosts beat wildcards, longer path prefixes beat shorter ones, and scheme or port pins add weight. That choice turned a convenience into something I would actually trust before touching a target.

## A useful tip and resources

The most useful technical tip from this build: let the platform do the hard parsing. JavaScript's built-in `URL` constructor normalizes internationalized domain names, so `münchen.de` and its punycode form `xn--mnchen-3ya.de` compare as equal for free, along with case-insensitivity and trailing-dot handling. I only had to read the explicit port from the raw text, because `URL` drops default ports — a small detail that matters when a rule pins port `8443`.

For Amplify, the AWS Amplify skill in the AWS Agent Toolkit and the official Amplify docs were my go-to resources. Knowing early that a static Vite build with an `amplify.yml` spec was enough stopped me over-building a backend it never wanted. Keeping the matching engine a pure TypeScript module also made it trivial to unit test.

## Lessons learned

The biggest lesson was that edge cases are the product. Core matching was quick; honestly handling ambiguity, exclusions, path-segment boundaries (`/api` matches `/api/users`, never `/apixyz`), and malformed rules is where the real work went. The result is covered by 40 unit tests spanning exact and wildcard matching, apex handling, schemes, explicit and default ports, path boundaries, exclusions versus specificity, IDN equivalence, and header validation — including ensuring a handle can never smuggle spaces or line breaks into a generated header.

I also learned to document limitations as a feature. ScopeCheck follows common conventions, but the program's rules always win: wildcards match any subdomain depth, there is no public-suffix list, and mobile package IDs, CIDR ranges, and repositories are errors, not guesses.

Next time, I would write tests before the UI — every tricky verdict here came from a test breaking my assumptions.

## What it costs to run

Honestly: nothing at demo scale. ScopeCheck is a static client-side site — a Vite build published to AWS Amplify Hosting, comfortably inside the Amplify free tier. There is no backend, no database, no API calls, and no per-user cost, because each visitor's browser does all the work. For a hackathon demo and everyday personal use, the running cost is $0. Beyond free-tier allowances, the bill would be static hosting and bandwidth only — about as cheap as a web app gets.

I would keep that constraint: a tool handling sensitive target lists should be private by architecture, not by promise — free to run, and nothing to leak.
