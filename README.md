# SynergySpace

A coworking marketplace built as a team project for CSC309. Customers can search workspaces, request a desk and review their bookings. Owners can list spaces and approve or decline requests. One account can switch between customer and owner views.

## Run the SQLite version

Use Node.js 22.13 or newer. No npm packages are required.

```sh
node server.mjs
```

Open http://127.0.0.1:3090 and try the fictional accounts below. Both use the local demo password `LocalDemo309!`.

| Role | Demo sign-in | Try it |
| --- | --- | --- |
| Customer | robin@demo.test | Request an available desk |
| Owner | alex@demo.test | Review pending requests |

The first launch creates synergy.sqlite. For a fresh database without examples, use `node server.mjs --empty` on the first launch. Only use fictional data and throwaway passwords. This project is for local demonstration.

Run `node test.mjs` for in-memory API tests covering permissions, capacity, dates, ratings and account flows. Use `sqlite3 -readonly -header -column synergy.sqlite < View-Bookings.sql` to inspect bookings locally.

Room photographs come from Unsplash. Each filename is the photo ID in https://images.unsplash.com/photo-ID without the .jpg extension. The public copy excludes classroom reports and saved user records.

## Earlier JSON prototype

A local coworking demo built with Node.js and plain browser JavaScript. Owners can list workspaces and tenants can rent them and meet other people who share the space.

Run `node server.js` with Node 18 or newer. Open http://127.0.0.1:3000 and register a fictional owner and tenant to try both sides. No npm installation is needed.

Records are created locally in data.json. Use only fictional information and throwaway passwords. This coursework demo trusts client-supplied identity for some operations and is unsuitable for deployment or real accounts. The public copy omits saved accounts, uses salted password hashes and serves only the frontend files.
