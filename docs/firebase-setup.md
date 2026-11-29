# Turn on Google sign-in and sync (about 15 minutes, free)

WordWise works without this: progress is then saved on one device. With it, a family signs in with Google once and every child's progress follows them to other devices. The app stores only a random account id, never your email address.

> **Do not set up Firebase Hosting or App Hosting.** WordWise stays on GitHub Pages (kinevian.com). From Firebase you only need two things: **Authentication** (Google sign-in) and **Firestore Database**. The console now has an AI helper that may suggest Hosting: ignore that. Click through the steps below in the console yourself; you do not need to paste this guide into the helper.

## 1. Create the Firebase project
1. Open https://console.firebase.google.com and sign in with the Google account you want to own the data.
2. **Create a project**, name it e.g. `wordwise-family`. Google Analytics: switch it **off**.
3. You stay on the free "Spark" plan. Nothing here needs a credit card.

## 2. Register the web app
1. In the project overview click the **`</>` (Web)** icon, name it `wordwise`. If it asks about Firebase Hosting, leave it **unticked** / skip it.
2. Firebase shows a block of code with `firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", appId: "..." ... }`. Keep this window open or copy those values.

## 3. Turn on Google sign-in
1. **Build → Authentication → Get started → Sign-in method → Google → Enable.** Pick a support email, save.
2. **Authentication → Settings → Authorized domains → Add domain:** add `kinevian.com` and `kinevian.github.io` (and any other address the app is served from). `localhost` is already there for testing.

## 4. Create the database
1. **Build → Firestore Database → Create database.** Choose **production mode** and a region close to you (for Switzerland: `europe-west6 (Zurich)`; otherwise a European region).
2. Open the **Rules** tab, replace everything with the text of `wordwise/firebase/firestore.rules` from this repository, and click **Publish**. These rules let each signed-in person read and write only their own data.

## 5. Give the app the config
Paste the four values into `wordwise/js/firebase-config.js` (replace `null` with the object shown in the comment there), commit, and let the site redeploy. The values are not secret.

## 6. Try it
Open the app, go to **Settings → Account and sync → Sign in with Google**. After signing in it syncs automatically (and when you press "Sync now"). Open the app on a second device, sign in with the same Google account, and the children's profiles appear.

## Good to know
- **Cost:** a family uses far below the free allowances (Firestore: 50,000 reads and 20,000 writes per day, 1 GB stored). In the Google Cloud console you can add a budget alert (e.g. 1 USD) to be sure.
- **Privacy:** Firebase Authentication keeps the Google account's email inside its own sign-in record (that is how Google sign-in works). The WordWise data in the database contains only the children's names (as typed), settings and learning progress, under a random id. No email address is copied into it.
- **Several children:** each child is a profile inside the family's account; they sync independently.
- **Deleting data:** deleting a profile in the app deletes it on every device. To remove everything, delete the users in Authentication and the `users` collection in Firestore.
- **Email-code sign-in** (design doc section 9.5) needs a small Cloud Function and the Blaze plan; it is not part of this step.
