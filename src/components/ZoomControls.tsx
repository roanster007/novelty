import { Minus, Plus, RotateCcw } from 'lucide-react'

export const MIN_ZOOM = 0.5
export const MAX_ZOOM = 2
export const ZOOM_STEP = 0.25

export function clampZoom(value: number) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
}

interface ZoomControlsProps {
  zoom: number
  onChange(value: number): void
}

export function ZoomControls({ zoom, onChange }: ZoomControlsProps) {
  return (
    <div className="zoom-controls" aria-label="Zoom controls">
      <span className="zoom-label">Zoom</span>
      <button aria-label="Zoom out" disabled={zoom <= MIN_ZOOM} onClick={() => onChange(zoom - ZOOM_STEP)}>
        <Minus size={16} />
      </button>
      <button className="zoom-value" aria-label="Reset zoom" onClick={() => onChange(1)}>
        {Math.round(zoom * 100)}%
      </button>
      <button aria-label="Zoom in" disabled={zoom >= MAX_ZOOM} onClick={() => onChange(zoom + ZOOM_STEP)}>
        <Plus size={16} />
      </button>
      <button className="zoom-reset" aria-label="Reset zoom" onClick={() => onChange(1)} title="Reset zoom">
        <RotateCcw size={14} />
      </button>
    </div>
  )
}
