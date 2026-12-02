/**
 * Local-only Sign in with ChatGPT proof of concept.
 * Uses the separately installed OpenAI DevKit; no credentials in Convex/Git.
 * Linux prerequisites: Node >=22, secret-tool (libsecret), unlocked desktop keyring.
 * See docs/chatgpt-poc.md.
 */
import { spawnSync, spawn } from 'node:child_process';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const attributes = ['application', 'sangkara-sekai', 'purpose', 'siwc-local-poc'];
function secret(args, input) {
  return spawnSync('secret-tool', args, { input, encoding: 'utf8', timeout: 60000 });
}
function readKey() {
  const result = secret(['lookup', ...attributes]);
  if (result.error || result.status !== 0) return null;
  const value = result.stdout.trim();
  if (!/^[a-f0-9]{64}$/.test(value)) throw new Error('Invalid keyring entry.');
  return Buffer.from(value, 'hex');
}
function ensureKey() {
  const existing = readKey();
  if (existing) return existing;
  const key = randomBytes(32);
  const result = secret(['store', '--label=Sangkara Sekai ChatGPT credentials', ...attributes], key.toString('hex'));
  if (result.error || result.status !== 0) throw new Error('Unlock your desktop keyring and install secret-tool.');
  const stored = readKey();
  if (!stored || !stored.equals(key)) throw new Error('Could not verify keyring entry.');
  return stored;
}
const storageDir = join(homedir(), '.local', 'share', 'sangkara-sekai', 'chatgpt');
const sdkPath = resolve(process.env.SIWC_DEVKIT_DIR || join(homedir(), 'sign-in-with-chatgpt-devkit'), 'packages/local/dist/index.js');
const command = process.argv[2] || 'status';
async function main() {
  if (!['login','status','models','test','logout'].includes(command)) throw new Error('Use login, status, models, test, or logout.');
  await mkdir(storageDir, { recursive: true, mode: 0o700 });
  const { createChatGPT } = await import(pathToFileURL(sdkPath).href);
  const chatgpt = createChatGPT({
    appName: 'Sangkara Sekai',
    appId: 'sangkara-sekai',
    redirectPort: 0,
    storageDir,
    sendHostId: true,
    openBrowser(url) {
      if (new URL(url).origin !== 'https://auth.openai.com') throw new Error('Unexpected authorization origin.');
      const child = spawn('xdg-open', [url], { stdio: 'ignore', detached: true });
      child.on('error', () => console.error('Could not open the authorization browser.'));
      child.unref();
    },
    credentialEncryption: {
      id: 'linux-libsecret-aes256gcm-v1',
      isAvailable() { return Boolean(readKey()); },
      encrypt(plaintext) {
        const key = readKey();
        if (!key) throw new Error('Keyring entry unavailable.');
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', key, iv);
        return Buffer.concat([iv, cipher.update(plaintext, 'utf8'), cipher.final(), cipher.getAuthTag()]);
      },
      decrypt(ciphertext) {
        const key = readKey();
        if (!key) throw new Error('Keyring entry unavailable.');
        const data = Buffer.from(ciphertext);
        if (data.length < 28) throw new Error('Invalid encrypted credentials.');
        const decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
        decipher.setAuthTag(data.subarray(-16));
        return Buffer.concat([decipher.update(data.subarray(12, -16)), decipher.final()]).toString('utf8');
      }
    }
  });
  if (command === 'login') {
    // Do not silently replace an unavailable key when encrypted data already exists.
    const { readdir } = await import('node:fs/promises');
    if (!readKey() && (await readdir(storageDir)).length) throw new Error('Existing local state found but keyring unavailable; unlock the original keyring.');
    ensureKey();
    const session = await chatgpt.signIn();
    console.log({ status: session.status, sharing: session.sharing });
    if (!session.sharing) throw new Error('ChatGPT plan usage was not granted.');
    return;
  }
  if (command === 'logout') {
    await chatgpt.disconnect();
    console.log('Disconnected.');
    return;
  }
  const session = await chatgpt.getSession();
  console.log({ status: session.status, sharing: session.sharing });
  if (command === 'status') return;
  if (!session.sharing) throw new Error('Run login and grant ChatGPT plan usage first.');
  const models = await chatgpt.listModels();
  if (command === 'models') {
    console.table(models.map(({slug, displayName}) => ({slug, displayName})));
    return;
  }
  const model = process.argv[3];
  if (!models.some(m => m.slug === model)) throw new Error('Choose a model slug from the models command.');
  // Only explicit local user requests; no automatic or guest inference.
  for (const [name, role] of [['Stella', 'a concise software engineer'], ['Hina', 'a friendly office assistant']]) {
    const result = await chatgpt.streamResponse({
      model,
      instructions: 'You are ' + name + ', ' + role + '. Answer in Indonesian in one short sentence.',
      input: 'Perkenalkan dirimu dan jabatanmu.',
      signal: AbortSignal.timeout(90000)
    });
    if (!result.text.trim()) throw new Error('Empty completed response.');
    console.log(name + ': ' + result.text);
  }
}
main().catch(error => {
  // Do not dump SDK errors or credentials.
  console.error('PoC failed:', typeof error?.code === 'string' && /^[a-zA-Z0-9_-]+$/.test(error.code) ? error.code : error instanceof Error && error.message.startsWith('Choose a model') ? error.message : 'Check local setup, keyring, authorization and usage limits.');
  process.exitCode = 1;
});
