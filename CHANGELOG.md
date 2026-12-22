## [1.7.0](https://github.com/NoiXdev/s3Manager/compare/v1.6.0...v1.7.0) (2026-12-22)

### Features

* move the interface to Brix ([#101](https://github.com/NoiXdev/s3Manager/issues/101)) ([17dfca4](https://github.com/NoiXdev/s3Manager/commit/17dfca4285bf09cdc1a95770b5f4d3d79859617b)), references [#83](https://github.com/NoiXdev/s3Manager/issues/83)

### Build System

* **deps-dev:** bump cross-spawn from 7.0.6 to 7.1.2 ([#94](https://github.com/NoiXdev/s3Manager/issues/94)) ([ec9544a](https://github.com/NoiXdev/s3Manager/commit/ec9544a18ee63ae3c5f3e0b1ebd14ae898911643))
* **deps:** bump actions/checkout from 7.0.0 to 7.0.1 ([#51](https://github.com/NoiXdev/s3Manager/issues/51)) ([e1021a8](https://github.com/NoiXdev/s3Manager/commit/e1021a881f2ba2fbef64c6ca5d5bd223cce8535a))
* **deps:** bump actions/setup-node from 7.0.0 to 7.1.0 ([#80](https://github.com/NoiXdev/s3Manager/issues/80)) ([369a2a8](https://github.com/NoiXdev/s3Manager/commit/369a2a81bd6d51ddfd688d33aa27db5d1200a252))
* **deps:** bump actions/setup-node from 7.1.0 to 7.2.0 ([#95](https://github.com/NoiXdev/s3Manager/issues/95)) ([dedb664](https://github.com/NoiXdev/s3Manager/commit/dedb66455447b98117305e833592d4a58a5ae12e))
* **deps:** bump apple-actions/import-codesign-certs ([#81](https://github.com/NoiXdev/s3Manager/issues/81)) ([35f43a3](https://github.com/NoiXdev/s3Manager/commit/35f43a3d7a3f2b961c6c123163cc56614c723ef9))
* **deps:** bump apple-actions/import-codesign-certs ([#88](https://github.com/NoiXdev/s3Manager/issues/88)) ([bc702c6](https://github.com/NoiXdev/s3Manager/commit/bc702c67efc5e63ff83df34afce124e422c744de))
* **deps:** bump i18next from 26.7.2 to 27.2.10 ([#93](https://github.com/NoiXdev/s3Manager/issues/93)) ([1d17046](https://github.com/NoiXdev/s3Manager/commit/1d17046fc817c278dc7343292c00208ddbf4d92e))
* **deps:** bump minor/patch dependencies and jest-dom to v7 ([#87](https://github.com/NoiXdev/s3Manager/issues/87)) ([d3779d6](https://github.com/NoiXdev/s3Manager/commit/d3779d6ff78c24727d5b5cea067663eb8eaa5e4f)), references [#70](https://github.com/NoiXdev/s3Manager/issues/70) [#53](https://github.com/NoiXdev/s3Manager/issues/53)
* **deps:** bump softprops/action-gh-release from 3.0.2 to 3.0.3 ([#65](https://github.com/NoiXdev/s3Manager/issues/65)) ([31df208](https://github.com/NoiXdev/s3Manager/commit/31df2083056ce7cdf42037bbb4b24bf582370cc4))
* **deps:** bump softprops/action-gh-release from 3.0.3 to 3.0.6 ([#97](https://github.com/NoiXdev/s3Manager/issues/97)) ([b3dbd24](https://github.com/NoiXdev/s3Manager/commit/b3dbd243fcc68d09dabfcea837645e719f7f89f7))
* **deps:** bump the minor-and-patch group across 1 directory with 14 updates ([#96](https://github.com/NoiXdev/s3Manager/issues/96)) ([d7e76c9](https://github.com/NoiXdev/s3Manager/commit/d7e76c90b6aba985e5229f6e5f1275b6e76acc11))
* **deps:** bump the minor-and-patch group across 1 directory with 7 updates ([#102](https://github.com/NoiXdev/s3Manager/issues/102)) ([54882ca](https://github.com/NoiXdev/s3Manager/commit/54882ca8a877f3e3f9ef78f0979703c1aaaf8a28))
* **deps:** update all dependencies incl. vitest 5, TypeScript 6 and Electron 45 ([#100](https://github.com/NoiXdev/s3Manager/issues/100)) ([946f1b3](https://github.com/NoiXdev/s3Manager/commit/946f1b3d4eb225f67410bb815c7d184b17063c07)), references [#91](https://github.com/NoiXdev/s3Manager/issues/91) [#92](https://github.com/NoiXdev/s3Manager/issues/92)
* **deps:** upgrade Electron Forge to v8 ([#86](https://github.com/NoiXdev/s3Manager/issues/86)) ([96c9dca](https://github.com/NoiXdev/s3Manager/commit/96c9dca2f97aefac24ce644a14fb6a5568895542))
* switch the changelog to conventional-changelog 8 ([#103](https://github.com/NoiXdev/s3Manager/issues/103)) ([612a4e4](https://github.com/NoiXdev/s3Manager/commit/612a4e4551a283f565c32ffa664e7ad395d073d4))

## [1.6.0](https://github.com/NoiXdev/s3Manager/compare/v1.5.0...v1.6.0) (2026-10-15)

### Features

* **ui:** add sortable column headers to the file list ([#76](https://github.com/NoiXdev/s3Manager/issues/76)) ([9e43c79](https://github.com/NoiXdev/s3Manager/commit/9e43c793dac58fd2d36727e7cbae491cc4a8bbeb))
* **versioning:** add bucket versioning get/put module ([d43f62f](https://github.com/NoiXdev/s3Manager/commit/d43f62f30c93374169557bf798af42f795ed685f))
* **versioning:** add object versions list/restore/delete module ([e29547d](https://github.com/NoiXdev/s3Manager/commit/e29547d696ad376a727a6542b537ab72ee11aa7f))
* **versioning:** add per-object VersionsDialog ([91f21c2](https://github.com/NoiXdev/s3Manager/commit/91f21c2df950857e23d582f6dcea803e7b618eb8))
* **versioning:** add useBucketVersioning hook ([cbb8ace](https://github.com/NoiXdev/s3Manager/commit/cbb8ace6132d776d24ff3fd4540da0526b11688d))
* **versioning:** add useObjectVersions hook ([04b5e13](https://github.com/NoiXdev/s3Manager/commit/04b5e134063cb33bac0c23f94ce9a3dc0c33d894))
* **versioning:** add Versioning nav section ([3f5f390](https://github.com/NoiXdev/s3Manager/commit/3f5f3908b43d46435c364fb277729eb52b259154))
* **versioning:** add VersioningEditor and i18n namespace ([f26f250](https://github.com/NoiXdev/s3Manager/commit/f26f250fc24203086edcffd3a3831c76200d9fcb))
* **versioning:** open VersionsDialog from the file details panel ([7ec072f](https://github.com/NoiXdev/s3Manager/commit/7ec072fd560caf4c1c686c79ef046a6abff87859))
* **versioning:** thread optional versionId through download and presign ([2d52b6e](https://github.com/NoiXdev/s3Manager/commit/2d52b6eb395e9c72b47868b7e336f0bf4e97849e))
* **versioning:** wire bucket versioning IPC channels ([a5d07bd](https://github.com/NoiXdev/s3Manager/commit/a5d07bd8abdb4e90ee3f4ebbe7f43cb90f105fec))
* **versioning:** wire object-versions IPC channels ([d0122a5](https://github.com/NoiXdev/s3Manager/commit/d0122a5329c1fcfb6b543d79e867e829fd24746b))

### Bug Fixes

* **ui:** dismiss only the top-most modal regardless of Escape listener order ([9d6c92d](https://github.com/NoiXdev/s3Manager/commit/9d6c92dcfc4b18f6e632861d6a932f4e1f74ae8d))
* **ui:** make Modal Esc dismiss only the top-most modal ([752558e](https://github.com/NoiXdev/s3Manager/commit/752558e6ac1779f2946e6de71a9447a4685ac178))
* **versioning:** disable pending version actions, add downloaded toast, drop dead keys ([23581e7](https://github.com/NoiXdev/s3Manager/commit/23581e76f97e0e8519b944236c81f9774e7afb03))
* **versioning:** handle download errors and show full version id on hover ([f2c0243](https://github.com/NoiXdev/s3Manager/commit/f2c0243965ff4bcab00363716426f3044d01d5c9))

### Documentation

* **versioning:** add bucket-versioning design spec ([800b964](https://github.com/NoiXdev/s3Manager/commit/800b9641cb962aba002588f247727c27577bfedf))

### Testing

* **versioning:** strengthen useObjectVersions mutation and invalidation tests ([ed93140](https://github.com/NoiXdev/s3Manager/commit/ed93140e99ec9632f4f22ee0f2974da0d058b3e3))

## [1.5.0](https://github.com/NoiXdev/s3Manager/compare/v1.4.1...v1.5.0) (2026-07-22)

### Features

* **connections:** add icons to import and export-all buttons ([e0aa48e](https://github.com/NoiXdev/s3Manager/commit/e0aa48eb4734178ab7d3e67fcd84bbb7e29193f8))
* **settings:** add one-click download & install for updates ([4846013](https://github.com/NoiXdev/s3Manager/commit/4846013d97f7c6800cd8657aaa1f992f4a929efd))

### Build System

* **deps-dev:** bump @types/node from 25.9.3 to 26.1.0 ([9ed51fa](https://github.com/NoiXdev/s3Manager/commit/9ed51fad02f88324fc70456754b091a0a3310a1e))
* **deps-dev:** bump conventional-changelog-conventionalcommits ([206a096](https://github.com/NoiXdev/s3Manager/commit/206a0967ed5a070cf4b09334d611c453bdbb3fda))
* **deps-dev:** bump electron from 42.4.1 to 43.2.0 ([690d6f7](https://github.com/NoiXdev/s3Manager/commit/690d6f7101eb1fbb81b828f187f1824cb96fbc3a))
* **deps:** bump actions/checkout from 6.0.3 to 7.0.0 ([2b2cbfb](https://github.com/NoiXdev/s3Manager/commit/2b2cbfb1d87d9549c0978a2e6c3e7e401b35d689))
* **deps:** bump actions/setup-node from 6.4.0 to 7.0.0 ([37cfa34](https://github.com/NoiXdev/s3Manager/commit/37cfa34f1d22dc66c949d4054a6617070a7f8624))
* **deps:** bump softprops/action-gh-release from 3.0.0 to 3.0.1 ([950b467](https://github.com/NoiXdev/s3Manager/commit/950b467f9f207de5c9aa151d1fa09c3ff405fa33))
* **deps:** bump softprops/action-gh-release from 3.0.1 to 3.0.2 ([2ae74af](https://github.com/NoiXdev/s3Manager/commit/2ae74aff8c1035159fc3d6bd452203a1e71868d9))
* **deps:** bump the minor-and-patch group across 1 directory with 11 updates ([0b8bbff](https://github.com/NoiXdev/s3Manager/commit/0b8bbffa97ba03aab841c023461961e08254558c))
* **deps:** bump the minor-and-patch group with 11 updates ([5733f26](https://github.com/NoiXdev/s3Manager/commit/5733f265ff55edb065cc55185ce1a16fb9fb52ff))
* **deps:** bump undici ([f7a4332](https://github.com/NoiXdev/s3Manager/commit/f7a43326eb6d5b81bdb2263b675bd3534768cf3f))
* **deps:** migrate ESLint to flat config, eslint 10 & typescript-eslint 8 ([e62c602](https://github.com/NoiXdev/s3Manager/commit/e62c60257a0a5fdc5cde7a80784e8ff9b462fcda)), references [44/#42](https://github.com/NoiXdev/s3Manager/issues/42)

## [1.4.1](https://github.com/NoiXdev/s3Manager/compare/v1.4.0...v1.4.1) (2026-06-19)

### Build System

* **deps:** bump the minor-and-patch group with 5 updates ([69e76a1](https://github.com/NoiXdev/s3Manager/commit/69e76a13906c9ab3efd9b2758079b85d76a58581))

## [1.4.0](https://github.com/NoiXdev/s3Manager/compare/v1.3.0...v1.4.0) (2026-06-16)

### Features

* **accounts:** add encrypted account export/import module ([aa2b6ff](https://github.com/NoiXdev/s3Manager/commit/aa2b6ff0958c5207c1ed6c85187447e477bd6295))
* **accounts:** add export dialog ([3e91aa2](https://github.com/NoiXdev/s3Manager/commit/3e91aa292a11a5de595d53510cf722c3c68fb23b))
* **accounts:** add import dialog ([56bf3ea](https://github.com/NoiXdev/s3Manager/commit/56bf3ea214b20c72b68543136ae7c8a8f19e3a2e))
* **accounts:** add peekEnvelope and ImportPreview type ([a59576d](https://github.com/NoiXdev/s3Manager/commit/a59576d1f3c0115ec7345afb591f0ea87670eda7))
* **accounts:** add transfer hooks and i18n keys ([9e0ab54](https://github.com/NoiXdev/s3Manager/commit/9e0ab54319db175d92efddd9ec66192887652da0))
* **accounts:** add useImportPreview hook ([0beb02f](https://github.com/NoiXdev/s3Manager/commit/0beb02f982eb1fc6b05b904a6b00676352cb2ce4))
* **accounts:** export/import entry points in the Accounts screen ([ee62add](https://github.com/NoiXdev/s3Manager/commit/ee62addbcd731e9c036791aeb5df6617be86fee0))
* **accounts:** hide export password field after generating ([6b4d5df](https://github.com/NoiXdev/s3Manager/commit/6b4d5df6c27cabf98a626c9d9c221cb2557408e4))
* **accounts:** import duplicate mode (skip/copy/replace) ([f95ff41](https://github.com/NoiXdev/s3Manager/commit/f95ff41fc556173ed651aa52c549d18b40d89423))
* **accounts:** import preview with conditional password field ([aa145dd](https://github.com/NoiXdev/s3Manager/commit/aa145dd04df2c6358aa56d0bafadc57a58cc1ed6))
* **accounts:** warn and choose skip/copy/replace on name collisions ([bd02c5d](https://github.com/NoiXdev/s3Manager/commit/bd02c5ddfcb2bb71fb9655451192e130b44c61d9))
* **ipc:** add accounts export/import channels ([f531b77](https://github.com/NoiXdev/s3Manager/commit/f531b77a51186b910f75a3f4beee02a63f9f8bba))
* **ipc:** add accounts import preview channel ([b8d8c63](https://github.com/NoiXdev/s3Manager/commit/b8d8c63a6a9f020b5d9368f7ea3eba3a75a01312))
* **ipc:** add saveTextFile/openTextFile helpers ([36222bc](https://github.com/NoiXdev/s3Manager/commit/36222bc313414309a11b0d78be9a500d4b2f0a4c))
* **ui:** add dismissible Modal wrapper (Esc + backdrop) ([21ab9da](https://github.com/NoiXdev/s3Manager/commit/21ab9da6e78a24a777abdfc674f64c25162777e8))

### Bug Fixes

* **accounts:** localize import error messages ([0596139](https://github.com/NoiXdev/s3Manager/commit/0596139eebd06f496aefcc3d8e60c5f993b4d386))
* **accounts:** restore string narrowing lost in parseEnvelope extraction ([934b246](https://github.com/NoiXdev/s3Manager/commit/934b246cfddfd62ccd3e9c4819ce58f15a5b6c3b))

### Refactor

* **ipc:** use top-level Account import in import handler ([49a3715](https://github.com/NoiXdev/s3Manager/commit/49a3715acc74233447183795fad9a70c15dcfb62))
* **ui:** adopt Modal in account/bucket/confirm dialogs ([7e6f981](https://github.com/NoiXdev/s3Manager/commit/7e6f9819c6c80b3154d669fe0878190cf8e8862e))
* **ui:** adopt Modal in files/transfer dialogs ([acd297c](https://github.com/NoiXdev/s3Manager/commit/acd297c43e5c030dbe9e5d9a8009242f731a349a))
* **ui:** extract humanErrorMessage helper for inline errors ([9d82139](https://github.com/NoiXdev/s3Manager/commit/9d82139db682f79b284ce3c88b0aabf763986ef2))

### Documentation

* **accounts:** add account-transfer design specs and plans ([e54102f](https://github.com/NoiXdev/s3Manager/commit/e54102fe8e253101e8ca0f8404fbe91ae4d29f9d))

### Testing

* **accounts:** cover export error toast ([c20b49b](https://github.com/NoiXdev/s3Manager/commit/c20b49b808859e261f6e38f474deb99b5652a9be))
* **ipc:** assert openTextFile delegation ([e4c2c27](https://github.com/NoiXdev/s3Manager/commit/e4c2c278d0e5898c5930a3542333a8f41fac6096))

### Build System

* **deps-dev:** bump js-yaml from 4.1.1 to 4.2.0 ([572a661](https://github.com/NoiXdev/s3Manager/commit/572a66127e67e026a210b30160765b000fc12ffd))

## [1.3.0](https://github.com/NoiXdev/s3Manager/compare/v1.2.1...v1.3.0) (2026-06-16)

### Features

* **ipc:** expose app:checkForUpdate channel ([aee2779](https://github.com/NoiXdev/s3Manager/commit/aee27793a831cf49621afd53f0f6433d810b83dd))
* **settings:** add autoCheckUpdates and lastUpdateCheckAt ([185b73e](https://github.com/NoiXdev/s3Manager/commit/185b73e85ff63b65d7411c9df0d593dd2aca4720))
* **settings:** check-for-updates UI with download link and auto-check toggle ([bf0a737](https://github.com/NoiXdev/s3Manager/commit/bf0a7371c72b3556a081d00e7fe77bdded803bde))
* **update:** add daily auto-check throttle helper ([848cd0f](https://github.com/NoiXdev/s3Manager/commit/848cd0ff57efdcc62a14a647cabed32fd7a960ee))
* **update:** add GitHub release version-check module ([3748758](https://github.com/NoiXdev/s3Manager/commit/3748758cf18a1d875974dcf395e85869b8602b8c))
* **update:** add useUpdateCheck hook ([714290e](https://github.com/NoiXdev/s3Manager/commit/714290ee15c478ebaf2b68f944b51d7abb1bbe24))
* **update:** daily startup update check with toast ([8d81841](https://github.com/NoiXdev/s3Manager/commit/8d818412edb67523402f0b952d43aa726ea4575d))

### Documentation

* **update:** add update-check design spec and implementation plan ([8536127](https://github.com/NoiXdev/s3Manager/commit/8536127ae4142692a91a3c390c8e9a511f941fe5))

### Testing

* **ipc:** update settings expectation for new update-check fields ([517667b](https://github.com/NoiXdev/s3Manager/commit/517667b396f3cdcb04bad2c040749603cf431b3f))
* **update:** cover empty-tag and json-error paths; gate release url ([3714d0c](https://github.com/NoiXdev/s3Manager/commit/3714d0c1f1e147af200fca642f126a90b4eafe53))

## [1.2.1](https://github.com/NoiXdev/s3Manager/compare/v1.2.0...v1.2.1) (2026-06-13)

### Bug Fixes

* **build:** alias tslib to ESM build to fix __extends crash in packaged app ([700d4e8](https://github.com/NoiXdev/s3Manager/commit/700d4e8a7b5dce184675fd9bbab29a46e1da3949))
* **release:** sync package version to 1.2.0 to match release tag ([9843da2](https://github.com/NoiXdev/s3Manager/commit/9843da241cc9feb32ceb43070652f73869dc5d2f))
* **release:** use ESM changelog preset for conventional-changelog v5/v9 ([d687027](https://github.com/NoiXdev/s3Manager/commit/d6870279a4ed0355b2826ff91772890a9bc7d00f))

### Documentation

* update CHANGELOG for v1.2.0 [skip ci] ([f8581a7](https://github.com/NoiXdev/s3Manager/commit/f8581a7cf7c3c1ee6084e603e0add1a3e793ae39))

### CI/CD

* **release:** derive package version from release tag ([f4a1cda](https://github.com/NoiXdev/s3Manager/commit/f4a1cdae965096bea7bc6f6a3f2475e417322bf7))

## [1.2.0](https://github.com/NoiXdev/s3Manager/compare/v1.1.0...v1.2.0) (2026-06-13)

### Features

* **accounts:** add quick-add account dialog ([0ffd3ce](https://github.com/NoiXdev/s3Manager/commit/0ffd3ce4e220b48ad9f5efac6c418d1b13290e6d))
* **accounts:** searchable account selector with quick-add ([c3022fc](https://github.com/NoiXdev/s3Manager/commit/c3022fc438c9856d3265067eaec7724070041db3))
* **app:** logo in sidebar header, Accounts nav replaces button ([d602004](https://github.com/NoiXdev/s3Manager/commit/d602004f5fd1868fd6a5b064b4ccd500b7a3deab))
* **buckets:** searchable bucket selector with create action ([838ee98](https://github.com/NoiXdev/s3Manager/commit/838ee981636b12c7846741887355095df5ac5acc))
* **nav:** add menu icons and reorder with Accounts item ([e3b53e0](https://github.com/NoiXdev/s3Manager/commit/e3b53e0542c9cd6a5b2a3db9b9f76ba72cdc85bf))
* **sync:** searchable endpoint pickers ([1f4a14d](https://github.com/NoiXdev/s3Manager/commit/1f4a14d2b8cd0383540a9837d33d6267c13c53e3))
* **ui:** add inline AppLogo brand icon ([5a653da](https://github.com/NoiXdev/s3Manager/commit/5a653daa989ed9b5aea908fb18630edd77f1670f))
* **ui:** add searchable Combobox component ([dddd987](https://github.com/NoiXdev/s3Manager/commit/dddd9876852619d45c48f525967efffbabbc2656))

### Bug Fixes

* **accounts:** narrow form input and test quick-add error path ([ef6432e](https://github.com/NoiXdev/s3Manager/commit/ef6432ebe4669bf2e031d41c63afcc607bc0d9cf))
* **accounts:** show loading placeholder in account selector ([d1a2e3b](https://github.com/NoiXdev/s3Manager/commit/d1a2e3b3b83084f6f2f7ac80a7343ecc590a7422))
* **ipc:** fix type errors in register tests ([e2d9290](https://github.com/NoiXdev/s3Manager/commit/e2d9290ef8f0c0c5d0259d948d11d596de3d0519))
* **release:** commit generated CHANGELOG.md (stage before diff check) ([38586bb](https://github.com/NoiXdev/s3Manager/commit/38586bbc1deded036cc0be63277e7f0d6d086886))
* **sync:** keep endpoint state when re-selecting the current value ([8f4bc4a](https://github.com/NoiXdev/s3Manager/commit/8f4bc4a26c0bc78664bee1de8708482c9544b827))
* **ui:** do not re-fire onSelect when choosing the current value ([fce0103](https://github.com/NoiXdev/s3Manager/commit/fce0103a1058516ce62917d1cc0970cbf1cae01d))
* **ui:** harden Combobox a11y and active-index handling ([1e39148](https://github.com/NoiXdev/s3Manager/commit/1e3914898337c8a370fb55bc2522b96949f73356))
* **ui:** keep sidebar selectors mounted, disabled off-section ([27a4bcc](https://github.com/NoiXdev/s3Manager/commit/27a4bcc583f3e06afae435e8f07b0d30e7a8a5ff))

### Testing

* **app:** adapt selector interactions to searchable combobox ([7626885](https://github.com/NoiXdev/s3Manager/commit/7626885d0f96206eb36692884ee031692435171b))
* **buckets:** assert create dialog closes after creation ([5943f70](https://github.com/NoiXdev/s3Manager/commit/5943f708b22901be278b1512ca1275d985e9a4c5))

### Build System

* **deps-dev:** bump conventional-changelog-cli from 4.1.0 to 5.0.0 ([#9](https://github.com/NoiXdev/s3Manager/issues/9)) ([00fcc29](https://github.com/NoiXdev/s3Manager/commit/00fcc29b485da79e0ac2999a59a66fe6a6f436ac))
* **deps-dev:** bump conventional-changelog-conventionalcommits ([#6](https://github.com/NoiXdev/s3Manager/issues/6)) ([02ed5db](https://github.com/NoiXdev/s3Manager/commit/02ed5db395703d3e96e5547cb314eda2e016f34c))
* **deps-dev:** bump license-checker-rseidelsohn from 4.4.2 to 5.0.1 ([#5](https://github.com/NoiXdev/s3Manager/issues/5)) ([4ee39de](https://github.com/NoiXdev/s3Manager/commit/4ee39de01ee04abf976fda83dcfdacd8201e1c03))
* **deps:** bump esbuild, vite and @vitejs/plugin-react ([#18](https://github.com/NoiXdev/s3Manager/issues/18)) ([071f2e0](https://github.com/NoiXdev/s3Manager/commit/071f2e02967e8da46244e2f47078e678db284319))
* **deps:** bump the minor-and-patch group across 1 directory with 5 updates ([#19](https://github.com/NoiXdev/s3Manager/issues/19)) ([53c9268](https://github.com/NoiXdev/s3Manager/commit/53c926834e7519ce306236785b79f0439954b7b0))

### CI/CD

* add typecheck gate ([4a515b5](https://github.com/NoiXdev/s3Manager/commit/4a515b504b11cea0660f8ae01c0806c760e82a94))

## [1.1.0](https://github.com/NoiXdev/s3Manager/compare/v1.0.0...v1.1.0) (2026-06-12)

### Features

* add accounts repository ([327ac3e](https://github.com/NoiXdev/s3Manager/commit/327ac3ee452c8ee4a2d83e31f13109f9567b869e))
* add accounts:update channel and input types ([e7fe609](https://github.com/NoiXdev/s3Manager/commit/e7fe609057051d5742f72c2e2b8574e1c88ff392))
* add accounts:update handler and test-secret fallback ([454cb6a](https://github.com/NoiXdev/s3Manager/commit/454cb6a6e2a9f05aaf182154eae9ce289f9b27cf))
* add accountsRepo.update ([5a90afd](https://github.com/NoiXdev/s3Manager/commit/5a90afd2871f96eb2c2745d76072cbdecfb663c4))
* add and backfill force_path_style account column ([70e6b77](https://github.com/NoiXdev/s3Manager/commit/70e6b77a5408536ea2e03a3b32c6d9af51ff4d17))
* add appearance theme selector to settings ([d86ae33](https://github.com/NoiXdev/s3Manager/commit/d86ae33a51969a7ae022481edb362bad32afc7b5))
* add application and DMG icons ([5745bd4](https://github.com/NoiXdev/s3Manager/commit/5745bd4af9b71ed4f4e65309e90e710e9dc3698f))
* add bucketLocationConstraint provider helper ([7f4ca08](https://github.com/NoiXdev/s3Manager/commit/7f4ca0844a7af07f81315e507a42df90c532edcc))
* add copyright section ([e5b1774](https://github.com/NoiXdev/s3Manager/commit/e5b1774d36cbff4d6d1d65309b538092df53aba3))
* add createBucket op (create + optional object lock/versioning) ([deb701e](https://github.com/NoiXdev/s3Manager/commit/deb701ea68ad6425274cbe47fd278a98d5ff7e3a))
* add createFolder transfer op ([277262a](https://github.com/NoiXdev/s3Manager/commit/277262afba6210b2d10bfd599896e5d67b7437a3))
* add custom endpoint and path-style fields to add-account form ([6863d70](https://github.com/NoiXdev/s3Manager/commit/6863d70a86cb6c9b1d2a6cf747ee2d5c963a71a9))
* add delete object and batched delete folder ([050fda2](https://github.com/NoiXdev/s3Manager/commit/050fda213baaf9d64aa4254e3a7d99aad93650a5))
* add encrypted secrets store ([040bd0e](https://github.com/NoiXdev/s3Manager/commit/040bd0e163fdee472f30c57b23bb92607e9185d0))
* add getBucketCors (no-config maps to empty) ([89e3394](https://github.com/NoiXdev/s3Manager/commit/89e3394a91c0583b34ce9b2afc0b35bfb1c645e0))
* add getObjectLockConfig (not-found maps to not-enabled) ([36b64a9](https://github.com/NoiXdev/s3Manager/commit/36b64a94adfe934c636d8040dda409bd2944d999))
* add headObject metadata operation ([a14c1b5](https://github.com/NoiXdev/s3Manager/commit/a14c1b5d61eae784b64ba5fdc808ed6d71169db0))
* add IPC registration wiring services to channels ([b07ee61](https://github.com/NoiXdev/s3Manager/commit/b07ee6198c62eebdccf2f2d014ff9d0e840abf9d))
* add LicensesList component ([25e39a9](https://github.com/NoiXdev/s3Manager/commit/25e39a9665eb4e7a1a17ce6e99a8d64414f7c85c))
* add list transform and breadcrumb helpers ([5741224](https://github.com/NoiXdev/s3Manager/commit/5741224fa2c867a3531507979251ad74705b8e7b))
* add listBuckets and listObjects S3 operations ([372ac35](https://github.com/NoiXdev/s3Manager/commit/372ac3508fe48935b8ab2ccbd2f3d0ce79446d9e))
* add moveFolder transfer op (recursive copy+delete) ([30c33aa](https://github.com/NoiXdev/s3Manager/commit/30c33aa43194e4c64f5a40b85c55dc5547d0c7e6))
* add moveObject transfer op (copy+delete) ([f81bf45](https://github.com/NoiXdev/s3Manager/commit/f81bf45cc6f39ac81f26f274a215cc31bb6d75c1))
* add multipart file upload operation ([59114be](https://github.com/NoiXdev/s3Manager/commit/59114be87b1a376e2b10f6985ff820cf8a49bc65))
* add object ACL get/put ops (owner + per-grantee grants) ([fe30503](https://github.com/NoiXdev/s3Manager/commit/fe30503cc93d5eaa81f445f5609a61d0a41ebff5))
* add object metadata edit ops (head + copy-to-self REPLACE) ([14628d7](https://github.com/NoiXdev/s3Manager/commit/14628d74b05dddc6ba53220cea08a6c851c71114))
* add object visibility detection ([877098c](https://github.com/NoiXdev/s3Manager/commit/877098c774d85263a3d4147f261a8e2e6dfa4d24))
* add per-account client orchestration ([afe7251](https://github.com/NoiXdev/s3Manager/commit/afe7251d9ff45ea97a778be3c2217efd44d7d858))
* add per-object retention + legal hold ops ([24c4514](https://github.com/NoiXdev/s3Manager/commit/24c451486d74dfcb1001f77636bbdb48f87c2080))
* add planLocalSync + runLocalSync (upload/download) ([73bdb89](https://github.com/NoiXdev/s3Manager/commit/73bdb89a08d39246d69b5e5f46e966112096c275))
* add presigned GET URL operation ([2f4a7a8](https://github.com/NoiXdev/s3Manager/commit/2f4a7a823a1f51fba21812351cdf921d65897e2b))
* add presignPutUrl (presigned upload URL) ([3cb97bc](https://github.com/NoiXdev/s3Manager/commit/3cb97bc14fff75c2f15eb2273f163ad15c59c752))
* add provider registry for Amazon S3 and Hetzner ([caf5039](https://github.com/NoiXdev/s3Manager/commit/caf50393bee22a5e0b398ae9005da2a29ddbb16a))
* add pure diffListings sync core ([95287f2](https://github.com/NoiXdev/s3Manager/commit/95287f258f493d1527619cdda7cbf718bfd3f51c))
* add putBucketCors and deleteBucketCors ([bedc770](https://github.com/NoiXdev/s3Manager/commit/bedc770d50f2e09147656f7ee3044578b4f0d062))
* add putObjectLockConfig (set/clear default retention) ([088298a](https://github.com/NoiXdev/s3Manager/commit/088298a1eca0cf6c85a1f5ba1fdfde7fe25adce5))
* add Result<T> helpers for IPC boundary ([6e56c58](https://github.com/NoiXdev/s3Manager/commit/6e56c58102640aa0326fbde77c7b44bd0cb92c19))
* add runSync (copy pool, server-side + streaming, cancel) ([69d46ea](https://github.com/NoiXdev/s3Manager/commit/69d46ea5fdf3cfcbacc898ac62101eb8d2374ac2))
* add S3 client factory ([117d452](https://github.com/NoiXdev/s3Manager/commit/117d4529fd8178e5b9cf35690e44a56af1ad69f1))
* add setObjectVisibility (canned ACL public-read/private) ([fd96506](https://github.com/NoiXdev/s3Manager/commit/fd96506a99c84dc6552ab5deb001a8d644d9c6b7))
* add settings repository ([64fc9f2](https://github.com/NoiXdev/s3Manager/commit/64fc9f2e7a86b32559d23ef937a2a0485e491e06))
* add shell:openExternal IPC channel ([cd58d3c](https://github.com/NoiXdev/s3Manager/commit/cd58d3c396ed459517fcf6da6385d82c819a6c0e))
* add SQLite connection and migrations ([2afb3ae](https://github.com/NoiXdev/s3Manager/commit/2afb3aea5b3f7bd854deddc5e74fdaf1a7b664dd))
* add streaming download operation ([c28978b](https://github.com/NoiXdev/s3Manager/commit/c28978b4ce92b8d1a97a001b7915f8d5d7c5292a))
* add sync types, listAll, and planSync ([b3e2564](https://github.com/NoiXdev/s3Manager/commit/b3e25642cafca1767efc82ca7fc828f3d7214763))
* add theme preference to app settings ([4f1ad65](https://github.com/NoiXdev/s3Manager/commit/4f1ad65f2ae79c46de82ab29e350aee28080a7b6))
* add typed app settings layer (read/write over settingsRepo) ([c3c95b8](https://github.com/NoiXdev/s3Manager/commit/c3c95b8e085579e9c71ec424583d6a0fab54024d))
* add upload-progress IPC event channel with uploadId correlation ([b974bf8](https://github.com/NoiXdev/s3Manager/commit/b974bf8c6434593445ef99235371b33b63d8fd84))
* add useTheme hook for resolving and applying theme ([194b933](https://github.com/NoiXdev/s3Manager/commit/194b9336f258919648c583b8a8ab7f81088db7a3))
* add walkDir + contentTypeFor for local sync ([1994cad](https://github.com/NoiXdev/s3Manager/commit/1994cad719c312df368d4c33a3baf060c7023c26))
* apply theme preference at app root ([c81a5b5](https://github.com/NoiXdev/s3Manager/commit/c81a5b5ea2a2cb8f653ac26171db4a4686b78e96))
* apply theme to native chrome on setSettings ([a7a09da](https://github.com/NoiXdev/s3Manager/commit/a7a09dad3b98b562d116567d97f800477c9a80f3))
* configure tailwind class-based dark variant ([7e819de](https://github.com/NoiXdev/s3Manager/commit/7e819de3bf91bde174d4dece03589237f1f2a8a6))
* **cors:** add AWS-standard JSON conversion module ([fcb0536](https://github.com/NoiXdev/s3Manager/commit/fcb05363f1cba40f1b8bc070abce0c24f5793ed2))
* **cors:** switch between form and editable JSON editor ([dd35f01](https://github.com/NoiXdev/s3Manager/commit/dd35f0167e0fae477774903b4d6068a1d87f1dd2))
* dark mode styles for accent colors ([a0e98f5](https://github.com/NoiXdev/s3Manager/commit/a0e98f5acacb8e59a976278ac70e7d81cac78ad0))
* dark mode styles for chrome and layout ([a13a212](https://github.com/NoiXdev/s3Manager/commit/a13a2127d7cc2e5d617c16d0c819cf2cb952b3aa))
* dark mode styles for dialogs and buttons ([9f10aff](https://github.com/NoiXdev/s3Manager/commit/9f10aff2f68b1e85d7144087da5edb0d139e959f))
* dark mode styles for screens and panels ([cc7c78f](https://github.com/NoiXdev/s3Manager/commit/cc7c78f4c5319d743db0bd1c4203e5fe51a6b8c6))
* define IPC channel contract ([4be9207](https://github.com/NoiXdev/s3Manager/commit/4be9207044f73078af60e38a7139c7d7c8bb438f))
* download via injected native save dialog (renderer-driven, cancellable) ([c47dd97](https://github.com/NoiXdev/s3Manager/commit/c47dd97ca113095451382d9ed566fc0999259193))
* drive nativeTheme from persisted theme setting ([cfe0c85](https://github.com/NoiXdev/s3Manager/commit/cfe0c85ad74336c31f13e0f141a4fc73a6187e0f))
* edit a connection from the Connections screen ([4be1327](https://github.com/NoiXdev/s3Manager/commit/4be1327c49992f3813950f74c69878e5aaa5182b))
* expose accounts.update and useUpdateAccount ([ff61731](https://github.com/NoiXdev/s3Manager/commit/ff61731116edc3c7ced2eaf97bb889d1bd852e8f))
* expose getDropPath (webUtils) for sandbox-safe drag-drop uploads ([1e3b40e](https://github.com/NoiXdev/s3Manager/commit/1e3b40efc7760439ce3dfca769be6cde29979574))
* generate third-party license data at build time ([cfc05d3](https://github.com/NoiXdev/s3Manager/commit/cfc05d3c226913c085b307db7d5bbe331de3df4a))
* **i18n:** add de/fr/pl/nl/ro translation baselines ([2423736](https://github.com/NoiXdev/s3Manager/commit/242373636c3a8f5bd402ba9d09f51e2ee6dd888d))
* **i18n:** add i18next init and seed catalogs ([5f00d0b](https://github.com/NoiXdev/s3Manager/commit/5f00d0bb5c1d5ecaeaec10e849649e7998752ff4))
* **i18n:** add language preference to settings model ([a09bf1a](https://github.com/NoiXdev/s3Manager/commit/a09bf1a4c352cf47e0c17b636e5303abeb54c7fd))
* **i18n:** add Polish CLDR _other plural forms for completeness ([547c724](https://github.com/NoiXdev/s3Manager/commit/547c7246f47d91229586c96a9c7a4e7efc8b256d))
* **i18n:** apply language preference via useLanguage hook ([240c12a](https://github.com/NoiXdev/s3Manager/commit/240c12a4c41e76acd8e28e4c809a6160b7d01af4))
* **i18n:** initialize i18next in app and test setup ([3e1055e](https://github.com/NoiXdev/s3Manager/commit/3e1055eddfb87db988eac82b1c8e51abebfc5eea))
* **i18n:** localize accounts components ([66ca9ef](https://github.com/NoiXdev/s3Manager/commit/66ca9ef5cb4c69f4482ebd16f599df3ff60342ef))
* **i18n:** localize App shell strings ([3cf9ae1](https://github.com/NoiXdev/s3Manager/commit/3cf9ae1e7a09675e25112cb9aa91f24139772cc6))
* **i18n:** localize buckets components ([2df2dc6](https://github.com/NoiXdev/s3Manager/commit/2df2dc69202b9de6eadb2db00e1269fdb90322b3))
* **i18n:** localize connections screen ([e5e4c29](https://github.com/NoiXdev/s3Manager/commit/e5e4c2943161c941a5e71eaca04a9f6338e20280))
* **i18n:** localize cors components ([97e76c5](https://github.com/NoiXdev/s3Manager/commit/97e76c564f9ff0a6f41f4df2d04519000c51a526))
* **i18n:** localize files feature components ([e9a5b82](https://github.com/NoiXdev/s3Manager/commit/e9a5b82627ffdb3a69f41383f7c788d7f1ba37c2))
* **i18n:** localize object lock editor ([5f71c67](https://github.com/NoiXdev/s3Manager/commit/5f71c6793d428ba1e24f12525802420d43d0f2a2))
* **i18n:** localize SectionNav ([3a29d4c](https://github.com/NoiXdev/s3Manager/commit/3a29d4ccfc0daf27a5070e683c0663c2145d11a4))
* **i18n:** localize Settings screen and add language selector ([b6dedae](https://github.com/NoiXdev/s3Manager/commit/b6dedaebd6439e9ca46f014c8977aac1f35891f9))
* **i18n:** localize sync components ([d78e093](https://github.com/NoiXdev/s3Manager/commit/d78e09360378d8915b3c545d79d2afd00719af1a))
* **i18n:** localize transfer, dashboard, and shared ui ([064a24c](https://github.com/NoiXdev/s3Manager/commit/064a24c9284e197a487b2768f07ab86a4674790c))
* persist per-account forcePathStyle ([cf2548a](https://github.com/NoiXdev/s3Manager/commit/cf2548a5f8515a1b254bf0598fccfe2d6460e094))
* register custom S3-compatible provider ([bfeddcf](https://github.com/NoiXdev/s3Manager/commit/bfeddcf99d02042e5905dfe26d4ce49ecdbb465b))
* resolve custom endpoint and path-style in account handlers ([3c80795](https://github.com/NoiXdev/s3Manager/commit/3c8079556961fa3862d661cc8ad85de2b6dddd96))
* return AccountNotFound from accounts:update for unknown id ([d8ff1cf](https://github.com/NoiXdev/s3Manager/commit/d8ff1cf8f02959da23c4be7e4f41445e6efe6b6f))
* show open source licenses in Settings ([444ec13](https://github.com/NoiXdev/s3Manager/commit/444ec133deed831626f0cc2a68ca3362631968e1))
* **ui:** add + Create bucket button opening the create dialog ([55a4744](https://github.com/NoiXdev/s3Manager/commit/55a47446ef3b084767da02c389e1216e938652e6))
* **ui:** add account create/remove/test-connection mutations ([34bef99](https://github.com/NoiXdev/s3Manager/commit/34bef993a0d55d148c4a6202336fd7d5f1de9f9e))
* **ui:** add AccountSelect dropdown ([f6e80b6](https://github.com/NoiXdev/s3Manager/commit/f6e80b61bda7d6a6f22dcd6ee1ed56f373263ed5))
* **ui:** add AccountsPane with list, select, remove, add ([b3ca6cc](https://github.com/NoiXdev/s3Manager/commit/b3ca6cc810ea0f650fb0275a39341c7b3dfea5a2))
* **ui:** add AddAccountForm with inline connection test ([0b34017](https://github.com/NoiXdev/s3Manager/commit/0b34017218c7e0c3436ebcc32714f00c9bc80585))
* **ui:** add Breadcrumb ([c99b81a](https://github.com/NoiXdev/s3Manager/commit/c99b81a0285ba8ac7ffcb8c86db2a4558a905469))
* **ui:** add BucketSelect dropdown with inline create ([65f56db](https://github.com/NoiXdev/s3Manager/commit/65f56dbb09937f5d5c6c35db5c7d8813ba3b1187))
* **ui:** add BucketsPane ([9eec88e](https://github.com/NoiXdev/s3Manager/commit/9eec88e9dbafa3572d25ae31af8d0b62a134eef7))
* **ui:** add byte and timestamp formatters ([07e0a6b](https://github.com/NoiXdev/s3Manager/commit/07e0a6bd0aaff04dd425db65354b703b33489f6d))
* **ui:** add ConfirmDialog ([223e0ff](https://github.com/NoiXdev/s3Manager/commit/223e0ff43145c00e496c88929ad4930c0c0d93fc))
* **ui:** add CorsEditor ([e9850ca](https://github.com/NoiXdev/s3Manager/commit/e9850ca4c8e0b40199d0d2ce79c978565fcc2281))
* **ui:** add CorsRuleCard ([924cf19](https://github.com/NoiXdev/s3Manager/commit/924cf199af72d9ac3cd2d7e8296064f5de8306d6))
* **ui:** add CreateBucketDialog ([0a08e85](https://github.com/NoiXdev/s3Manager/commit/0a08e857def3a68406b22a685f2225c2500fa7b6))
* **ui:** add dashboard AccountBreakdown ([f8eaa62](https://github.com/NoiXdev/s3Manager/commit/f8eaa62730241280506038f3afe909cfdbae5891))
* **ui:** add dashboard SummaryCards ([a2d69f7](https://github.com/NoiXdev/s3Manager/commit/a2d69f7bb9c864a8e12596d06a54e73ee4476644))
* **ui:** add Dashboard view ([87f8e5e](https://github.com/NoiXdev/s3Manager/commit/87f8e5eab7bed8fffe427208a1ca473a49efd835))
* **ui:** add download/copy-url/delete actions to MetadataPanel ([77e43e5](https://github.com/NoiXdev/s3Manager/commit/77e43e54f40bfe2759f78881d8d79a4d8f51baf5))
* **ui:** add DropZone with drag overlay ([c293e6f](https://github.com/NoiXdev/s3Manager/commit/c293e6f550d373e792e23b1d5e15ec32e546fbd7))
* **ui:** add Edit metadata… button opening the metadata editor ([c1006fe](https://github.com/NoiXdev/s3Manager/commit/c1006fe61f6527685ce3c7eda18c4db376399702))
* **ui:** add EndpointPicker ([31069d7](https://github.com/NoiXdev/s3Manager/commit/31069d7c1fa7c57aae12c0ce0636be0496e13c60))
* **ui:** add file Rename/Move to MetadataPanel ([73a49ed](https://github.com/NoiXdev/s3Manager/commit/73a49ed6f16c8513e6693cf94e3f917e35396b39))
* **ui:** add FileBrowser with folder navigation and load-more ([6fabf53](https://github.com/NoiXdev/s3Manager/commit/6fabf53aca355d979c69d007a93104ee65152892))
* **ui:** add FolderPicker ([1f1e2cc](https://github.com/NoiXdev/s3Manager/commit/1f1e2cc55c5270911948c602e11a7fc3c30a74a2))
* **ui:** add full-screen ConnectionsScreen for account management ([f5b4dc4](https://github.com/NoiXdev/s3Manager/commit/f5b4dc4a307ad7f96d28b005343e34428d94169d))
* **ui:** add LocalFolderPicker ([ec228d3](https://github.com/NoiXdev/s3Manager/commit/ec228d33d1b631979b7334e3fc7fa57a0de2ad3a))
* **ui:** add LocalSyncScreen ([63a504c](https://github.com/NoiXdev/s3Manager/commit/63a504c622782d3ec06d40d9063cbcd4fcbf6975))
* **ui:** add MetadataDialog (object metadata editor) ([0b0a2dd](https://github.com/NoiXdev/s3Manager/commit/0b0a2ddcf7fb3e18bb55b622c2c2fef67e47838a))
* **ui:** add MetadataPanel slide-over ([cd13367](https://github.com/NoiXdev/s3Manager/commit/cd13367895ef0b60e92029ab48fc9bfc7ffa2d68))
* **ui:** add MoveDialog with folder picker ([864b816](https://github.com/NoiXdev/s3Manager/commit/864b816d3c651259d1d7548fc0750419769afc0f))
* **ui:** add NameDialog ([46bd0fb](https://github.com/NoiXdev/s3Manager/commit/46bd0fb6181ab41faaf61c19c63bebc07db7f423))
* **ui:** add New folder + folder rename/move to FileBrowser ([2d5844e](https://github.com/NoiXdev/s3Manager/commit/2d5844eb75be3afc90eef03c627197a2ce61bd07))
* **ui:** add ObjectLockEditor ([8a338be](https://github.com/NoiXdev/s3Manager/commit/8a338be045457ace1889a18c33db36d65527f7e7))
* **ui:** add parentPrefix/baseName key helpers ([a8996da](https://github.com/NoiXdev/s3Manager/commit/a8996da8f2ae54dc0484de1a21ad43f14cb1aee9))
* **ui:** add Permissions… button opening the ACL editor ([7043cfc](https://github.com/NoiXdev/s3Manager/commit/7043cfcca230363d5480c80a2dbebaca59a4b090))
* **ui:** add PermissionsDialog (per-grantee ACL editor) ([accafc1](https://github.com/NoiXdev/s3Manager/commit/accafc1974576d017e3b5be23753f28d4fb66bbc))
* **ui:** add ProviderBadge ([6b21cdc](https://github.com/NoiXdev/s3Manager/commit/6b21cdc56d8eb7718da0b62455cc1683cf0976d4))
* **ui:** add RetentionSection (per-object retention + legal hold) ([ec1fdfa](https://github.com/NoiXdev/s3Manager/commit/ec1fdfa1e61cb84618e83f186b91ff0f0a5d6961))
* **ui:** add SectionNav ([41ed574](https://github.com/NoiXdev/s3Manager/commit/41ed574141c7c19e5e8ef0232d439387687985f2))
* **ui:** add SettingsScreen ([f4d8938](https://github.com/NoiXdev/s3Manager/commit/f4d893806503b8c1d8436c675ea31f1b3de85128))
* **ui:** add setVisibility mutation to useObjectDetails ([f96854b](https://github.com/NoiXdev/s3Manager/commit/f96854b6b5bb33479d3e131a0959de34faf53d92))
* **ui:** add StringListEditor ([6e4cf06](https://github.com/NoiXdev/s3Manager/commit/6e4cf0637dcd707690f779fc811fc83a0fe7bd88))
* **ui:** add Sync mode toggle (bucket vs local) ([2b43769](https://github.com/NoiXdev/s3Manager/commit/2b437697f8a89be87659f947ae8cc1186026ce34))
* **ui:** add Sync section to the nav and App ([ea0f5ef](https://github.com/NoiXdev/s3Manager/commit/ea0f5ef892a69c0bfdef21c3d19994f3b64b9fa0))
* **ui:** add SyncRunProvider for app-level sync run state ([7421303](https://github.com/NoiXdev/s3Manager/commit/7421303cacd4660f0dcde4af2690acfe0d3388e2))
* **ui:** add SyncScreen (preview, run, progress, summary) ([144aa7a](https://github.com/NoiXdev/s3Manager/commit/144aa7a3c899650bf6efdb5bd8428f2277737cd6))
* **ui:** add SyncStatus sidebar indicator ([ca01802](https://github.com/NoiXdev/s3Manager/commit/ca018025d4c1e588ebfde7db67f0f21c0c597a7e))
* **ui:** add ToastProvider/useToast ([d7e6e6e](https://github.com/NoiXdev/s3Manager/commit/d7e6e6ee4523482150ff94ba137109e3cb62e5e8))
* **ui:** add typed window.s3 global and Result unwrap helper ([186f8d8](https://github.com/NoiXdev/s3Manager/commit/186f8d8f3281cee46de80ad305bb9b28e7fcd03b))
* **ui:** add Upload link button to the file browser toolbar ([835a713](https://github.com/NoiXdev/s3Manager/commit/835a713873a07de91bc773539b09b72ab2ac48a7))
* **ui:** add UploadLinkDialog (presigned upload URL) ([399870e](https://github.com/NoiXdev/s3Manager/commit/399870e27ef09c0610840f9a8c120accbf841c56))
* **ui:** add UploadsPanel with progress bars ([2e14362](https://github.com/NoiXdev/s3Manager/commit/2e14362c398a018f6a0f0c51ceb16a50c16caf17))
* **ui:** add useAccounts query hook ([6a44d33](https://github.com/NoiXdev/s3Manager/commit/6a44d3329dd2afff28d3bf8a848ad85debda38d7))
* **ui:** add useAllBuckets fan-out hook ([e3b0670](https://github.com/NoiXdev/s3Manager/commit/e3b0670914c5ff8861de50151de08946dc3208b0))
* **ui:** add useBuckets query hook ([2340754](https://github.com/NoiXdev/s3Manager/commit/23407546f72d5789b7f4b705f87cd003840141d0))
* **ui:** add useCors query + save/clear mutations ([6dcfc61](https://github.com/NoiXdev/s3Manager/commit/6dcfc612f62b6e2b01fd890ff1a3bd96254da626))
* **ui:** add useCreateBucket hook ([7152ee2](https://github.com/NoiXdev/s3Manager/commit/7152ee28cc22fa4999f9e2921f8451daccbb68d0))
* **ui:** add useLocalSync hook ([a98dcc7](https://github.com/NoiXdev/s3Manager/commit/a98dcc7b6f2b18b17c914ac14771053d59c02488))
* **ui:** add useObjectAcl hook ([fd4648a](https://github.com/NoiXdev/s3Manager/commit/fd4648a9fe28e960ed75f206b2ac027c03401cd2))
* **ui:** add useObjectActions (download/copy-url/delete) with toasts + invalidation ([327d03c](https://github.com/NoiXdev/s3Manager/commit/327d03cbb92a6c3c3e88d847842bad9529ff0e90))
* **ui:** add useObjectDetails (metadata + visibility) hook ([2b8d006](https://github.com/NoiXdev/s3Manager/commit/2b8d0066ca1d0d5111f26bca1f4ce8cbb6a09abb))
* **ui:** add useObjectLock query + save/clear mutations ([7a6ce4a](https://github.com/NoiXdev/s3Manager/commit/7a6ce4a3e5babd3989ae1f32033295a5b0b11984))
* **ui:** add useObjectMetadataEditor hook ([cdcd9e5](https://github.com/NoiXdev/s3Manager/commit/cdcd9e5211d6b4070c36c567b4d57ef843fad28e))
* **ui:** add useObjectRetention hook ([7df1e6c](https://github.com/NoiXdev/s3Manager/commit/7df1e6c41649bb089db1514570e7e3041c9a67ca))
* **ui:** add useObjects infinite-query hook ([2e90a5d](https://github.com/NoiXdev/s3Manager/commit/2e90a5dab8a90fd3f82bfb0874ecc1d8daa199f9))
* **ui:** add useSettings hook ([815bbba](https://github.com/NoiXdev/s3Manager/commit/815bbba1143f18c1c227d7228bf8953cbf5b65bb))
* **ui:** add useSync hook ([1aba0f5](https://github.com/NoiXdev/s3Manager/commit/1aba0f50fe4938a68b0e79b71c21fc87345df7ad))
* **ui:** add useTransfer (createFolder/moveObject/moveFolder) ([4155a68](https://github.com/NoiXdev/s3Manager/commit/4155a68c6525a88820ea3d5605df7170baf995af))
* **ui:** add useUploads queue with progress correlation ([a088c97](https://github.com/NoiXdev/s3Manager/commit/a088c9797f2003e85910b0587bb1e6bb1564a896))
* **ui:** compose app shell with section nav and accounts pane ([3e4b210](https://github.com/NoiXdev/s3Manager/commit/3e4b210af539f0f8c326de309b522b33650939a8))
* **ui:** copyPresignedUrl uses the configured default expiry ([b67e167](https://github.com/NoiXdev/s3Manager/commit/b67e16780d7c6a64d376a7e852d56f170e3b405e))
* **ui:** derive UI provider list from backend registry ([51bb08c](https://github.com/NoiXdev/s3Manager/commit/51bb08c8d57ce060443c5d40b6285436015643f2))
* **ui:** drop-to-upload, uploads panel, and folder delete in FileBrowser ([a3f9f43](https://github.com/NoiXdev/s3Manager/commit/a3f9f435d74b7fff127a7a2ac1689a495dd7bfe3))
* **ui:** editable visibility toggle in the metadata panel ([af8b710](https://github.com/NoiXdev/s3Manager/commit/af8b7104078fde0eaac4a1707ab7972f4e85f198))
* **ui:** guard duplicate metadata keys; test save-error path ([f979821](https://github.com/NoiXdev/s3Manager/commit/f979821e95e22ea6dbd398711bdc2c7dfe81c269))
* **ui:** mount SyncRunProvider at the app root ([2eca100](https://github.com/NoiXdev/s3Manager/commit/2eca100caef3567f1f5feed2372e703c0152a2e3))
* **ui:** move account & bucket selection into sidebar dropdowns ([9d87eab](https://github.com/NoiXdev/s3Manager/commit/9d87eabc9cb7aa0901512b55639af1fd800f2609))
* **ui:** React entry, Tailwind base, and app shell skeleton ([2a85c97](https://github.com/NoiXdev/s3Manager/commit/2a85c97fa293261f004ac27045098d9adf1221c4))
* **ui:** render the Settings screen for the settings section ([0deb03a](https://github.com/NoiXdev/s3Manager/commit/0deb03aac13f3995dd4d8893d6b34dcf10b09729))
* **ui:** reorder section nav, add divider and connections section type ([e645dc0](https://github.com/NoiXdev/s3Manager/commit/e645dc05021f079ac2c1696ba07975cfde3a0c3a))
* **ui:** replace glyph buttons with Feather icons across components ([bb4392b](https://github.com/NoiXdev/s3Manager/commit/bb4392ba60871f7621a7d5f0d7697358ff08a6fa))
* **ui:** show retention & legal hold in the metadata panel for lock-enabled buckets ([f7590c3](https://github.com/NoiXdev/s3Manager/commit/f7590c3997d64098edd782856f2e89244bcca24d))
* **ui:** show the sync indicator in the sidebar ([8043aea](https://github.com/NoiXdev/s3Manager/commit/8043aeaf036bdec298677efc652dbd920b99f200))
* **ui:** unify all delete/remove actions on the trash icon ([6c837fb](https://github.com/NoiXdev/s3Manager/commit/6c837fbfda5f461d0e226b607a788218b7225b8d))
* **ui:** use Feather icons for object action buttons ([8a95c11](https://github.com/NoiXdev/s3Manager/commit/8a95c1118aa00adcf657d03efb11578e7863e4d0))
* **ui:** wire buckets pane, file browser, and metadata panel into Files view ([906c37c](https://github.com/NoiXdev/s3Manager/commit/906c37c0cac238d460b9e57de9f7c36feadbcbc2))
* **ui:** wire CorsEditor into the CORS section ([d12b747](https://github.com/NoiXdev/s3Manager/commit/d12b7478a75ed04bbe1945315899834acc059977))
* **ui:** wire Dashboard into App with click-through to Files ([bf4875d](https://github.com/NoiXdev/s3Manager/commit/bf4875db4df846dae37c2d5b82508b0146d7b45b))
* **ui:** wire ObjectLockEditor into the Object Lock section ([45a0fb6](https://github.com/NoiXdev/s3Manager/commit/45a0fb649cdf11c8b1a30b9a859849577ba7b493))
* **ui:** wrap app in ToastProvider for operation feedback ([f3c81b2](https://github.com/NoiXdev/s3Manager/commit/f3c81b2253936e9d1d9c21937b181d49772f5c0f))
* update correct icons ([07cdc34](https://github.com/NoiXdev/s3Manager/commit/07cdc348a5b8651f47c25bd964cc81922348a677))
* wire CORS get/put/delete IPC channels ([7aabe8b](https://github.com/NoiXdev/s3Manager/commit/7aabe8bb516818874018501689c54c70ac03c04f))
* wire createBucket IPC channel ([b3fc930](https://github.com/NoiXdev/s3Manager/commit/b3fc93099841ae8cbdb7d905e5b5bd5c912a29c9))
* wire createFolder/moveObject/moveFolder IPC channels ([b835489](https://github.com/NoiXdev/s3Manager/commit/b83548997cfd483fca39dfb707538c451f93c2c2))
* wire local sync IPC channels + folder picker dialog ([69c72f5](https://github.com/NoiXdev/s3Manager/commit/69c72f570897731268cfc6d6493074e652dd156e))
* wire object ACL IPC channels ([505056c](https://github.com/NoiXdev/s3Manager/commit/505056c90045309b775391ff395dba87e0ab3909))
* wire Object Lock get/put IPC channels ([4e3983b](https://github.com/NoiXdev/s3Manager/commit/4e3983b4e1bda10c27d033033f4cc2d4ef131d66))
* wire object metadata edit IPC channels ([a22b6be](https://github.com/NoiXdev/s3Manager/commit/a22b6bec2d9beae800898da195d3a85d93ae75ff))
* wire per-object retention & legal hold IPC channels ([0119b1c](https://github.com/NoiXdev/s3Manager/commit/0119b1ca421720e6be670e60decbb891cf050c09))
* wire preload bridge and backend init into main process ([f0ca853](https://github.com/NoiXdev/s3Manager/commit/f0ca853a0c769ef6b55c43bd93ee3f17e4e93364))
* wire s3:presignPut IPC channel ([96fef4c](https://github.com/NoiXdev/s3Manager/commit/96fef4cd6257d76aa344f86d7fb0e06f3a2c8e67))
* wire s3:setObjectVisibility IPC channel ([61e660b](https://github.com/NoiXdev/s3Manager/commit/61e660bc3f54061dc3c0d7b26205ea971f74a580))
* wire settings + app info IPC channels ([626b859](https://github.com/NoiXdev/s3Manager/commit/626b8592db653c81fd9efba529b4cefc83bc1284))
* wire sync:plan/run/cancel IPC channels + progress event ([1f60b2d](https://github.com/NoiXdev/s3Manager/commit/1f60b2d0e86044d926fb54a6b524c8dfe5df6700))

### Bug Fixes

* bundle node-sqlite3-wasm into packaged app ([a92f555](https://github.com/NoiXdev/s3Manager/commit/a92f55541369382d2a44f0ddd4ff09148bb917f8))
* **cors:** clear JSON editor state when bucket selection changes ([c83fab5](https://github.com/NoiXdev/s3Manager/commit/c83fab5c9a163d995ab6d157421dc12ad565c9d0))
* **cors:** resync JSON textarea on refetch and add a11y attributes ([9a85089](https://github.com/NoiXdev/s3Manager/commit/9a8508931f07df3ec8795b33fba6df8870f63632))
* guard local-sync download against path traversal in object keys ([b54b54c](https://github.com/NoiXdev/s3Manager/commit/b54b54c7b307ff3dfb9b78c844cd5c8423162b4b))
* keep Sync mounted across navigation so a running sync's progress survives ([71c7cc6](https://github.com/NoiXdev/s3Manager/commit/71c7cc630460a54bfb35d6fc831f077385af352c))
* **lint:** resolve pre-existing ESLint errors blocking CI ([5b2151d](https://github.com/NoiXdev/s3Manager/commit/5b2151d2c26e4e13d288700bbc0da450133ab2c6))
* load renderer Vite config as ESM (.mts) so ESM-only Tailwind/React plugins load ([431bae8](https://github.com/NoiXdev/s3Manager/commit/431bae81ba3ccc9f2e1f585fce49d22cdbd1074a))
* npm audit ([e5494a3](https://github.com/NoiXdev/s3Manager/commit/e5494a3e94aebb12066233aa8dfc99cf0d6689a7))
* pair remaining settings and icon surfaces with dark variants ([2b4e464](https://github.com/NoiXdev/s3Manager/commit/2b4e464a6e54fdce8097139cd3bf318ac0f6102e))
* replace better-sqlite3 with node-sqlite3-wasm (Electron 42 V8 incompatibility) ([8147861](https://github.com/NoiXdev/s3Manager/commit/8147861cef9a9837b37090083174f725b60433b0))
* report accurate error when post-create versioning fails ([c208085](https://github.com/NoiXdev/s3Manager/commit/c208085ebd55a06500bb862eb68ba7a62f0bcb98))
* set correct bundle name ([e2fa030](https://github.com/NoiXdev/s3Manager/commit/e2fa030aacc762fe09a988a5c7b49fed3607911e))
* **ui:** clear selected account when it is removed in Connections ([f6c77fb](https://github.com/NoiXdev/s3Manager/commit/f6c77fb59f7373e22f8d703f96e16b3edbb82277))
* **ui:** clear stale sync result when endpoints change ([0c7f42c](https://github.com/NoiXdev/s3Manager/commit/0c7f42cd8523448d1fa158d25e75e4bde9db2721))
* **ui:** reject consecutive-dot and IP-form bucket names in client validation ([a5feb01](https://github.com/NoiXdev/s3Manager/commit/a5feb014f16bcd48497038ee56e1a8dab1e13042))

### Refactor

* AddAccountForm -> AccountForm with edit mode ([69aa8ce](https://github.com/NoiXdev/s3Manager/commit/69aa8ce6426ef340ce622352070824e75e8e1b7b))
* **cors:** tighten parseCorsJson typing and add edge-case tests ([c514c18](https://github.com/NoiXdev/s3Manager/commit/c514c18ec7d527f2e2837b0062a51e09322ddcce))
* extract runPool into shared pool.ts ([5915982](https://github.com/NoiXdev/s3Manager/commit/5915982d868104eed0204c8eb86c2118735fb37c))
* reuse get() in accountsRepo.update and tighten tests ([1206cf5](https://github.com/NoiXdev/s3Manager/commit/1206cf5f658cba27dd96187ab045432aff5862d4))
* **ui:** LocalSyncScreen reads run state from SyncRunProvider ([0e99bd4](https://github.com/NoiXdev/s3Manager/commit/0e99bd49505354a806490f02f2910936b6c6f376))
* **ui:** make CorsEditor controlled by sidebar selection ([2b9b1a5](https://github.com/NoiXdev/s3Manager/commit/2b9b1a56f1482a79472f043b37a0bd782e8f83d3))
* **ui:** make ObjectLockEditor controlled by sidebar selection ([1183f77](https://github.com/NoiXdev/s3Manager/commit/1183f77964ab531499d836cc7a7474b0bf351f12))
* **ui:** SyncScreen reads run state from SyncRunProvider ([6c0d393](https://github.com/NoiXdev/s3Manager/commit/6c0d393b255af885066ff5bf3c3dfe3c7e96f522))
* **ui:** trim useSync/useLocalSync to the preview plan mutation ([899bcb8](https://github.com/NoiXdev/s3Manager/commit/899bcb807a30270b48ea560027bea64fe717cd39))
* **ui:** use EditableMetadata as the metadata mutation arg type ([61d8d69](https://github.com/NoiXdev/s3Manager/commit/61d8d6984d6c8e82301eab77165f3332759e8caa))

### Documentation

* add backend foundation implementation plan ([9194500](https://github.com/NoiXdev/s3Manager/commit/9194500162d0aa6c21abed09b546eb0ca460bf10))
* add bucket-to-bucket Sync design spec ([6852a61](https://github.com/NoiXdev/s3Manager/commit/6852a610c51e69d0dc75dac3fd70dee4905d29a6))
* add bucket-to-bucket Sync implementation plan ([d2280bb](https://github.com/NoiXdev/s3Manager/commit/d2280bb2c53d3182e2f00617436af9faebca8b2c))
* add CORS configuration design spec ([a2cb48c](https://github.com/NoiXdev/s3Manager/commit/a2cb48cec549516748e2d5821cdc2cfb38c0c721))
* add CORS configuration implementation plan ([86db466](https://github.com/NoiXdev/s3Manager/commit/86db466c9b3b2d70ea9157443b9478ce737a6f21))
* add CORS JSON editor design spec ([27da486](https://github.com/NoiXdev/s3Manager/commit/27da486dee4131bafc4d84757ebe964e5091607d))
* add CORS JSON editor implementation plan ([9c457ff](https://github.com/NoiXdev/s3Manager/commit/9c457ffbd4673d92dbb4f2bbb43fc66fd95e3a32))
* add create bucket design spec ([b43543d](https://github.com/NoiXdev/s3Manager/commit/b43543d3fea8aea7dcd490ce052d9c3a342bc46d))
* add create bucket implementation plan ([7ee9be9](https://github.com/NoiXdev/s3Manager/commit/7ee9be97441ae85f76d5d970a776c17fedb5f564))
* add dark mode design spec ([cbdce0b](https://github.com/NoiXdev/s3Manager/commit/cbdce0bf88fb226f7e64b879ef1a80ec96fd7c52))
* add dark mode implementation plan ([f583af0](https://github.com/NoiXdev/s3Manager/commit/f583af028690d48714068611a4ec4e05488e8b63))
* add dashboard design spec ([edaa416](https://github.com/NoiXdev/s3Manager/commit/edaa416bbb3afcacb7c5691f04312344d86df9ca))
* add dashboard implementation plan ([3c84b82](https://github.com/NoiXdev/s3Manager/commit/3c84b82d89e9975a456cfca5ba5ce0176fdc30dd))
* add global sync status indicator design spec ([200330c](https://github.com/NoiXdev/s3Manager/commit/200330c3ceb1de7abb737349e783c4b3dc6cc070))
* add global sync status indicator implementation plan ([cecbb91](https://github.com/NoiXdev/s3Manager/commit/cecbb9133bf8248c1e82192276247937b66c2a49))
* add i18n design spec ([1ade696](https://github.com/NoiXdev/s3Manager/commit/1ade69640e28ce42ecbe3154a344a42c33a4b377))
* add i18n implementation plan ([e93909b](https://github.com/NoiXdev/s3Manager/commit/e93909b38c2bd8a25ead63b8200550a109769409))
* add local-bucket Sync design spec ([0bd9b4b](https://github.com/NoiXdev/s3Manager/commit/0bd9b4b712489bb90d2381f55a95eed841dcad33))
* add local-bucket Sync implementation plan ([6f704f3](https://github.com/NoiXdev/s3Manager/commit/6f704f31c2b8b888c01d5a1393dd7ebe17e09af1))
* add Move/Rename/Create-Folders design spec ([b2654de](https://github.com/NoiXdev/s3Manager/commit/b2654dee5a268e4401bf15342978da0a56a8bf48))
* add Move/Rename/Create-Folders implementation plan ([bae85d3](https://github.com/NoiXdev/s3Manager/commit/bae85d3d282079cbc8eb69504f16b946004abb3d))
* add Object Lock (bucket default retention) design spec ([0c757fb](https://github.com/NoiXdev/s3Manager/commit/0c757fb7ccc6213b94e1d3b468dcf731da11e1e6))
* add Object Lock implementation plan ([e44249e](https://github.com/NoiXdev/s3Manager/commit/e44249e2decdca75b959b71b50de6cad0bea25cd))
* add object metadata editor design spec ([9ea4e0c](https://github.com/NoiXdev/s3Manager/commit/9ea4e0ca5d8678bf22cf224c7ffbd02fe511851b))
* add object metadata editor implementation plan ([983407a](https://github.com/NoiXdev/s3Manager/commit/983407a69951e561fd7982411bb14f680c54c044))
* add object visibility editing (ACL) design spec ([83b1d51](https://github.com/NoiXdev/s3Manager/commit/83b1d51e2ec0c8b0d4117f8243478c16a83ec2bc))
* add object visibility editing implementation plan ([581d693](https://github.com/NoiXdev/s3Manager/commit/581d693f87f0a281ea486822790008f590e066d8))
* add per-grantee object ACL editor design spec ([70991b8](https://github.com/NoiXdev/s3Manager/commit/70991b8b991194bdc6a2b00cb27944a8838bf952))
* add per-grantee object ACL editor implementation plan ([ab26e87](https://github.com/NoiXdev/s3Manager/commit/ab26e8716097dbec9652f7a92174bfe553278d1e))
* add per-object retention & legal hold design spec ([514feb4](https://github.com/NoiXdev/s3Manager/commit/514feb48fd811d6c743835ddb7fec35a8e99c6b5))
* add per-object retention & legal hold implementation plan ([01c8835](https://github.com/NoiXdev/s3Manager/commit/01c883575fab23a3672d573a8a9e5ba9977aa55a))
* add Plan 2a (UI foundation, app shell, accounts) implementation plan ([292c540](https://github.com/NoiXdev/s3Manager/commit/292c54075994a8efcfbd3cac9d1c39360609744a))
* add Plan 2b-1 (Files view browsing) implementation plan ([2e01ef2](https://github.com/NoiXdev/s3Manager/commit/2e01ef20e361f215892d6bf13ca5ef214f20b87b))
* add Plan 2b-2a (operations plumbing) implementation plan ([3772f07](https://github.com/NoiXdev/s3Manager/commit/3772f078535357a62644471513265c0d7156e583))
* add Plan 2b-2b (operations UI) implementation plan ([826785f](https://github.com/NoiXdev/s3Manager/commit/826785f460493f7f69a172dce73901252071eb13))
* add presigned upload (PUT) URLs design spec ([48f5111](https://github.com/NoiXdev/s3Manager/commit/48f51110abc1f50725f1db2f1f4b0836175758a9))
* add presigned upload (PUT) URLs implementation plan ([641ce80](https://github.com/NoiXdev/s3Manager/commit/641ce80ab5ec50f8c4e2ef126ba6d81fb33cdebe))
* add README and MIT LICENSE ([056a0a8](https://github.com/NoiXdev/s3Manager/commit/056a0a8c92529444af8d2adfc78f78fc050215d2))
* add ROADMAP tracking the bucket list ([00f3ca2](https://github.com/NoiXdev/s3Manager/commit/00f3ca2a6a0bded789f4bc2669669a1ab1269731))
* add S3 Manager foundation + File Manager MVP design spec ([a361205](https://github.com/NoiXdev/s3Manager/commit/a36120588e27888fbcc92f6228194dbfb5307c55))
* add Settings screen design spec ([1bacbe0](https://github.com/NoiXdev/s3Manager/commit/1bacbe0598dd696a700f47ec276d4afb89f1f5b4))
* add Settings screen implementation plan ([ebc6941](https://github.com/NoiXdev/s3Manager/commit/ebc69410a4b798bb5fe55ec3eb6c874fd3c0da20))
* design for custom S3-compatible provider ([bf8d72b](https://github.com/NoiXdev/s3Manager/commit/bf8d72b443ddc14ca4fce123af2e65f78f1c71a3))
* design for editing an account/connection ([dcbf823](https://github.com/NoiXdev/s3Manager/commit/dcbf8237cb82d53d0c7cf5199196e3e45b3d28c3))
* design for macOS signing + notarization ([4fa4a41](https://github.com/NoiXdev/s3Manager/commit/4fa4a4137b6b51e5a438879793e4ff59a9a39017))
* design for open-source licenses acknowledgements screen ([3ef8f60](https://github.com/NoiXdev/s3Manager/commit/3ef8f600bc4ee849458df4465b844fe1159696ed))
* design for sidebar account & bucket selectors ([14f51c5](https://github.com/NoiXdev/s3Manager/commit/14f51c5363284cd530af71d5f4ae976ae042a6c6))
* document macOS signing secrets and verification ([deb8fb6](https://github.com/NoiXdev/s3Manager/commit/deb8fb650da556a92ee8e580820d97719768b1c6))
* implementation plan for custom S3-compatible provider ([5cb4d5a](https://github.com/NoiXdev/s3Manager/commit/5cb4d5af2fad3ce99c3ba9d636191239961cd732))
* implementation plan for editing an account/connection ([de62d81](https://github.com/NoiXdev/s3Manager/commit/de62d81081a6f4b009f4dc4c9925339949d60878))
* implementation plan for macOS signing + notarization ([52e171a](https://github.com/NoiXdev/s3Manager/commit/52e171afab4049bd4dc5f75ff1557781a9c25ddc))
* implementation plan for open-source licenses ([c2962b0](https://github.com/NoiXdev/s3Manager/commit/c2962b0fff13048ed343ebe3ee5d773203ef0f20))
* implementation plan for sidebar account & bucket selectors ([15156e2](https://github.com/NoiXdev/s3Manager/commit/15156e26fe33e6cf50597e7c49a110c2247664ad))
* record backend foundation completion status and deferred items ([7d98e35](https://github.com/NoiXdev/s3Manager/commit/7d98e35d89a0218ea91f2cdbaaa2f10ea54c89bb))
* record better-sqlite3 -> node-sqlite3-wasm swap and updated deferred items ([3eb656f](https://github.com/NoiXdev/s3Manager/commit/3eb656f51d74a1adfe2f77e6b5134afc81c36461))
* refine sidebar-selectors spec (sync nuance, controlled editors) ([3e25853](https://github.com/NoiXdev/s3Manager/commit/3e2585305860beea451fa897fc9b0a95f57a8d2e))
* remove supoerpowers ([c1f73f2](https://github.com/NoiXdev/s3Manager/commit/c1f73f26b3fd746a68fde5801b3b94a93fb8c91c))

### Testing

* add error-path test and clarify metadata clear-contract ([b408d8b](https://github.com/NoiXdev/s3Manager/commit/b408d8b44547dda9079ec700cf2477f3b50bca0f))
* assert metadata IPC field pass-through; keep visibility pair adjacent ([70a8dee](https://github.com/NoiXdev/s3Manager/commit/70a8dee8f82a75b6c61acdd00585e0c7b75b80d8))
* avoid empty-function lint errors in matchMedia stub ([912896c](https://github.com/NoiXdev/s3Manager/commit/912896c89870304385adbc94f80f3ae37996a7a1))
* **cors:** activate JSON resync-after-save test with differing refetch ([1311c2b](https://github.com/NoiXdev/s3Manager/commit/1311c2b5a53b2c724041d38694c566a3989bec8f))
* cover ConnectionsScreen edit flow; use div for row actions ([f72dbc9](https://github.com/NoiXdev/s3Manager/commit/f72dbc95ee3e06cf04b07ae8fe08a2b07d4120c5))
* cover custom forcePathStyle default and non-http endpoint rejection ([47a0ca3](https://github.com/NoiXdev/s3Manager/commit/47a0ca316732eb18a36cdaaceef61d96257e59da))
* cover provider re-resolution on accounts:update ([ba94ecb](https://github.com/NoiXdev/s3Manager/commit/ba94ecbd2db48c91497cd4c685726f759155a081))
* **i18n:** include language in settings IPC default assertion ([62246e6](https://github.com/NoiXdev/s3Manager/commit/62246e6206f68218396e6d0594850a55c154d22b))
* include custom provider in UI_PROVIDERS expectation ([4553cc6](https://github.com/NoiXdev/s3Manager/commit/4553cc6e993eed44982b5b534687006ceba7b5a3))
* include theme field in register settings assertion ([8457d44](https://github.com/NoiXdev/s3Manager/commit/8457d44c065367d2b90b1f0414a531bbdac4ff46))
* read back persisted forcePathStyle from the DB ([f6a4fc4](https://github.com/NoiXdev/s3Manager/commit/f6a4fc44a1a42c283876380e74d529fc452e7161))
* **ui:** cover account remove, list-error, and test-connection failure; add Space-key row activation ([8d1b11c](https://github.com/NoiXdev/s3Manager/commit/8d1b11c9627d271d1689c2de82a70d1065863bcd))
* **ui:** cover CORS JSON preview reflects edits and save-error toast ([97e8f80](https://github.com/NoiXdev/s3Manager/commit/97e8f801d27a239b1a75c26de14e236903e31e10))
* **ui:** cover Object Lock inline query-error state ([34c0327](https://github.com/NoiXdev/s3Manager/commit/34c03276bed50b535e17d56e219bd913eec819e2))
* **ui:** cover useObjects pagination/dedup; add MetadataPanel visibility error state ([5ba13da](https://github.com/NoiXdev/s3Manager/commit/5ba13da204518b09fe9ce51dd8b8ace37193f0c7))

### Build System

* add @electron-forge/maker-dmg dependency ([e5ae749](https://github.com/NoiXdev/s3Manager/commit/e5ae749e8e998b44756d572f05daaafe08acfb92))
* add hardened-runtime entitlements for macOS signing ([156b86c](https://github.com/NoiXdev/s3Manager/commit/156b86c2879b35d2081066eb1ff8411c73f7f091))
* **deps:** bump the minor-and-patch group across 1 directory with 10 updates ([#2](https://github.com/NoiXdev/s3Manager/issues/2)) ([7048742](https://github.com/NoiXdev/s3Manager/commit/704874255075d8e577cdb880bf009c2485fd5519))
* document API key path and scope entitlements to main app ([c7cd688](https://github.com/NoiXdev/s3Manager/commit/c7cd688401941e2a0493b08d77fc7104586aa3d3))
* drop unused @electron-forge/maker-zip dependency ([d5d9ad8](https://github.com/NoiXdev/s3Manager/commit/d5d9ad854abfda9e3cae5bd9c6f4e47e40666426))
* sign/notarize macOS app and build DMG via Electron Forge ([59811b2](https://github.com/NoiXdev/s3Manager/commit/59811b2bc3d1b79a273f1418b33a439e1942eda6))

### CI/CD

* bump import-codesign-certs to v7 and clean up notarization key ([de7dd7e](https://github.com/NoiXdev/s3Manager/commit/de7dd7e25b86f0dde85a7fac913fb26339d9ef0e))
* drop obsolete macOS xattr workaround from release notes ([351c328](https://github.com/NoiXdev/s3Manager/commit/351c328b718801f18dfbc9e6b7c0ca852d8a9547))
* **release:** push CHANGELOG to develop via RELEASE_TOKEN PAT ([9377fe0](https://github.com/NoiXdev/s3Manager/commit/9377fe0a668594458cecba03b06e8e5f4508dc3e))
* sign and notarize the macOS build in release workflow ([ae58a5a](https://github.com/NoiXdev/s3Manager/commit/ae58a5a216370cc66a30f73ba6231d70b95417f4))
* surface signing/notarization progress to avoid premature cancels ([51c5743](https://github.com/NoiXdev/s3Manager/commit/51c5743d5e454cf55aa316afcf22d746ca85ecf8))
