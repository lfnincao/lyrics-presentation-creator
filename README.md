# Lyrics Presentation Creator

Download or clone this repository, then open **index.html** in a browser. It is a standalone file: no installation, server, or internet connection is needed. When using GitHub's file viewer, use **Download raw file** rather than opening the GitHub preview.

1. Search by hymn or psalm number or the first lyric line. Pick verses and add the song.
2. Arrange the setlist, add blank slides, and check the preview and warnings.
3. Download editable **ODP slides** or an **ODT handout**. Open them in LibreOffice Impress or Writer. The preview shows slide breaks and content; exact fonts and wrapping depend on the document editor.

You can also expand **Paste a setlist** and add one entry per line. For example:

~~~text
P 24:1-3,5
H A12 1-2
----
Hy: 1
~~~

With no verse list, the base catalog is used when present; otherwise the Augment verses are used. Specific Augment verses can still be selected. The app tries to save the setlist in local browser storage. Availability under a local file URL depends on the browser, so keep a copy of a setlist you need later.

## Maintainers

- Use Node.js 22 or newer. Run **npm ci**, then **npm run build** when changing the app or verse files. Commit the regenerated **index.html** alongside the source. The standalone file bundles the catalog, presentation template, and ZIP dependency; it makes no runtime network requests.
- **npm test** checks the parser, catalog, and editable exports.
- **npm run test:browser** exercises the actual offline HTML in Chromium and checks both downloads. Run **npx playwright-core install chromium** first, or set **CHROMIUM_PATH** to an installed Chromium executable.
- To import RTF in the original BoP Augment layout, run **npm run import:rtf -- "BoP Augment.rtf"**, then rebuild. Pass an output directory after the filename to review in a separate folder. Existing verse files are preserved unless **--overwrite** is passed. This importer is format-specific, not a general RTF converter.

## Legacy PHP workflow

The original scripts and sample outputs are under **legacy/**. They still read the shared **txt/** catalog.

- Edit **legacy/input.txt**, then double-click **legacy/slides.bat** on Windows, or run **php slides.php** from the **legacy/** directory. PHP needs the ZIP extension.
- The legacy importer is **php parse_augment.php "path/to/BoP Augment.rtf"**, run from **legacy/**. Its default output is still the shared **txt/augment/** catalog.
