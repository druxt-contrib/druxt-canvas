# Troubleshooting

In development, a module that fails shows Druxt's debug message in its place.
A missing wrapper goes to Druxt's development tools. The module's warnings
appear in the console, browser or server, after `[druxt-canvas]`. Production
shows and logs none of these.

- [The build](#the-build)
- [A page](#a-page)
- [A component](#a-component)
- [Warnings](#warnings)

## The build

### `[fatal] 500: Internal Server Error`

Canvas 1.12.0 to 1.14.0 answer HTTP 500 to the second page of a JSON:API collection of
configuration entities, which Druxt Schema reads during the build. Patch
Canvas, as [Drupal setup](drupal-setup.md#canvas-1120-and-the-druxt-build)
shows.

### `Cannot find module '@druxt/menu'`, or another Druxt module

Install the Druxt modules `nuxt.config.ts` lists, as the
[Install](../README.md#install) section shows. The module installs
`@druxt/core`, `@druxt/entity` and `@druxt/router` itself.

## A page

### A Canvas path shows the site's 404 page

Decoupled Router didn't resolve the path. Check that the page is published, or
readable by the role your site reads as, and that its path alias is the one you
opened. A page without an alias is at `/page/<id>`.

### The page renders nothing

The page could not be loaded: the UUID is wrong, the page is unpublished, or
the role your site reads as can't view it. In development, Druxt's debug
message shows the status, such as `404: Not Found` or `403: Forbidden`. In
production, the page renders nothing, and the response status doesn't change. A path DruxtRouter can't resolve gets the router's 404 instead.

### The page has no title or meta tags

Install Metatag on Drupal, as [Drupal setup](drupal-setup.md#modules) says.
DruxtCanvas sets the head only for the current route's page, unless you set
its `metatags` prop.

### An editor's change isn't on the site

Canvas keeps changes as drafts until an editor publishes them in Canvas.
JSON:API, and so the site, sees published changes only. A generated site also
needs a new build.

## A component

### A component renders nothing

It has no Canvas slots and no wrapper component. In development, Druxt's
development tools name the wrapper components it would accept. Write one, as
[Theming](theming.md#component-wrappers) describes.

### A wrapper isn't used

Check the name Nuxt registered it under. Nuxt drops the folder names that the
file name repeats at its start. See [Naming the file](theming.md#naming-the-file).

A wrapper of your own for a Canvas page is named from the display Drupal has.
Stock Drupal has no view display for Canvas pages, and a routed page renders
through `DruxtEntityCanvasPageFull` or a site's own
`DruxtEntityCanvasPageCanvasPageFull`. Once a site saves a `default` display
and no `full` one, the wrappers are named from `default`. The module's listed
wrapper then hands a routed page on to `DruxtEntityCanvasPageFull`, the site's
own when it has one. A more specific wrapper of your own is then named for
`default`, such as `DruxtEntityCanvasPageCanvasPageDefault`, and reads the
`mode` prop to render the tree only for `full`.

A wrapper of your own for a Canvas page needs `query.schema: false`, as
[Your own Canvas page wrapper](../README.md#your-own-canvas-page-wrapper)
shows.

### A wrapper's props are empty

Check the prop names: inputs arrive in camelCase, so `heading_text` is
`headingText`. Then check that the page's `components` items have
`inputs_resolved`, as [Check the site](drupal-setup.md#check-the-site)
describes.

### A menu, views or breadcrumb block renders nothing

Its Druxt module isn't in the site's `modules`. Development shows a message
that names it. Install `@druxt/menu`, `@druxt/views` or `@druxt/breadcrumb`,
and add it to the modules.

## Warnings

### `[druxt-canvas] Left out component instance <uuid> (<reason>) of <type> <id>.`

The page's `components` field has an item DruxtCanvas can't place, so it is
left out rather than shown somewhere Canvas didn't put it. The reason is one
of:

- `orphan`: its parent isn't on the page.
- `slot`: it has a parent but no slot.
- `cycle`: no top-level component reaches it. Its parents form a loop, or an
  ancestor was left out as an orphan or for a missing slot, so check the
  ancestors' warnings too.
- `invalid`: it has no UUID or no component ID.
- `duplicate`: an earlier item has the same UUID. The first one is kept.

Report it on the
[issue queue](https://github.com/druxt-contrib/druxt-canvas/issues), with a
small example of the page's `components` field. Leave out unpublished content
and anything private: the issue queue is public.

### `[druxt-canvas] Not rendering <type> <id> inside itself.`

A page holds a view or a reference that lists the page itself. DruxtCanvas
renders it once, not inside itself.
