import { AlertCircle, Download, FileUp, Info, LoaderCircle } from 'lucide-react'
import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { listLimit, listUrl, parseList } from '../core/lists'
import { type AutoProfile, quantity, type RuleList, ruleTargets, upsertProfile } from '../core/model'
import { downloadList } from '../platform/lists'
import { useApp } from '../ui/app'
import { Footer, Modal, Select, Switch } from '../ui/components'

function check(text: string) {
  try {
    const result = parseList(text)
    return { count: result.entries.length, skipped: result.skipped, error: '' }
  } catch (e) {
    return {
      count: 0,
      skipped: [],
      error: e instanceof Error ? e.message : 'Could not parse this list.',
    }
  }
}

export function ListEditor({
  profile,
  close,
  revision,
}: {
  profile: AutoProfile
  close: () => void
  revision: number
}) {
  const { config, save, busy } = useApp()
  const [target, setTarget] = useState(
    profile.list?.target ?? ruleTargets(config).find((p) => p.type === 'fixed')?.id ?? 'direct',
  )
  const [url, setUrl] = useState(profile.list?.url ?? '')
  const [text, setText] = useState(profile.list?.text ?? '')
  const [enabled, setEnabled] = useState(profile.list?.enabled ?? true)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [remove, setRemove] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const deferred = useDeferredValue(text)
  const parsed = useMemo(() => check(deferred), [deferred])

  async function load(input?: File) {
    setLoading(true)
    setError('')
    try {
      if (input && input.size > listLimit) throw new Error('Rule lists can be up to 1 MB.')
      const source = (input ? await input.text() : await downloadList(url)).trim()
      if (!source.length) throw new Error('The list is empty. Check the source.')
      // Only replace the draft after checking the downloaded or uploaded text.
      if (!parseList(source).entries.length)
        throw new Error('No supported rules found. Check the source and list format.')
      if (input) setUrl('')
      setText(source)
      if (!profile.list?.text) setEnabled(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the list.')
    } finally {
      setLoading(false)
    }
  }

  async function submit() {
    let list: RuleList | undefined
    if (!remove) {
      if (url.trim() && !listUrl(url)) return setError('Enter a valid HTTPS list URL.')
      if (!parsed.count) return setError('Fetch or paste a valid list first.')
      list = { target, enabled, url: url.trim() || undefined, text: text.trim() }
    }
    if (
      await save(
        upsertProfile(config, { ...profile, list }),
        remove ? 'Removed rule list' : 'Saved rule list',
        revision,
      )
    )
      close()
  }

  return (
    <Modal title="Rule list" onClose={close} className="editor">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="modal-content stack">
          {remove ? (
            <p>Remove the list from “{profile.name}”? Your manual rules will stay in place.</p>
          ) : (
            <>
              <div className="row separate">
                <span>Enable rule list</span>
                <Switch
                  label="Enable rule list"
                  checked={enabled}
                  onChange={() => setEnabled(!enabled)}
                />
              </div>
              <label className="field">
                Route matches to
                <Select value={target} onChange={(e) => setTarget(e.target.value)}>
                  {ruleTargets(config).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="field">
                <label htmlFor="list-url">List URL (optional)</label>
                <div className="row">
                  <input
                    id="list-url"
                    placeholder="https://example.com/rules.txt"
                    value={url}
                    autoComplete="off"
                    spellCheck={false}
                    disabled={loading}
                    onChange={(e) => {
                      setUrl(e.target.value)
                      setError('')
                    }}
                  />
                  <button
                    type="button"
                    className="btn"
                    disabled={loading || !url.trim()}
                    onClick={() => load()}
                  >
                    {loading ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}
                    {profile.list?.url ? 'Update' : 'Fetch'}
                  </button>
                </div>
                <span className="hint">Fetch only when needed. Save to apply the updated list.</span>
              </div>
              <div className="field">
                <div className="row">
                  <label htmlFor="list-input">Rule text</label>
                  <input
                    ref={file}
                    type="file"
                    accept=".txt,.list,text/plain"
                    hidden
                    onChange={(e) => {
                      const value = e.target.files?.[0]
                      if (value) load(value)
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    className="link end"
                    disabled={loading}
                    onClick={() => file.current?.click()}
                  >
                    <FileUp size={14} />
                    Load file
                  </button>
                </div>
                <textarea
                  className="code"
                  id="list-input"
                  rows={5}
                  spellCheck={false}
                  disabled={loading}
                  value={text}
                  placeholder="Paste rules here…"
                  onChange={(e) => {
                    setText(e.target.value)
                    setError('')
                  }}
                />
                <span className="hint">
                  One domain per line, including subdomains. Start exceptions with ! as in
                  !api.example.com.
                </span>
                {text.trim() && !parsed.error && (
                  <p className={parsed.skipped.length ? 'warning' : 'hint'}>
                    {quantity(parsed.count, 'rule')} found
                    {parsed.skipped.length > 0 &&
                      `. Skipped ${quantity(parsed.skipped.length, 'line')} (${parsed.skipped.slice(0, 5).join(', ')}${parsed.skipped.length > 5 ? '…' : ''}).`}
                  </p>
                )}
              </div>
              <p className="tip">
                <Info size={16} />
                Manual rules run first. Exceptions and unmatched requests use the fallback profile.
              </p>
              {(error || parsed.error) && (
                <p className="alert" role="alert">
                  <AlertCircle size={16} />
                  {error || parsed.error}
                </p>
              )}
              {profile.list && (
                <button type="button" className="link text-danger" onClick={() => setRemove(true)}>
                  Remove list
                </button>
              )}
            </>
          )}
        </div>
        <Footer
          close={remove ? () => setRemove(false) : close}
          disabled={busy || loading || deferred !== text}
          text={remove ? 'Confirm removal' : 'Save list'}
          danger={remove}
        />
      </form>
    </Modal>
  )
}
