import { Component, Suspense, type ReactNode } from 'react'

class ViewBoundary extends Component<{ failure: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return <>
      <p role="alert">{this.props.failure}</p>
      <button type="button" className="button secondary" onClick={() => location.reload()}>Recarregar página</button>
    </>
  }
}

export function DeferredView({ pending, failure, children }: { pending: string; failure: string; children: ReactNode }) {
  return <ViewBoundary failure={failure}>
    <Suspense fallback={<p role="status">{pending}</p>}>{children}</Suspense>
  </ViewBoundary>
}
