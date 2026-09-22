/** Covers scheduler-key identity when one process loads this package twice. */

import { describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { TOOL_RUNTIME_SCHEDULER } from '@deepseek-ai/dsh-tools'

describe('TOOL_RUNTIME_SCHEDULER', () => {
  it('comes from the global symbol registry, the property a second module copy relies on', () => {
    expect(TOOL_RUNTIME_SCHEDULER).toBe(Symbol.for('@deepseek-ai/dsh-tools.scheduler'))
  })

  it('reaches the scheduler installed by the service through that key', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    const scheduler = ctx.tools[TOOL_RUNTIME_SCHEDULER]
    expect(Object.keys(scheduler).sort()).toEqual(['dispatch', 'finalize', 'finish', 'prepare'])
  })
})
