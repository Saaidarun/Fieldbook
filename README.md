# Fieldbook

A farm and village diary in Tamil and English. Farmers can record loans, part-payments, purchases, sales, product returns, daily work, and household spending.

## Add the source to your Git repository

Extract this ZIP. Copy the extracted files and the assets folder into your repository, keeping index.html at the top level. Commit the files and push them to your Git host.

## Run on your computer

With Python 3 installed, open a terminal in the folder containing index.html and run:

```sh
python3 -m http.server 8000
```

Open http://localhost:8000 in your browser. On Windows you can use `py -m http.server 8000`. Fieldbook uses plain HTML, CSS, and JavaScript. No build step is required.

## Host the app

Serve the folder containing index.html as a static website over HTTPS. The app manifest and service worker use relative paths so the app can also run in a project subdirectory.

## Farm records

Fieldbook opens the signed-in account's records. Use the account menu to refresh records, download a backup, import an existing backup, or sign out.

## Connect Supabase

1. In your Supabase project, apply [the Fieldbook migration](supabase/migrations/20261201000000_fieldbook_records.sql) once using the SQL Editor or Supabase CLI. It creates the records table and limits each user to their own rows.
2. Set the project URL and publishable key in [supabase-config.js](supabase-config.js). The browser uses these public settings. Keep secret keys and database credentials out of the app.
3. In **Authentication → Sign In / Providers**, enable email sign-ups and **Confirm email**. In **Authentication → URL Configuration**, set the Site URL to the deployed app and add the confirmation URL with `?auth=confirm` after the app's directory path. For local testing at the address used here, add `http://127.0.0.1:8000/?auth=confirm`.
4. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) to send verification emails to users outside your Supabase team. Open Fieldbook and select **Create account**, follow the link in the confirmation email, then open **Cloud farm**.
5. To copy an existing Fieldbook backup into your account, choose **Account → Import backup**. Use the same Supabase account on another device to access those records.

An internet connection is required to open the account and save records.

## Source files

- `index.html`, `style.css`, `app.js` — page layout, navigation, and app actions.
- `data.js`, `accounts.js` — local storage, balances, and calculations.
- `diary-pages.js`, `diary-forms.js`, `ui.js`, `icons.js` — record books, forms, and shared controls.
- `i18n.js`, `ta.js` — language selection and Tamil text.
- `mobile.js`, `sw.js`, `app.webmanifest` — Android installation and offline support.
- `assets/` — bundled fonts, notices, icons, and images.
