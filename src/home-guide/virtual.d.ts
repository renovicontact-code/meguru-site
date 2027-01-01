declare module 'virtual:home-film' {
  export function loadHomeFilm(again?: number): Promise<typeof import('./film')>
  export function fetchHomeFilm(): Promise<unknown>
}
