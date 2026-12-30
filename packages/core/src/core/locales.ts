export const locales = ['zh-CN', 'ja', 'en'] as const

export type Locale = (typeof locales)[number]
