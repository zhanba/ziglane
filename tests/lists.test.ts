import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { initialConfig } from '../src/core/defaults'
import { listUrl, parseList } from '../src/core/lists'
import { type AutoProfile, type RuleList, validateConfig } from '../src/core/model'
import { compilePac, testRoute } from '../src/core/routing'

function setup(list: Partial<RuleList>) {
  const config = initialConfig()
  const auto = config.profiles.find((p): p is AutoProfile => p.type === 'auto')
  if (!auto) throw new Error('missing fixture')
  auto.list = {
    target: 'local',
    text: 'example.com\n!internal.example.com',
    enabled: true,
    ...list,
  }
  return { config, auto }
}

describe('rule lists', () => {
  it('uses manual rules, list exceptions, list matches, then default', () => {
    const { config, auto } = setup({})
    auto.rules = [
      { id: 'one', type: 'host', pattern: 'test.internal.example.com', target: 'socks', enabled: true },
    ]
    expect(testRoute(config, auto, 'test.internal.example.com').target).toBe('socks')
    expect(testRoute(config, auto, 'internal.example.com').listMatch).toEqual({
      pattern: 'internal.example.com',
      exclude: true,
    })
    expect(testRoute(config, auto, 'www.example.com').target).toBe('local')
    expect(testRoute(config, auto, 'notexample.com').target).toBe('direct')
    expect(testRoute(config, auto, 'www.example.com.evil.test').target).toBe('direct')
  })
  it('keeps unsupported saved lists as disabled drafts', () => {
    const { config, auto } = setup({})
    Object.assign(auto.list ?? {}, { format: 'unsupported' })
    const saved = validateConfig(config).profiles.find((p) => p.type === 'auto')
    expect(saved?.list).toEqual({ enabled: false, target: 'local', text: auto.list?.text })
  })
  it('handles 10000 domains in the generated PAC without a linear list scan', () => {
    const text = Array.from({ length: 10000 }, (_, i) => `api${i}.example.com`).join('\n')
    const { config, auto } = setup({ text })
    const script = compilePac(config, auto)
    expect(script.length).toBeLessThan(400000)
    const answer = runInNewContext(
      `${script}\nFindProxyForURL("https://api9999.example.com/", "api9999.example.com")`,
      {},
      { timeout: 1000 },
    )
    expect(answer).toBe('PROXY 127.0.0.1:7890')
  })
  it('rejects unusable data, malformed list URLs, empty enabled lists and unknown targets', () => {
    expect(() => parseList(`#${'€'.repeat(350000)}`)).toThrow(/1 MB/)
    expect(() => parseList('<html><body>oops')).toThrow()
    for (const value of [
      'http://example.org',
      'https://user:pass@example.com/',
      'file:///tmp/a',
      'https://*.example.com',
      'data:,x',
    ])
      expect(listUrl(value)).toBeUndefined()
    expect(listUrl('https://rules.example.org/path?a=1')?.hostname).toBe('rules.example.org')
    expect(() => validateConfig(setup({ text: '' }).config)).toThrow()
    expect(() => validateConfig(setup({ target: 'missing' }).config)).toThrow()
  })
})
