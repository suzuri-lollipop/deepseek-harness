/** `notification` namespace dictionaries. */

/** Simplified Chinese dictionary and key-set source of truth. */
export const zh = {
  'row.title': '浏览器通知',
  'row.description': '页面未聚焦时，任务请求审批或回答会发送浏览器通知；启用时需要浏览器授权。',
  'row.denied': '此站点在浏览器设置中被阻止发送通知，请先在浏览器设置中允许通知。',
  'row.unsupported': '当前浏览器不支持通知。',
  'row.allow': '允许浏览器通知',
  'row.copyAddress': '复制网站地址',
  'notify.approval.title': '需要审批',
  'notify.approval.body': '{session} 正在等待 {tool} 的审批',
  'notify.question.title': '有等待回答的问题',
  'notify.question.body': '{session}：{question}',
  'notify.plan.title': '需要确认计划',
  'notify.plan.body': '{session} 正在等待计划决定',
  'notify.default.title': '需要你的输入',
  'notify.default.body': '{session} 正在等待你的输入',
  'toast.granted': '已允许浏览器通知',
  'toast.denied': '浏览器设置阻止了此站点的通知，请在浏览器设置中允许',
  'toast.failed': '通知权限请求失败',
  'toast.copied': '网站地址已复制',
  'toast.copyFailed': '网站地址复制失败',
} satisfies Record<string, string>

/** Notification dictionary key union. */
export type NotificationKey = keyof typeof zh

/** English dictionary, checked against the Chinese key set. */
export const en = {
  'row.title': 'Browser notifications',
  'row.description': 'Send a browser notification when this page is unfocused and a task awaits approval or an answer; enabling asks the browser for permission.',
  'row.denied': 'This site is blocked from showing notifications in the browser settings; allow notifications there first.',
  'row.unsupported': 'This browser does not support notifications.',
  'row.allow': 'Allow browser notifications',
  'row.copyAddress': 'Copy site address',
  'notify.approval.title': 'Approval needed',
  'notify.approval.body': '{session} is waiting for approval of {tool}',
  'notify.question.title': 'Question waiting for an answer',
  'notify.question.body': '{session}: {question}',
  'notify.plan.title': 'Plan needs review',
  'notify.plan.body': '{session} is waiting for your plan decision',
  'notify.default.title': 'Input needed',
  'notify.default.body': '{session} is waiting for your input',
  'toast.granted': 'Browser notifications are allowed',
  'toast.denied': 'Your browser settings block notifications for this site; allow them there',
  'toast.failed': 'The notification permission request failed',
  'toast.copied': 'Site address copied',
  'toast.copyFailed': 'Copying the site address failed',
} satisfies Record<NotificationKey, string>
