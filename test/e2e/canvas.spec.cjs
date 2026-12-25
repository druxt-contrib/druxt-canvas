const { test, expect } = require('@playwright/test')

/**
 * End-to-end checks against the generated example application.
 *
 * The component tests render the components against a fake Drupal. These
 * read what a real Nuxt build of the module produces: the components it
 * registers, the blocks whose Druxt module is not installed, the site's own
 * wrapper components and the page head. test/e2e/server.spec.cjs reads the
 * server build.
 *
 * `/` and `/external` render Canvas pages saved from a Drupal CMS site with
 * Canvas (test/fixtures), for Mercury's components. The example backend has
 * Canvas too, with one page of its own, read at the end by its path and by
 * its uuid.
 */

test.describe('a saved Canvas page', () => {
  test('is served', async ({ page }) => {
    const response = await page.goto('/')
    expect(response.status()).toBe(200)
  })

  test('renders its tree through the site wrappers, in order', async ({
    page,
  }) => {
    await page.goto('/')

    await expect(page.locator('h1')).toHaveText('Druxt meets Canvas')
    await expect(page.locator('.text')).toContainText(
      'A Canvas page rendered by a Nuxt frontend.'
    )
    await expect(page.locator('section header h2')).toHaveText('Two cards')
    await expect(page.locator('section .columns article h3')).toHaveText([
      'First card',
      'Second card',
    ])
    await expect(page.locator('a.button')).toHaveText('Read the docs')
  })

  test('sets the head from its metatag field', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveTitle('Canvas demo page | Canvas demo')
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      '/demo'
    )
  })

  test('renders blocks whose Druxt module is not installed as empty elements', async ({
    page,
  }) => {
    await page.goto('/')

    // The page holds a menu block, and the example does not install
    // @druxt/menu. The block renders an empty element in production, with no
    // debug message, and the rest of the page renders. The page's views block
    // renders through the site's own wrapper, as the next test shows.
    await expect(page.locator('nav')).toHaveCount(0)
    await expect(page.locator('details')).toHaveCount(0)
    await expect(
      page.locator('[data-canvas-uuid="039863db-c7e7-49b5-9c7a-7a1325c9d4d6"]')
    ).toBeEmpty()
    await expect(page.locator('a.button')).toHaveText('Read the docs')
  })

  test("renders a site's own component in place of the module's wrapper of the same name", async ({
    page,
  }) => {
    await page.goto('/')

    // components/DruxtCanvasBlockViewsBlock.vue has the name of the module's
    // views block wrapper.
    await expect(
      page.locator(
        'aside.views-block[data-canvas-uuid="0655097b-ed45-46db-bdf3-37cf0b641503"]'
      )
    ).toHaveText('The recent_pages view goes here.')
  })

  test('renders a code component through a wrapper named in full', async ({
    page,
  }) => {
    await page.goto('/external')

    // components/DruxtCanvasJsDruxtCard.vue, the wrapper for js.druxt_card.
    await expect(page.locator('.druxt-card h3')).toHaveText('A Druxt card')
    await expect(page.locator('.druxt-card p')).toHaveText(
      'Props arrive as data.'
    )
  })

  test('matches the committed baseline @visual', async ({ page }) => {
    await page.goto('/')
    // Fonts and images settle after load; without this the first render is
    // captured mid-layout and every run differs from every other.
    await page.waitForLoadState('networkidle')
    await expect(page).toHaveScreenshot('home.png', { fullPage: true })
  })
})

test.describe('a Canvas page from the backend', () => {
  // The example backend's druxt_canvas_example recipe saves it: two code
  // component cards, one in the other's slot, then the main menu block.
  const expectTree = async (page) => {
    await expect(page.locator('.druxt-card > h3')).toHaveText([
      'From the backend',
      'A nested card',
    ])
    await expect(page.locator('.druxt-card .druxt-card p')).toHaveText(
      "In the outer card's content slot."
    )
    await expect(page.locator('nav')).toHaveCount(0)
  }

  test('renders by its path, through DruxtRouter and DruxtEntity', async ({
    page,
  }) => {
    const response = await page.goto('/canvas-demo')
    expect(response.status()).toBe(200)

    await expect(page).toHaveTitle('Canvas on the backend')
    await expectTree(page)
  })

  test('renders by uuid, fetched through the Druxt store', async ({ page }) => {
    const response = await page.goto('/backend')
    expect(response.status()).toBe(200)

    await expectTree(page)
  })
})
