import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, useNuxtApp } from '#imports'
import type { Component } from 'vue'
import page2Json from '../fixtures/canvas-page-2.json'
import page3Json from '../fixtures/canvas-page-3.json'
import DruxtCanvasComponent from '../../src/runtime/components/DruxtCanvasComponent'
import {
  DruxtCanvasComponentMixin,
  druxtCanvasComponentProps,
} from '../../src/runtime/props'
import { buildCanvasTree } from '../../src/runtime/utils/tree'
import type { CanvasNode } from '../../src/runtime/types'
import { mountCanvas } from './mount'

const page2 = buildCanvasTree(page2Json.data.attributes.components)
const page3 = buildCanvasTree(page3Json.data.attributes.components)
const find = (tree: CanvasNode[], id: string): CanvasNode =>
  tree.find((node) => node.componentId === id)!

/** An instance with no inputs and no slots. */
const bare = (componentId: string, uuid = 'u'): CanvasNode => ({
  uuid,
  componentId,
  componentVersion: null,
  label: null,
  inputs: {},
  props: {},
  slots: {},
})

// Wrapper components a site might write.
const DruxtCanvasSdcMercuryHeading = defineComponent({
  props: {
    ...druxtCanvasComponentProps,
    headingText: { type: String, default: '' },
    level: { type: Number, default: 2 },
  },
  setup: (props) => () =>
    h(`h${props.level}`, { 'data-uuid': props.canvas.uuid }, props.headingText),
})

const DruxtCanvasSdcMercurySection = defineComponent({
  props: druxtCanvasComponentProps,
  setup:
    (_, { slots }) =>
    () =>
      h('section', [
        h('header', slots.header_slot?.()),
        h('div', { class: 'main' }, slots.main_slot?.()),
      ]),
})

const DruxtCanvasSdcMercuryCard = defineComponent({
  props: {
    ...druxtCanvasComponentProps,
    headingText: { type: String, default: '' },
  },
  setup: (props) => () => h('article', { class: 'card' }, props.headingText),
})

const DruxtCanvasJsDruxtCard = defineComponent({
  props: { ...druxtCanvasComponentProps, title: { type: String, default: '' } },
  setup:
    (props, { slots }) =>
    () =>
      h('div', { class: 'druxt-card' }, [
        h('h3', props.title),
        slots.default?.(),
      ]),
})

/** A wrapper that records the props it receives, and renders its slots. */
const recorder = (received: Record<string, unknown>[]) =>
  defineComponent({
    props: druxtCanvasComponentProps,
    setup: (props, { attrs, slots }) => {
      received.push({ ...props, attrs: { ...attrs } })
      return () =>
        h(
          'div',
          { class: 'recorder' },
          [slots.default, slots.other].flatMap((slot) => slot?.() || [])
        )
    },
  })

/**
 * Waits for each level of the tree: a module reads its data after it is set
 * up, and its children are set up once it renders.
 */
const settle = async () => {
  for (let level = 0; level < 8; level++) {
    await new Promise((resolve) => setTimeout(resolve))
    await nextTick()
  }
}

/**
 * Mounts one instance, with the wrapper components given, by their names, and
 * waits for the whole tree to render.
 *
 * @param item - The instance.
 * @param components - Wrapper components, by the name they are registered as.
 * @param langcode - The language.
 */
const mountItem = async (
  item: CanvasNode,
  components: Record<string, Component> = {},
  langcode?: string
) => {
  // Mounted inside a host: mountSuspended() renames the component it mounts,
  // and a module's wrapper names are built from its name.
  const host = defineComponent({
    setup: () => () => h(DruxtCanvasComponent, { item, langcode }),
  })
  const wrapper = await mountCanvas(host, { global: { components } })
  await settle()
  return wrapper
}

/**
 * What the one module mounted resolved, from the data it handed Nuxt:
 * `is`, the wrapper, and `options`, the candidate names.
 */
const resolvedData = () => {
  // mountCanvas() emptied the data before mounting, and kept the keys.
  const data = useNuxtApp().payload.data as Record<
    string,
    { is: string; options: string[] } | undefined
  >
  const keys = Object.keys(data).filter(
    (key) => key.startsWith('druxt:DruxtCanvas:') && data[key]
  )
  expect(keys).toHaveLength(1)
  return data[keys[0]!]!
}

/**
 * The wrapper candidates the module resolved for one instance.
 *
 * @param item - The instance, with no slots.
 * @param langcode - The language.
 */
const candidatesOf = async (item: CanvasNode, langcode?: string) => {
  await mountItem(item, {}, langcode)
  return resolvedData().options
}

/** The text of each element the selector matches, in order. */
const texts = (
  wrapper: Awaited<ReturnType<typeof mountItem>>,
  selector: string
) => wrapper.findAll(selector).map((node) => node.text())

describe('DruxtCanvasComponent', () => {
  describe('wrapper names', () => {
    it.each([
      [
        'sdc.mercury.heading',
        [
          'DruxtCanvasSdcMercuryHeading',
          'DruxtCanvasSdcMercury',
          'DruxtCanvasSdc',
          'DruxtCanvasDefault',
        ],
      ],
      [
        'js.druxt_card',
        ['DruxtCanvasJsDruxtCard', 'DruxtCanvasJs', 'DruxtCanvasDefault'],
      ],
      [
        'block.system_menu_block.main',
        [
          'DruxtCanvasBlockSystemMenuBlockMain',
          'DruxtCanvasBlockSystemMenuBlock',
          'DruxtCanvasBlock',
          'DruxtCanvasDefault',
        ],
      ],
      [
        'block.views_block.recent_pages-block_recent_pages',
        [
          'DruxtCanvasBlockViewsBlockRecentPagesBlockRecentPages',
          'DruxtCanvasBlockViewsBlock',
          'DruxtCanvasBlock',
          'DruxtCanvasDefault',
        ],
      ],
    ])('%s', async (componentId, names) => {
      expect(await candidatesOf(bare(componentId))).toEqual(names)
    })

    it('with a langcode, langcode variants come in, ordered by Druxt by the number of parts', async () => {
      expect(await candidatesOf(bare('js.druxt_card'), 'en')).toEqual([
        'DruxtCanvasJsDruxtCardEn',
        'DruxtCanvasJsEn',
        'DruxtCanvasJsDruxtCard',
        'DruxtCanvasDefaultEn',
        'DruxtCanvasJs',
        'DruxtCanvasDefault',
      ])
    })

    it('resolves the most specific registered wrapper', async () => {
      const wrapper = await mountItem(find(page2, 'sdc.mercury.heading'), {
        DruxtCanvasSdcMercuryHeading,
        DruxtCanvasSdc: defineComponent({ setup: () => () => h('span') }),
      })

      expect(wrapper.html()).toBe(
        '<h1 data-uuid="9fa5f3f0-1958-4f20-81b5-e5b708cb3f7e">Druxt meets Canvas</h1>'
      )
    })

    it('falls back to DruxtCanvasDefault', async () => {
      const DruxtCanvasDefault = defineComponent({
        props: druxtCanvasComponentProps,
        setup:
          (props, { slots }) =>
          () =>
            h('div', { class: 'default' }, [
              props.canvas.componentId,
              slots.default?.(),
            ]),
      })
      const wrapper = await mountItem(find(page2, 'sdc.mercury.section'), {
        DruxtCanvasDefault,
        DruxtCanvasSdcMercuryHeading,
      })

      // The default slot renders every Canvas slot in turn: the two cards fall
      // back too, the heading has its own wrapper.
      const html = wrapper.html()
      expect(texts(wrapper, '.default').at(0)).toMatch(/^sdc\.mercury\.section/)
      expect(html.indexOf('Two cards')).toBeLessThan(
        html.indexOf('sdc.mercury.card')
      )
      expect(wrapper.findAll('.default')).toHaveLength(3)
      expect(texts(wrapper, '.default .default')).toEqual([
        'sdc.mercury.card',
        'sdc.mercury.card',
      ])
    })
  })

  describe('props', () => {
    it('passes the inputs in camelCase, and the instance as canvas', async () => {
      const received: Record<string, unknown>[] = []
      const item = find(page2, 'sdc.mercury.heading')
      const DruxtCanvasSdcMercuryHeading = defineComponent({
        props: {
          ...druxtCanvasComponentProps,
          headingText: { type: String, default: '' },
          level: { type: Number, default: 2 },
        },
        setup: (props, { attrs }) => {
          received.push({ ...props, attrs: { ...attrs } })
          return () => h(`h${props.level}`, props.headingText)
        },
      })
      const wrapper = await mountItem(item, { DruxtCanvasSdcMercuryHeading })

      expect(received).toEqual([
        {
          canvas: {
            componentId: 'sdc.mercury.heading',
            componentVersion: '9ba4baa1476e5856',
            inputs: item.inputs,
            label: null,
            slots: [],
            uuid: item.uuid,
          },
          headingText: 'Druxt meets Canvas',
          level: 1,
          // Inputs the wrapper does not declare are not handed to it at all.
          attrs: {},
        },
      ])
      expect(wrapper.html()).toBe('<h1>Druxt meets Canvas</h1>')
      expect(wrapper.html()).not.toContain('heading-responsive-7xl')
    })

    it('hands a wrapper the instance with its slot names', async () => {
      const received: Record<string, unknown>[] = []
      const item = find(page3, 'js.druxt_card')
      await mountItem(item, { DruxtCanvasJsDruxtCard: recorder(received) })

      expect(received[0]!.canvas).toEqual({
        componentId: 'js.druxt_card',
        componentVersion: item.componentVersion,
        inputs: { title: 'A Druxt card', body: 'Props arrive as data.' },
        label: item.label,
        slots: ['content'],
        uuid: item.uuid,
      })
    })

    it('keeps inputs named class, style, key, ref and canvas off the root, and canvas the instance', async () => {
      const received: Record<string, unknown>[] = []
      const inputs = {
        class: 'input-class',
        style: 'color: red',
        key: 'input-key',
        ref: 'input-ref',
        canvas: 'input-canvas',
      }
      const item = {
        ...bare('sdc.test.reserved', 'reserved'),
        inputs,
        props: { ...inputs },
      }
      const wrapper = await mountItem(item, {
        DruxtCanvasSdcTestReserved: recorder(received),
      })

      expect(wrapper.html()).toBe('<div class="recorder"></div>')
      expect(received).toEqual([
        {
          canvas: {
            componentId: 'sdc.test.reserved',
            componentVersion: null,
            inputs,
            label: null,
            slots: [],
            uuid: 'reserved',
          },
          attrs: {},
        },
      ])
    })
  })

  describe("an input with the name of one of the module's props", () => {
    /** A wrapper that declares the module's props, and records them. */
    const declaring = (received: Record<string, unknown>[]) =>
      defineComponent({
        props: {
          ...druxtCanvasComponentProps,
          langcode: { type: String, default: undefined },
          modelValue: { type: null, default: undefined },
        },
        setup: (props) => {
          received.push({ ...props })
          return () => h('div')
        },
      })

    it.each([
      ['canvas', 'canvas'],
      ['langcode', 'langcode'],
      ['modelValue', 'model_value'],
    ])(
      'leaves an input whose name is %s to the module, and in canvas.inputs',
      async (prop, input) => {
        const received: Record<string, unknown>[] = []
        const inputs = { [input]: 'from-the-input' }
        const item = {
          ...bare('sdc.test.named', 'named'),
          inputs,
          props: { [prop]: 'from-the-input' },
        }
        await mountItem(
          item,
          { DruxtCanvasSdcTestNamed: declaring(received) },
          'en'
        )

        expect(received).toHaveLength(1)
        const [props] = received as [Record<string, unknown>]
        // The module's value: the instance, the language, and no model.
        expect(props.canvas).toMatchObject({ uuid: 'named', inputs })
        expect(props.langcode).toBe('en')
        expect(props.modelValue).toBeUndefined()
      }
    )
  })

  describe('data keys', () => {
    /** The keys of the instances' data, which Nuxt holds. */
    const instanceKeys = () =>
      Object.keys(useNuxtApp().payload.data).filter((key) =>
        key.startsWith('druxt:DruxtCanvas:')
      )

    it('hold the component id, and no generated id', async () => {
      await mountItem(find(page2, 'sdc.mercury.section'), {
        DruxtCanvasSdcMercuryCard,
        DruxtCanvasSdcMercuryHeading,
        DruxtCanvasSdcMercurySection,
      })

      // The section, its heading and its two cards: three components.
      expect(instanceKeys().sort()).toEqual([
        'druxt:DruxtCanvas:["sdc.mercury.card"]:wrapper',
        'druxt:DruxtCanvas:["sdc.mercury.heading"]:wrapper',
        'druxt:DruxtCanvas:["sdc.mercury.section"]:wrapper',
      ])
    })

    it('two instances of one component each render their own inputs', async () => {
      const items = ['First', 'Second'].map((headingText) => ({
        ...bare('sdc.mercury.card', headingText),
        props: { headingText },
      }))
      const host = defineComponent({
        setup: () => () =>
          items.map((item) =>
            h(DruxtCanvasComponent, { key: item.uuid, item })
          ),
      })
      const wrapper = await mountCanvas(host, {
        global: { components: { DruxtCanvasSdcMercuryCard } },
      })
      await settle()

      expect(texts(wrapper, 'article')).toEqual(['First', 'Second'])
      expect(instanceKeys()).toEqual([
        'druxt:DruxtCanvas:["sdc.mercury.card"]:wrapper',
      ])
    })

    it('an instance given another component id renders its wrapper', async () => {
      const item = ref(bare('sdc.test.one', 'changing'))
      const host = defineComponent({
        setup: () => () => h(DruxtCanvasComponent, { item: item.value }),
      })
      const wrapper = await mountCanvas(host, {
        global: {
          components: {
            DruxtCanvasSdcTestOne: defineComponent({
              setup: () => () => h('i', 'one'),
            }),
            DruxtCanvasSdcTestTwo: defineComponent({
              setup: () => () => h('b', 'two'),
            }),
          },
        },
      })
      await settle()
      expect(wrapper.html()).toBe('<i>one</i>')

      item.value = bare('sdc.test.two', 'changing')
      await settle()
      expect(wrapper.html()).toBe('<b>two</b>')
    })
  })

  describe('slots', () => {
    it('renders Canvas slots as Vue slots, nested', async () => {
      const wrapper = await mountItem(find(page2, 'sdc.mercury.section'), {
        DruxtCanvasSdcMercuryHeading,
        DruxtCanvasSdcMercurySection,
      })

      expect(wrapper.find('section header h2').text()).toBe('Two cards')
      // The cards have no wrapper and no slots, so nothing renders for them
      // inline: Druxt reports a missing wrapper to its development tools.
      expect(wrapper.find('section .main').text()).toBe('')
    })

    it('renders the nested instances in their order', async () => {
      const wrapper = await mountItem(find(page2, 'sdc.mercury.section'), {
        DruxtCanvasSdcMercuryCard,
        DruxtCanvasSdcMercuryHeading,
        DruxtCanvasSdcMercurySection,
      })

      expect(texts(wrapper, 'section header h2')).toEqual(['Two cards'])
      expect(texts(wrapper, 'section .main > article')).toEqual([
        'First card',
        'Second card',
      ])
    })

    it('the default slot is the slots in turn, for a code component', async () => {
      const wrapper = await mountItem(find(page3, 'js.druxt_card'), {
        DruxtCanvasJsDruxtCard,
        DruxtCanvasJsDruxtMenu: defineComponent({
          setup: () => () => h('nav', 'menu'),
        }),
      })

      expect(wrapper.find('.druxt-card h3').text()).toBe('A Druxt card')
      expect(wrapper.find('.druxt-card nav').text()).toBe('menu')
    })

    it('a Canvas slot named default is the default slot', async () => {
      const item: CanvasNode = {
        ...bare('sdc.a.b', 'p'),
        slots: {
          default: [{ ...bare('sdc.a.c', 'c1'), props: { text: 'one' } }],
          other: [{ ...bare('sdc.a.c', 'c2'), props: { text: 'two' } }],
        },
      }
      const DruxtCanvasSdcAC = defineComponent({
        props: {
          ...druxtCanvasComponentProps,
          text: { type: String, default: '' },
        },
        setup: (props) => () => h('i', props.text),
      })

      // A wrapper gets the Canvas slot named default as its default slot.
      const withWrapper = await mountItem(item, {
        DruxtCanvasSdcAB: recorder([]),
        DruxtCanvasSdcAC,
      })
      expect(withWrapper.html()).toBe(
        '<div class="recorder"><i>one</i><i>two</i></div>'
      )

      // Without a wrapper, the default output is every slot in turn.
      const without = await mountItem(item, { DruxtCanvasSdcAC })
      expect(texts(without, 'i')).toEqual(['one', 'two'])
    })
  })

  describe('a component without a wrapper', () => {
    // The section has two Canvas slots: a heading, then two cards. The heading
    // and the cards have wrappers, the section has none.
    const components = {
      DruxtCanvasSdcMercuryCard,
      DruxtCanvasSdcMercuryHeading,
    }

    it('renders its default output, its Canvas slots in order, in place', async () => {
      const wrapper = await mountItem(
        find(page2, 'sdc.mercury.section'),
        components
      )

      // The heading, then the cards, with no element around them and no debug
      // message: the section has default output.
      expect(wrapper.html()).toBe(
        [
          '<h2 data-uuid="bc0d39cc-e5f0-41df-ae46-a6efeac91e1e">Two cards</h2>',
          '<article class="card">First card</article>',
          '<article class="card">Second card</article>',
        ].join('\n')
      )
      expect(wrapper.find('details').exists()).toBe(false)
    })

    it.each(['constructor', 'toString', '__proto__'])(
      'renders a Canvas slot named %s',
      async (name) => {
        const section = find(page2, 'sdc.mercury.section')
        const slots = Object.defineProperty(Object.create(null), name, {
          enumerable: true,
          value: section.slots.header_slot,
        })
        const wrapper = await mountItem({ ...section, slots }, components)

        expect(texts(wrapper, 'h2')).toEqual(['Two cards'])
      }
    )

    // The test app is built for production: `import.meta.dev` is false. In
    // development, useDruxtModule() renders DruxtDebug's `Missing default
    // slot` in its place, which reports the missing wrapper to the development
    // tools and renders inline only with `druxt.develMessages: 'inline'`.
    it('with no slots, renders nothing, in production', async () => {
      const wrapper = await mountItem(find(page2, 'sdc.mercury.button'))

      expect(wrapper.findComponent({ name: 'DruxtDebug' }).exists()).toBe(false)
      // The module resolved, to no wrapper, and rendered nothing.
      expect(resolvedData().is).toBe('DruxtWrapper')
      expect(wrapper.html()).toBe('')
    })
  })
})

describe('DruxtCanvasComponentMixin', () => {
  const DruxtCanvasSdcTestHeading = defineComponent({
    mixins: [DruxtCanvasComponentMixin],
    props: { headingText: { type: String, default: '' } },
    setup: (props) => () => h('h2', props.headingText),
  })

  it('provides the canvas prop, and keeps undeclared inputs out of the markup', async () => {
    const received: Record<string, unknown>[] = []
    const Recording = defineComponent({
      extends: DruxtCanvasSdcTestHeading,
      setup: (props: Record<string, unknown>) => {
        received.push({ ...props })
        return () => h('h2', props.headingText as string)
      },
    })
    const item = {
      ...bare('sdc.test.heading'),
      inputs: { heading_text: 'Hello', text_size: 'large' },
      props: { headingText: 'Hello', textSize: 'large' },
    }
    const wrapper = await mountItem(item, {
      DruxtCanvasSdcTestHeading: Recording,
    })

    expect(received[0]!.canvas).toMatchObject({
      uuid: 'u',
      componentId: 'sdc.test.heading',
    })
    expect(wrapper.html()).toBe('<h2>Hello</h2>')
  })

  it('defaults canvas to an empty object', async () => {
    const wrapper = await mountCanvas(DruxtCanvasSdcTestHeading)
    expect(wrapper.vm.$props).toMatchObject({ canvas: {} })
  })
})
