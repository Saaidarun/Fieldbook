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

The current app stores each farmer's entries in the browser on their device. Supabase integration is pending. To move farm records to a new web address, open the old app and choose **My farm → Back up My farm**. At the new address choose **My farm → Import backup** and select that file.

## Source files

- `index.html`, `style.css`, `app.js` — page layout, navigation, and app actions.
- `data.js`, `accounts.js` — local storage, balances, and calculations.
- `diary-pages.js`, `diary-forms.js`, `ui.js`, `icons.js` — record books, forms, and shared controls.
- `i18n.js`, `ta.js` — language selection and Tamil text.
- `mobile.js`, `sw.js`, `app.webmanifest` — Android installation and offline support.
- `assets/` — bundled fonts, notices, icons, and images.
