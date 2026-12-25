import { vi } from 'vitest'
import { canvasSite } from './fake-drupal'

// Every component test starts with the fixtures' Drupal.
vi.stubGlobal('fetch', canvasSite().fetch)
