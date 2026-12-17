# Construction Award site

GitHub Pages publishes the static files in `site/` from `main` to
<https://constructionaward.briefer.com.au/>. The custom domain is also set in
the repository's Pages settings; Actions deployments do not use `site/CNAME`
to configure it.

The initial deployment is a placeholder. This repository is public: do not
commit private working files or source material.

To preview locally, run `python3 -m http.server --bind 127.0.0.1 --directory site`.