# Deployment

The site is a static build, hosted on Cloudflare Pages.

## Connect the repository

1. In Cloudflare, open **Workers & Pages** and create a **Pages** project from this Git repository.
2. Use these settings:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variable (Production) | `SITE_URL` = the public address, for example `https://example.com` |

Node.js is selected by `.nvmrc`. Response headers and caching are set in `public/_headers`.

## Branches

- `develop` creates a preview deployment. Previews are public unless an access policy is enabled in the project's settings.
- `main` is production. Merge only after review.

## Custom subdomain

Add the subdomain under **Custom domains** in the Pages project first. Then create this record at the domain's DNS provider:

| Type | Host | Value |
| --- | --- | --- |
| CNAME | the subdomain only | `<project>.pages.dev` |

Nameservers do not need to change.

## Rolling back

Open the project's **Deployments** list, choose an earlier production deployment and select **Rollback**.
