import { Component, type ErrorInfo, type ReactNode } from "react"
import { Pill, panel } from "@d20/ui/stage/hud"

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

export class DesktopErrorBoundary extends Component<Props, State> {
  override state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[desktop] render error:", error, info.componentStack)
  }

  private reset = () => {
    this.setState({ error: null })
  }

  override render() {
    if (!this.state.error) return this.props.children
    const detail = (this.state.error.message || this.state.error.name || "Unexpected rendering error").replace(/\s+/g, " ").trim().slice(0, 200)
    return (
      <div className="grid h-screen w-screen place-items-center bg-[#0f0b08] p-6 text-foreground">
        <div role="alert" className={`${panel} w-[min(560px,92vw)] p-6 text-sm`}>
          <p className="font-display text-lg text-foreground">The display ran into a problem</p>
          <p className="mt-2 leading-relaxed text-foreground/80">
            Your saved adventures are intact on disk. Try restoring the view or reloading the window.
          </p>
          {detail && <p className="mt-3 font-mono text-xs text-foreground/55">{detail}</p>}
          <div className="mt-4 flex flex-wrap gap-2.5">
            <Pill variant="primary" onClick={this.reset}>
              Restore view
            </Pill>
            <Pill onClick={() => window.location.reload()}>Reload window</Pill>
          </div>
        </div>
      </div>
    )
  }
}
