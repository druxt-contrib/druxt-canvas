import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

import { getHead } from '../../src/runtime/utils/head'

// Reads a saved JSON:API response, as a fresh copy.
const fixture = (name: string) =>
  JSON.parse(
    readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')
  )

describe('getHead', () => {
  test('builds the head from a page metatag field', () => {
    const head = getHead(fixture('canvas-page-2').data.attributes.metatag)

    expect(head.title).toBe('Canvas demo page | Canvas demo')
    expect(head.meta.map((tag) => tag.key)).toStrictEqual([
      'description',
      'rights',
      'referrer',
      'og:site_name',
      'og:type',
      'og:url',
      'og:title',
      'og:description',
      'twitter:card',
      'twitter:title',
      'twitter:description',
    ])
    expect(head.link).toStrictEqual([
      { key: 'canonical', rel: 'canonical', href: '/demo' },
      {
        key: 'shortlink',
        rel: 'shortlink',
        href: 'http://127.0.0.1:8890/jsonapi/canvas_page/canvas_page/efff9394-e546-4d64-98e8-295c92367d52',
      },
    ])
  })

  test('skips what it cannot use', () => {
    expect(
      getHead([
        null,
        { tag: 'meta' },
        { tag: 'script', attributes: { src: 'x' } },
        { tag: 'meta', attributes: { 'http-equiv': 'refresh', content: '5' } },
      ])
    ).toStrictEqual({
      meta: [{ key: 'refresh', 'http-equiv': 'refresh', content: '5' }],
      link: [],
    })
    expect(getHead(undefined)).toStrictEqual({ meta: [], link: [] })
  })

  test('gives a tag with nothing to identify it a key of its own', () => {
    const head = getHead([
      { tag: 'meta', attributes: { content: 'a' } },
      { tag: 'meta', attributes: { content: 'b' } },
      { tag: 'link', attributes: { href: '/x' } },
    ])

    expect(head.meta.map((tag) => tag.key)).toStrictEqual(['meta', 'meta-2'])
    expect(head.link.map((tag) => tag.key)).toStrictEqual(['link'])
  })

  test('numbers the keys of repeated tags: the first keeps its plain key', () => {
    const image = (content: string) => ({
      tag: 'meta',
      attributes: { property: 'og:image', content },
    })
    const head = getHead([
      image('a.png'),
      { tag: 'meta', attributes: { name: 'description', content: 'd' } },
      image('b.png'),
      image('c.png'),
    ])

    expect(head.meta.map((tag) => tag.key)).toStrictEqual([
      'og:image',
      'description',
      'og:image-2',
      'og:image-3',
    ])
    expect(head.meta.map((tag) => tag.content)).toStrictEqual([
      'a.png',
      'd',
      'b.png',
      'c.png',
    ])
  })
})
