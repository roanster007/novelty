import { findMostVisiblePage, shouldRenderPage } from './PdfReader'

vi.mock('pdfjs-dist', () => ({ TextLayer: class {} }))

function entry(page: number, ratio: number, isIntersecting = true) {
  const target = document.createElement('div')
  target.dataset.pageNumber = String(page)
  return { target, intersectionRatio: ratio, isIntersecting } as unknown as IntersectionObserverEntry
}

describe('findMostVisiblePage', () => {
  it('chooses the page with the greatest visible area', () => {
    expect(findMostVisiblePage([entry(2, 0.35), entry(3, 0.8)], 1)).toBe(3)
  })

  it('keeps the previous page when nothing is visible', () => {
    expect(findMostVisiblePage([entry(4, 0, false)], 3)).toBe(3)
  })
})

describe('shouldRenderPage', () => {
  it('keeps canvas work bounded to the current page and its neighbors', () => {
    expect(Array.from({ length: 269 }, (_, index) => index + 1).filter((page) => shouldRenderPage(page, 140))).toEqual([
      138, 139, 140, 141, 142,
    ])
    expect([1, 2, 3, 4].filter((page) => shouldRenderPage(page, 1))).toEqual([1, 2, 3])
  })
})
