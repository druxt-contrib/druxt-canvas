---
'@druxt-contrib/canvas': major
---

DruxtCanvas now runs on Druxt 2 and Nuxt 4. It needs Nuxt `^4.4.4`, and it installs `@druxt/core`, `@druxt/entity` and `@druxt/router` itself.

- A wrapper spreads `druxtCanvasComponentProps` into its props, and receives only the props it declares. `DruxtCanvasComponentMixin` declares the same props, for a wrapper written with the Options API. Both come from `@druxt-contrib/canvas/runtime`.
- The props a wrapper passes to a Canvas slot no longer reach the components in it.
- A component with no wrapper renders its slots in place, with no element around them.
- The block wrappers find DruxtMenu, DruxtView and DruxtBreadcrumb when they render, so the order of the site's modules does not matter. Without the module, development shows a message and production renders an empty element.
- Pass a resource you already have to DruxtCanvas as `modelValue`, in place of `value`.
- The page's `metatag` canonical link is left out when DruxtRouter sets one.
- A Canvas page listed in a view links to it under its language prefix.
- Repeated meta tags, such as several `og:image` tags, all render.
- The module's entity wrappers read a Canvas page whole, whatever the site's `query.schema` is. A site's own wrapper for a Canvas page sets `druxt: { query: { schema: false } }` itself.
