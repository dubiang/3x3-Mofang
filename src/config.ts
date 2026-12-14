export type Action = 'manual' | 'undo' | 'redo' | 'shuffle'
export type Durations = Record<Action, number> & { solve?: number }
export const durations: Durations = { manual:150, undo:150, redo:150, shuffle:50 }
export const queueLimit = 8
export const scrambleLength = 25
export const demoSpeeds = {慢速:500,正常:200,快速:100,极速:50}
export const teaching = {group:400, full:demoSpeeds.正常, stagePause:950}
