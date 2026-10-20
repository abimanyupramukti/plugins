# Push deep-link matrix (99.co iOS)

These are the paths a tapped push URL can take in `NNCleverTapURLHandler.open`:

1. **Own web URL (routed):** `NNURLInterceptor.intercept` routes it to a native screen.
2. **Own web URL (no route):** it opens in the in-app web view (`<scheme>://web_page?link=…`).
3. **Another 99.co environment:** handed to the system (`UIApplication.open`), so it opens in Safari or as a universal link.
4. **Non-web URL (custom scheme):** handed to the system.
5. **External web URL:** ignored. Nothing opens beyond the app itself.

Whether a 99.co host counts as the app's own depends on the build:

| Build | Own hosts | Other environment |
|---|---|---|
| `debug`, `dev` (APP_HOSTNAME `dw.99.co`) | `dw.99.co`, `staging.99.co`, aliases `app-dev.99.co`, `app-staging.99.co` | `www.99.co`, `99.co`, `app.99.co` |
| App Store | `www.99.co`, `99.co`, `app.99.co` | dev and staging hosts |

App-link aliases (`app-*.99.co`) and `*.page.link` wrappers are unwrapped before the host check. The routes are listed in `NinetyNine/Modules/Common/NNURLInterceptor.swift` (`handlers`). Re-check the cases below against it when it changes.

## Cases for `debug` / `dev` builds

| # | Case | URL | Expected |
|---|---|---|---|
| 1 | Home, no query | `https://dw.99.co/` | Home tab |
| 2 | Home with query | `https://dw.99.co/?utm_source=push` | In-app web view (home only routes without a query) |
| 3 | Listing | `https://dw.99.co/singapore/rent/listings/<listing-id>` | Listing detail page |
| 4 | Search result | `https://dw.99.co/singapore/rent` | Rent search results |
| 5 | Search result page | `https://dw.99.co/singapore/new-launches` | New launches results |
| 6 | Dashboard | `https://dw.99.co/dashboard/shortlists` | Shortlists in the dashboard (logged in) |
| 7 | App-link alias | `https://app-dev.99.co/singapore/rent` | Same as case 4 |
| 8 | Own host, no route | `https://dw.99.co/singapore/insider` | In-app web view showing that page |
| 9 | Other environment | `https://www.99.co/singapore/rent` | Leaves the app: Safari or a universal link |
| 10 | Custom scheme | `ninetyninecodev://home` | Home, through the system URL handler |
| 11 | External | `https://example.com/listings/1` | Nothing opens beyond the app |

Ask the user for a real `<listing-id>` that exists in the build's environment. A missing listing tests the error path, not the route.

For an App Store build, swap the hosts in the table using the build's own and other-environment columns. The TEST project only reaches debug and Dev/TestFlight builds, so App Store builds are normally out of scope.
