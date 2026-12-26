import { describe, expect, it } from 'vitest'
import { applyImport, exportBackup, parseBackup } from '../src/core/backup'
import { initialConfig } from '../src/core/defaults'
import {
  availableProfileName,
  normalizeBypass,
  normalizeHost,
  removeProfile,
  validateConfig,
} from '../src/core/model'
import { testRoute } from '../src/core/routing'

describe('Ziglane backups', () => {
  it('reads backups from before the rename and exports the new format', () => {
    const config = initialConfig(true)
    const old = JSON.stringify({ app: 'zero-proxy', config })
    expect(parseBackup(old)).toEqual(config)
    expect(JSON.parse(exportBackup(config))).toEqual({ app: 'ziglane', config })
  })
  it('fits suffixes without cutting a Unicode character in two', () => {
    const base = 'W'.repeat(42)
    const name = `${base}🌐`
    const label = availableProfileName(name, new Set(), ' copy')
    expect(label).toBe(`${base} copy`)
    expect(availableProfileName(name, new Set([label.toLowerCase()]), ' copy')).toBe(
      `${base.slice(0, 39)} copy (2)`,
    )
  })

  it('round-trips the native backup and safely replaces settings', () => {
    const config = initialConfig(true)
    config.preferences.startup = 'local'
    const restored = parseBackup(exportBackup(config))
    expect(restored).toEqual(config)
    const replacement = applyImport(initialConfig(), restored, true)
    expect(replacement.activeId).toBeNull()
    expect(replacement.preferences.startup).toBeNull()
    expect(replacement.profiles).toEqual(config.profiles)
  })
  it('remaps domain list targets when merging profiles', () => {
    const config = initialConfig()
    const auto = config.profiles.find((p) => p.type === 'auto')
    if (!auto) throw new Error('Missing profile')
    auto.list = { enabled: true, target: 'local', text: 'listed.test' }
    const merged = applyImport(initialConfig(), parseBackup(exportBackup(config)), false)
    const copy = merged.profiles.find((p) => p.type === 'auto' && p.id !== auto.id)
    if (copy?.type !== 'auto') throw new Error('Missing copy')
    expect(copy.list?.target).not.toBe('local')
    expect(testRoute(merged, copy, 'listed.test').target).toBe(copy.list?.target)
  })
  it('rejects unreadable or malformed data', () => {
    for (const raw of [
      '',
      '{}',
      'null',
      btoa(exportBackup(initialConfig())),
      JSON.stringify({ app: 'other', config: initialConfig() }),
      '{',
      '{"app":"ziglane","config":{}}',
      '{"app":"zero-proxy","config":{}}',
      'x'.repeat(8 * 1024 * 1024 + 1),
    ]) {
      expect(() => parseBackup(raw)).toThrow()
    }
    const config = initialConfig()
    expect(() => validateConfig({ ...config, activeId: 'unknown' })).toThrow()
    expect(() =>
      validateConfig({ ...config, profiles: [...config.profiles, config.profiles[0]] }),
    ).toThrow()
    expect(() =>
      validateConfig({ ...config, profiles: [{ ...config.profiles[0], fallback: 'system' }] }),
    ).toThrow()
    expect(() => removeProfile(initialConfig(true), 'auto')).toThrow()
  })
})

describe('input validation', () => {
  it.each([
    'user:pass@proxy.com',
    'host:8080',
    'proxy/path',
    '127.0.0.1#abc',
    'https://proxy',
    'a b',
    '*',
    'x; DIRECT',
    '10.0.0.999',
    '[::1]:123',
  ])('rejects invalid hosts %s', (value) => {
    expect(normalizeHost(value)).toBe('')
  })
  it('normalizes IDNA, IPv6 and bypass hosts', () => {
    expect(normalizeHost('bücher.example')).toMatch(/^xn--/)
    expect(normalizeHost('2001:db8::2')).toBe('[2001:db8::2]')
    expect(normalizeBypass('.example.com')).toBe('*.example.com')
    expect(normalizeBypass('https://EXAMPLE.com:8443')).toBe('https://example.com:8443')
    expect(normalizeBypass('10.1.0.0/33')).toBe('')
    expect(normalizeBypass('<-loopback>')).toBe('')
  })
})

describe('inline PAC syntax', () => {
  it('checks syntax and the entry point without executing user code', async () => {
    const { pacProblem } = await import('../src/core/pac')
    expect(pacProblem('function FindProxyForURL(url,host){\nreturn (;\n}')).toContain('line 2')
    expect(pacProblem('// function FindProxyForURL(url,host) {}')).toContain('synchronous')
    expect(pacProblem('async function FindProxyForURL(){return "DIRECT"}')).toBeDefined()
    expect(
      pacProblem('throw new Error(); function FindProxyForURL(url,host){return "DIRECT"}'),
    ).toBeUndefined()
    expect(pacProblem('var FindProxyForURL = (url, host) => "DIRECT"')).toBeUndefined()
    expect(pacProblem('this["FindProxyForURL"] = function () {return "DIRECT"}')).toBeUndefined()
    expect(pacProblem('const find = () => "DIRECT"; globalThis.FindProxyForURL = find')).toBeUndefined()
    expect(pacProblem('var FindProxyForURL = (function(){ return () => "DIRECT" })()')).toBeUndefined()
  })

  it.each([
    'var FindProxyForURL = 42',
    'FindProxyForURL = async () => "DIRECT"',
    'const FindProxyForURL = function* () { yield "DIRECT" }',
    'const FindProxyForURL = "DIRECT"',
    'const FindProxyForURL = () => "DIRECT"',
    'let FindProxyForURL = () => "DIRECT"',
    'let FindProxyForURL; FindProxyForURL = () => "DIRECT"',
    'const local = {}; local.FindProxyForURL = () => "DIRECT"',
  ])('rejects an unusable entry in %s', async (source) => {
    const { pacProblem } = await import('../src/core/pac')
    expect(pacProblem(source)).toContain('synchronous')
  })

  it('prevents an invalid script from entering through a native backup', () => {
    const config = initialConfig()
    const pac = config.profiles.find((p) => p.type === 'pac')
    if (!pac) throw new Error('missing PAC')
    pac.value = 'function FindProxyForURL(url, host) { } invalid statement'
    expect(() => parseBackup(exportBackup(config))).toThrow(/syntax error/)
  })
})
