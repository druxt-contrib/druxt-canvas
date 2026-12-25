// The types of runtime-sourcemaps.mjs, for the build config that imports it.

/** A source file, as the module builder hands it to a loader. */
interface LoaderInput {
  path: string
  srcPath?: string
  getContents: () => Promise<string>
}

/** One file a loader asks the module builder to write. */
interface LoaderOutput {
  contents: string
  path: string
  extension: string
  srcPath?: string
  declaration?: boolean
}

/**
 * Transpiles a TypeScript runtime file, and writes its source map beside it.
 */
export declare const typescriptWithSourceMap: (
  input: LoaderInput,
  context: { options: Record<string, unknown> }
) => Promise<LoaderOutput[] | undefined>

/**
 * Adds runtime source maps to a package's build config.
 */
export declare const withRuntimeSourceMaps: (
  config?: Record<string, unknown>
) => Record<string, unknown>
