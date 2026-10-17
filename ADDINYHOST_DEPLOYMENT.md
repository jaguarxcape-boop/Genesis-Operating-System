# AddinyHost Forge deployment

This repository deploys as one Django service. Vite builds the React app into
`PortalFrontEnd/dist`, Django collects it, and WhiteNoise serves the resulting
static files from the same origin.

## Forge settings

- Repository root: `.`
- Python version: `3.12.3` (from `.python-version`)
- Node.js: `22.12+` (set Forge variable `NIXPACKS_NODE_VERSION=22`; Node 24
  is unavailable in the current Forge Nix package set)
- Build command: `bash Website_Portal/build.sh`
- Start command (do not use the build script here):

  ```sh
  npm start
  ```

The root package contains only the `start` script; frontend packages are
installed separately from `PortalFrontEnd/package-lock.json` by
`Website_Portal/build.sh`. This keeps Forge's root `npm ci` from installing a
second, unused set of Node dependencies. The start script executes Gunicorn in
the foreground, binds to `0.0.0.0`, and uses Forge's `PORT` (defaulting to
3000). Set the Forge start command to `npm start`, or use
`bash Website_Portal/start.sh` directly. Do not use
`bash Website_Portal/build.sh` as the start command: it exits after building
and initializing the application.

The build script uses `npm ci --include=dev --include=optional` and the
committed frontend lockfile. Vite/Rolldown require the optional Linux native
binding, and Vite is a development dependency needed during the build. Verify
Forge provides Node 22.12 or newer; if its Node 22 runtime is older, AddinyHost
must update the available Node 22 package. The script also runs database
migrations and initialization commands, so Forge must make the service's
database environment variables available to the build command.
The repository-root `requirements.txt` includes
`Website_Portal/requirements.txt` so Forge detects and installs the Python
dependencies. The root `nixpacks.toml` explicitly keeps the detected Node
provider and adds the Python provider; both are needed because this repository
has a root `package.json` as well as Django. Do not put
`-r Website_Portal/requirements.txt` in Forge's build command field; Forge
interprets that field as arguments to its build CLI.
The HTTPS proxy must set/overwrite `X-Forwarded-Proto`; Django uses that
header to recognize HTTPS when enforcing secure redirects and cookies.

## Required environment variables

Set these in Forge's service environment, not in the repository:

- `DJANGO_ENV=production`
- `DJANGO_SECRET_KEY`: a random secret with at least 50 characters
- `DATABASE_URL`: the AddinyHost PostgreSQL connection URL
- `DJANGO_ALLOWED_HOSTS`: comma-separated hostnames, without schemes (include
  the Forge hostname and any custom domains)
- `DJANGO_CSRF_TRUSTED_ORIGINS`: comma-separated origins with schemes, such as
  `https://your-forge-hostname` and `https://your-domain.example`

Forge supplies `PORT`; do not hard-code it. `LOG_DATABASE_URL` is optional and
is only needed when audit logs should use a separate PostgreSQL database.
Because the frontend and backend share an origin, a separate frontend service
or `CORS_ALLOWED_ORIGINS` entry is not needed for the normal deployment.
