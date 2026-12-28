# XrayKeeper site

Source of <https://agentram.github.io/xraykeeper/>: the pages in English, Russian and Chinese, and
the demos of [XrayKeeper](https://github.com/agentram/xraykeeper). The guides are not here: they are
in `docs/` of XrayKeeper and are taken from its latest release when the site is built, one page each
(`guides/<name>/`). `doc.html?doc=<name>.md`, the address that the apps and printed codes use,
leads there.

## Build and check

Needs Node.js 24, Python 3 and git.

```sh
node scripts/build.mjs                  # makes dist/
node --test tests/facts.test.mjs        # commands, ports and numbers against the release
node tests/serve.mjs                    # http://127.0.0.1:4173/xraykeeper/

cd tests
npm ci --ignore-scripts
npx playwright install chromium webkit
npx playwright test                     # the browser checks
```

`CORE_DIR=<folder>` builds and checks against a checkout of XrayKeeper that is already there.

## Where things are

| Folder | What |
|---|---|
| `site/` | English pages, styles, scripts, pictures and demos |
| `templates/` | the frame of the guide pages |
| `articles/` | articles in Markdown, see its README |
| `translations/` | one Russian and one Chinese text for every English one |
| `scripts/` | the build |
| `tests/` | checks |

After a change of an English text, the build names the missing translations.

`site/demo/desk/` is the built demo of [XrayKeeper Desk](https://github.com/agentram/xraykeeper-desk)
(`npm run build:demo` in `apps/desktop/frontend`). `site/assets/desk/` and `site/assets/phone/` are
pictures of XrayKeeper Desk and XrayKeeper Tunnel.

## Publishing

The address belongs to XrayKeeper, so its workflow builds this repository and publishes it:
after every release, and by hand with `gh workflow run pages.yml -R agentram/xraykeeper`.

## Licence

Apache-2.0, see [LICENSE](LICENSE). The fonts have their own licence in `site/assets/fonts/OFL.txt`,
and the libraries of the Desk demo in `site/demo/desk/licenses.md`.
