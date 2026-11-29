# Third-party software

Notely 0.6.0 is built with the open-source packages below. Packages marked **runtime** ship inside the application (main process dependencies); the others are used to build the app, and those used by the user interface are bundled into it.

The installer also ships Electron and Chromium with their own notices (`LICENSE.electron.txt` and `LICENSES.chromium.html` in the installation folder). Pandoc is not bundled: it is used only when the user has installed it.

Generated with `pnpm licenses list --json`.

## Licenses used

| License | Packages |
| --- | --- |
| MIT | 809 |
| ISC | 34 |
| Apache-2.0 | 33 |
| BSD-2-Clause | 23 |
| BSD-3-Clause | 15 |
| BlueOak-1.0.0 | 10 |
| MPL-2.0 | 4 |
| MIT-0 | 2 |
| OFL-1.1 | 2 |
| Python-2.0 | 1 |
| CC-BY-4.0 | 1 |
| (MPL-2.0 OR Apache-2.0) | 1 |
| CC0-1.0 | 1 |
| WTFPL OR ISC | 1 |
| WTFPL | 1 |
| 0BSD | 1 |
| (MIT OR CC0-1.0) | 1 |
| (WTFPL OR MIT) | 1 |

## Packages

| Package | Version | License | Runtime | Homepage |
| --- | --- | --- | --- | --- |
| @acemir/cssom | 0.9.33 | MIT |  | https://github.com/acemir/CSSOM#readme |
| @asamuzakjp/css-color | 5.1.11 | MIT |  | https://github.com/asamuzaK/cssColor#readme |
| @asamuzakjp/dom-selector | 6.8.1 | MIT |  | https://github.com/asamuzaK/domSelector#readme |
| @asamuzakjp/generational-cache | 1.0.1 | MIT |  | https://github.com/asamuzaK/generationalCache |
| @asamuzakjp/nwsapi | 2.3.9 | MIT |  | http://javascript.nwbox.com/nwsapi/ |
| @axe-core/playwright | 4.14.1 | MPL-2.0 |  | https://github.com/dequelabs/axe-core-npm#readme |
| @babel/code-frame | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-code-frame |
| @babel/compat-data | 7.29.7 | MIT |  | https://github.com/babel/babel#readme |
| @babel/core | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-core |
| @babel/generator | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-generator |
| @babel/helper-annotate-as-pure | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-helper-annotate-as-pure |
| @babel/helper-compilation-targets | 7.29.13 | MIT |  | https://github.com/babel/babel#readme |
| @babel/helper-create-class-features-plugin | 7.29.16 | MIT |  | https://github.com/babel/babel#readme |
| @babel/helper-globals | 7.29.7 | MIT |  | https://github.com/babel/babel#readme |
| @babel/helper-member-expression-to-functions | 7.29.14 | MIT |  | https://babel.dev/docs/en/next/babel-helper-member-expression-to-functions |
| @babel/helper-module-imports | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-helper-module-imports |
| @babel/helper-module-transforms | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-helper-module-transforms |
| @babel/helper-optimise-call-expression | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-helper-optimise-call-expression |
| @babel/helper-plugin-utils | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-helper-plugin-utils |
| @babel/helper-replace-supers | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-helper-replace-supers |
| @babel/helper-skip-transparent-expression-wrappers | 7.29.13 | MIT |  | https://github.com/babel/babel#readme |
| @babel/helper-string-parser | 7.29.15 | MIT |  | https://babel.dev/docs/en/next/babel-helper-string-parser |
| @babel/helper-validator-identifier | 7.29.7 | MIT |  | https://github.com/babel/babel#readme |
| @babel/helper-validator-option | 7.29.7 | MIT |  | https://github.com/babel/babel#readme |
| @babel/helpers | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-helpers |
| @babel/parser | 7.29.15 | MIT |  | https://babel.dev/docs/en/next/babel-parser |
| @babel/plugin-syntax-jsx | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-plugin-syntax-jsx |
| @babel/plugin-syntax-typescript | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-plugin-syntax-typescript |
| @babel/plugin-transform-arrow-functions | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-plugin-transform-arrow-functions |
| @babel/plugin-transform-modules-commonjs | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-plugin-transform-modules-commonjs |
| @babel/plugin-transform-typescript | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-plugin-transform-typescript |
| @babel/preset-typescript | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-preset-typescript |
| @babel/runtime | 8.1.4 | MIT |  | https://babel.dev/docs/en/next/babel-runtime |
| @babel/template | 7.29.7 | MIT |  | https://babel.dev/docs/en/next/babel-template |
| @babel/traverse | 7.29.16 | MIT |  | https://babel.dev/docs/en/next/babel-traverse |
| @babel/types | 7.29.15 | MIT |  | https://babel.dev/docs/en/next/babel-types |
| @base-ui/react | 1.9.0 | MIT |  | https://base-ui.com |
| @base-ui/utils | 0.5.0 | MIT |  | https://github.com/mui/base-ui#readme |
| @bramus/specificity | 2.4.5 | MIT |  | https://github.com/bramus/specificity#readme |
| @codemirror/autocomplete | 6.20.4 | MIT |  |  |
| @codemirror/commands | 6.11.2 | MIT |  |  |
| @codemirror/lang-angular | 0.1.4 | MIT |  | https://github.com/codemirror/lang-angular#readme |
| @codemirror/lang-cpp | 6.0.3 | MIT |  | https://github.com/codemirror/lang-cpp#readme |
| @codemirror/lang-css | 6.3.1 | MIT |  | https://github.com/codemirror/lang-css#readme |
| @codemirror/lang-go | 6.0.1 | MIT |  | https://github.com/codemirror/lang-go#readme |
| @codemirror/lang-html | 6.4.12 | MIT |  |  |
| @codemirror/lang-java | 6.0.2 | MIT |  | https://github.com/codemirror/lang-java#readme |
| @codemirror/lang-javascript | 6.2.5 | MIT |  | https://github.com/codemirror/lang-javascript#readme |
| @codemirror/lang-jinja | 6.0.1 | MIT |  |  |
| @codemirror/lang-json | 6.0.2 | MIT |  | https://github.com/codemirror/lang-json#readme |
| @codemirror/lang-less | 6.0.2 | MIT |  | https://github.com/codemirror/lang-less#readme |
| @codemirror/lang-liquid | 6.3.4 | MIT |  |  |
| @codemirror/lang-markdown | 6.5.3 | MIT |  |  |
| @codemirror/lang-php | 6.0.2 | MIT |  | https://github.com/codemirror/lang-php#readme |
| @codemirror/lang-python | 6.2.1 | MIT |  | https://github.com/codemirror/lang-python#readme |
| @codemirror/lang-rust | 6.0.2 | MIT |  | https://github.com/codemirror/lang-rust#readme |
| @codemirror/lang-sass | 6.0.2 | MIT |  | https://github.com/codemirror/lang-sass#readme |
| @codemirror/lang-sql | 6.10.0 | MIT |  | https://github.com/codemirror/lang-sql#readme |
| @codemirror/lang-vue | 0.1.3 | MIT |  | https://github.com/codemirror/lang-vue#readme |
| @codemirror/lang-wast | 6.0.2 | MIT |  | https://github.com/codemirror/lang-wast#readme |
| @codemirror/lang-xml | 6.1.0 | MIT |  | https://github.com/codemirror/lang-xml#readme |
| @codemirror/lang-yaml | 6.1.3 | MIT |  | https://github.com/codemirror/lang-yaml#readme |
| @codemirror/language | 6.13.1 | MIT |  |  |
| @codemirror/language-data | 6.5.2 | MIT |  | https://github.com/codemirror/language-data#readme |
| @codemirror/legacy-modes | 6.5.5 | MIT |  |  |
| @codemirror/lint | 6.9.8 | MIT |  |  |
| @codemirror/search | 6.7.3 | MIT |  |  |
| @codemirror/state | 6.7.6 | MIT |  |  |
| @codemirror/streamparser | 6.0.0 | MIT |  |  |
| @codemirror/theme-one-dark | 6.1.3 | MIT |  | https://github.com/codemirror/theme-one-dark#readme |
| @codemirror/view | 6.44.2 | MIT |  |  |
| @csstools/color-helpers | 6.1.3 | MIT-0 |  | https://github.com/csstools/postcss-plugins/tree/main/packages/color-helpers#readme |
| @csstools/css-calc | 3.4.4 | MIT |  | https://github.com/csstools/postcss-plugins/tree/main/packages/css-calc#readme |
| @csstools/css-color-parser | 4.2.8 | MIT |  | https://github.com/csstools/postcss-plugins/tree/main/packages/css-color-parser#readme |
| @csstools/css-parser-algorithms | 4.0.3 | MIT |  | https://github.com/csstools/postcss-plugins/tree/main/packages/css-parser-algorithms#readme |
| @csstools/css-syntax-patches-for-csstree | 1.1.17 | MIT-0 |  | https://github.com/csstools/postcss-plugins/tree/main/packages/css-syntax-patches-for-csstree#readme |
| @csstools/css-tokenizer | 4.0.3 | MIT |  | https://github.com/csstools/postcss-plugins/tree/main/packages/css-tokenizer#readme |
| @dnd-kit/accessibility | 3.1.1 | MIT |  | https://github.com/clauderic/dnd-kit#readme |
| @dnd-kit/core | 6.3.1 | MIT |  | https://github.com/clauderic/dnd-kit#readme |
| @dnd-kit/sortable | 10.0.0 | MIT |  | https://github.com/clauderic/dnd-kit#readme |
| @dnd-kit/utilities | 3.2.2 | MIT |  | https://github.com/clauderic/dnd-kit#readme |
| @dotenvx/dotenvx | 1.75.1 | BSD-3-Clause |  | https://github.com/dotenvx/dotenvx |
| @dotenvx/primitives | 0.8.0 | BSD-3-Clause |  | https://github.com/dotenvx/dotenvx |
| @drizzle-team/brocli | 0.10.2 | Apache-2.0 |  | https://github.com/drizzle-team/brocli |
| @dual-bundle/import-meta-resolve | 4.2.1 | MIT |  | https://github.com/un-es/import-meta-resolve#readme |
| @electron-internal/extract-zip | 1.0.10 | MIT | runtime | https://github.com/electron/extract-zip#readme |
| @electron-toolkit/eslint-config-prettier | 3.0.1 | MIT |  | https://github.com/alex8088/electron-toolkit/tree/master/packages/eslint-config-prettier#readme |
| @electron-toolkit/eslint-config-ts | 4.0.0 | MIT |  | https://github.com/alex8088/electron-toolkit/tree/master/packages/eslint-config-ts#readme |
| @electron-toolkit/tsconfig | 2.0.0 | MIT |  | https://github.com/alex8088/electron-toolkit/tree/master/packages/tsconfig#readme |
| @electron-toolkit/utils | 4.0.0 | MIT | runtime | https://github.com/alex8088/electron-toolkit/tree/master/packages/utils#readme |
| @electron/asar | 3.4.1 | MIT |  | https://github.com/electron/asar |
| @electron/fuses | 1.8.0 | MIT |  | https://github.com/electron/fuses#readme |
| @electron/get | 3.1.0, 5.1.0 | MIT | runtime | https://github.com/electron/get#readme |
| @electron/notarize | 2.5.0 | MIT |  | https://github.com/electron/notarize#readme |
| @electron/osx-sign | 1.3.3 | BSD-2-Clause |  | https://github.com/electron/osx-sign |
| @electron/rebuild | 4.2.1 | MIT |  | https://github.com/electron/rebuild |
| @electron/universal | 2.0.3 | MIT |  | https://github.com/electron/universal#readme |
| @electron/windows-sign | 1.2.2 | BSD-2-Clause |  | https://github.com/electron/windows-sign |
| @esbuild-kit/core-utils | 3.3.2 | MIT |  | https://github.com/esbuild-kit/core-utils#readme |
| @esbuild-kit/esm-loader | 2.6.5 | MIT |  | https://github.com/esbuild-kit/esm-loader#readme |
| @esbuild/win32-x64 | 0.18.20, 0.25.12, 0.28.2 | MIT |  | https://github.com/evanw/esbuild#readme |
| @eslint-community/eslint-utils | 4.10.1 | MIT |  | https://github.com/eslint-community/eslint-utils#readme |
| @eslint-community/regexpp | 4.12.4 | MIT |  | https://github.com/eslint-community/regexpp#readme |
| @eslint/config-array | 0.21.2 | Apache-2.0 |  | https://github.com/eslint/rewrite/tree/main/packages/config-array#readme |
| @eslint/config-helpers | 0.4.2 | Apache-2.0 |  | https://github.com/eslint/rewrite/tree/main/packages/config-helpers#readme |
| @eslint/core | 0.17.0 | Apache-2.0 |  | https://github.com/eslint/rewrite/tree/main/packages/core#readme |
| @eslint/eslintrc | 3.3.7 | MIT |  | https://github.com/eslint/eslintrc#readme |
| @eslint/js | 9.39.5, 10.0.1 | MIT |  | https://eslint.org |
| @eslint/object-schema | 2.1.7 | Apache-2.0 |  | https://github.com/eslint/rewrite/tree/main/packages/object-schema#readme |
| @eslint/plugin-kit | 0.4.1 | Apache-2.0 |  | https://github.com/eslint/rewrite/tree/main/packages/plugin-kit#readme |
| @exodus/bytes | 1.16.0 | MIT |  | https://github.com/ExodusOSS/bytes |
| @floating-ui/core | 1.8.0 | MIT |  | https://floating-ui.com |
| @floating-ui/dom | 1.8.0 | MIT |  | https://floating-ui.com |
| @floating-ui/react-dom | 2.1.9 | MIT |  | https://floating-ui.com/docs/react-dom |
| @floating-ui/utils | 0.2.12 | MIT |  | https://floating-ui.com |
| @fontsource-variable/inter | 5.3.0 | OFL-1.1 |  | https://fontsource.org/fonts/inter |
| @fontsource-variable/outfit | 5.3.0 | OFL-1.1 |  | https://fontsource.org/fonts/outfit |
| @hookform/resolvers | 7.0.9 | MIT |  | https://react-hook-form.com |
| @humanfs/core | 0.19.2 | Apache-2.0 |  | https://github.com/humanwhocodes/humanfs#readme |
| @humanfs/node | 0.16.8 | Apache-2.0 |  | https://github.com/humanwhocodes/humanfs#readme |
| @humanfs/types | 0.15.0 | Apache-2.0 |  | https://github.com/humanwhocodes/humanfs#readme |
| @humanwhocodes/module-importer | 1.0.1 | Apache-2.0 |  | https://github.com/humanwhocodes/module-importer#readme |
| @humanwhocodes/retry | 0.4.3 | Apache-2.0 |  | https://github.com/humanwhocodes/retry#readme |
| @isaacs/fs-minipass | 4.0.1 | ISC |  | https://github.com/npm/fs-minipass#readme |
| @isaacs/nonrecursive-glob-match | 1.1.0 | BlueOak-1.0.0 |  |  |
| @jridgewell/gen-mapping | 0.3.13 | MIT |  | https://github.com/jridgewell/sourcemaps/tree/main/packages/gen-mapping |
| @jridgewell/remapping | 2.3.5 | MIT |  | https://github.com/jridgewell/sourcemaps/tree/main/packages/remapping |
| @jridgewell/resolve-uri | 3.1.3 | MIT |  | https://github.com/jridgewell/resolve-uri#readme |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT |  | https://github.com/jridgewell/sourcemaps/tree/main/packages/sourcemap-codec |
| @jridgewell/trace-mapping | 0.3.31 | MIT |  | https://github.com/jridgewell/sourcemaps/tree/main/packages/trace-mapping |
| @lezer/common | 1.5.7 | MIT |  |  |
| @lezer/cpp | 1.1.6 | MIT |  |  |
| @lezer/css | 1.3.9 | MIT |  |  |
| @lezer/go | 1.0.1 | MIT |  | https://github.com/lezer-parser/go#readme |
| @lezer/highlight | 1.2.5 | MIT |  |  |
| @lezer/html | 1.3.13 | MIT |  | https://github.com/lezer-parser/html#readme |
| @lezer/java | 1.2.1 | MIT |  |  |
| @lezer/javascript | 1.5.7 | MIT |  |  |
| @lezer/json | 1.0.3 | MIT |  | https://github.com/lezer-parser/json#readme |
| @lezer/lr | 1.4.13 | MIT |  |  |
| @lezer/markdown | 1.8.2 | MIT |  |  |
| @lezer/php | 1.0.6 | MIT |  |  |
| @lezer/python | 1.1.20 | MIT |  |  |
| @lezer/rust | 1.0.3 | MIT |  |  |
| @lezer/sass | 1.1.0 | MIT |  | https://github.com/lezer-parser/sass#readme |
| @lezer/xml | 1.0.6 | MIT |  | https://github.com/lezer-parser/xml#readme |
| @lezer/yaml | 1.0.4 | MIT |  | https://github.com/lezer-parser/yaml#readme |
| @malept/cross-spawn-promise | 2.0.0 | Apache-2.0 |  | https://github.com/malept/cross-spawn-promise#readme |
| @malept/flatpak-bundler | 0.4.0 | MIT |  | https://github.com/malept/flatpak-bundler#readme |
| @marijn/find-cluster-break | 1.0.4 | MIT |  | https://code.haverbeke.berlin/marijn/find-cluster-break |
| @milkdown/components | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/core | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/crepe | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/ctx | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/exception | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/kit | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-block | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-clipboard | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-cursor | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-diff | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-history | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-indent | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-listener | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-slash | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-streaming | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-tooltip | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-trailing | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/plugin-upload | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/preset-commonmark | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/preset-gfm | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/prose | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/transformer | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @milkdown/utils | 7.23.1 | MIT |  | https://github.com/Milkdown/milkdown#readme |
| @modelcontextprotocol/core | 2.4.0 | Apache-2.0 |  | https://modelcontextprotocol.io |
| @modelcontextprotocol/server | 2.4.0 | Apache-2.0 |  | https://modelcontextprotocol.io |
| @noble/hashes | 1.8.0 | MIT |  | https://paulmillr.com/noble/ |
| @nodelib/fs.scandir | 2.1.5 | MIT |  | https://github.com/nodelib/nodelib/tree/master#readme |
| @nodelib/fs.stat | 2.0.5 | MIT |  | https://github.com/nodelib/nodelib/tree/master#readme |
| @nodelib/fs.walk | 1.2.8 | MIT |  | https://github.com/nodelib/nodelib/tree/master#readme |
| @ocavue/utils | 1.13.0 | MIT |  | https://github.com/ocavue/utils#readme |
| @oxc-project/types | 0.156.0, 0.160.0 | MIT |  | https://oxc.rs |
| @peculiar/asn1-schema | 2.11.1 | MIT |  | https://github.com/PeculiarVentures/asn1-schema/tree/master/packages/schema#readme |
| @peculiar/json-schema | 1.1.12 | MIT |  | https://github.com/PeculiarVentures/json-schema#readme |
| @peculiar/utils | 2.0.3 | MIT |  | https://github.com/PeculiarVentures/pvtsutils#readme |
| @peculiar/webcrypto | 1.7.2 | MIT |  | https://github.com/PeculiarVentures/webcrypto#readme |
| @pkgr/core | 0.3.6 | MIT |  | https://github.com/un-ts/pkgr/blob/master/packages/core |
| @playwright/test | 1.65.1 | Apache-2.0 |  | https://playwright.dev |
| @radix-ui/primitive | 1.2.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-compose-refs | 1.1.5 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-context | 1.3.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-dialog | 1.3.1 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-dismissable-layer | 1.2.1 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-focus-guards | 1.2.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-focus-scope | 1.3.1 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-id | 1.1.4 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-portal | 1.2.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-presence | 1.1.11 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-primitive | 2.2.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-slot | 1.5.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-use-callback-ref | 1.1.5 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-use-controllable-state | 1.3.0 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-use-effect-event | 0.0.5 | MIT |  | https://radix-ui.com/primitives |
| @radix-ui/react-use-layout-effect | 1.1.4 | MIT |  | https://radix-ui.com/primitives |
| @remix-run/route-pattern | 0.22.1 | MIT |  | https://github.com/remix-run/remix/tree/main/packages/route-pattern#readme |
| @rolldown/binding-win32-x64-msvc | 1.2.19, 1.3.4 | MIT |  | https://rolldown.rs/ |
| @rolldown/pluginutils | 1.1.1 | MIT |  | https://github.com/rolldown/plugins/tree/main/packages/pluginutils#readme |
| @sec-ant/readable-stream | 0.4.1 | MIT |  | https://github.com/Sec-ant/readable-stream |
| @shadcn/registry | 0.2.2 | MIT |  | https://ui.shadcn.com/docs/registry |
| @sindresorhus/is | 4.6.0 | MIT |  | https://github.com/sindresorhus/is#readme |
| @sindresorhus/merge-streams | 4.0.0 | MIT |  | https://github.com/sindresorhus/merge-streams#readme |
| @standard-schema/utils | 0.3.0 | MIT |  | https://github.com/standard-schema/standard-schema#readme |
| @szmarczak/http-timer | 4.0.6 | MIT |  | https://github.com/szmarczak/http-timer#readme |
| @tailwindcss/node | 4.3.5 | MIT |  | https://tailwindcss.com |
| @tailwindcss/oxide | 4.3.5 | MIT |  | https://github.com/tailwindlabs/tailwindcss#readme |
| @tailwindcss/oxide-wasm32-wasi | 4.3.5 | MIT |  | https://github.com/tailwindlabs/tailwindcss#readme |
| @tailwindcss/oxide-win32-x64-msvc | 4.3.5 | MIT |  | https://github.com/tailwindlabs/tailwindcss#readme |
| @tailwindcss/vite | 4.3.5 | MIT |  | https://tailwindcss.com |
| @tanstack/react-store | 0.11.4 | MIT |  | https://tanstack.com/store |
| @tanstack/react-table | 9.3.1 | MIT |  | https://tanstack.com/table |
| @tanstack/store | 0.11.3 | MIT |  | https://tanstack.com/store |
| @tanstack/table-core | 9.3.1 | MIT |  | https://tanstack.com/table |
| @ts-morph/common | 0.29.1 | MIT |  | https://github.com/dsherret/ts-morph#readme |
| @types/adm-zip | 0.6.0 | MIT |  |  |
| @types/better-sqlite3 | 9.6.0 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/better-sqlite3 |
| @types/cacheable-request | 6.0.3 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/cacheable-request |
| @types/chai | 5.2.3 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/chai |
| @types/debug | 4.1.13 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/debug |
| @types/deep-eql | 4.0.2 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/deep-eql |
| @types/estree | 1.0.11 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/estree |
| @types/fs-extra | 9.0.13 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/fs-extra |
| @types/hast | 3.0.5 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/hast |
| @types/http-cache-semantics | 4.2.0 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/http-cache-semantics |
| @types/json-schema | 7.0.15 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/json-schema |
| @types/katex | 0.16.8 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/katex |
| @types/keyv | 3.1.4 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/keyv |
| @types/lodash | 4.17.28 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/lodash |
| @types/lodash-es | 4.17.12 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/lodash-es |
| @types/mdast | 4.0.4 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/mdast |
| @types/ms | 2.1.0 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/ms |
| @types/node | 24.19.4 | MIT | runtime | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/node |
| @types/react | 19.3.3 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react |
| @types/react-dom | 19.3.0 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/react-dom |
| @types/responselike | 1.0.3 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/responselike |
| @types/sanitize-html | 2.16.2 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/sanitize-html |
| @types/trusted-types | 2.0.7 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/trusted-types |
| @types/unist | 3.0.3 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/unist |
| @types/validate-npm-package-name | 4.0.2 | MIT |  | https://github.com/DefinitelyTyped/DefinitelyTyped/tree/master/types/validate-npm-package-name |
| @typescript-eslint/eslint-plugin | 8.74.0 | MIT |  | https://typescript-eslint.io/packages/eslint-plugin |
| @typescript-eslint/parser | 8.74.0 | MIT |  | https://typescript-eslint.io/packages/parser |
| @typescript-eslint/project-service | 8.74.0 | MIT |  | https://typescript-eslint.io |
| @typescript-eslint/scope-manager | 8.74.0 | MIT |  | https://typescript-eslint.io/packages/scope-manager |
| @typescript-eslint/tsconfig-utils | 8.74.0 | MIT |  | https://typescript-eslint.io |
| @typescript-eslint/type-utils | 8.74.0 | MIT |  | https://typescript-eslint.io |
| @typescript-eslint/types | 8.74.0 | MIT |  | https://typescript-eslint.io |
| @typescript-eslint/typescript-estree | 8.74.0 | MIT |  | https://typescript-eslint.io/packages/typescript-estree |
| @typescript-eslint/utils | 8.74.0 | MIT |  | https://typescript-eslint.io/packages/utils |
| @typescript-eslint/visitor-keys | 8.74.0 | MIT |  | https://typescript-eslint.io |
| @vitejs/plugin-react | 6.3.0 | MIT |  | https://github.com/vitejs/vite-plugin-react/tree/main/packages/plugin-react#readme |
| @vitest/mocker | 5.1.2 | MIT |  | https://github.com/vitest-dev/vitest/tree/main/packages/mocker |
| @vitest/spy | 5.1.2 | MIT |  | https://vitest.dev/api/mock |
| @vue/compiler-core | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/compiler-core#readme |
| @vue/compiler-dom | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/compiler-dom#readme |
| @vue/compiler-sfc | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/compiler-sfc#readme |
| @vue/compiler-ssr | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/compiler-ssr#readme |
| @vue/reactivity | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/reactivity#readme |
| @vue/runtime-core | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/runtime-core#readme |
| @vue/runtime-dom | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/runtime-dom#readme |
| @vue/server-renderer | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/server-renderer#readme |
| @vue/shared | 3.5.46 | MIT |  | https://github.com/vuejs/core/tree/main/packages/shared#readme |
| @xmldom/xmldom | 0.8.15 | MIT |  | https://github.com/xmldom/xmldom |
| abbrev | 4.0.0 | ISC |  | https://github.com/npm/abbrev-js#readme |
| acorn | 8.19.0 | MIT |  | https://github.com/acornjs/acorn |
| acorn-jsx | 5.3.2 | MIT |  | https://github.com/acornjs/acorn-jsx |
| adm-zip | 0.6.1 | MIT | runtime | https://github.com/cthackers/adm-zip |
| agent-base | 7.1.4 | MIT |  | https://github.com/TooTallNate/proxy-agents#readme |
| ajv | 6.15.0, 8.20.0 | MIT |  | https://ajv.js.org |
| ajv-formats | 2.1.1 | MIT |  | https://github.com/ajv-validator/ajv-formats#readme |
| ansi-colors | 4.1.3 | MIT |  | https://github.com/doowb/ansi-colors |
| ansi-regex | 5.0.1, 6.6.0 | MIT |  | https://github.com/chalk/ansi-regex#readme |
| ansi-styles | 4.3.0 | MIT |  | https://github.com/chalk/ansi-styles#readme |
| app-builder-lib | 26.18.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| argparse | 2.0.1 | Python-2.0 |  | https://github.com/nodeca/argparse#readme |
| aria-hidden | 1.2.6 | MIT |  | https://github.com/theKashey/aria-hidden#readme |
| array-buffer-byte-length | 1.0.2 | MIT |  | https://github.com/inspect-js/array-buffer-byte-length#readme |
| array-includes | 3.2.0 | MIT |  | https://github.com/es-shims/array-includes#readme |
| array.prototype.findlast | 1.2.5 | MIT |  | https://github.com/es-shims/Array.prototype.findLast#readme |
| array.prototype.flat | 1.3.3 | MIT |  | https://github.com/es-shims/Array.prototype.flat#readme |
| array.prototype.flatmap | 1.3.3 | MIT |  | https://github.com/es-shims/Array.prototype.flatMap#readme |
| array.prototype.tosorted | 1.1.4 | MIT |  | https://github.com/es-shims/Array.prototype.toSorted#readme |
| arraybuffer.prototype.slice | 1.0.4 | MIT |  | https://github.com/es-shims/ArrayBuffer.prototype.slice#readme |
| asn1js | 3.1.0 | BSD-3-Clause |  | https://github.com/PeculiarVentures/ASN1.js#readme |
| assertion-error | 2.0.1 | MIT |  | https://github.com/chaijs/assertion-error#readme |
| ast-types | 0.16.3 | MIT |  | https://github.com/benjamn/ast-types |
| async | 3.2.6 | MIT |  | https://caolan.github.io/async/ |
| async-exit-hook | 2.0.1 | MIT |  | https://github.com/tapppi/async-exit-hook#readme |
| async-function | 1.0.0 | MIT |  | https://github.com/ljharb/async-function#readme |
| asynckit | 0.4.0 | MIT |  | https://github.com/alexindigo/asynckit#readme |
| at-least-node | 1.0.0 | ISC |  | https://github.com/RyanZim/at-least-node#readme |
| atomically | 1.7.0 | MIT |  | https://github.com/fabiospampinato/atomically#readme |
| available-typed-arrays | 1.0.7 | MIT |  | https://github.com/inspect-js/available-typed-arrays#readme |
| aws4 | 1.13.2 | MIT |  | https://github.com/mhart/aws4#readme |
| axe-core | 4.14.1 | MPL-2.0 |  | https://www.deque.com/axe/ |
| bail | 2.0.2 | MIT |  | https://github.com/wooorm/bail#readme |
| balanced-match | 1.0.2, 4.0.4 | MIT |  | https://github.com/juliangruber/balanced-match#readme |
| base64-js | 1.5.1 | MIT |  | https://github.com/beatgammit/base64-js |
| baseline-browser-mapping | 2.11.40 | Apache-2.0 |  | https://github.com/web-platform-dx/baseline-browser-mapping#readme |
| better-sqlite3 | 13.2.0 | MIT | runtime | http://github.com/WiseLibs/better-sqlite3 |
| bidi-js | 1.1.0 | MIT |  | https://github.com/lojjic/bidi-js#readme |
| bluebird | 3.7.2 | MIT |  | https://github.com/petkaantonov/bluebird |
| boolbase | 1.0.0 | ISC | runtime | https://github.com/fb55/boolbase |
| boolean | 3.2.0 | MIT |  | https://github.com/thenativeweb/boolean#readme |
| brace-expansion | 1.1.22, 2.1.8, 5.1.0 | MIT |  | https://github.com/juliangruber/brace-expansion#readme |
| braces | 3.0.3 | MIT |  | https://github.com/micromatch/braces |
| browserslist | 4.29.6 | MIT |  | https://github.com/browserslist/browserslist#readme |
| buffer-from | 1.1.2 | MIT |  | https://github.com/LinusU/buffer-from#readme |
| builder-util | 26.16.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| builder-util-runtime | 9.7.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| bundle-name | 4.1.1 | MIT |  | https://github.com/sindresorhus/bundle-name#readme |
| bytestreamjs | 2.0.1 | BSD-3-Clause |  | https://github.com/PeculiarVentures/ByteStream.js#readme |
| cac | 7.1.1 | MIT |  | https://github.com/cacjs/cac#readme |
| cacheable-lookup | 5.0.4 | MIT |  | https://github.com/szmarczak/cacheable-lookup#readme |
| cacheable-request | 7.0.4 | MIT |  | https://github.com/lukechilds/cacheable-request#readme |
| call-bind | 1.0.9 | MIT |  | https://github.com/ljharb/call-bind#readme |
| call-bind-apply-helpers | 1.0.2 | MIT |  | https://github.com/ljharb/call-bind-apply-helpers#readme |
| call-bound | 1.0.4 | MIT |  | https://github.com/ljharb/call-bound#readme |
| callsites | 3.1.0 | MIT |  | https://github.com/sindresorhus/callsites#readme |
| caniuse-lite | 1.0.30001829 | CC-BY-4.0 |  | https://github.com/browserslist/caniuse-lite#readme |
| ccount | 2.0.1 | MIT |  | https://github.com/wooorm/ccount#readme |
| chai | 6.3.0 | MIT |  | http://chaijs.com |
| chalk | 4.1.2, 5.6.2 | MIT |  | https://github.com/chalk/chalk#readme |
| character-entities | 2.0.2 | MIT |  | https://github.com/wooorm/character-entities#readme |
| cheerio | 1.2.0 | MIT | runtime | https://cheerio.js.org/ |
| cheerio-select | 2.1.0 | BSD-2-Clause | runtime | https://github.com/cheeriojs/cheerio-select#readme |
| chokidar | 6.0.0 | MIT | runtime | https://github.com/paulmillr/chokidar |
| chownr | 3.0.0 | BlueOak-1.0.0 |  | https://github.com/isaacs/chownr#readme |
| chromium-pickle-js | 0.2.0 | MIT |  | https://github.com/electron/node-chromium-pickle-js#readme |
| ci-info | 4.3.1, 4.5.0 | MIT |  | https://github.com/watson/ci-info |
| class-variance-authority | 0.7.1 | Apache-2.0 |  | https://github.com/joe-bell/cva#readme |
| cli-cursor | 5.0.0 | MIT |  | https://github.com/sindresorhus/cli-cursor#readme |
| cli-spinners | 2.9.2 | MIT |  | https://github.com/sindresorhus/cli-spinners#readme |
| cliui | 8.0.1 | ISC |  | https://github.com/yargs/cliui#readme |
| clone-response | 1.0.3 | MIT |  | https://github.com/sindresorhus/clone-response#readme |
| clsx | 2.1.1 | MIT |  | https://github.com/lukeed/clsx#readme |
| cmdk | 1.1.1 | MIT |  | https://github.com/pacocoursey/cmdk#readme |
| cn | 0.2.6, 0.5.2 | MIT |  | https://github.com/shadcn-ui/cn#readme |
| code-block-writer | 13.0.3 | MIT |  | https://github.com/dsherret/code-block-writer#readme |
| codemirror | 6.0.2 | MIT |  | https://github.com/codemirror/basic-setup#readme |
| color-convert | 2.0.1 | MIT |  | https://github.com/Qix-/color-convert#readme |
| color-name | 1.1.4 | MIT |  | https://github.com/colorjs/color-name |
| combined-stream | 1.0.8 | MIT |  | https://github.com/felixge/node-combined-stream |
| commander | 5.1.0, 8.3.0, 9.5.0, 11.1.0, 14.0.3, 15.1.0 | MIT |  | https://github.com/tj/commander.js#readme |
| compare-version | 0.1.2 | MIT |  | https://github.com/kevva/compare-version#readme |
| concat-map | 0.0.1 | MIT |  | https://github.com/substack/node-concat-map#readme |
| conf | 10.2.0 | MIT |  | https://github.com/sindresorhus/conf#readme |
| convert-source-map | 2.0.0 | MIT |  | https://github.com/thlorenz/convert-source-map |
| cookie-es | 3.1.1 | MIT |  | https://github.com/unjs/cookie-es#readme |
| core-util-is | 1.0.3 | MIT |  | https://github.com/isaacs/core-util-is#readme |
| crelt | 1.0.7 | MIT |  | https://code.haverbeke.berlin/marijn/crelt |
| cross-dirname | 0.1.0 | MIT |  | https://github.com/JumpLink/cross-dirname#readme |
| cross-spawn | 7.0.6 | MIT |  | https://github.com/moxystudio/node-cross-spawn |
| css-select | 5.2.2 | BSD-2-Clause | runtime | https://github.com/fb55/css-select#readme |
| css-tree | 3.2.1 | MIT |  | https://github.com/csstree/csstree#readme |
| css-what | 6.2.2 | BSD-2-Clause | runtime | https://github.com/fb55/css-what#readme |
| cssstyle | 6.2.0 | MIT |  | https://github.com/jsdom/cssstyle#readme |
| csstype | 3.2.4 | MIT |  | https://github.com/frenic/csstype#readme |
| data-urls | 7.0.0 | MIT |  | https://github.com/jsdom/data-urls#readme |
| data-view-buffer | 1.0.2 | MIT |  | https://github.com/inspect-js/data-view-buffer#readme |
| data-view-byte-length | 1.0.2 | MIT |  | https://github.com/inspect-js/data-view-byte-length#readme |
| data-view-byte-offset | 1.0.1 | MIT |  | https://github.com/inspect-js/data-view-byte-offset#readme |
| dayjs | 1.11.23 | MIT | runtime | https://day.js.org |
| debounce-fn | 4.0.0 | MIT |  | https://github.com/sindresorhus/debounce-fn#readme |
| debug | 4.4.3 | MIT | runtime | https://github.com/debug-js/debug#readme |
| decimal.js | 10.6.0 | MIT |  | https://github.com/MikeMcl/decimal.js#readme |
| decode-named-character-reference | 1.3.0 | MIT |  | https://github.com/wooorm/decode-named-character-reference#readme |
| decompress-response | 6.0.0 | MIT |  | https://github.com/sindresorhus/decompress-response#readme |
| dedent | 1.7.2 | MIT |  | https://github.com/dmnd/dedent |
| deep-is | 0.1.4 | MIT |  | https://github.com/thlorenz/deep-is#readme |
| deepmerge | 4.3.1 | MIT |  | https://github.com/TehShrike/deepmerge |
| default-browser | 5.5.1 | MIT |  | https://github.com/sindresorhus/default-browser#readme |
| default-browser-id | 5.0.1 | MIT |  | https://github.com/sindresorhus/default-browser-id#readme |
| defer-to-connect | 2.0.1 | MIT |  | https://github.com/szmarczak/defer-to-connect#readme |
| define-data-property | 1.1.4 | MIT |  | https://github.com/ljharb/define-data-property#readme |
| define-lazy-prop | 2.0.0, 3.0.0 | MIT |  | https://github.com/sindresorhus/define-lazy-prop#readme |
| define-properties | 1.2.1 | MIT |  | https://github.com/ljharb/define-properties#readme |
| delayed-stream | 1.0.0 | MIT |  | https://github.com/felixge/node-delayed-stream |
| dequal | 2.0.3 | MIT |  | https://github.com/lukeed/dequal#readme |
| detect-libc | 2.1.2 | Apache-2.0 |  | https://github.com/lovell/detect-libc#readme |
| detect-node | 2.1.0 | MIT |  | https://github.com/iliakan/detect-node |
| detect-node-es | 1.1.0 | MIT |  | https://github.com/thekashey/detect-node |
| devlop | 1.1.0 | MIT |  | https://github.com/wooorm/devlop#readme |
| diff | 8.0.4 | BSD-3-Clause |  | https://github.com/kpdecker/jsdiff#readme |
| dir-compare | 4.2.0 | MIT |  | https://github.com/gliviu/dir-compare#readme |
| dmg-builder | 26.18.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| doctrine | 2.1.0 | Apache-2.0 |  | https://github.com/eslint/doctrine |
| dom-serializer | 2.0.0, 3.1.1 | MIT | runtime | https://github.com/cheeriojs/dom-serializer#readme |
| domelementtype | 2.3.0, 3.0.0 | BSD-2-Clause | runtime | https://github.com/fb55/domelementtype#readme |
| domhandler | 5.0.3, 6.0.1 | BSD-2-Clause | runtime | https://github.com/fb55/domhandler#readme |
| dompurify | 3.5.0 | (MPL-2.0 OR Apache-2.0) |  | https://github.com/cure53/DOMPurify |
| domutils | 3.2.2, 4.0.2 | BSD-2-Clause | runtime | https://github.com/fb55/domutils#readme |
| dot-prop | 6.0.1 | MIT |  | https://github.com/sindresorhus/dot-prop#readme |
| dotenv | 16.6.1, 17.4.2 | BSD-2-Clause |  | https://github.com/motdotla/dotenv#readme |
| dotenv-expand | 11.0.7 | BSD-2-Clause |  | https://github.com/motdotla/dotenv-expand#readme |
| drizzle-kit | 0.31.11 | MIT |  | https://orm.drizzle.team |
| drizzle-orm | 0.45.4 | Apache-2.0 | runtime | https://orm.drizzle.team |
| dunder-proto | 1.0.1 | MIT |  | https://github.com/es-shims/dunder-proto#readme |
| duplexer2 | 0.1.4 | BSD-3-Clause |  | https://github.com/deoxxa/duplexer2#readme |
| ejs | 3.1.10 | Apache-2.0 |  | https://github.com/mde/ejs |
| electron | 45.5.0 | MIT | runtime | https://github.com/electron/electron#readme |
| electron-builder | 26.18.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| electron-builder-squirrel-windows | 26.18.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| electron-publish | 26.18.0 | MIT |  | https://github.com/electron-userland/electron-builder |
| electron-to-chromium | 1.5.495 | ISC |  | https://github.com/Kilian/electron-to-chromium#readme |
| electron-vite | 6.0.0 | MIT |  | https://electron-vite.org |
| electron-winstaller | 5.4.0 | MIT |  | https://github.com/electron/windows-installer#readme |
| emoji-regex | 8.0.0, 10.6.0 | MIT |  | https://mths.be/emoji-regex |
| encoding-sniffer | 0.2.1 | MIT | runtime | https://github.com/fb55/encoding-sniffer#readme |
| end-of-stream | 1.4.5 | MIT |  | https://github.com/mafintosh/end-of-stream |
| enhanced-resolve | 5.27.0 | MIT |  | https://github.com/webpack/enhanced-resolve#readme |
| enquirer | 2.4.1 | MIT |  | https://github.com/enquirer/enquirer |
| entities | 4.5.0, 6.0.1, 7.0.1, 8.1.0, 9.0.0 | BSD-2-Clause | runtime | https://github.com/fb55/entities#readme |
| env-paths | 2.2.1, 3.0.0 | MIT | runtime | https://github.com/sindresorhus/env-paths#readme |
| err-code | 2.0.3 | MIT |  | https://github.com/IndigoUnited/js-err-code#readme |
| es-abstract | 1.24.2 | MIT |  | https://github.com/ljharb/es-abstract#readme |
| es-abstract-get | 1.0.0 | MIT |  | https://github.com/ljharb/es-abstract-get#readme |
| es-define-property | 1.0.1 | MIT |  | https://github.com/ljharb/es-define-property#readme |
| es-errors | 1.3.0 | MIT |  | https://github.com/ljharb/es-errors#readme |
| es-iterator-helpers | 1.4.0 | MIT |  | https://github.com/es-shims/iterator-helpers#readme |
| es-module-lexer | 2.3.2 | MIT |  | https://github.com/guybedford/es-module-lexer#readme |
| es-object-atoms | 1.1.2 | MIT |  | https://github.com/ljharb/es-object-atoms#readme |
| es-set-tostringtag | 2.1.0 | MIT |  | https://github.com/es-shims/es-set-tostringtag#readme |
| es-shim-unscopables | 1.1.0 | MIT |  | https://github.com/ljharb/es-shim-unscopables#readme |
| es-to-primitive | 1.3.4 | MIT |  | https://github.com/ljharb/es-to-primitive#readme |
| es6-error | 4.1.1 | MIT |  | https://github.com/bjyoungblood/es6-error |
| esbuild | 0.18.20, 0.25.12, 0.28.2 | MIT |  | https://github.com/evanw/esbuild#readme |
| escalade | 3.2.0 | MIT |  | https://github.com/lukeed/escalade#readme |
| escape-string-regexp | 4.0.0, 5.0.0 | MIT | runtime | https://github.com/sindresorhus/escape-string-regexp#readme |
| eslint | 9.39.5 | MIT |  | https://eslint.org |
| eslint-config-prettier | 10.1.9 | MIT |  | https://github.com/prettier/eslint-config-prettier#readme |
| eslint-plugin-prettier | 5.5.7 | MIT |  | https://github.com/prettier/eslint-plugin-prettier#readme |
| eslint-plugin-react | 7.37.5 | MIT |  | https://github.com/jsx-eslint/eslint-plugin-react |
| eslint-plugin-react-hooks | 7.1.1 | MIT |  | https://react.dev/ |
| eslint-plugin-react-refresh | 0.5.8 | MIT |  | https://github.com/ArnaudBarre/eslint-plugin-react-refresh#readme |
| eslint-scope | 8.4.0 | BSD-2-Clause |  | https://github.com/eslint/js/blob/main/packages/eslint-scope/README.md |
| eslint-visitor-keys | 3.4.3, 4.2.1, 5.0.1 | Apache-2.0 |  | https://github.com/eslint/js/blob/main/packages/eslint-visitor-keys/README.md |
| espree | 10.4.0 | BSD-2-Clause |  | https://github.com/eslint/js/blob/main/packages/espree/README.md |
| esprima | 4.0.1 | BSD-2-Clause |  | http://esprima.org |
| esquery | 1.7.0 | BSD-3-Clause |  | https://github.com/estools/esquery/ |
| esrecurse | 4.3.0 | BSD-2-Clause |  | https://github.com/estools/esrecurse |
| estraverse | 5.3.0 | BSD-2-Clause |  | https://github.com/estools/estraverse |
| estree-walker | 2.0.2, 3.0.3 | MIT |  | https://github.com/Rich-Harris/estree-walker#readme |
| esutils | 2.0.3 | BSD-2-Clause |  | https://github.com/estools/esutils |
| execa | 5.1.1, 9.6.1 | MIT |  | https://github.com/sindresorhus/execa#readme |
| expect-type | 1.4.0 | Apache-2.0 |  | https://github.com/mmkal/expect-type#readme |
| exponential-backoff | 3.1.3 | Apache-2.0 |  | https://github.com/coveooss/exponential-backoff#readme |
| extend | 3.0.2 | MIT |  | https://github.com/justmoon/node-extend#readme |
| fast-deep-equal | 3.1.3 | MIT |  | https://github.com/epoberezkin/fast-deep-equal#readme |
| fast-diff | 1.3.0 | Apache-2.0 |  | https://github.com/jhchen/fast-diff#readme |
| fast-glob | 3.3.3 | MIT |  | https://github.com/mrmlnc/fast-glob#readme |
| fast-json-stable-stringify | 2.1.0 | MIT |  | https://github.com/epoberezkin/fast-json-stable-stringify |
| fast-levenshtein | 2.0.6 | MIT |  | https://github.com/hiddentao/fast-levenshtein#readme |
| fast-uri | 3.1.9 | BSD-3-Clause |  | https://github.com/fastify/fast-uri |
| fastq | 1.20.3 | ISC |  | https://github.com/mcollina/fastq#readme |
| fdir | 6.5.0 | MIT |  | https://github.com/thecodrr/fdir#readme |
| figures | 6.1.0 | MIT |  | https://github.com/sindresorhus/figures#readme |
| file-entry-cache | 8.0.0 | MIT |  | https://github.com/jaredwray/file-entry-cache#readme |
| filelist | 1.0.6 | Apache-2.0 |  | https://github.com/mde/filelist |
| fill-range | 7.1.1 | MIT |  | https://github.com/jonschlinkert/fill-range |
| find-up | 3.0.0, 5.0.0 | MIT |  | https://github.com/sindresorhus/find-up#readme |
| flat-cache | 4.0.1 | MIT |  | https://github.com/jaredwray/flat-cache#readme |
| flatted | 3.4.4 | ISC |  | https://github.com/WebReflection/flatted#readme |
| for-each | 0.3.5 | MIT |  | https://github.com/Raynos/for-each |
| form-data | 4.0.6 | MIT |  | https://github.com/form-data/form-data#readme |
| fs-extra | 7.0.1, 8.1.0, 9.1.0, 10.1.0, 11.3.1, 11.4.1 | MIT |  | https://github.com/jprichardson/node-fs-extra |
| fs.realpath | 1.0.0 | ISC |  | https://github.com/isaacs/fs.realpath#readme |
| function-bind | 1.1.2 | MIT |  | https://github.com/Raynos/function-bind |
| function.prototype.name | 1.2.0 | MIT |  | https://github.com/es-shims/Function.prototype.name#readme |
| functions-have-names | 1.2.3 | MIT |  | https://github.com/inspect-js/functions-have-names#readme |
| fuzzysort | 3.1.0 | MIT |  | https://github.com/farzher/fuzzysort#readme |
| generator-function | 2.0.1 | MIT |  | https://github.com/TimothyGu/generator-function#readme |
| gensync | 1.0.0-beta.2 | MIT |  | https://github.com/loganfsmyth/gensync |
| get-caller-file | 2.0.5 | ISC |  | https://github.com/stefanpenner/get-caller-file#readme |
| get-east-asian-width | 1.7.0 | MIT |  | https://github.com/sindresorhus/get-east-asian-width#readme |
| get-intrinsic | 1.3.0 | MIT |  | https://github.com/ljharb/get-intrinsic#readme |
| get-nonce | 1.0.1 | MIT |  | https://github.com/theKashey/get-nonce |
| get-own-enumerable-keys | 1.0.0 | MIT |  | https://github.com/sindresorhus/get-own-enumerable-keys#readme |
| get-proto | 1.0.1 | MIT |  | https://github.com/ljharb/get-proto#readme |
| get-stream | 5.2.0, 6.0.1, 9.0.1 | MIT |  | https://github.com/sindresorhus/get-stream#readme |
| get-symbol-description | 1.1.0 | MIT |  | https://github.com/inspect-js/get-symbol-description#readme |
| get-tsconfig | 4.14.3 | MIT |  | https://github.com/privatenumber/get-tsconfig#readme |
| glob | 7.2.3 | ISC |  | https://github.com/isaacs/node-glob#readme |
| glob-parent | 5.1.2, 6.0.2 | ISC |  | https://github.com/gulpjs/glob-parent#readme |
| global-agent | 3.0.0 | BSD-3-Clause |  | https://github.com/gajus/global-agent#readme |
| globals | 14.0.0, 17.14.0 | MIT |  | https://github.com/sindresorhus/globals#readme |
| globalthis | 1.0.4 | MIT |  | https://github.com/ljharb/System.global#readme |
| gopd | 1.2.0 | MIT |  | https://github.com/ljharb/gopd#readme |
| got | 11.8.6 | MIT |  | https://github.com/sindresorhus/got#readme |
| graceful-fs | 4.2.12 | BlueOak-1.0.0 | runtime | https://github.com/isaacs/node-graceful-fs#readme |
| has-bigints | 1.1.0 | MIT |  | https://github.com/ljharb/has-bigints#readme |
| has-flag | 4.0.0 | MIT |  | https://github.com/sindresorhus/has-flag#readme |
| has-property-descriptors | 1.0.2 | MIT |  | https://github.com/inspect-js/has-property-descriptors#readme |
| has-proto | 1.2.0 | MIT |  | https://github.com/inspect-js/has-proto#readme |
| has-symbols | 1.1.0 | MIT |  | https://github.com/ljharb/has-symbols#readme |
| has-tostringtag | 1.0.2 | MIT |  | https://github.com/inspect-js/has-tostringtag#readme |
| hash-wasm | 4.13.0 | MIT | runtime | https://github.com/Daninet/hash-wasm#readme |
| hasown | 2.0.4 | MIT |  | https://github.com/inspect-js/hasOwn#readme |
| hermes-estree | 0.25.1 | MIT |  | https://github.com/facebook/hermes#readme |
| hermes-parser | 0.25.1 | MIT |  | https://github.com/facebook/hermes#readme |
| hosted-git-info | 4.1.0 | ISC |  | https://github.com/npm/hosted-git-info |
| html-encoding-sniffer | 6.0.0 | MIT |  | https://github.com/jsdom/html-encoding-sniffer#readme |
| htmlparser2 | 10.1.0, 12.0.0 | MIT | runtime | https://github.com/fb55/htmlparser2#readme |
| http-cache-semantics | 4.3.0 | BSD-2-Clause |  | https://github.com/kornelski/http-cache-semantics#readme |
| http-proxy-agent | 7.0.2 | MIT |  | https://github.com/TooTallNate/proxy-agents#readme |
| http2-wrapper | 1.0.3 | MIT |  | https://github.com/szmarczak/http2-wrapper#readme |
| https-proxy-agent | 7.0.6 | MIT |  | https://github.com/TooTallNate/proxy-agents#readme |
| human-signals | 2.1.0, 8.0.1 | Apache-2.0 |  | https://www.github.com/ehmicky/human-signals |
| iconv-lite | 0.6.3 | MIT | runtime | https://github.com/ashtuchkin/iconv-lite |
| ignore | 5.3.2, 7.0.17 | MIT |  | https://github.com/kaelzhang/node-ignore#readme |
| import-fresh | 3.3.1 | MIT |  | https://github.com/sindresorhus/import-fresh#readme |
| imurmurhash | 0.1.4 | MIT |  | https://github.com/jensyt/imurmurhash-js |
| inflight | 1.0.6 | ISC |  | https://github.com/isaacs/inflight |
| inherits | 2.0.4 | ISC |  | https://github.com/isaacs/inherits#readme |
| internal-slot | 1.1.0 | MIT |  | https://github.com/ljharb/internal-slot#readme |
| ip-address | 10.7.7 | MIT |  | https://github.com/beaugunderson/ip-address#readme |
| is-array-buffer | 3.0.5 | MIT |  | https://github.com/inspect-js/is-array-buffer#readme |
| is-async-function | 2.1.1 | MIT |  | https://github.com/inspect-js/is-async-function#readme |
| is-bigint | 1.1.0 | MIT |  | https://github.com/inspect-js/is-bigint#readme |
| is-boolean-object | 1.2.2 | MIT |  | https://github.com/inspect-js/is-boolean-object#readme |
| is-callable | 1.2.7 | MIT |  | https://github.com/inspect-js/is-callable#readme |
| is-core-module | 2.18.0 | MIT |  | https://github.com/inspect-js/is-core-module |
| is-data-view | 1.0.2 | MIT |  | https://github.com/inspect-js/is-data-view#readme |
| is-date-object | 1.1.0 | MIT |  | https://github.com/inspect-js/is-date-object#readme |
| is-docker | 2.2.1, 3.0.0 | MIT |  | https://github.com/sindresorhus/is-docker#readme |
| is-document.all | 1.0.0 | MIT |  | https://github.com/inspect-js/is-document.all#readme |
| is-extglob | 2.1.1 | MIT |  | https://github.com/jonschlinkert/is-extglob |
| is-finalizationregistry | 1.1.1 | MIT |  | https://github.com/inspect-js/is-finalizationregistry#readme |
| is-fullwidth-code-point | 3.0.0 | MIT |  | https://github.com/sindresorhus/is-fullwidth-code-point#readme |
| is-generator-function | 1.1.2 | MIT |  | https://github.com/inspect-js/is-generator-function#readme |
| is-glob | 4.0.3 | MIT |  | https://github.com/micromatch/is-glob |
| is-in-ssh | 1.0.0 | MIT |  | https://github.com/sindresorhus/is-in-ssh#readme |
| is-inside-container | 1.0.0 | MIT |  | https://github.com/sindresorhus/is-inside-container#readme |
| is-interactive | 2.0.0 | MIT |  | https://github.com/sindresorhus/is-interactive#readme |
| is-map | 2.0.3 | MIT |  | https://github.com/inspect-js/is-map#readme |
| is-negative-zero | 2.0.3 | MIT |  | https://github.com/inspect-js/is-negative-zero |
| is-number | 7.0.0 | MIT |  | https://github.com/jonschlinkert/is-number |
| is-number-object | 1.1.1 | MIT |  | https://github.com/inspect-js/is-number-object#readme |
| is-obj | 2.0.0, 3.0.0 | MIT |  | https://github.com/sindresorhus/is-obj#readme |
| is-plain-obj | 4.1.0 | MIT |  | https://github.com/sindresorhus/is-plain-obj#readme |
| is-plain-object | 5.1.0 | MIT | runtime | https://github.com/jonschlinkert/is-plain-object |
| is-potential-custom-element-name | 1.0.1 | MIT |  | https://github.com/mathiasbynens/is-potential-custom-element-name |
| is-regex | 1.2.1 | MIT |  | https://github.com/inspect-js/is-regex |
| is-regexp | 3.1.0 | MIT |  | https://github.com/sindresorhus/is-regexp#readme |
| is-set | 2.0.3 | MIT |  | https://github.com/inspect-js/is-set#readme |
| is-shared-array-buffer | 1.0.4 | MIT |  | https://github.com/inspect-js/is-shared-array-buffer#readme |
| is-stream | 2.0.1, 4.0.1 | MIT |  | https://github.com/sindresorhus/is-stream#readme |
| is-string | 1.1.1 | MIT |  | https://github.com/inspect-js/is-string#readme |
| is-symbol | 1.1.1 | MIT |  | https://github.com/inspect-js/is-symbol#readme |
| is-typed-array | 1.1.15 | MIT |  | https://github.com/inspect-js/is-typed-array#readme |
| is-unicode-supported | 1.3.0, 2.1.0 | MIT |  | https://github.com/sindresorhus/is-unicode-supported#readme |
| is-weakmap | 2.0.2 | MIT |  | https://github.com/inspect-js/is-weakmap#readme |
| is-weakref | 1.1.1 | MIT |  | https://github.com/inspect-js/is-weakref#readme |
| is-weakset | 2.0.4 | MIT |  | https://github.com/inspect-js/is-weakset#readme |
| is-wsl | 2.2.0, 3.1.1 | MIT |  | https://github.com/sindresorhus/is-wsl#readme |
| isarray | 1.0.0, 2.0.5 | MIT |  | https://github.com/juliangruber/isarray |
| isbinaryfile | 4.0.10, 5.0.7 | MIT |  | https://github.com/gjtorikian/isBinaryFile#readme |
| isexe | 2.0.0 | ISC |  | https://github.com/isaacs/isexe#readme |
| isexe | 3.1.5, 4.0.0 | BlueOak-1.0.0 |  | https://github.com/isaacs/isexe#readme |
| iterator.prototype | 1.1.5 | MIT |  | https://github.com/ljharb/Iterator.prototype#readme |
| jake | 10.9.4 | Apache-2.0 |  | https://github.com/jakejs/jake#readme |
| jiti | 2.7.0 | MIT |  | https://github.com/unjs/jiti#readme |
| js-tokens | 4.0.0 | MIT |  | https://github.com/lydell/js-tokens#readme |
| js-yaml | 4.3.2 | MIT |  | https://github.com/nodeca/js-yaml#readme |
| jsdom | 28.1.0 | MIT |  | https://github.com/jsdom/jsdom#readme |
| jsesc | 3.1.0 | MIT |  | https://mths.be/jsesc |
| json-buffer | 3.0.1 | MIT |  | https://github.com/dominictarr/json-buffer |
| json-schema-traverse | 0.4.1, 1.0.0 | MIT |  | https://github.com/epoberezkin/json-schema-traverse#readme |
| json-schema-typed | 7.0.3 | BSD-2-Clause |  | https://github.com/typeslick/json-schema-typed |
| json-stable-stringify-without-jsonify | 1.0.1 | MIT |  | https://github.com/samn/json-stable-stringify |
| json-stringify-safe | 5.0.1 | ISC |  | https://github.com/isaacs/json-stringify-safe |
| json5 | 2.2.3 | MIT |  | http://json5.org/ |
| jsonfile | 4.0.0, 6.2.1 | MIT |  | https://github.com/jprichardson/node-jsonfile#readme |
| jsx-ast-utils | 3.3.5 | MIT |  | https://github.com/jsx-eslint/jsx-ast-utils#readme |
| katex | 0.16.47, 0.19.1 | MIT |  | https://katex.org |
| keyv | 4.5.4 | MIT |  | https://github.com/jaredwray/keyv |
| kleur | 3.0.3, 4.1.5 | MIT |  | https://github.com/lukeed/kleur#readme |
| launder | 1.7.2 | MIT | runtime | https://github.com/apostrophecms/apostrophe/tree/main/packages/launder#readme |
| lazy-val | 1.0.5 | MIT |  | https://github.com/develar/lazy-val |
| levn | 0.4.1 | MIT |  | https://github.com/gkz/levn |
| lightningcss | 1.33.0 | MPL-2.0 |  | https://github.com/parcel-bundler/lightningcss#readme |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 |  | https://github.com/parcel-bundler/lightningcss#readme |
| locate-path | 3.0.0, 6.0.0 | MIT |  | https://github.com/sindresorhus/locate-path#readme |
| lodash | 4.18.1 | MIT |  | https://lodash.com/ |
| lodash-es | 4.18.1 | MIT |  | https://lodash.com/custom-builds |
| lodash.merge | 4.6.2 | MIT |  | https://lodash.com/ |
| log-symbols | 6.0.0 | MIT |  | https://github.com/sindresorhus/log-symbols#readme |
| longest-streak | 3.1.0 | MIT |  | https://github.com/wooorm/longest-streak#readme |
| loose-envify | 1.4.0 | MIT |  | https://github.com/zertosh/loose-envify |
| lowercase-keys | 2.0.0 | MIT |  | https://github.com/sindresorhus/lowercase-keys#readme |
| lru-cache | 5.1.1, 6.0.0 | ISC |  | https://github.com/isaacs/node-lru-cache#readme |
| lru-cache | 11.5.3 | BlueOak-1.0.0 |  | https://github.com/isaacs/node-lru-cache#readme |
| lucide-react | 1.83.0 | ISC |  | https://lucide.dev |
| magic-string | 0.30.21, 1.4.5 | MIT |  | https://github.com/Rich-Harris/magic-string#readme |
| markdown-table | 3.1.0 | MIT |  | https://github.com/wooorm/markdown-table#readme |
| matcher | 3.0.0 | MIT |  | https://github.com/sindresorhus/matcher#readme |
| math-intrinsics | 1.1.0 | MIT |  | https://github.com/es-shims/math-intrinsics#readme |
| mdast-util-definitions | 6.0.0 | MIT |  | https://github.com/syntax-tree/mdast-util-definitions#readme |
| mdast-util-find-and-replace | 3.0.5 | MIT |  | https://github.com/syntax-tree/mdast-util-find-and-replace#readme |
| mdast-util-from-markdown | 2.1.0 | MIT |  | https://github.com/syntax-tree/mdast-util-from-markdown#readme |
| mdast-util-gfm | 3.1.0 | MIT |  | https://github.com/syntax-tree/mdast-util-gfm#readme |
| mdast-util-gfm-autolink-literal | 2.1.2 | MIT |  | https://github.com/syntax-tree/mdast-util-gfm-autolink-literal#readme |
| mdast-util-gfm-footnote | 2.1.0 | MIT |  | https://github.com/syntax-tree/mdast-util-gfm-footnote#readme |
| mdast-util-gfm-strikethrough | 2.0.1 | MIT |  | https://github.com/syntax-tree/mdast-util-gfm-strikethrough#readme |
| mdast-util-gfm-table | 2.0.1 | MIT |  | https://github.com/syntax-tree/mdast-util-gfm-table#readme |
| mdast-util-gfm-task-list-item | 2.0.1 | MIT |  | https://github.com/syntax-tree/mdast-util-gfm-task-list-item#readme |
| mdast-util-math | 3.0.0 | MIT |  | https://github.com/syntax-tree/mdast-util-math#readme |
| mdast-util-phrasing | 4.1.0 | MIT |  | https://github.com/syntax-tree/mdast-util-phrasing#readme |
| mdast-util-to-markdown | 2.2.5 | MIT |  | https://github.com/syntax-tree/mdast-util-to-markdown#readme |
| mdast-util-to-string | 4.0.0 | MIT |  | https://github.com/syntax-tree/mdast-util-to-string#readme |
| mdn-data | 2.27.1 | CC0-1.0 |  | https://developer.mozilla.org |
| merge-stream | 2.0.0 | MIT |  | https://github.com/grncdr/merge-stream#readme |
| merge2 | 1.4.1 | MIT |  | https://github.com/teambition/merge2 |
| micromark | 4.0.3 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-core-commonmark | 2.0.4 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-extension-gfm | 3.0.0 | MIT |  | https://github.com/micromark/micromark-extension-gfm#readme |
| micromark-extension-gfm-autolink-literal | 2.1.0 | MIT |  | https://github.com/micromark/micromark-extension-gfm-autolink-literal#readme |
| micromark-extension-gfm-footnote | 2.1.0 | MIT |  | https://github.com/micromark/micromark-extension-gfm-footnote#readme |
| micromark-extension-gfm-strikethrough | 2.1.0 | MIT |  | https://github.com/micromark/micromark-extension-gfm-strikethrough#readme |
| micromark-extension-gfm-table | 2.1.2 | MIT |  | https://github.com/micromark/micromark-extension-gfm-table#readme |
| micromark-extension-gfm-tagfilter | 2.0.0 | MIT |  | https://github.com/micromark/micromark-extension-gfm-tagfilter#readme |
| micromark-extension-gfm-task-list-item | 2.1.0 | MIT |  | https://github.com/micromark/micromark-extension-gfm-task-list-item#readme |
| micromark-extension-math | 3.1.0 | MIT |  | https://github.com/micromark/micromark-extension-math#readme |
| micromark-factory-destination | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-factory-label | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-factory-space | 2.1.0 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-factory-title | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-factory-whitespace | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-character | 2.1.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-chunked | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-classify-character | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-combine-extensions | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-decode-numeric-character-reference | 2.0.2 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-decode-string | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-edit-map | 1.0.0 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-encode | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-html-tag-name | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-normalize-identifier | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-resolve-all | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-sanitize-uri | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-subtokenize | 2.1.0 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-symbol | 2.0.1 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromark-util-types | 2.0.3 | MIT |  | https://github.com/micromark/micromark/tree/main#readme |
| micromatch | 4.0.8 | MIT |  | https://github.com/micromatch/micromatch |
| mime | 2.6.0 | MIT |  | https://github.com/broofa/mime#readme |
| mime-db | 1.52.0 | MIT |  | https://github.com/jshttp/mime-db#readme |
| mime-types | 2.1.35 | MIT |  | https://github.com/jshttp/mime-types#readme |
| mimic-fn | 2.1.0, 3.1.0 | MIT |  | https://github.com/sindresorhus/mimic-fn#readme |
| mimic-function | 5.0.1 | MIT |  | https://github.com/sindresorhus/mimic-function#readme |
| mimic-response | 1.0.1, 3.1.0 | MIT |  | https://github.com/sindresorhus/mimic-response#readme |
| minimatch | 3.1.5, 5.1.9, 9.0.9 | ISC |  | https://github.com/isaacs/minimatch#readme |
| minimatch | 10.2.6, 11.0.9 | BlueOak-1.0.0 |  | https://github.com/isaacs/minimatch#readme |
| minimist | 1.2.8 | MIT |  | https://github.com/minimistjs/minimist |
| minipass | 7.1.3 | BlueOak-1.0.0 |  | https://github.com/isaacs/minipass#readme |
| minizlib | 3.1.0 | MIT |  | https://github.com/isaacs/minizlib#readme |
| mkdirp | 0.5.6 | MIT |  | https://github.com/substack/node-mkdirp#readme |
| ms | 2.1.3 | MIT | runtime | https://github.com/vercel/ms#readme |
| nanoid | 3.3.20, 6.0.2 | MIT | runtime | https://github.com/ai/nanoid#readme |
| napi-windows-process-start-time | 0.1.0 | MIT |  | https://github.com/sapphi-red/napi-windows-process-start-time#readme |
| natural-compare | 1.4.0 | MIT |  | https://github.com/litejs/natural-compare-lite#readme |
| node-abi | 4.43.0 | MIT |  | https://github.com/electron/node-abi#readme |
| node-addon-api | 8.9.2 | MIT | runtime | https://github.com/nodejs/node-addon-api |
| node-api-version | 0.2.1 | MIT |  | https://github.com/timfish/node-api-version#readme |
| node-exports-info | 1.6.2 | MIT |  | https://github.com/inspect-js/node-exports-info#readme |
| node-gyp | 12.4.0 | MIT |  | https://github.com/nodejs/node-gyp#readme |
| node-int64 | 0.4.0 | MIT |  | https://github.com/broofa/node-int64#readme |
| node-releases | 2.0.66 | MIT |  | https://github.com/chicoxyzzy/node-releases#readme |
| nopt | 9.0.0 | ISC |  | https://github.com/npm/nopt#readme |
| normalize-url | 6.1.0 | MIT |  | https://github.com/sindresorhus/normalize-url#readme |
| npm-run-path | 4.0.1, 6.0.0 | MIT |  | https://github.com/sindresorhus/npm-run-path#readme |
| nth-check | 2.1.1 | BSD-2-Clause | runtime | https://github.com/fb55/nth-check |
| object-assign | 4.1.1 | MIT |  | https://github.com/sindresorhus/object-assign#readme |
| object-inspect | 1.14.0 | MIT |  | https://github.com/inspect-js/object-inspect |
| object-keys | 1.1.1 | MIT |  | https://github.com/ljharb/object-keys#readme |
| object-treeify | 1.1.33 | MIT |  | https://github.com/blackflux/object-treeify#readme |
| object.assign | 4.1.7 | MIT |  | https://github.com/ljharb/object.assign#readme |
| object.entries | 1.1.9 | MIT |  | https://github.com/es-shims/Object.entries#readme |
| object.fromentries | 2.0.8 | MIT |  | https://github.com/es-shims/Object.fromEntries#readme |
| object.values | 1.2.1 | MIT |  | https://github.com/es-shims/Object.values#readme |
| obug | 3.0.0 | MIT |  | https://github.com/sxzz/obug#readme |
| once | 1.4.0 | ISC |  | https://github.com/isaacs/once#readme |
| onetime | 5.1.2, 7.0.0 | MIT |  | https://github.com/sindresorhus/onetime#readme |
| open | 8.4.2, 11.0.4 | MIT |  | https://github.com/sindresorhus/open#readme |
| optionator | 0.9.4 | MIT |  | https://github.com/gkz/optionator |
| ora | 8.2.0 | MIT |  | https://github.com/sindresorhus/ora#readme |
| orderedmap | 2.1.1 | MIT |  | https://github.com/marijnh/orderedmap#readme |
| own-keys | 1.0.2 | MIT |  | https://github.com/ljharb/own-keys#readme |
| p-cancelable | 2.1.1 | MIT |  | https://github.com/sindresorhus/p-cancelable#readme |
| p-limit | 2.3.0, 3.1.0 | MIT |  | https://github.com/sindresorhus/p-limit#readme |
| p-locate | 3.0.0, 5.0.0 | MIT |  | https://github.com/sindresorhus/p-locate#readme |
| p-try | 2.2.0 | MIT |  | https://github.com/sindresorhus/p-try#readme |
| parent-module | 1.0.1 | MIT |  | https://github.com/sindresorhus/parent-module#readme |
| parse-ms | 4.0.0 | MIT |  | https://github.com/sindresorhus/parse-ms#readme |
| parse-srcset | 1.0.2 | MIT | runtime | https://github.com/albell/parse-srcset#readme |
| parse5 | 7.3.0, 8.1.1 | MIT | runtime | https://parse5.js.org |
| parse5-htmlparser2-tree-adapter | 7.1.0 | MIT | runtime | https://parse5.js.org |
| parse5-parser-stream | 7.1.2 | MIT | runtime | https://github.com/inikulin/parse5 |
| path-browserify | 1.0.1 | MIT |  | https://github.com/browserify/path-browserify |
| path-exists | 3.0.0, 4.0.0 | MIT |  | https://github.com/sindresorhus/path-exists#readme |
| path-is-absolute | 1.0.1 | MIT |  | https://github.com/sindresorhus/path-is-absolute#readme |
| path-key | 3.1.1, 4.0.0 | MIT |  | https://github.com/sindresorhus/path-key#readme |
| path-parse | 1.0.7 | MIT |  | https://github.com/jbgutierrez/path-parse#readme |
| pe-library | 0.4.1 | MIT |  | https://github.com/jet2jet/pe-library-js |
| picocolors | 1.1.1 | ISC | runtime | https://github.com/alexeyraspopov/picocolors#readme |
| picomatch | 2.3.2, 4.0.7 | MIT |  | https://github.com/micromatch/picomatch |
| pkg-up | 3.1.0 | MIT |  | https://github.com/sindresorhus/pkg-up#readme |
| pkijs | 3.4.3 | BSD-3-Clause |  | https://github.com/PeculiarVentures/PKI.js#readme |
| playwright | 1.65.1 | Apache-2.0 |  | https://playwright.dev |
| playwright-core | 1.65.1 | Apache-2.0 |  | https://playwright.dev |
| plist | 3.1.0 | MIT |  | https://github.com/TooTallNate/node-plist#readme |
| possible-typed-array-names | 1.1.0 | MIT |  | https://github.com/ljharb/possible-typed-array-names#readme |
| postcss | 8.5.34 | MIT | runtime | https://postcss.org/ |
| postcss-selector-parser | 7.2.1 | MIT |  | https://github.com/postcss/postcss-selector-parser |
| postject | 1.0.0-alpha.6 | MIT |  | https://github.com/nodejs/postject#readme |
| powershell-utils | 0.2.1 | MIT |  | https://github.com/sindresorhus/powershell-utils#readme |
| prelude-ls | 1.2.1 | MIT |  | http://preludels.com |
| prettier | 3.10.1 | MIT |  | https://prettier.io |
| prettier-linter-helpers | 1.0.1 | MIT |  | https://github.com/prettier/prettier-linter-helpers#readme |
| prettier-plugin-tailwindcss | 0.8.1 | MIT |  | https://github.com/tailwindlabs/prettier-plugin-tailwindcss#readme |
| pretty-ms | 9.3.1 | MIT |  | https://github.com/sindresorhus/pretty-ms#readme |
| proc-log | 6.1.0 | ISC |  | https://github.com/npm/proc-log#readme |
| process-nextick-args | 2.0.1 | MIT |  | https://github.com/calvinmetcalf/process-nextick-args |
| progress | 2.0.3 | MIT | runtime | https://github.com/visionmedia/node-progress#readme |
| promise-retry | 2.0.1 | MIT |  | https://github.com/IndigoUnited/node-promise-retry#readme |
| prompts | 2.4.2 | MIT |  | https://github.com/terkelg/prompts#readme |
| prop-types | 15.8.1 | MIT |  | https://facebook.github.io/react/ |
| proper-lockfile | 4.1.2 | MIT |  | https://github.com/moxystudio/node-proper-lockfile |
| prosemirror-changeset | 2.4.6 | MIT |  |  |
| prosemirror-commands | 1.7.2 | MIT |  |  |
| prosemirror-drop-indicator | 0.1.4 | MIT |  | https://github.com/prosekit/prosemirror-drop-indicator#readme |
| prosemirror-dropcursor | 1.8.4 | MIT |  |  |
| prosemirror-gapcursor | 1.4.1 | MIT |  | https://github.com/prosemirror/prosemirror-gapcursor#readme |
| prosemirror-history | 1.5.2 | MIT |  |  |
| prosemirror-inputrules | 1.7.0 | MIT |  |  |
| prosemirror-keymap | 1.2.3 | MIT |  | https://github.com/prosemirror/prosemirror-keymap#readme |
| prosemirror-model | 1.25.13 | MIT |  |  |
| prosemirror-safari-ime-span | 1.0.2 | MIT |  | https://github.com/ocavue/prosemirror-safari-ime-span#readme |
| prosemirror-schema-list | 1.6.1 | MIT |  |  |
| prosemirror-state | 1.4.4 | MIT |  | https://github.com/prosemirror/prosemirror-state#readme |
| prosemirror-tables | 1.8.5 | MIT |  | https://github.com/ProseMirror/prosemirror-tables#readme |
| prosemirror-transform | 1.12.7 | MIT |  |  |
| prosemirror-view | 1.44.0 | MIT |  |  |
| prosemirror-virtual-cursor | 0.4.2 | MIT |  | https://github.com/ocavue/prosemirror-virtual-cursor#readme |
| pump | 3.0.4 | MIT |  | https://github.com/mafintosh/pump#readme |
| punycode | 2.3.1 | MIT |  | https://mths.be/punycode |
| pvtsutils | 1.3.6 | MIT |  | https://github.com/PeculiarVentures/pvtsutils#readme |
| pvutils | 1.2.0 | MIT |  | https://github.com/PeculiarVentures/pvutils#readme |
| queue-microtask | 1.2.3 | MIT |  | https://github.com/feross/queue-microtask |
| quick-lru | 5.1.1 | MIT |  | https://github.com/sindresorhus/quick-lru#readme |
| react | 19.3.1 | MIT |  | https://react.dev/ |
| react-dom | 19.3.1 | MIT |  | https://react.dev/ |
| react-hook-form | 7.92.0 | MIT |  | https://react-hook-form.com |
| react-is | 16.13.1 | MIT |  | https://reactjs.org/ |
| react-remove-scroll | 2.7.2 | MIT |  | https://github.com/theKashey/react-remove-scroll#readme |
| react-remove-scroll-bar | 2.3.8 | MIT |  | https://github.com/theKashey/react-remove-scroll-bar#readme |
| react-resizable-panels | 4.27.0 | MIT |  | https://react-resizable-panels.vercel.app/ |
| react-router | 8.5.3 | MIT |  | https://github.com/remix-run/react-router#readme |
| react-style-singleton | 2.2.3 | MIT |  | https://github.com/theKashey/react-style-singleton#readme |
| read-binary-file-arch | 1.0.6 | MIT |  | https://github.com/samuelmaddock/read-binary-file-arch#readme |
| readable-stream | 2.3.8 | MIT |  | https://github.com/nodejs/readable-stream#readme |
| readdirp | 5.1.1 | MIT | runtime | https://github.com/paulmillr/readdirp |
| recast | 0.23.21 | MIT |  | http://github.com/benjamn/recast |
| reflect.getprototypeof | 1.0.10 | MIT |  | https://github.com/es-shims/Reflect.getPrototypeOf |
| regexp.prototype.flags | 1.5.4 | MIT |  | https://github.com/es-shims/RegExp.prototype.flags#readme |
| remark | 15.0.1 | MIT |  | https://remark.js.org |
| remark-gfm | 4.0.1 | MIT |  | https://github.com/remarkjs/remark-gfm#readme |
| remark-inline-links | 7.0.0 | MIT |  | https://github.com/remarkjs/remark-inline-links#readme |
| remark-math | 6.0.0 | MIT |  | https://github.com/remarkjs/remark-math/tree/main#readme |
| remark-parse | 11.0.0 | MIT |  | https://remark.js.org |
| remark-stringify | 11.0.0 | MIT |  | https://remark.js.org |
| require-directory | 2.1.1 | MIT |  | https://github.com/troygoode/node-require-directory/ |
| require-from-string | 2.0.2 | MIT |  | https://github.com/floatdrop/require-from-string#readme |
| resedit | 1.7.2 | MIT |  | https://github.com/jet2jet/resedit-js |
| reselect | 5.3.0 | MIT |  | https://github.com/reduxjs/reselect#readme |
| resolve | 2.0.0-next.7 | MIT |  | https://github.com/browserify/resolve#readme |
| resolve-alpn | 1.2.1 | MIT |  | https://github.com/szmarczak/resolve-alpn#readme |
| resolve-from | 4.0.0 | MIT |  | https://github.com/sindresorhus/resolve-from#readme |
| resolve-pkg-maps | 1.0.0 | MIT |  | https://github.com/privatenumber/resolve-pkg-maps#readme |
| responselike | 2.0.1 | MIT |  | https://github.com/sindresorhus/responselike#readme |
| restore-cursor | 5.1.0 | MIT |  | https://github.com/sindresorhus/restore-cursor#readme |
| retry | 0.12.0 | MIT |  | https://github.com/tim-kos/node-retry |
| reusify | 1.1.0 | MIT |  | https://github.com/mcollina/reusify#readme |
| rimraf | 2.6.3 | ISC |  | https://github.com/isaacs/rimraf#readme |
| roarr | 2.15.4 | BSD-3-Clause |  | https://github.com/gajus/roarr#readme |
| rolldown | 1.2.19, 1.3.4 | MIT |  | https://rolldown.rs/ |
| rope-sequence | 1.3.4 | MIT |  | https://github.com/marijnh/rope-sequence#readme |
| run-applescript | 7.1.0 | MIT |  | https://github.com/sindresorhus/run-applescript#readme |
| run-parallel | 1.2.0 | MIT |  | https://github.com/feross/run-parallel |
| safe-array-concat | 1.1.4 | MIT |  | https://github.com/ljharb/safe-array-concat#readme |
| safe-buffer | 5.1.2 | MIT |  | https://github.com/feross/safe-buffer |
| safe-push-apply | 1.0.0 | MIT |  | https://github.com/ljharb/safe-push-apply#readme |
| safe-regex-test | 1.1.0 | MIT |  | https://github.com/ljharb/safe-regex-test#readme |
| safer-buffer | 2.1.2 | MIT | runtime | https://github.com/ChALkeR/safer-buffer#readme |
| sanitize-filename | 1.6.5 | WTFPL OR ISC |  | https://github.com/parshap/node-sanitize-filename#readme |
| sanitize-html | 2.18.2 | MIT | runtime | https://github.com/apostrophecms/apostrophe/tree/main/packages/sanitize-html#readme |
| sax | 1.6.1 | BlueOak-1.0.0 |  | https://github.com/isaacs/sax-js#readme |
| saxes | 6.0.0 | ISC |  | https://github.com/lddubeau/saxes#readme |
| scheduler | 0.28.0 | MIT |  | https://react.dev/ |
| semver | 5.7.3, 6.3.2, 7.7.4, 7.8.6 | ISC | runtime | https://github.com/npm/node-semver#readme |
| semver-compare | 1.0.0 | MIT |  | https://github.com/substack/semver-compare |
| serialize-error | 7.0.1 | MIT |  | https://github.com/sindresorhus/serialize-error#readme |
| set-function-length | 1.2.2 | MIT |  | https://github.com/ljharb/set-function-length#readme |
| set-function-name | 2.0.2 | MIT |  | https://github.com/ljharb/set-function-name#readme |
| set-proto | 1.0.0 | MIT |  | https://github.com/ljharb/set-proto#readme |
| shadcn | 4.23.1 | MIT |  | https://ui.shadcn.com |
| shebang-command | 2.0.0 | MIT |  | https://github.com/kevva/shebang-command#readme |
| shebang-regex | 3.0.0 | MIT |  | https://github.com/sindresorhus/shebang-regex#readme |
| side-channel | 1.1.1 | MIT |  | https://github.com/ljharb/side-channel#readme |
| side-channel-list | 1.0.1 | MIT |  | https://github.com/ljharb/side-channel-list#readme |
| side-channel-map | 1.0.1 | MIT |  | https://github.com/ljharb/side-channel-map#readme |
| side-channel-weakmap | 1.0.2 | MIT |  | https://github.com/ljharb/side-channel-weakmap#readme |
| signal-exit | 3.0.7, 4.1.0 | ISC |  | https://github.com/tapjs/signal-exit#readme |
| simple-update-notifier | 2.0.0 | MIT |  | https://github.com/alexbrazier/simple-update-notifier.git |
| sisteransi | 1.0.5 | MIT |  | https://github.com/terkelg/sisteransi#readme |
| smart-buffer | 4.2.0 | MIT |  | https://github.com/JoshGlazebrook/smart-buffer/ |
| socks | 2.8.11 | MIT |  | https://github.com/JoshGlazebrook/socks/ |
| sonner | 2.0.8 | MIT |  | https://sonner.emilkowal.ski/ |
| source-map | 0.6.1 | BSD-3-Clause |  | https://github.com/mozilla/source-map |
| source-map-js | 1.2.4 | BSD-3-Clause | runtime | https://github.com/7rulnik/source-map-js |
| source-map-support | 0.5.21 | MIT |  | https://github.com/evanw/node-source-map-support#readme |
| sprintf-js | 1.1.3 | BSD-3-Clause |  | https://github.com/alexei/sprintf.js#readme |
| stat-mode | 1.0.0 | MIT |  | https://github.com/TooTallNate/stat-mode |
| std-env | 4.3.0 | MIT |  | https://github.com/unjs/std-env#readme |
| stdin-discarder | 0.2.2 | MIT |  | https://github.com/sindresorhus/stdin-discarder#readme |
| stop-iteration-iterator | 1.1.0 | MIT |  | https://github.com/ljharb/stop-iteration-iterator#readme |
| string-width | 4.2.3, 7.2.0 | MIT |  | https://github.com/sindresorhus/string-width#readme |
| string.prototype.matchall | 4.1.0 | MIT |  | https://github.com/es-shims/String.prototype.matchAll#readme |
| string.prototype.repeat | 1.0.0 | MIT |  | https://mths.be/repeat |
| string.prototype.trim | 1.2.11 | MIT |  | https://github.com/es-shims/String.prototype.trim#readme |
| string.prototype.trimend | 1.0.10 | MIT |  | https://github.com/es-shims/String.prototype.trimEnd#readme |
| string.prototype.trimstart | 1.0.8 | MIT |  | https://github.com/es-shims/String.prototype.trimStart#readme |
| string_decoder | 1.1.1 | MIT |  | https://github.com/nodejs/string_decoder |
| stringify-object | 5.0.0 | BSD-2-Clause |  | https://github.com/yeoman/stringify-object#readme |
| strip-ansi | 6.0.1, 7.2.0 | MIT |  | https://github.com/chalk/strip-ansi#readme |
| strip-bom | 3.0.0 | MIT |  | https://github.com/sindresorhus/strip-bom#readme |
| strip-final-newline | 2.0.0, 4.0.0 | MIT |  | https://github.com/sindresorhus/strip-final-newline#readme |
| strip-json-comments | 3.1.1 | MIT |  | https://github.com/sindresorhus/strip-json-comments#readme |
| style-mod | 4.1.5 | MIT |  | https://code.haverbeke.berlin/marijn/style-mod |
| sumchecker | 3.0.1 | Apache-2.0 | runtime | https://github.com/malept/sumchecker#readme |
| supports-color | 7.2.0 | MIT |  | https://github.com/chalk/supports-color#readme |
| supports-preserve-symlinks-flag | 1.0.0 | MIT |  | https://github.com/inspect-js/node-supports-preserve-symlinks-flag#readme |
| symbol-tree | 3.2.4 | MIT |  | https://github.com/jsdom/js-symbol-tree#symbol-tree |
| synckit | 0.12.3 | MIT |  | https://github.com/un-ts/synckit#readme |
| systeminformation | 5.33.28 | MIT |  | https://systeminformation.io |
| tailwindcss | 4.3.5 | MIT |  | https://tailwindcss.com |
| tapable | 2.3.4 | MIT |  | https://github.com/webpack/tapable |
| tar | 7.5.24 | BlueOak-1.0.0 |  | https://github.com/isaacs/node-tar#readme |
| temp | 0.9.4 | MIT |  | https://github.com/bruce/node-temp#readme |
| temp-file | 3.4.0 | MIT |  | https://github.com/develar/temp-file |
| tiny-async-pool | 1.3.0 | MIT |  | https://github.com/rxaviers/async-pool#readme |
| tiny-invariant | 1.3.3 | MIT |  | https://github.com/alexreardon/tiny-invariant#readme |
| tinybench | 6.2.5 | MIT |  | https://github.com/tinylibs/tinybench#readme |
| tinyexec | 1.4.0 | MIT |  | https://github.com/tinylibs/tinyexec#readme |
| tinyglobby | 0.2.17 | MIT |  | https://superchupu.dev/tinyglobby |
| tldts | 7.6.3 | MIT |  | https://github.com/remusao/tldts#readme |
| tldts-core | 7.6.3 | MIT |  | https://github.com/remusao/tldts#readme |
| tmp | 0.2.7 | MIT |  | http://github.com/raszi/node-tmp |
| tmp-promise | 3.0.3 | MIT |  | https://github.com/benjamingr/tmp-promise#readme |
| to-regex-range | 5.0.1 | MIT |  | https://github.com/micromatch/to-regex-range |
| tough-cookie | 6.1.0 | BSD-3-Clause |  | https://github.com/salesforce/tough-cookie |
| tr46 | 6.0.0 | MIT |  | https://github.com/jsdom/tr46#readme |
| trough | 2.2.0 | MIT |  | https://github.com/wooorm/trough#readme |
| truncate-utf8-bytes | 1.0.2 | WTFPL |  | https://github.com/parshap/truncate-utf8-bytes#readme |
| ts-api-utils | 2.5.0 | MIT |  | https://github.com/JoshuaKGoldberg/ts-api-utils#readme |
| ts-morph | 28.0.0 | MIT |  | https://github.com/dsherret/ts-morph#readme |
| tsconfig-paths | 4.2.0 | MIT |  | https://github.com/dividab/tsconfig-paths#readme |
| tslib | 2.9.1 | 0BSD |  | https://www.typescriptlang.org/ |
| tsx | 4.23.15 | MIT |  | https://tsx.hirok.io |
| tw-animate-css | 1.4.0 | MIT |  | https://github.com/Wombosvideo/tw-animate-css#readme |
| type-check | 0.4.0 | MIT |  | https://github.com/gkz/type-check |
| type-fest | 0.13.1, 4.41.0 | (MIT OR CC0-1.0) |  | https://github.com/sindresorhus/type-fest#readme |
| typed-array-buffer | 1.0.3 | MIT |  | https://github.com/inspect-js/typed-array-buffer#readme |
| typed-array-byte-length | 1.0.3 | MIT |  | https://github.com/inspect-js/typed-array-byte-length#readme |
| typed-array-byte-offset | 1.0.5 | MIT |  | https://github.com/inspect-js/typed-array-byte-offset#readme |
| typed-array-length | 1.0.8 | MIT |  | https://github.com/inspect-js/typed-array-length#readme |
| typescript | 5.9.3 | Apache-2.0 |  | https://www.typescriptlang.org/ |
| typescript-eslint | 8.74.0 | MIT |  | https://typescript-eslint.io/packages/typescript-eslint |
| unbox-primitive | 1.1.0 | MIT |  | https://github.com/ljharb/unbox-primitive#readme |
| undici | 6.29.1, 7.30.2 | MIT | runtime | https://undici.nodejs.org |
| undici-types | 7.24.6 | MIT | runtime | https://undici.nodejs.org |
| unicorn-magic | 0.3.0 | MIT |  | https://github.com/sindresorhus/unicorn-magic#readme |
| unified | 11.0.5 | MIT |  | https://unifiedjs.com |
| unist-util-is | 6.0.1 | MIT |  | https://github.com/syntax-tree/unist-util-is#readme |
| unist-util-remove-position | 5.0.0 | MIT |  | https://github.com/syntax-tree/unist-util-remove-position#readme |
| unist-util-stringify-position | 4.0.0 | MIT |  | https://github.com/syntax-tree/unist-util-stringify-position#readme |
| unist-util-visit | 5.2.0 | MIT |  | https://github.com/syntax-tree/unist-util-visit#readme |
| unist-util-visit-parents | 6.1.0 | MIT |  | https://github.com/syntax-tree/unist-util-visit-parents#readme |
| universalify | 0.1.2, 2.0.1 | MIT |  | https://github.com/RyanZim/universalify#readme |
| unzipper | 0.12.5 | MIT |  | https://github.com/ZJONSSON/node-unzipper#readme |
| update-browserslist-db | 1.4.0 | MIT |  | https://github.com/browserslist/update-db#readme |
| uri-js | 4.4.1 | BSD-2-Clause |  | https://github.com/garycourt/uri-js |
| use-callback-ref | 1.3.3 | MIT |  |  |
| use-sidecar | 1.1.3 | MIT |  | https://github.com/theKashey/use-sidecar |
| use-sync-external-store | 1.7.0 | MIT |  | https://github.com/react/react#readme |
| utf8-byte-length | 1.0.5 | (WTFPL OR MIT) |  | https://github.com/parshap/utf8-byte-length#readme |
| util-deprecate | 1.0.2 | MIT |  | https://github.com/TooTallNate/util-deprecate |
| validate-npm-package-name | 7.0.2 | ISC |  | https://github.com/npm/validate-npm-package-name |
| vfile | 6.0.3 | MIT |  | https://github.com/vfile/vfile#readme |
| vfile-message | 4.0.4 | MIT |  | https://github.com/vfile/vfile-message#readme |
| vite | 8.4.0 | MIT |  | https://vite.dev |
| vitest | 5.1.2 | MIT |  | https://vitest.dev |
| vue | 3.5.46 | MIT |  | https://vuejs.org/ |
| w3c-keyname | 2.2.8 | MIT |  | https://github.com/marijnh/w3c-keyname#readme |
| w3c-xmlserializer | 5.0.0 | MIT |  | https://github.com/jsdom/w3c-xmlserializer#readme |
| webcrypto-core | 1.9.2 | MIT |  | https://github.com/PeculiarVentures/webcrypto-core#readme |
| webidl-conversions | 8.0.1 | BSD-2-Clause |  | https://github.com/jsdom/webidl-conversions#readme |
| whatwg-encoding | 3.1.1 | MIT | runtime | https://github.com/jsdom/whatwg-encoding#readme |
| whatwg-mimetype | 4.0.0, 5.0.0 | MIT | runtime | https://github.com/jsdom/whatwg-mimetype#readme |
| whatwg-url | 16.0.1 | MIT |  | https://github.com/jsdom/whatwg-url#readme |
| which | 2.0.2, 4.0.0, 5.0.0, 6.0.1 | ISC |  | https://github.com/npm/node-which#readme |
| which-boxed-primitive | 1.1.1 | MIT |  | https://github.com/inspect-js/which-boxed-primitive#readme |
| which-builtin-type | 1.2.1 | MIT |  | https://github.com/inspect-js/which-builtin-type#readme |
| which-collection | 1.0.2 | MIT |  | https://github.com/inspect-js/which-collection#readme |
| which-typed-array | 1.1.24 | MIT |  | https://github.com/inspect-js/which-typed-array#readme |
| why-is-node-running | 3.2.1 | MIT |  | https://github.com/mafintosh/why-is-node-running |
| word-wrap | 1.2.5 | MIT |  | https://github.com/jonschlinkert/word-wrap |
| wrap-ansi | 7.0.0 | MIT |  | https://github.com/chalk/wrap-ansi#readme |
| wrappy | 1.0.2 | ISC |  | https://github.com/npm/wrappy |
| wsl-utils | 1.0.1 | MIT |  | https://github.com/sindresorhus/wsl-utils#readme |
| xml-name-validator | 5.0.0 | Apache-2.0 |  | https://github.com/jsdom/xml-name-validator#readme |
| xmlbuilder | 15.1.1 | MIT |  | http://github.com/oozcitak/xmlbuilder-js |
| xmlchars | 2.2.0 | MIT |  | https://github.com/lddubeau/xmlchars#readme |
| y18n | 5.0.8 | ISC |  | https://github.com/yargs/y18n |
| yallist | 3.1.1, 4.0.0 | ISC |  | https://github.com/isaacs/yallist#readme |
| yallist | 5.0.0 | BlueOak-1.0.0 |  | https://github.com/isaacs/yallist#readme |
| yargs | 17.7.3 | MIT |  | https://yargs.js.org/ |
| yargs-parser | 21.1.1 | ISC |  | https://github.com/yargs/yargs-parser#readme |
| yocto-queue | 0.1.0 | MIT |  | https://github.com/sindresorhus/yocto-queue#readme |
| yocto-spinner | 1.2.2 | MIT |  | https://github.com/sindresorhus/yocto-spinner#readme |
| yoctocolors | 2.2.0 | MIT |  | https://github.com/sindresorhus/yoctocolors#readme |
| zod | 4.6.7 | MIT |  | https://zod.dev |
| zod-validation-error | 4.0.2 | MIT |  | https://github.com/causaly/zod-validation-error#readme |
| zustand | 5.1.0 | MIT |  | https://github.com/pmndrs/zustand |
| zwitch | 2.0.4 | MIT |  | https://github.com/wooorm/zwitch#readme |
