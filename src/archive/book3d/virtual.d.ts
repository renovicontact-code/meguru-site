declare module 'virtual:solid-book' {
  export function loadSolidBook(): Promise<typeof import('./index')>
  export function fetchSolidBook(): Promise<unknown>
}
