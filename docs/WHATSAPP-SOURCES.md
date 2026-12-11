# WhatsApp source audit

The production app uses the original Leadpulse21 React landing page, source registry, location search, public-site extraction, scoring and deduplication code. Synthetic directory adapters and seeded contacts are excluded from discovery. Only real responses count.

## Default: no account connections

OpenStreetMap Nominatim resolves the entered city/country; Overpass returns real listings, prioritizing explicit `contact:whatsapp` and `whatsapp` fields. The app scans listing websites and their contact/about pages for explicit WhatsApp links or labels. It normalizes worldwide numbers, merges duplicates and retains evidence URLs. A normal phone field does not prove WhatsApp availability. Coverage depends on public data; there is no guaranteed number of results. Public API downtime is reported, with no fabricated fallback.

## Optional

Brave, Serper, Google Places and OpenCorporates adapters require their provider keys. Wassenger supports documented device/contact/group imports and checks existing numbers. GREEN API and Wasender account-contact adapters are implemented server-side; they require the account's credentials. No account login is required for default scanning. API keys are never embedded in the client build or saved to browser storage.

## References supplied

- https://wassenger.com/developers — account contacts/groups and number existence checks, not a worldwide directory.
- https://green-api.com/en/docs/api/service/GetContactInfo/ — enrich a known contact on an authorized account.
- https://wasenderapi.com/api-docs/contacts/get-all-contacts — contacts belonging to the connected account.
- https://apidocs.mailrelay.com/tag/whatsapp-phone-numbers — manage business sender numbers. The DELETE endpoint removes a sender; it is not discovery and is not called.
- https://numverify.com — phone metadata/format checking does not establish WhatsApp availability.
- https://www.telesign.com/products/whatsapp-api — messaging channel, not a contact list.
- https://apify.com/vtrdev/whatsapp-number-validator — checks supplied numbers; requires Apify execution/account access. Not used by default.
- https://saleleads.net/ready-made-lists/whatsapp-numbers/ and https://b2bdatabase.co/product/philippines-mobile-phone-number-list/ — third-party list products. No purchase, download, API integration or coverage claim is made. User-supplied CSV imports are supported.
- https://whatsappdialer.otutom.com/en/philippines-63-ph-phl/ — country prefix/dialer reference, not a directory API.
- WhatsApp-chat-Analysis parses supplied chat exports. The group contact scraper repositories require a logged-in WhatsApp Web/Selenium session. The app accepts their num/name CSV layout, but does not join groups or recover hidden IDs.
- privacy-respecting is a curated alternatives list. Simplifai PR31 and gaia PR1435 are unrelated documentation/SEO changes. WhatsApp-OSINT PR1 documents supplied chat evidence; HackWeiser360's project locates public group invite links. None supplies an anonymous worldwide private-contact API.

Business and personal labels are supported for imported records. Public business listings are labelled business. Evidence of a published WhatsApp number is shown separately from an account availability check. No outbound messaging is implemented.

## Additional reference review

Column Five's free-data roundup and Crawlbase's open-data roundup are catalogs across statistics, science, government, marketing and business datasets. Their quality as reference catalogs does not imply they expose WhatsApp contact records. Datarade's linked article returned 403 during review; the marketplace includes many data categories, but no WhatsApp integration was verified from that page. These links are research references, not active adapters.

## Production observations — 21 October 2026

The live original app and PDF attachment returned 200. Protected source requests returned 401 before unlocking; incorrect PIN returned 401; correct PIN returned 200. A live direct-website sample of three sites found one published WhatsApp contact on one site (about 0.7 seconds), and no contacts on two other sites (about 2.1 seconds each). This is a small extraction sample, not proof of active accounts, global coverage, completeness or a service-level guarantee. The listing dependency returned rate-limit/unavailable errors in live tests. These failures are reported instead of filled with fabricated contacts. Direct website scanning works independently of that dependency.

The sales worker includes explicitly labelled curated starter agencies researched from official websites, with a live reachability check. It also attempts new listing discovery; failure warnings are retained. Potential fit is a heuristic, not expressed interest. No buyer has been contacted or secured.

## public-apis/public-apis review — 21 October 2026

Reviewed README snapshot `fe4a84619de9b419d15dde0ddcdb8a248104f868` at https://github.com/public-apis/public-apis. Selected relevant entries after checking actual documentation:

| Entry                        | Decision                                                                                                                                                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pick an Agency               | Added public no-key adapter for marketing/agency categories. Uses documented country/city/service filters, 25 records per request and ten service facets. Preserves CC BY 4.0 profile-link attribution. Directory verification/rating is never interpreted as WhatsApp verification. |
| Nominatim                    | Existing location geocoding retained, with response caching. It is not a WhatsApp directory.                                                                                                                                                                                         |
| Openpath                     | Docs require a token obtained by connecting; US-focused directory. Not added to the no-connection default.                                                                                                                                                                           |
| LatLng                       | The catalog says no auth, but official docs require API keys. Not presented as no-key access.                                                                                                                                                                                        |
| Numverify                    | Phone validation; not WhatsApp discovery or active-account verification.                                                                                                                                                                                                             |
| Keyed search/company entries | Require their own credentials and have independent terms/limits. Not silently activated.                                                                                                                                                                                             |

The GitHub project is an API catalog, not a combined phone-number dataset. Default searches do not connect accounts. Optional keyed adapters remain optional.

Campaign target validation now enforces 1,000–10,000, default 1,000. Search uses bounded batches (up to 65), cross-batch website deduplication, and actual unique-number counting. Map discovery starts with the city bounds then checks a fixed 8×8 grid. Agency discovery uses ten documented service facets because its API exposes no pagination parameter. Brave uses documented offset pages, Serper uses page requests, and corporate search uses page requests; provider and quota limits still apply. A target does not ensure sufficient listings or numbers. Batch/source exhaustion and failures are shown explicitly. Leave the browser tab open; this is not an unattended 10,000-contact guarantee.

Contact persistence now uses IndexedDB, and the contact table displays 100 rows per page while CSV export includes the full filtered set. A separate protected live-sample loader exposes actual server-extracted results from the validation run.

### Latest live agency sample

The new directory integration returned 25 Dubai marketing-agency listings. All 25 websites were checked in bounded requests, producing 25 unique published WhatsApp contacts after deduplication. The protected sample endpoint was checked after deployment: 25 site records, 25 unique contacts, each with evidence and source links. Operators can load these through **WhatsApp contacts → Load live sample**. This is one completed validation batch, not a completed 1,000-contact campaign or proof of active accounts.

Capacity was separately tested using synthetic records on localhost: 10,000 contacts imported, IndexedDB persistence after reload, 100-row table pagination, and a 10,001-line CSV including the header. A mocked two-batch search verified cross-batch duplicate removal and an explicit shortfall against a 10,000 target. These test records were not included in the live sample. Fifteen automated checks pass.
