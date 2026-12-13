# Run the local simulation

Use Node 24.24.0 in polarity/. No npm install or AI key is required for this process. In a private Bash shell set two different random values once. Preserve both in a secret manager and restore them across restarts. Never put them in the repository or Vite environment.

~~~sh
cd polarity
export POLARITY_KEY="$(openssl rand -hex 32)"
export POLARITY_TOKENS="$(openssl rand -hex 32)"
node server.mjs
~~~

Open http://127.0.0.1:4782 and paste the value of POLARITY_TOKENS from your private shell or secret manager. Each comma-separated token represents one participant. The localhost Halo dashboard opens the same page. If interrupted, unlock with the same token and resume. Only submitted turns persist. Use synthetic answers only.

Choose an answer with its reason or dictate and confirm your own. Select Español for Spanish scenarios and choices. The controls and explanations remain in English. Free prose can pause the session for review. Use the dashboard to rejoin after review. After five unmatched submissions a reviewer must intervene.

## Console for the trusted local operator

Use a separate OS operator process with the same home and key, and set REVIEWER to an independent operator identifier. The CLI trusts the operator. Keep CLI output private.

~~~sh
node server.mjs export
node server.mjs status
node server.mjs review SESSION POSITION
node server.mjs review SESSION POSITION CORRECT
~~~

The other decision is INCORRECT. Review shows the encrypted answer in plaintext to the operator. Look up the queue's scenario key in the export. Resolve disputes before finalization. A later appeal records a decision only and cannot adjust a settled award.

Approval is by exact bank digest. Only after independent content, language, culture and accessibility review, update fixture statuses, bump versions and check against approved.schema.json. Then use `node server.mjs approve DIGEST`. Never use production credits. Existing practice sessions stay ineligible.

## Tests

Run `node --test test.mjs http.test.mjs` with port 4782 free and `node lab/benchmark.mjs`. For browser testing install requirements-dev.txt and Playwright Chromium. Start a clean practice server with disposable secrets and run `python mobile.py` from a shell with the same test token. The script exercises a 320px viewport with throttled networking.
