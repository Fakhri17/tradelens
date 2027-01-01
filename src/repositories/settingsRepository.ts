import { database } from '@/lib/indexeddb/database'
import { defaultSettings, settingsSchema, type Settings } from '@/schemas/settings'

export async function readSettings(): Promise<Settings> {
  try {
    const stored = settingsSchema.safeParse((await database.settings.get('current')) ?? {})
    return stored.success ? stored.data : defaultSettings
  } catch (error) {
    console.warn('Settings could not be read', error)
    return defaultSettings
  }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await database.settings.put({ ...settings, id: 'current' })
}
