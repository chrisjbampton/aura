# App Name

**Status:** In Development

> This status line is read by the IT Self-Service Portal's status sync (WF14) to track this app's deployment stage. Do not remove or reformat it manually - the deploy workflow updates it automatically on a successful deploy to `main`. If you must edit it by hand, keep the exact format `**Status:** <value>` where `<value>` is one of: `In Development`, `Live`.

## What this app does

_Describe the app's purpose here._

## Owner

- **Product owner:** _name, email_
- **Repo:** `internal-apps-<kebab-case-app-name>`

## Local development

```bash
npm install
npm run dev
```

## Deployment

Deployment runs automatically on push to `main` via GitHub Actions (`.github/workflows/deploy.yml`). On a successful deploy, that workflow updates the **Status** line above to `Live` automatically - you don't need to edit it by hand.

Before this works for real, wire up the `Deploy` step in `.github/workflows/deploy.yml` with your actual deploy target (Azure Static Web Apps, Azure App Service, etc.) - it's a placeholder by default.

## Runbook

_Add operational notes here: how to roll back, where logs live, who to page._
