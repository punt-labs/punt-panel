import type { ToolCallInput } from 'claude-code'

/** Whether a tool call may have changed something in Vox. */
export function isVoxCall(call: ToolCallInput): boolean {
  return call.tool === 'Bash'
    ? /\bvox\b/u.test(call.command)
    : call.tool.startsWith('mcp__plugin_vox_')
}
