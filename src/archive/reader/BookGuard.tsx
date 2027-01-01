import { Component, type ReactNode } from 'react'

type Props = {
  /** 本の画面が見えているか（もう一度ひらいたら、もう一度ためす） */
  shown: boolean
  /** 本を組めなかったとき（こわれた記録など） */
  onBreak: () => void
  children: ReactNode
}

/** 本の中で思わぬことが起きても、会員アーカイブの画面ごと消えないように、本だけをしまう */
export default class BookGuard extends Component<Props, { broken: boolean }> {
  state = { broken: false }

  static getDerivedStateFromError() { return { broken: true } }

  componentDidCatch() { this.props.onBreak() }

  componentDidUpdate(before: Props) { if (this.state.broken && this.props.shown && !before.shown) this.setState({ broken: false }) }

  render() { return this.state.broken ? null : this.props.children }
}
