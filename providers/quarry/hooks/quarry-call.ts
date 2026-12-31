import type { ToolCallInput } from 'claude-code'

/** Whether a tool call may have changed something in Quarry. */
export function isQuarryCall(call: ToolCallInput): boolean {
  return call.tool === 'Bash'
    ? /\bquarry\b/u.test(call.command)
    : call.tool.startsWith('mcp__plugin_quarry_')
}
