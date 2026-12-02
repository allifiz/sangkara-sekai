# Shared office development sprint

Experimental two-member workspace alongside AI Town. Do not deploy publicly yet. The original world still uses anonymous identity, public game endpoints and its original LLM integration. Workspace keys are development-only bearer secrets, not production authentication. All workspace task prompts/results and company knowledge are shared with both members. Do not enter private data.

## Setup
1. Pull develop, stop the simulation (Freeze), run npm ci if needed.
2. Generate two distinct random keys with `openssl rand -hex 32`. Set them in the existing development deployment using Convex Dashboard environment variables OFFICE_FOUNDER_KEY and OFFICE_CEO_KEY. Never commit them.
3. Run `npx convex dev` and separately `npm run dev:frontend`. Run `npm run build` after generated API types are refreshed.
4. Open Office workspace, enter the appropriate key. Create a character and a text task.
5. Set OFFICE_ACCESS_KEY in ignored .env.local (each member uses only their own key). VITE_CONVEX_URL must point to the same deployment.
6. After completing the separate OAuth PoC for your own ChatGPT account, run `node scripts/chatgpt-poc.mjs work gpt-5.6-luna` or a model available in your account. Select your own task ID and explicitly confirm inference. Review the shared data before approving. Only text deliverables are supported.
7. View status and result in both workspaces. Recover interrupted tasks after five minutes.

Never expose keys, OAuth tokens or local encrypted state. CEO can view tasks without connecting ChatGPT. CEO must use their own authorized account for new inference. No hosted token-sharing or unattended guest inference. The worker runs once per invocation, with at most one running task per workspace role. Recent completed tasks provide limited character memory; there is no semantic search or private conversation store yet.

## Acceptance tests (not yet executed)
- Build and Convex schema deploy.
- Reject incorrect key; verify separate role keys.
- Founder creates persona and task; CEO sees both.
- CEO cannot claim Founder task; worker requires explicit YES.
- Successful text result visible to both.
- Interrupted task recovery; inference failure status.
- Verify OAuth credentials never leave the local process.

Remaining work: authenticated multiplayer, NPC mapping and chat integration, proper production identity/authorization, private memories, external task tools, visual office, deployment. Do not treat a completed text task as proof of external work.
