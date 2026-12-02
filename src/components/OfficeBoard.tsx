import { useState, FormEvent } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { makeFunctionReference } from 'convex/server';

const ref = (name: string) => makeFunctionReference<'mutation'>('office:' + name);
const boardRef = makeFunctionReference<'query'>('office:board');
export default function OfficeBoard() {
  const [key, setKey] = useState('');
  const [draft, setDraft] = useState('');
  if (!key) return <form className="p-4 bg-slate-900 text-white" onSubmit={e => { e.preventDefault(); setKey(draft); setDraft(''); }}>
    <h2 className="text-xl">Sangkara Sekai | Shared office</h2>
    <input className="text-black" type="password" placeholder="Founder / CEO access key" value={draft} onChange={e => setDraft(e.target.value)} required />
    <button className="ml-2" type="submit">Open workspace</button>
  </form>;
  return <Board key={key} accessKey={key} logout={() => setKey('')} />;
}
function Board({ accessKey, logout }: { accessKey: string; logout: () => void }) {
  const board = useQuery(boardRef, { key: accessKey });
  const addCharacter = useMutation(ref('addCharacter'));
  const createTask = useMutation(ref('createTask'));
  const addKnowledge = useMutation(ref('addKnowledge'));
  const recover = useMutation(ref('recover'));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>, fn: (data: FormData) => Promise<unknown>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true); setError('');
    try { await fn(new FormData(form)); form.reset(); } catch { setError('Operation failed. Check access, input and task status.'); } finally { setBusy(false); }
  }
  const value = (d: FormData, k: string) => String(d.get(k) ?? '');
  if (board === null) return <section className="bg-slate-900 text-white p-4"><p>Invalid access key or office not configured.</p><button onClick={logout}>Try again</button></section>;
  return <section className="bg-slate-900 text-white p-5 space-y-4 overflow-auto max-h-[70vh]">
    <header className="flex justify-between"><h2 className="text-xl">Sangkara Sekai · {board?.member ?? 'Loading'}</h2><button onClick={logout}>Lock workspace</button></header>
    {error && <p role="alert">{error}</p>}
    <div className="grid md:grid-cols-2 gap-4">
      <form className="space-y-2" onSubmit={e => void submit(e, d => addCharacter({key:accessKey,name:value(d,'name'),role:value(d,'role'),persona:value(d,'persona')}))}>
        <h3>Recruit AI character</h3><input className="block w-full text-black" name="name" placeholder="Name" required maxLength={80}/><input className="block w-full text-black" name="role" placeholder="Role" required maxLength={100}/><textarea className="block w-full text-black" name="persona" placeholder="Persona and expertise" required maxLength={3000}/><button disabled={busy}>Create character</button>
      </form>
      <form className="space-y-2" onSubmit={e => void submit(e, d => createTask({key:accessKey,characterId:value(d,'character'),title:value(d,'title'),prompt:value(d,'prompt')}))}>
        <h3>Assign text task / chat request</h3><select className="block w-full text-black" name="character" required><option value="">Choose character</option>{board?.characters.map((c:any) => <option key={c._id} value={c._id}>{c.name} · {c.role}</option>)}</select><input className="block w-full text-black" name="title" placeholder="Task title" required maxLength={160}/><textarea className="block w-full text-black" name="prompt" placeholder="Request" required maxLength={4000}/><button disabled={busy}>Queue for my worker</button>
      </form>
    </div>
    <form className="space-y-2" onSubmit={e => void submit(e, d => addKnowledge({key:accessKey,text:value(d,'text')}))}><h3>Shared company knowledge</h3><textarea className="block w-full text-black" name="text" required maxLength={2000}/><button disabled={busy}>Add knowledge</button></form>
    <div className="space-y-2">{board?.knowledge.map((k:any) => <p key={k._id} className="break-words">{k.author}: {k.text}</p>)}</div>
    <h3>Shared characters</h3><div className="grid md:grid-cols-3 gap-2">{board?.characters.map((c:any) => <article key={c._id} className="border border-slate-600 p-3"><strong>{c.name}</strong><p>{c.role}</p><p className="break-words">{c.persona}</p></article>)}</div>
    <h3>Shared task activity</h3><p className="text-sm">Only text results are supported. Pending tasks require approval in the requesting member’s local terminal.</p>
    {board?.tasks.map((t:any) => <article key={t._id} className="border border-slate-600 p-3 space-y-1"><strong>{t.title}</strong><p>{board.characters.find((c:any) => c._id === t.characterId)?.name} · {t.owner} · {t.status}</p><p className="whitespace-pre-wrap break-words">{t.prompt}</p>{t.result && <p className="whitespace-pre-wrap break-words">{t.result}</p>}{t.status === 'running' && t.owner === board.member && <button onClick={() => void recover({key:accessKey,taskId:t._id}).catch(() => setError('Recovery is available after five minutes.'))}>Recover stalled task</button>}</article>)}
  </section>;
}
