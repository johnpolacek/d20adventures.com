"use client"

import { Button } from "@d20/ui/button"

interface TurnAdvanceButtonProps {
  advancing: boolean
  onAdvance: () => void
  navigationMode?: boolean
  navigationLabel?: string
}

const TurnAdvanceButton = ({ advancing, onAdvance, navigationMode = false, navigationLabel }: TurnAdvanceButtonProps) => {
  return (
    <Button
      loading={advancing} loadingLabel={navigationMode ? "Navigating…" : "Advancing…"}
      size="lg"
      variant="epic"
      disabled={advancing}
      onClick={() => {
        if (!advancing) onAdvance()
      }}
    >
      {navigationLabel || "Go to Next Turn"}
    </Button>
  )
}

export default TurnAdvanceButton
