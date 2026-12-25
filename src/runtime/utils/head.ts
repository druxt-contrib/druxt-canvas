import type { CanvasHeadTag } from '../types'

type Attributes = Record<string, unknown>

/**
 * Builds a Nuxt head object from a `metatag` field value.
 *
 * Each tag keeps its Drupal attributes, and gets a `key` from its `name`,
 * `property`, `http-equiv` or `rel`, so it replaces a tag of the same kind set
 * higher up, such as the canonical link DruxtRouter sets. When several tags
 * share a key, as `og:image` tags can, the first keeps the plain key and the
 * later ones get `-2`, `-3` and so on, so none replaces another.
 *
 * @param metatag - The `metatag` field: `{ tag, attributes }` items.
 * @returns The head object, with `title`, `meta` and `link`.
 */
export const getHead = (
  metatag: unknown
): { title?: string; meta: CanvasHeadTag[]; link: CanvasHeadTag[] } => {
  const head: {
    title?: string
    meta: CanvasHeadTag[]
    link: CanvasHeadTag[]
  } = { meta: [], link: [] }
  const seen = new Map<string, number>()
  // A tag with nothing to identify it gets a key of its own, so it replaces
  // nothing.
  const unique = (key: unknown, fallback: string): string => {
    const base = typeof key === 'string' && key ? key : fallback
    const count = (seen.get(base) || 0) + 1
    seen.set(base, count)
    return count === 1 ? base : `${base}-${count}`
  }

  for (const entry of Array.isArray(metatag) ? metatag : []) {
    const { tag, attributes } = (entry || {}) as {
      tag?: string
      attributes?: Attributes
    }
    if (!attributes) continue

    if (tag === 'meta' && attributes.name === 'title') {
      head.title = attributes.content as string
    } else if (tag === 'meta') {
      head.meta.push({
        key: unique(
          attributes.name || attributes.property || attributes['http-equiv'],
          'meta'
        ),
        ...attributes,
      })
    } else if (tag === 'link') {
      head.link.push({ key: unique(attributes.rel, 'link'), ...attributes })
    }
  }
  return head
}
