Next.js (App Router) + Tailwind + Supabase auth starter.

## Setup

1) Copy `.env.local.example` to `.env.local` and add your Supabase project values:
```
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
# or NEXT_PUBLIC_SUPABASE_ANON_KEY=...
NEXT_PUBLIC_GOOGLE_CLIENT_ID=...
# NEXT_PUBLIC_SITE_URL is legacy configuration; auth no longer uses it.
```
Ensure Google OAuth is enabled in Supabase and the permitted Redirect URLs include `http://localhost:3002/auth/callback` and `https://samra-funny-study-semester-project.vercel.app/auth/callback`.

2) Install and run:
```
npm install
npm run dev
```

The app redirects unauthenticated users to `/login`, offers “Sign in with Google”, and lands on a protected Hello World page after login. Sessions are maintained via Supabase SSR helpers and the Next.js proxy.

### OAuth redirect behavior
- Both `/auth/login` and `/auth/callback` use `src/lib/auth-origin.ts`. Local development uses the actual loopback request origin, including port 3002. Vercel production always uses `https://samra-funny-study-semester-project.vercel.app`, including when the server sees an internal localhost URL.
- `NEXT_PUBLIC_SITE_URL` does not control authentication redirects. A stale localhost value cannot override production, and an arbitrary Host/forwarded-host header cannot choose a redirect destination. Changing the approved production domain requires updating the explicit origin in the shared helper.
- Preview deployments accept only their exact `VERCEL_URL` / `VERCEL_BRANCH_URL` hostnames supplied by Vercel, using HTTPS. Other Vercel projects and malformed headers are not trusted. Preview callbacks would also need Supabase allowlisting before use; this does not resume the paused archive work.
- The OAuth callback URL remains `/auth/callback` with no query parameters. The existing temporary `login_next` cookie retains the destination, and notification preferences, demographics, and profile completion continue as before.
- Supabase's permitted Redirect URLs must contain the exact local and production callbacks above. The local Settings fixture continues to use its own loopback origin. No environment-value or Supabase-setting changes are required by this code fix.

## Deploy on AWS

This app is ready for AWS Amplify Hosting through a console-managed GitHub App
connection. Amplify uses the committed root `amplify.yml` build spec.

One-time setup:

1. Install the Amplify GitHub App for `us-east-1` and grant it access to
   `The-Humor-Project/funnystudy`:
   `https://github.com/apps/aws-amplify-us-east-1/installations/new`
2. In the AWS Amplify console, choose **New app** -> **Host web app**.
3. Choose **GitHub** and select `The-Humor-Project/funnystudy`.
4. Create the staging app from the `staging` branch and the production app from
   the `main` branch.
5. Confirm Amplify uses the committed root `amplify.yml` build spec.
6. Add the custom domains for each branch in the Amplify console.

Required Amplify environment variables:

- `NEXT_PUBLIC_SITE_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID`

Amplify must rebuild after environment values change. The root `amplify.yml`
writes all `NEXT_PUBLIC_*` Amplify environment variables into `.env.production`
before `next build` so they are available to the Next.js SSR runtime. The build
fails early if the required site/auth variables are missing from the selected
Amplify app or branch. These are legacy upstream deployment instructions: the
build spec still requires `NEXT_PUBLIC_SITE_URL`, but this semester project now
uses the validated authentication origin policy documented above. Additional
production domains would require an explicit update to that policy.

Keep the app callback URLs permitted in Supabase Auth; this fix does not
change the Google provider configuration. This app does not use a Supabase service-role key; all Supabase
requests should use the logged-in user's JWT.



## Funny Study Images

Funny Study Images in Staging:

Dog at Bar:
faf811a5-ee67-47e8-80bc-a1e45255f613

https://images.almostcrackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/faf811a5-ee67-47e8-80bc-a1e45255f613.jpeg


Funny Study Images in Production:

Deer:
25a87637-d43b-491a-8387-151dce7c3fc3

https://images.crackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/25a87637-d43b-491a-8387-151dce7c3fc3.jpeg


Bible 2:
57215cb3-912c-4ecb-80e4-4688b3355e1d

https://images.crackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/57215cb3-912c-4ecb-80e4-4688b3355e1d.png


Goat:
7181be02-566a-42d6-8bbd-05a646900f12

https://images.crackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/7181be02-566a-42d6-8bbd-05a646900f12.jpeg


Polite Cat:
8c33557b-47ee-450d-9dbd-1a67f7392b42

https://images.crackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/8c33557b-47ee-450d-9dbd-1a67f7392b42.jpeg


Ben:
b02d1d13-5d2b-431b-a769-fa0c952ff4ad

https://images.crackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/b02d1d13-5d2b-431b-a769-fa0c952ff4ad.png


Llama:
32d8919d-0d2e-4d98-a04c-950a129ba229

https://images.crackd.ai/3caa0904-5aa6-4e7a-ad80-6d9bc0a6be0b/32d8919d-0d2e-4d98-a04c-950a129ba229.jpeg


Snow Penis:

c61f076b-754c-410c-b6c8-f526b4253ddb

https://images.crackd.ai/09842ed2-d35d-4dbc-b9e0-fc2cefa8fd93/c61f076b-754c-410c-b6c8-f526b4253ddb.jpeg


Jae:

6e248baf-1e36-4a30-9277-42a949fe325d

https://images.crackd.ai/2877cb7c-4ef9-4fcc-921c-8ca87d6ed47f/6e248baf-1e36-4a30-9277-42a949fe325d.jpeg
