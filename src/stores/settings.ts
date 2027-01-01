import { shallowRef } from 'vue'
import { defineStore } from 'pinia'

import { readSettings, saveSettings } from '@/repositories/settingsRepository'
import { defaultSettings, type Settings } from '@/schemas/settings'

export const useSettingsStore = defineStore('settings', () => {
  const settings = shallowRef<Settings>(defaultSettings)

  async function load() {
    settings.value = await readSettings()
  }

  async function save(next: Settings) {
    settings.value = next
    await saveSettings(next)
  }

  return { settings, load, save }
})
