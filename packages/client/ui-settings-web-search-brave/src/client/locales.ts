/** Locale bundles for the Brave search provider's settings card. */

/** Locale keys this card renders, shared plugin-card chrome included. */
export type BraveSearchLocaleKey =
  | 'title' | 'description'
  | 'apiKey' | 'apiKeyHint' | 'apiKeySet' | 'apiKeyUnset'
  | 'baseURL' | 'baseURLHint'
  | 'count' | 'countHint' | 'countInvalid'
  | 'country' | 'countryHint' | 'countryInvalid' | 'countryPlaceholder'
  | 'searchLang' | 'searchLangHint' | 'searchLangInvalid' | 'searchLangPlaceholder'
  | 'expand' | 'collapse' | 'unsaved' | 'save' | 'saving' | 'discard'
  | 'readOnly' | 'saveFailed' | 'overridden' | 'reset'

/** English copy. */
export const en: Record<BraveSearchLocaleKey, string> = {
  title: 'Brave web search',
  description: 'The Brave Search API provider.',
  apiKey: 'Subscription token',
  apiKeyHint: 'Stored outside the settings file. Leave blank to keep the current token.',
  apiKeySet: 'A token is configured.',
  apiKeyUnset: 'No token is configured; search is unavailable until one is.',
  baseURL: 'Endpoint',
  baseURLHint: 'Leave blank to use https://api.search.brave.com.',
  count: 'Results per search',
  countHint: 'Default result count when the model asks for none; 1 to 20.',
  countInvalid: 'Enter a whole number from 1 to 20, or leave blank to use the default.',
  country: 'Country',
  countryHint: "Two-letter country code (for example US). Blank uses Brave's default.",
  countryInvalid: 'Enter exactly two upper-case letters, or leave blank.',
  countryPlaceholder: 'US',
  searchLang: 'Search language',
  searchLangHint: "Two-letter language code (for example en). Blank uses Brave's default.",
  searchLangInvalid: 'Enter exactly two lower-case letters, or leave blank.',
  searchLangPlaceholder: 'en',
  expand: 'Show settings',
  collapse: 'Hide settings',
  unsaved: 'Unsaved',
  save: 'Save',
  saving: 'Saving…',
  discard: 'Discard',
  readOnly: 'This deployment stores settings read-only.',
  saveFailed: 'The deployment did not accept these values; they were left for you to correct.',
  overridden: 'Overridden',
  reset: 'Reset to default',
}

/** Chinese copy. */
export const zh: Record<BraveSearchLocaleKey, string> = {
  title: 'Brave 网页搜索',
  description: 'Brave Search API 搜索提供方。',
  apiKey: '订阅令牌',
  apiKeyHint: '不写入设置文件。留空表示保持当前令牌。',
  apiKeySet: '已配置令牌。',
  apiKeyUnset: '未配置令牌；配置之前搜索不可用。',
  baseURL: '接口地址',
  baseURLHint: '留空则使用 https://api.search.brave.com。',
  count: '每次搜索结果数',
  countHint: '模型未指定结果数时使用的默认值；1 到 20。',
  countInvalid: '请输入 1 到 20 之间的整数，或留空使用默认值。',
  country: '国家',
  countryHint: '两字母国家码（例如 US）。留空使用 Brave 默认值。',
  countryInvalid: '请输入恰好两个大写字母，或留空。',
  countryPlaceholder: 'CN',
  searchLang: '搜索语言',
  searchLangHint: '两字母语言码（例如 en）。留空使用 Brave 默认值。',
  searchLangInvalid: '请输入恰好两个小写字母，或留空。',
  searchLangPlaceholder: 'zh',
  expand: '展开设置',
  collapse: '收起设置',
  unsaved: '未保存',
  save: '保存',
  saving: '正在保存…',
  discard: '放弃',
  readOnly: '此部署以只读方式存储设置。',
  saveFailed: '部署未接受这些值；已为你保留以便修正。',
  overridden: '已覆盖',
  reset: '恢复默认',
}
