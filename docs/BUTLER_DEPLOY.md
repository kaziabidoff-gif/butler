# Deploying our fork

The installer deploys whatever it was built from. The published `create-talorys@latest` holds upstream's code, so it would replace ours and silently drop every Butler feature.

**Never run `npx create-talorys@latest`**, with or without `update`. The README inside `../butler-deploy` suggests it, and the app may announce a new version. Ignore both. To take an upstream release, merge it into this repository first, then follow the steps below.

## Steps
1. In the app: Settings, Privacy, **Download backup**. It holds personal data, so keep it outside this repository.
2. Be on `main` with nothing uncommitted. The build takes the files as they are on disk.
   `git switch main && git status`
3. Check: `npm install && npm run typecheck && npm run lint && npm run test`
4. Build the installer from this code: `npm run build -w create-talorys`
5. Confirm our code is in it. This must print a number above 0:
   `grep -c butler_event_dates packages/create-talorys/templates/agent/worker.js`
6. Update the existing installation:
   `node packages/create-talorys/dist/cli.js update --dir ../butler-deploy`
   Read the plan it shows before confirming. The Worker and Pages names must match `../butler-deploy/talorys.json`. It must not ask for a new password.
7. Check: `node packages/create-talorys/dist/cli.js status --dir ../butler-deploy`, then open the app.

The update keeps the Durable Object, its data and the secrets. It rewrites the generated files in `../butler-deploy`.

## Going back
Build an earlier commit and update again:

```bash
git switch --detach <last good commit>
npm run build -w create-talorys
node packages/create-talorys/dist/cli.js update --dir ../butler-deploy
git switch main
```

Data written by the newer code stays. Reminders it created are ordinary reminders and can be switched off under Automations.
