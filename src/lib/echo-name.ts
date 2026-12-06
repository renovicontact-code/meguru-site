import { createContext, useContext } from 'react'

export const EchoNameContext = createContext('エコー')

export function useEchoName() {
  return useContext(EchoNameContext)
}

export function replaceEchoName(text: string, name: string) {
  return text.split('エコー').join(name)
}

export function useEchoText() {
  const name = useEchoName()
  return (text: string) => replaceEchoName(text, name)
}
