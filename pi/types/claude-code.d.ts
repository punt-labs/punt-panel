/**
 * Stands in for Claude Code's own types, which clash with Node's. The panel's
 * contract adds to these two interfaces; Pi's code uses neither.
 */
export interface EngineInterface {}

/** What a mod stores. */
export interface PluginState {}

/** A stored value. */
export type Shaped<Value> = { shape: string; value: Value }
