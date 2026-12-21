# ESL American Stylee website

Master copy of eslamericanstylee.com.

| Folder | What it is |
| --- | --- |
| `public/` | Exactly what is live on eslamericanstylee.com. Netlify publishes this folder. |
| `master/` | The full working copy, including the booking platform (`master/net/`) and every link to it. Changes are made here first. |
| `tools/` | Scripts that build `public/` from `master/` and build the placement test page. |

While the booking platform (eslamericanstylee.net) is not live, `tools/make_upload.py` builds `public/` from `master/` with every booking button pointed at the Google Calendar booking page and the booking platform links hidden. When the booking platform goes live, `public/` becomes a straight copy of `master/` (without `net/` and the notes).

Rules for working on the site: `master/BUILD_RULES.md`. History: `master/CHANGELOG.md`.
