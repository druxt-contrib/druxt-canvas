<!-- vale off -->
<!-- The alt text describes what the banner shows: the @druxt-contrib/canvas mark, name and description. The name-colon-description form trips ColonUsage. -->
<a href="https://druxtjs.org">
  <img src="https://raw.githubusercontent.com/druxt-contrib/druxt-canvas/0.x/.github/banner.svg" alt="@druxt-contrib/canvas: Drupal Canvas module for Druxt">
</a>
<!-- vale on -->

# @druxt-contrib/canvas

[![npm](https://img.shields.io/npm/v/@druxt-contrib/canvas)](https://www.npmjs.com/package/@druxt-contrib/canvas)
[![npm@dev](https://img.shields.io/npm/v/@druxt-contrib/canvas/dev)](https://www.npmjs.com/package/@druxt-contrib/canvas/v/dev)
[![Docs](https://img.shields.io/badge/docs-online-blue)](https://contrib.druxtjs.org/druxt-canvas/)
[![CI](https://github.com/druxt-contrib/druxt-canvas/actions/workflows/ci.yml/badge.svg?branch=0.x)](https://github.com/druxt-contrib/druxt-canvas/actions/workflows/ci.yml)
[![codecov](https://codecov.io/gh/druxt-contrib/druxt-canvas/branch/0.x/graph/badge.svg)](https://codecov.io/gh/druxt-contrib/druxt-canvas)
[![Known Vulnerabilities](https://snyk.io/test/github/druxt-contrib/druxt-canvas/badge.svg?targetFile=package.json)](https://snyk.io/test/github/druxt-contrib/druxt-canvas?targetFile=package.json)
[![Discord](https://img.shields.io/discord/753866667590680587?label=discord&logo=discord&logoColor=white)](https://discord.druxtjs.org)

> Drupal Canvas module for Druxt

Renders the pages editors build in
[Drupal Canvas](https://www.drupal.org/project/canvas) in a
[Druxt](https://druxtjs.org) site. Drupal decides what goes on the page. Your
Nuxt components decide how it looks: each Canvas component renders through a
Druxt wrapper component named after it.

The druxtjs.org front page in the Canvas editor, with its Hero component
selected and the Hero's inputs in the sidebar. The site renders the same page
through this module.

![The Drupal Canvas editor showing the druxtjs.org front page, with the Hero component outlined and its heading, lead and note link inputs in the settings sidebar](https://raw.githubusercontent.com/druxt-contrib/druxt-canvas/0.x/.github/screenshots/canvas-editor.png)

The editor's preview here comes from the site, not from this module. Previews
of draft changes are
[not supported yet](https://github.com/druxt-contrib/druxt-canvas/issues/4).

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Requirements](#requirements)
- [Install](#install)
- [Quick start](#quick-start)
- [Writing wrapper components](#writing-wrapper-components)
- [The components it registers](#the-components-it-registers)
- [Menu, views and breadcrumb blocks](#menu-views-and-breadcrumb-blocks)
- [Rendering a page yourself](#rendering-a-page-yourself)
- [Your own Canvas page wrapper](#your-own-canvas-page-wrapper)
- [Runtime exports](#runtime-exports)
- [Limits](#limits)
- [What differs from 0.x](#what-differs-from-0x)
- [Troubleshooting](#troubleshooting)
- [More documentation](#more-documentation)

## Features

- Renders a Canvas page at its own path through DruxtRouter, with no Nuxt page
  of your own. The front page can be one.
- Renders each Canvas component through a Vue wrapper named after its
  component ID, such as `DruxtCanvasSdcMercuryHeading`.
- Passes the component's inputs as props and its Canvas slots as Vue slots.
- Renders Canvas's menu, views and breadcrumb blocks as DruxtMenu, DruxtView
  and DruxtBreadcrumb, with no wrapper of your own.
- Sets the page title and meta tags from the page's `metatag` field.

## How it works

1. DruxtRouter resolves the path to a Canvas page, or you render
   `<DruxtCanvas>` with a page's UUID.
2. DruxtCanvas reads the page from JSON:API through the Druxt store, and
   builds its `components` field into a tree.
3. Each component instance renders through the most specific wrapper component
   that exists, with its resolved inputs as props.
4. A component with no wrapper renders the content of its slots, so the page
   stays readable while you write wrappers.

## Requirements

- Nuxt `^4.4.4`, and Node `^22.19.0`, `^24.11.0` or `>=26.0.0`.
- Druxt 2. The module installs `@druxt/core`, `@druxt/entity` and
  `@druxt/router` itself.
- `@druxt/menu`, `@druxt/views` and `@druxt/breadcrumb` for Canvas's menu,
  views and breadcrumb blocks. Each is optional.
- Drupal 11.3 or later on PHP 8.3, with
  [Canvas](https://www.drupal.org/project/canvas) 1.12.0 or later and the
  [Druxt module](https://www.drupal.org/project/druxt) 1.2.2 or later. Canvas
  1.14.0 needs Drupal 11.4.8.
  [Drupal CMS](https://www.drupal.org/drupal-cms) has Canvas already.
- [Metatag](https://www.drupal.org/project/metatag), for the page head.
  Drupal CMS has it already.

**Patch Canvas before you build.** Canvas 1.12.0 to 1.14.0 answer HTTP 500 to
the second page of any JSON:API collection of configuration entities
([Canvas issue 3592360](https://git.drupalcode.org/project/canvas/-/work_items/3592360)).
So `nuxt build` against a Drupal CMS site fails with
`[fatal] 500: Internal Server Error`.
[Drupal setup](docs/drupal-setup.md#canvas-1120-and-the-druxt-build) has the
patch, for use until a Canvas release fixes it.

## Install

```sh
npm i @druxt-contrib/canvas
```

For Canvas's menu, views and breadcrumb blocks, add the Druxt modules that
render them:

```sh
npm i @druxt/menu @druxt/views @druxt/breadcrumb
```

## Quick start

1. Set up Drupal as [Drupal setup](docs/drupal-setup.md) describes.

2. Add the module to `nuxt.config.ts`, with any of the block modules you
   installed:

   ```ts
   export default defineNuxtConfig({
     modules: ['@druxt-contrib/canvas', '@druxt/menu', '@druxt/views'],
     druxt: {
       baseUrl: 'https://drupal.example.com',
     },
   })
   ```

   Druxt core requires `druxt.baseUrl`. The order of the modules does not
   matter.

3. Run `nuxt dev` and open a Canvas page's path. Components with slots show
   their content. A component with no slots, such as a heading, renders
   nothing yet. Druxt's development tools list the wrapper names it would
   accept. Set `druxt.develMessages: 'inline'` to see them on the page.

4. Write a wrapper for it, as below.

## Writing wrapper components

A Canvas component renders through the first wrapper component that exists,
most specific first. For Mercury's heading, `sdc.mercury.heading`:

1. `DruxtCanvasSdcMercuryHeading`
2. `DruxtCanvasSdcMercury`
3. `DruxtCanvasSdc`
4. `DruxtCanvasDefault`

Its inputs arrive as props in camelCase, so `heading_text` is `headingText`.
A wrapper spreads `druxtCanvasComponentProps` into its props, which adds
`canvas`, the component instance. Then it declares the inputs it uses.
`components/DruxtCanvasSdcMercuryHeading.vue`:

```vue
<script setup lang="ts">
import { druxtCanvasComponentProps } from '@druxt-contrib/canvas/runtime'

defineProps({
  ...druxtCanvasComponentProps,
  headingText: { type: String, default: '' },
  level: { type: Number, default: 2 },
})
</script>

<template>
  <component :is="`h${level}`">{{ headingText }}</component>
</template>
```

A wrapper receives only the props it declares, so the inputs it leaves out
never reach its markup.

`canvas` holds the instance's `uuid`, `componentId`, `componentVersion` and
`label`. It also holds `inputs`, by their Canvas names, and `slots`, the slot
names. A wrapper written with the Options API can add
`DruxtCanvasComponentMixin`, which declares the same props.

Each Canvas slot is a Vue slot of the same name. The `default` slot is every
Canvas slot in order, unless the Canvas component has a slot named `default`
of its own.

An HTML input, one whose schema is `contentMediaType: text/html`, arrives
filtered through Canvas's text format, and a wrapper may render it with
`v-html`. Every other input is the editor's text as typed: never render it
with `v-html`.

[Theming](docs/theming.md) covers the naming rules, page wrappers, the block
wrappers and how to name the file.

## The components it registers

The module registers these components globally. A site's own component of the
same name replaces each entity and block wrapper. `DruxtCanvas` and
`DruxtCanvasComponent` are not replaced inside the module, which renders its
own.

| Component                               | What it renders                                                       |
| --------------------------------------- | --------------------------------------------------------------------- |
| `DruxtCanvas`                           | A Canvas page, by its UUID or its resource                            |
| `DruxtCanvasComponent`                  | One component instance, through its wrapper. `DruxtCanvas` renders it |
| `DruxtEntityCanvasPageFull`             | A routed page, as its tree. DruxtRouter renders a page in `full` mode |
| `DruxtEntityCanvasPage`                 | A listed page, as its title linked to the page                        |
| `DruxtCanvasBlockSystemMenuBlock`       | Canvas's menu block, as `DruxtMenu`                                   |
| `DruxtCanvasBlockViewsBlock`            | Canvas's views block, as `DruxtView`                                  |
| `DruxtCanvasBlockSystemBreadcrumbBlock` | Canvas's breadcrumb block, as `DruxtBreadcrumb`                       |

A site that saves a `default` display for Canvas pages and no `full` one gets
`DruxtEntityCanvasPage` for a routed page too. It hands the page on to
`DruxtEntityCanvasPageFull`, as
[Your own Canvas page wrapper](#your-own-canvas-page-wrapper) explains.

A page renders through a page wrapper when one exists:
`DruxtCanvasCanvasPageCanvasPage`, then `DruxtCanvasCanvasPage`. A page
wrapper receives `entity`, the page resource, and `tree`, its component
instances. Its `default` slot renders the components. The components' data is
keyed by what Drupal sends, not by their place on the page. A page wrapper may
then load data of its own.

## Menu, views and breadcrumb blocks

Canvas places Drupal's menu, views and breadcrumb blocks as components, with
their settings as inputs. The block wrappers render them through the matching
Druxt module:

| Canvas component ID                  | Renders           | Props                                                                     |
| ------------------------------------ | ----------------- | ------------------------------------------------------------------------- |
| `block.system_menu_block.<menu>`     | `DruxtMenu`       | `name` from the ID, `depth` from the block (0 is every level), `langcode` |
| `block.views_block.<view>-<display>` | `DruxtView`       | `viewId` and `displayId` from the ID, `langcode`                          |
| `block.system_breadcrumb_block`      | `DruxtBreadcrumb` | `langcode`                                                                |

The block label shows when the block displays it, as an `h2`. The block's
element has the instance's UUID as `data-canvas-uuid`.

A block wrapper finds the Druxt component each time it renders. Without the
Druxt module, development shows a message in the block's place, and
production renders an empty element. A more specific wrapper replaces a block
wrapper, such as `DruxtCanvasBlockSystemMenuBlockMain` for the main menu.

## Rendering a page yourself

Render a Canvas page anywhere with its UUID, or with a resource you already
have:

```vue
<DruxtCanvas uuid="efff9394-e546-4d64-98e8-295c92367d52" />
<DruxtCanvas :model-value="resource" />
```

DruxtCanvas sets the page title and meta tags only when the page is the
router's current route. Set its `metatags` prop to `true` to set them for a
page you render yourself.

The Metatag title of a routed page is Drupal's whole title, with the site's
name in it. DruxtCanvas uses it whole, and a title template, such as the one
`@druxt/site` sets, does not add the name again. The front page's title is
left to the title template.

## Your own Canvas page wrapper

DruxtRouter renders a routed page with DruxtEntity in the `full` view mode.
DruxtEntity names its wrappers from the display Drupal has:

- **Drupal has no display for Canvas pages**, as stock Drupal does. A routed
  page then renders through `DruxtEntityCanvasPageFull`, or through a site's
  own `DruxtEntityCanvasPageCanvasPageFull`.
- **Drupal has a `default` display and no `full` one**, once a site saves
  one. The wrappers are then named from `default`. The module's
  `DruxtEntityCanvasPage` hands a routed page on to `DruxtEntityCanvasPageFull`,
  the site's own when it has one. A site's own more specific wrapper is then
  named for `default`, such as `DruxtEntityCanvasPageCanvasPageDefault`. It
  reads the `mode` prop and renders the tree only for `full`.

Druxt reads the `druxt` settings of that wrapper alone. The module's wrappers
read a Canvas page whole, with `query.schema: false`, but a site's own wrapper
does not inherit that setting. Set it in yours, so DruxtEntity asks Drupal
for the page's `components` field. This is
`components/DruxtEntityCanvasPageCanvasPageDefault.vue`, for a site with a
`default` display:

```vue
<script setup lang="ts">
defineOptions({ druxt: { query: { schema: false } } })

defineProps({
  entity: { type: Object, required: true },
  langcode: { type: String, default: undefined },
  mode: { type: String, default: undefined },
})
</script>

<template>
  <main v-if="mode === 'full'">
    <h1>{{ entity.attributes.title }}</h1>
    <DruxtCanvas :model-value="entity" :langcode="langcode" />
  </main>
  <h2 v-else>{{ entity.attributes.title }}</h2>
</template>
```

Named `DruxtEntityCanvasPageCanvasPageFull`, for a site with no display, the
wrapper renders only the `full` mode and needs no `mode` prop.

## Runtime exports

`@druxt-contrib/canvas/runtime` exports:

| Export                      | What it is                                                                 |
| --------------------------- | -------------------------------------------------------------------------- |
| `druxtCanvasComponentProps` | The props a wrapper spreads into its own                                   |
| `DruxtCanvasComponentMixin` | The same props, as a mixin for the Options API                             |
| `blockMappings`             | The Druxt component each block wrapper renders, by the wrapper's name      |
| `buildCanvasTree`           | Builds a page's `components` field into a tree                             |
| `getComponentParts`         | The parts of a Canvas component ID, from which the wrapper names are built |
| `camelCase`                 | The camelCase of an input name, as a wrapper's props name it               |
| `getHead`                   | A Nuxt head object from a `metatag` field                                  |

It also exports the types, such as `CanvasNode` and `DruxtCanvasInstance`.

## Limits

This version renders what JSON:API returns to the role your site reads as:
for anonymous visitors, published pages. It does not do:

- **Drafts and preview.** Changes reach the site once an editor publishes them
  in Canvas. See [#4](https://github.com/druxt-contrib/druxt-canvas/issues/4).
- **Content templates**, Canvas trees for a content type's view mode. Nodes
  keep rendering through DruxtEntity.
- **Page variants**, the tree Canvas wraps around a page. Your Nuxt layout
  provides that part of the page.
- **Twig markup.** JSON:API sends a Twig component's inputs, not its markup, so
  each Twig component you use needs a wrapper.
- **Per-component access.** A block hidden from some roles in Drupal still
  reaches every reader through JSON:API. Don't rely on block access to hide
  content.
- **Menu blocks that start below the first level**, and a views block's
  `items_per_page` override. Write a wrapper for those.
- **Lists of objects as an input.** Canvas has none. Use child components in a
  slot instead.

## What differs from 0.x

Version 2 runs on Druxt 2 and Nuxt 4. Install it in place of 0.x, and change
your wrappers as below.

- **A wrapper receives only the props it declares.** Spread
  `druxtCanvasComponentProps` into its props. A wrapper written for 0.x can
  keep `DruxtCanvasComponentMixin`, which declares the same props. Import both
  from `@druxt-contrib/canvas/runtime`.
- **Slot props no longer reach the child components.** In 0.x, the props a
  wrapper passed to a Canvas slot reached each component in it. Now a slot
  renders its components with their own props alone.
- **The wrapper elements are gone.** Nuxt 2 rendered two elements around every
  Druxt module. Now a component with no wrapper renders its slots in place. A
  component with no slots and no wrapper renders nothing. The block wrappers
  keep their element with `data-canvas-uuid`. A routed page renders inside the
  element DruxtEntity renders, with its `druxt-entity` classes.
- **The order of a site's modules does not matter.** A block wrapper finds
  DruxtMenu, DruxtView or DruxtBreadcrumb when it renders. Without the module,
  development shows a message and production renders an empty element. In
  0.x, the block wrapper was left out of the build.
- **The block wrappers pass the same props.** On Druxt 2, DruxtMenu takes
  `name`, `depth` and `langcode`, and DruxtView takes `viewId`, `displayId`
  and `langcode`. DruxtBreadcrumb takes `langcode`. No prop name changed.
- **The router sets the canonical link.** DruxtRouter sets one for each route
  it resolves, so the page's `metatag` canonical is left out then. It is kept
  when the router sets none, as with `druxt.router.canonical: false`.
- **A listed page's link has its language prefix.** In 0.x, a page listed in
  a view linked to its alias with no prefix.
- **A `langcode` input no longer sets the language.** In 0.x, the
  input replaced the language a wrapper received. Now the wrapper gets the
  language it renders in, and the input stays in `canvas.inputs`.
- **Repeated meta tags all render.** In 0.x, a second `og:image` replaced the
  first. Now each tag renders.
- **A Canvas page is read whole.** The module's entity wrappers set
  `query.schema: false`, whatever the site's `query.schema` is. A wrapper of
  your own sets it too, as
  [Your own Canvas page wrapper](#your-own-canvas-page-wrapper) shows.
- **`value` is `modelValue`.** Pass a resource you already have as
  `:model-value`, as on every Druxt 2 module.
- **`v-model` is not set from a loaded page.** It hands DruxtCanvas a page. In
  0.x, DruxtCanvas emitted the page it loaded.
- **The functions moved to `@druxt-contrib/canvas/runtime`.** The package root
  exports the Nuxt module alone. `buildCanvasTree`, `blockMappings` and the
  other functions come from `@druxt-contrib/canvas/runtime`.
- **Some exports are gone.** `hasComponent`, `renderBlock`, `renderDebug` and
  the `./components/*` subpath have no replacement.
- **`buildCanvasTree(items, { warn })` is `buildCanvasTree(items, warn)`.**
  The function that reports a left-out instance is the second argument.
- **An input the wrapper does not declare is not in `$attrs`.** Read it from
  `canvas.inputs`.
- **A site's own `DruxtCanvas` or `DruxtCanvasComponent` replaces neither
  inside the module.** The module renders its own. A site's own page and
  component wrappers are used as before.

## Troubleshooting

These are the commonest problems. [Troubleshooting](docs/troubleshooting.md)
covers the rest.

- **`nuxt build` stops with `[fatal] 500: Internal Server Error`.** Patch
  Canvas, as [Requirements](#requirements) says.
- **A component renders nothing.** It has no slots and no wrapper. Druxt's
  development tools list the wrapper names it accepts.
- **A wrapper isn't used.** Check the name it registered under, as
  [Theming](docs/theming.md#naming-the-file) explains.
- **A menu, views or breadcrumb block is empty.** Install and list its Druxt
  module, as [Install](#install) shows.

## More documentation

These pages are also published as a [documentation site](https://contrib.druxtjs.org/druxt-canvas/).

- [Drupal setup](docs/drupal-setup.md): modules, permissions, OAuth clients
  and the Canvas patch
- [Theming](docs/theming.md): wrapper names, page wrappers, block wrappers and
  HTML inputs
- [Troubleshooting](docs/troubleshooting.md)
- [The example](https://github.com/druxt-contrib/druxt-canvas/tree/0.x/example),
  a Nuxt site and a Drupal site with Canvas
- [Contributing](CONTRIBUTING.md)

## Licence

[MIT](LICENSE), except `example/drupal/`, the example Drupal site, which is
[GPL-2.0-or-later](https://github.com/druxt-contrib/druxt-canvas/blob/0.x/example/drupal/LICENSE.txt)
like Drupal itself.
