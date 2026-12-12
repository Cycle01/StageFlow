# Secrets

Keep real environment files, private keys, and signing keystores out of Git,
including in private repositories. Commit only environment examples with placeholders.

For local development, copy `backend/.env.example` to `backend/.env` and configure
credentials there. In production, set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
`GEMINI_API_KEY`, and `ORGANIZER_KEY` in Railway's service Variables tab, then redeploy.
Only public configuration such as the backend URL belongs in mobile or web builds.
Never expose backend secrets through `EXPO_PUBLIC_*` or `VITE_*` variables.

Enable the local commit check after cloning:

```sh
git config core.hooksPath .githooks
```

Run the check manually with `python scripts/check_secrets.py`, or add `--staged`
to check only staged changes. GitHub Actions also checks pushed commits and pull
requests. These checks cover known credential formats and environment files;
they do not guarantee detection of every possible secret. Enable GitHub secret
scanning and push protection where available, and require the check in branch rules.

If a credential is exposed, revoke it at its provider and replace it in every
deployment and local environment. A deletion commit does not erase Git history,
forks, downloads, or other clones. History cleanup cannot replace revocation.
Do not paste replacement credentials into issues, pull requests, or documentation.
