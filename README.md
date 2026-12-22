# Jacksonville's Ugliest Fence Giveaway — Top Fence LLC

Public contest site for Top Fence LLC. Homeowners in the Jacksonville and St. Johns area submit 1 to 4 photos of their fence. Following Top Fence (@topfence.llc on Instagram or Top Fence on Facebook) is required for both entering and voting. Friends, family, and neighbors vote. The entry with the most votes when the contest closes wins a brand-new fence replacement in 2027. The giveaway is for residential customers only.

Entries and voting close **January 30, 2027 at 11:59 PM Eastern Time**. After that moment the server rejects new entries and votes. The public page shows a first name, neighborhood or ZIP, note, photo, and vote count. Email addresses, phone numbers, and last names stay off the public pages.

Do not add a public offer for people who do not win.

## Run locally

Node.js 22.13 or newer.

```bash
npm install
export ADMIN_PASSWORD='choose-a-long-password'
npm start
```

Open http://localhost:3000. Admin is at http://localhost:3000/admin.

`npm test` covers entry creation, the follow-confirmation checkbox for entering and voting, one-vote enforcement, the close deadline, 1-to-4 photo checks, and CSV export.

## Environment

| Variable | Purpose |
| --- | --- |
| `ADMIN_PASSWORD` | Unlocks `/admin`. At least 12 characters. If it is missing or shorter, `/admin` stays locked and says so. Never commit the real value. |
| `DATA_DIR` | Folder for the SQLite database and uploaded photos. Defaults to `./data`. Use a disk that survives restarts. |
| `PUBLIC_BASE_URL` | Public `https` origin used in share links and social previews. No trailing slash. If this is unset, the app uses `RENDER_EXTERNAL_URL`. |
| `PORT` | Defaults to `3000`. |
| `HOST` | Defaults to `0.0.0.0`. |
| `TRUST_PROXY` | Set to `1` when the app sits behind a reverse proxy, so HTTPS and client IPs are read correctly. |

Copy `.env.example` when you want a local env file. `.env` is gitignored.

## What is stored

- `DATA_DIR/giveaway.sqlite` holds entrants, votes, photo records, and rate-limit counters.
- `DATA_DIR/uploads` holds fence photos. The first photo stays at `{entryId}.jpg` so `/media/:entryId` keeps working. Extra photos are stored as `{entryId}-1.jpg` through `{entryId}-3.jpg` and served at `/media/:entryId/:photoIndex`. Uploads are re-encoded as JPEG and location data is stripped before they are public.
- Restarting the app does not erase that folder.

Admin can download entrants and voters as CSV, hide an entry, or remove it (which also deletes its votes and every photo).

## Launch

Keep the database empty for launch. `render.yaml` deploys this app on Render with a persistent disk at `/var/data`, `TRUST_PROXY=1`, and a generated `ADMIN_PASSWORD`. Render shows that password in the service environment. Leave `PUBLIC_BASE_URL` unset on Render so share links use `RENDER_EXTERNAL_URL`. This build is ready to deploy and is not deployed yet.
