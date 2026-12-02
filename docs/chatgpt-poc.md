# Phase 02.1 — Local ChatGPT plan usage PoC

This is an opt-in, local-only experiment for the account owner's own requests. It does not enable guest inference, autonomous jobs, hosted OAuth, or the AI Town engine yet. Do not put ChatGPT credentials in Convex, Vercel, browser storage, or Git.

## Prerequisites (Ubuntu desktop)

- Node.js 22 or newer
- An unlocked desktop Secret Service keyring (e.g. GNOME Keyring)
- `sudo apt install libsecret-tools xdg-utils`
- Eligible ChatGPT account and explicit plan-usage permission

The official DevKit is a separate noncommercial-licensed project, not part of this MIT fork. Review its license before use. Install it separately:

```bash
cd ~
git clone https://github.com/openai/sign-in-with-chatgpt-devkit.git
cd sign-in-with-chatgpt-devkit
npm ci
npm run build -w @siwc/local
```

The script defaults to that clone location; set SIWC_DEVKIT_DIR to an alternative absolute directory if needed. The DevKit package is private to its workspace, so it is not added to this project's npm dependencies.

## Run from Sangkara Sekai

```bash
node scripts/chatgpt-poc.mjs login
node scripts/chatgpt-poc.mjs status
node scripts/chatgpt-poc.mjs models
node scripts/chatgpt-poc.mjs test MODEL_SLUG
```

Replace MODEL_SLUG with an actual slug printed by models. The test makes two explicit, sequential requests with different persona instructions and the same selected model. It is not an AI Town NPC integration yet. Successful login alone does not prove inference works.

The local runtime stores encrypted state outside the repo under ~/.local/share/sangkara-sekai/chatgpt. Its random encryption key is stored in the OS keyring using secret-tool. Never share the key, OAuth codes, access or refresh tokens. If storage becomes unavailable, unlock the original keyring; do not silently replace credentials.

To disconnect:

```bash
node scripts/chatgpt-poc.mjs logout
```

Manage usage at https://chatgpt.com/settings/usage. Plan limits apply. No automatic retries or other provider fallback are added here.

## Next acceptance gate

- Connected with sharing=true
- Account-specific model catalog returned
- Two nonempty completed persona responses
- Re-run status without login and confirm persistence

Actual login, inference, token refresh and Linux desktop keyring behavior require testing on the user's machine. Until those pass, keep the original simulation frozen to avoid Ollama retries. No runtime test has been completed by the repository authoring session.

Subsequent engine work must address separate memory retrieval without paid embeddings, authenticated request ownership, bounded concurrency, and safe error recovery. Do not use one person's plan for another person's requests. Hosted distribution requires the applicable OpenAI approval path.

References:
- https://developers.openai.com/siwc/token-sharing-open-source
- https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt
- https://openai.com/policies/sign-in-with-chatgpt-terms/
- https://github.com/openai/sign-in-with-chatgpt-devkit
