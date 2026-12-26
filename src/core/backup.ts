import { z } from 'zod'
import {
  type AutoProfile,
  allProfiles,
  availableProfileName,
  type Config,
  validateConfig,
} from './model'
import { pacProblem } from './pac'

export function exportBackup(config: Config) {
  const data = { app: 'ziglane', config }
  const pretty = JSON.stringify(data, null, 2)
  return new TextEncoder().encode(pretty).length > maxFileSize ? JSON.stringify(data) : pretty
}

export const maxFileSize = 8 * 1024 * 1024

function readJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('Could not read this file. Choose a Ziglane JSON backup.')
  }
}

const object = z.record(z.string(), z.unknown())
export function parseBackup(text: string): Config {
  if (new TextEncoder().encode(text).length > maxFileSize) throw new Error('Backups can be up to 8 MB.')
  const parsed = object.safeParse(readJson(text))
  if (!parsed.success) throw new Error('Invalid backup data.')
  const data = parsed.data
  if (data.app === 'ziglane' || data.app === 'zero-proxy') {
    const config = validateConfig(data.config)
    for (const profile of config.profiles) {
      if (profile.type !== 'pac' || profile.source !== 'script') continue
      const problem = pacProblem(profile.value)
      if (problem) throw new Error(`“${profile.name}” — ${problem}`)
    }
    return config
  }
  throw new Error('Choose a Ziglane JSON backup.')
}

// Imported profiles are never auto-activated. Merging remaps internal references
// as a unit, so same-name profiles cannot accidentally redirect a rule.
export function applyImport(current: Config, incoming: Config, replace: boolean): Config {
  if (replace)
    return validateConfig({
      ...incoming,
      activeId: null,
      preferences: { ...incoming.preferences, startup: null },
    })
  const ids = new Map(incoming.profiles.map((p) => [p.id, crypto.randomUUID()]))
  const remap = (id: string) => ids.get(id) ?? id
  const names = new Set(allProfiles(current).map((p) => p.name.toLowerCase()))
  const profiles = incoming.profiles.map((p) => {
    const name = availableProfileName(p.name, names)
    names.add(name.toLowerCase())
    const next = { ...p, id: remap(p.id), name }
    if (next.type !== 'auto') return next
    const auto: AutoProfile = {
      ...next,
      fallback: remap(next.fallback),
      list: next.list && { ...next.list, target: remap(next.list.target) },
      rules: next.rules.map((r) => ({ ...r, target: remap(r.target) })),
    }
    return auto
  })
  return validateConfig({ ...current, profiles: [...current.profiles, ...profiles] })
}
