import { useLayoutEffect, useRef, useState, type RefObject } from 'react'

export interface ElementSize {
  width: number
  height: number
}

/**
 * Mede a largura/altura de um elemento com ResizeObserver.
 * Os gráficos usam a largura para decidir densidade de marcas no eixo e
 * quantos pontos desenhar (downsampling em telas estreitas).
 * Arredonda para pixels inteiros para não re-renderizar por frações.
 */
export function useElementSize<T extends HTMLElement>(): [RefObject<T | null>, ElementSize] {
  const ref = useRef<T | null>(null)
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const update = (width: number, height: number) => {
      const w = Math.round(width)
      const h = Math.round(height)
      setSize((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }))
    }
    const rect = el.getBoundingClientRect()
    update(rect.width, rect.height)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect
      if (box) update(box.width, box.height)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return [ref, size]
}
