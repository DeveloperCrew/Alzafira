# Al Zafira

Restaurant manager and QR table ordering (Next.js). Node.js 22 or newer is recommended.

## Firebase setup

1. In the [Firebase console](https://console.firebase.google.com/), create a project and create a Cloud Firestore database in production mode. Choose a region near your Vercel deployment.
2. Under Project settings → Service accounts, generate a new private key for the Firebase Admin SDK. Keep the downloaded service account JSON outside the repository.
3. Copy `.env.example` to `.env.local` and set these server-only variables using the corresponding service account fields:
   - `FIREBASE_PROJECT_ID` — `project_id`
   - `FIREBASE_CLIENT_EMAIL` — `client_email`
   - `FIREBASE_PRIVATE_KEY` — `private_key` (quoted with escaped `\n` line breaks locally, or the full multiline key)
4. Publish the contents of `firestore.rules` in the Firestore Rules console. These rules deny all direct client access. The server's Admin SDK accesses Firestore via IAM.
5. Create the composite index defined in `firestore.indexes.json` in the Firestore Indexes console (collection `requests`, fields `topic`, `status`, `sequence`, and `created` ascending, collection scope). Wait for the index to finish building.
6. In the Google Cloud console for your Firebase project, open Firestore → Databases → your database → Time-to-live. Create a TTL policy with collection group `requests` and timestamp field `expiresAt` (zero expiration offset). Requests expire after 24 hours and the relay also explicitly removes old requests on menu publication.

For Vercel, open the project's Settings → Environment Variables and add the three `FIREBASE_*` variables for each deployment environment you use. Paste the private key with its original line breaks or escaped `\n` sequences. Redeploy after saving the variables.

## Local development

    npm install
    npm run dev      # http://localhost:3004
    npm run build && npm start

## Layout

    app/                     routes: manager (/, /billing), table menu (/order), API (/api/table)
    components/manager/      loads the manager scripts
    components/table-order/  guest menu UI
    lib/                     menu types, table API client, Firestore store
    styles/                  all CSS
    public/assets/js/        manager app: core/, views/, vendor/, app.js
    public/assets/fonts|images/
