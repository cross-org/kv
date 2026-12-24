# @cross/kv Documentation

This directory contains the documentation for @cross/kv,
[kv.56k.guru](https://kv.56k.guru/), built with
[ombryt](https://ombryt.56k.guru) and deployed to GitHub Pages.

## Structure

- `ombryt.toml` - Site configuration
- `src/` - Documentation source files (Markdown)
- `_site/` - Generated static site (not committed, created during build)

## Local Development

[Install ombryt](https://ombryt.56k.guru), the version is set in
`.github/workflows/pages.yaml`.

### Build the documentation

```bash
ombryt -C docs build --strict
```

### Serve locally

```bash
ombryt -C docs serve
```

Then open the address it prints in your browser.

## Deployment

The documentation is automatically built and deployed to GitHub Pages when
changes are pushed to the `main` branch via the `.github/workflows/pages.yaml`
workflow. Pull requests that change the docs are built, but not deployed.

## Adding New Pages

1. Create a new `.md` file in `src/`
2. Add frontmatter with `title` and `nav_order`:
   ```markdown
   ---
   title: "Page Title"
   nav_order: 8
   ---
   ```
3. Write your content in Markdown
4. Build and test locally before committing

## Updating

When updating the documentation:

- Link to other pages by file name, such as `[Examples](examples.md)`. Broken
  links fail the build
- Update the changelog page when new versions are released
- Ensure all code examples are tested and working
