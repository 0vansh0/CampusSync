import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { Bot, Expand, Minimize2, Send, Trash2, X } from 'lucide-react'
import type { Identity, Role } from '@campussync/shared'
import { askAssistant, createAssistantConversation, getLatestAssistantConversation, removeAssistantConversation, sendAssistantConversationMessage, type AssistantLocale, type AssistantReply } from '@/services/assistant'
import { useAssistantState } from './state'

type Entry = { id: string; kind: 'user' | 'assistant'; text: string; reply?: AssistantReply }

const copy = {
  en: { title: (role: Role) => role === 'ADMIN' ? 'Administrator Copilot' : 'CampusSync Assistant', unavailable: (role: Role) => role === 'ADMIN' ? 'Institute scope unavailable · analytics disabled' : 'AI unavailable · live data only', disclaimer: 'Assistant summaries may be incomplete. Verify records before acting.', intro: 'Ask about information available to your account. Supported answers use current CampusSync records; unsupported information is identified clearly.', adminIntro: 'Institute-scoped assistant analytics are unavailable for this account. Use the existing admin dashboard for records you are authorized to view.', placeholder: 'Ask a question…', send: 'Send', clear: 'Clear conversation', close: 'Close assistant', minimize: 'Minimize', expand: 'Expand', prompt: (role: Role) => role === 'STUDENT' ? ['Show my booking', 'Check my pass status', 'Find eligible accommodation'] : role === 'STAFF' ? ['Show expected arrivals', 'Which rooms are ready?', 'Show turnover schedule'] : ['Summarize an immersion', 'Show inventory', 'What approvals are pending'], error: 'Could not retrieve live information. Check the service and retry.', empty: 'Ask a question or choose a suggestion.', source: 'Source', updated: 'Updated', nav: 'Open workflow', readOnly: 'Read-only · no actions performed' },
  hi: { title: (role: Role) => role === 'ADMIN' ? 'प्रशासक सहायक' : 'CampusSync सहायक', unavailable: (role: Role) => role === 'ADMIN' ? 'संस्थान अनुमति-क्षेत्र अनुपलब्ध · विश्लेषण बंद' : 'AI उपलब्ध नहीं · केवल लाइव डेटा', disclaimer: 'सहायक का सार अधूरा हो सकता है। कार्रवाई से पहले रिकॉर्ड जाँचें।', intro: 'अपने खाते के लिए उपलब्ध जानकारी पूछें। समर्थित उत्तर वर्तमान CampusSync रिकॉर्ड का उपयोग करते हैं; अनुपलब्ध जानकारी स्पष्ट बताई जाएगी।', adminIntro: 'इस खाते के लिए संस्थान-आधारित सहायक विश्लेषण उपलब्ध नहीं हैं। अधिकृत रिकॉर्ड देखने के लिए मौजूदा एडमिन डैशबोर्ड उपयोग करें।', placeholder: 'अपना प्रश्न पूछें…', send: 'भेजें', clear: 'बातचीत साफ़ करें', close: 'सहायक बंद करें', minimize: 'छोटा करें', expand: 'बड़ा करें', prompt: (role: Role) => role === 'STUDENT' ? ['मेरी बुकिंग दिखाएँ', 'पास की स्थिति', 'पात्र आवास खोजें'] : role === 'STAFF' ? ['अपेक्षित आगमन', 'कौन से कमरे तैयार हैं?', 'टर्नओवर समय-सारणी'] : ['इमर्शन सारांश', 'इन्वेंटरी दिखाएँ', 'लंबित अनुमोदन'], error: 'लाइव जानकारी नहीं मिली। सेवा जाँचकर पुनः प्रयास करें।', empty: 'प्रश्न पूछें या सुझाव चुनें।', source: 'स्रोत', updated: 'अपडेट', nav: 'कार्यप्रवाह खोलें', readOnly: 'केवल पढ़ना · कोई कार्रवाई नहीं हुई' },
  hinglish: { title: (role: Role) => role === 'ADMIN' ? 'Administrator Copilot' : 'CampusSync Assistant', unavailable: (role: Role) => role === 'ADMIN' ? 'Institute scope unavailable · analytics disabled' : 'AI available nahi · sirf live data', disclaimer: 'Assistant summary incomplete ho sakta hai. Action se pehle records verify karein.', intro: 'Apne account ke liye available information poochhein. Supported answers current CampusSync records se aate hain; unavailable info clear batayi jayegi.', adminIntro: 'Is account ke liye institute-scoped assistant analytics available nahi. Authorized records ke liye existing admin dashboard use karein.', placeholder: 'Apna sawal poochhein…', send: 'Bhejein', clear: 'Conversation clear karein', close: 'Assistant band karein', minimize: 'Minimize', expand: 'Expand', prompt: (role: Role) => role === 'STUDENT' ? ['Meri booking dikhao', 'Pass status batao', 'Eligible accommodation dhoondo'] : role === 'STAFF' ? ['Expected arrivals dikhao', 'Kaunse rooms ready hain?', 'Turnover schedule dikhao'] : ['Immersion summary', 'Inventory dikhao', 'Pending approvals kya hain'], error: 'Live information nahi mil paayi. Service check karke dobara try karein.', empty: 'Sawal poochhein ya suggestion chunen.', source: 'Source', updated: 'Updated', nav: 'Workflow kholen', readOnly: 'Read-only · koi action nahi hua' },
} satisfies Record<AssistantLocale, Record<string, unknown>>

function timeLabel(value: string, locale: AssistantLocale) {
  try { return new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) }
  catch { return value }
}

export function AssistantDock({ user }: { user: Identity }) {
  const [locale, setLocale] = useState<AssistantLocale>('en')
  const open = useAssistantState(state => state.isOpen)
  const setOpen = useAssistantState(state => state.setOpen)
  const reduceMotion = useReducedMotion()
  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState('')
  const [entries, setEntries] = useState<Entry[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const requestRef = useRef<AbortController | null>(null)
  const labels = copy[locale] as typeof copy.en
  const suggestions = labels.prompt(user.role)

  useEffect(() => () => setOpen(false), [setOpen, user.id, user.role])

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => { if (open) inputRef.current?.focus() }, [open])
  useEffect(() => {
    if (!open || historyLoaded || user.role !== 'STUDENT') return
    const controller = new AbortController()
    setPending(true)
    getLatestAssistantConversation(controller.signal).then(conversation => {
      if (!conversation) return
      setConversationId(conversation.id)
      setEntries(conversation.messages.map(message => ({
        id: message.id,
        kind: message.role === 'USER' ? 'user' : 'assistant',
        text: message.content,
        ...(message.role === 'ASSISTANT' && message.reply ? { reply: message.reply } : {}),
      })))
    }).catch(() => { if (!controller.signal.aborted) setError(labels.error) }).finally(() => {
      if (!controller.signal.aborted) { setHistoryLoaded(true); setPending(false) }
    })
    return () => controller.abort()
  }, [open, historyLoaded, user.role, labels.error])
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }) }, [entries, pending])
  useEffect(() => () => requestRef.current?.abort(), [])

  async function submit(event?: FormEvent, text = draft) {
    event?.preventDefault()
    const message = text.trim()
    if (!message || pending) return
    setDraft(''); setError(''); setOpen(true)
    const userEntry: Entry = { id: crypto.randomUUID(), kind: 'user', text: message }
    setEntries(current => [...current, userEntry].slice(-19))
    setPending(true)
    const controller = new AbortController()
    requestRef.current = controller
    try {
      let reply: AssistantReply
      if (user.role === 'STUDENT') {
        let activeConversationId = conversationId
        if (!activeConversationId) {
          const created = await createAssistantConversation(controller.signal)
          activeConversationId = created.id
          setConversationId(created.id)
        }
        reply = (await sendAssistantConversationMessage(activeConversationId, message, locale, controller.signal)).reply
      } else {
        reply = await askAssistant(message, locale, controller.signal)
      }
      const assistantEntry: Entry = { id: reply.responseId, kind: 'assistant', text: reply.message, reply }
      setEntries(current => [...current, assistantEntry].slice(-20))
    } catch {
      if (controller.signal.aborted) return
      setError(labels.error)
    } finally { if (requestRef.current === controller) { requestRef.current = null; setPending(false) } }
  }

  function minimize() { requestRef.current?.abort(); setOpen(false) }
  function close() { requestRef.current?.abort(); setOpen(false) }

  async function clearConversation() {
    requestRef.current?.abort()
    setError('')
    try {
      if (conversationId) await removeAssistantConversation(conversationId)
      setConversationId(null); setEntries([]); setHistoryLoaded(true)
    } catch { setError(labels.error) }
  }

  return <AnimatePresence>
    {open && <motion.section aria-labelledby="campussync-assistant-title" initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: reduceMotion ? 0 : 0.2 }} className={`fixed z-[95] flex h-[min(680px,calc(100vh-6.5rem))] max-h-[calc(100vh-6.5rem)] flex-col overflow-hidden border border-slate-200 bg-white shadow-2xl ${expanded ? 'inset-0 rounded-none sm:inset-x-8 sm:inset-y-8 sm:rounded-2xl' : 'right-5 top-20 w-[calc(100vw-2.5rem)] rounded-2xl sm:w-[400px]'}`}>
      <header className="flex items-center gap-3 border-b border-slate-200 bg-[#03326E] px-4 py-3 text-white">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/15"><Bot size={20}/></span>
        <div className="min-w-0 flex-1"><h2 id="campussync-assistant-title" className="truncate text-sm font-semibold">{labels.title(user.role)}</h2><p className="text-xs text-blue-100">{labels.unavailable(user.role)}</p></div>
        <div className="flex items-center gap-1">
          <button type="button" title={labels.clear} aria-label={labels.clear} disabled={pending} onClick={() => void clearConversation()} className="grid size-9 place-items-center rounded-lg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"><Trash2 size={17}/></button>
          <button type="button" title={expanded ? labels.minimize : labels.expand} aria-label={expanded ? labels.minimize : labels.expand} aria-pressed={expanded} onClick={() => setExpanded(value => !value)} className="hidden size-9 place-items-center rounded-lg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:grid">{expanded ? <Minimize2 size={17}/> : <Expand size={17}/>}</button>
          <button type="button" title={labels.minimize} aria-label={labels.minimize} onClick={minimize} className="grid size-9 place-items-center rounded-lg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><Minimize2 size={17}/></button>
          <button type="button" title={labels.close} aria-label={labels.close} onClick={close} className="grid size-9 place-items-center rounded-lg hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><X size={19}/></button>
        </div>
      </header>
      <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-2">
        <p className="text-xs text-slate-600">{labels.readOnly}</p>
        <div role="group" aria-label={locale === 'hi' ? 'सहायक की भाषा' : locale === 'hinglish' ? 'Assistant ki language' : 'Assistant language'} className="flex items-center gap-1 text-xs">
          {(['en','hi','hinglish'] as const).map(value => <button type="button" key={value} onClick={() => setLocale(value)} aria-pressed={locale === value} className={`min-h-8 rounded-md px-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 ${locale === value ? 'bg-blue-50 font-semibold text-[#03326E]' : 'text-slate-600 hover:bg-slate-100'}`}>{value === 'en' ? 'English' : value === 'hi' ? 'हिन्दी' : 'Hinglish'}</button>)}
        </div>
      </div>
      <p className="border-b border-slate-100 px-4 py-1.5 text-xs text-slate-600">{labels.disclaimer}</p>
      <div ref={listRef} role="log" aria-live="polite" aria-relevant="additions text" className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-slate-50/70 p-4">
        {!entries.length && <div className="space-y-4"><p className="rounded-xl border border-slate-200 bg-white p-3 text-sm leading-6 text-slate-700">{user.role === 'ADMIN' ? labels.adminIntro : labels.intro}</p><div className="flex flex-wrap gap-2">{suggestions.map(prompt => <button type="button" key={prompt} disabled={pending} onClick={() => void submit(undefined, prompt)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:border-blue-500 hover:text-[#03326E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">{prompt}</button>)}</div></div>}
        {entries.map(entry => <article key={entry.id} className={`max-w-[92%] rounded-xl p-3 text-sm leading-6 ${entry.kind === 'user' ? 'ml-auto bg-[#03326E] text-white' : 'border border-slate-200 bg-white text-slate-800'}`}>
          {entry.kind === 'assistant' && <h3 className="mb-1 font-semibold text-[#03326E]">{entry.reply?.title}</h3>}
          <p className="whitespace-pre-line break-words">{entry.text}</p>
          {entry.reply && <div className="mt-3 border-t border-slate-100 pt-2 text-xs text-slate-500"><p>{labels.source}: {entry.reply.source.label}</p><p>{labels.updated} {timeLabel(entry.reply.source.observedAt, locale)}</p>{entry.reply.action && <Link onClick={() => setOpen(false)} to={entry.reply.action.to} className="mt-2 inline-flex min-h-9 items-center font-semibold text-[#03326E] underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">{labels.nav}: {entry.reply.action.label}</Link>}</div>}
        </article>)}
        {pending && <p role="status" className="text-sm text-slate-600">{locale === 'hi' ? 'वर्तमान जानकारी देखी जा रही है…' : locale === 'hinglish' ? 'Current information dekhi ja rahi hai…' : 'Checking current information…'}</p>}
        {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      </div>
      <form onSubmit={event => void submit(event)} className="border-t border-slate-200 bg-white p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        <label htmlFor="assistant-message" className="sr-only">{labels.placeholder}</label>
        <div className="flex items-end gap-2"><textarea id="assistant-message" ref={inputRef} rows={2} maxLength={1200} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void submit() } }} placeholder={labels.placeholder} className="max-h-32 min-h-11 flex-1 resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-200" />
          <button type="submit" disabled={pending || !draft.trim()} aria-label={labels.send} className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#03326E] text-white hover:bg-[#052a59] disabled:cursor-not-allowed disabled:bg-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"><Send size={18}/></button></div>
        <p className="mt-2 text-center text-[11px] leading-4 text-slate-500">{labels.empty}</p>
      </form>
    </motion.section>}
  </AnimatePresence>
}
