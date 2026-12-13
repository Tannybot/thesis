# Functionality checklist

Statuses: VERIFIED means exercised successfully; FIXED means changed but still needs full runtime verification; BLOCKED means an external dependency is missing; PENDING means unverified or unfinished; NOT APPLICABLE means outside the system.

| Area | Page, module, or feature | Status | Evidence or next check |
| --- | --- | --- | --- |
| Web | Login, logout, registration | FIXED | Registration and login passed isolated live API test; browser flow pending |
| Web/API | Password reset request and confirmation | BLOCKED | Unit tests pass; live SMTP or provider credentials and verified sender missing |
| Web | Dashboard statistics and charts | FIXED | Error handling and widget spacing improved; browser check pending |
| Web | Animals list, search, pagination, create, rename, delete | FIXED | Batch rollback tested and card icon alignment repaired; browser CRUD pending |
| Web | Animal detail, QR view, timeline | PENDING | Route builds; browser check pending |
| Web | Health records | FIXED | Scoped aggregate list and cross-owner access tested; browser CRUD pending |
| Web | Treatments | FIXED | Scoped aggregate list and linked health-record validation tested; browser CRUD pending |
| Web | Vaccinations | FIXED | Scoped aggregate list and cross-owner access tested; browser CRUD pending |
| Web | Supply chain movements | FIXED | Scoped aggregate list and cross-owner access tested; browser CRUD pending |
| Web | User management | FIXED | Empty state added; admin UI flow pending |
| Web | Public QR trace | PENDING | Route builds; live trace check pending |
| Web | Unknown routes / 404 | FIXED | Dedicated page added; browser render pending |
| Web | Search command and notifications | PENDING | Source inspected; interaction not browser tested |
| Web | Profile menu, settings, photo | PENDING | Source inspected; interaction not browser tested |
| API | Auth and role enforcement | FIXED | Owner boundary and reset token revocation tested; user-role end-to-end checks pending |
| API | Animal and related-record persistence | FIXED | Batch commit/rollback, ownership, QR regeneration, and record validation tests pass; full CRUD integration pending |
| API | Dashboard and public trace endpoints | PENDING | Imports pass; response integration pending |
| Database | Local SQLite integrity | VERIFIED | Read-only integrity check returned `ok` |
| Database | Startup schema synchronization | VERIFIED | Additive migration and row preservation tested; isolated DB startup succeeded |
| Mobile | Login form | VERIFIED | Widget test passes empty-field validation and password visibility |
| Mobile | Dashboard and animal list | FIXED | Pagination and load errors repaired; device flow pending |
| Mobile | QR scanner and animal profile | FIXED | Async navigation warning repaired; device flow pending |
| Mobile | Offline sync | FIXED | Unsupported types no longer marked synced; device flow pending |
| Mobile | Static analysis | VERIFIED | `dart analyze lib test` reports no issues |
| Web | Rendered browser routes and responsive layouts | BLOCKED | Headless Chrome and Edge GPU processes failed in this environment |
| Deployment | Render API and Vercel web | BLOCKED | Secrets, email provider, and live endpoints unavailable for verification |

## Route and endpoint inventory

| Route or operation | Status | Verification boundary |
| --- | --- | --- |
| Web `/login` sign in | FIXED | API login smoke tested; browser blocked |
| Web `/login?forgot=1` and reset link | BLOCKED | Unit tested; email delivery not configured |
| Web `/register` | FIXED | API registration smoke tested; browser blocked |
| Web `/` dashboard | FIXED | Build and error states checked; browser blocked |
| Web `/animals` | FIXED | API ownership and batch tested; browser blocked |
| Web `/animals/:id` | PENDING | Build passes; detail UI not browser tested |
| Web `/health-records` | FIXED | Scoped list API tested; create form not browser tested |
| Web `/treatments` | FIXED | Scoped list and linked-record validation tested; form not browser tested |
| Web `/vaccinations` | FIXED | Scoped list API tested; form not browser tested |
| Web `/supply-chain` | FIXED | Scoped movement list tested; form not browser tested |
| Web `/users` | FIXED | User update guard and empty state tested separately; browser blocked |
| Web `/trace/:token` | PENDING | Current public fields approved; live QR browser flow pending |
| Web wildcard 404 | FIXED | Dedicated route added; browser blocked |
| API `GET /api/health` | VERIFIED | Isolated live API smoke test passed |
| API `GET /` | PENDING | Route imported; direct HTTP check pending |
| API `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | VERIFIED | Isolated live API smoke test passed |
| API `POST /api/auth/password-reset/request`, `POST /api/auth/password-reset/confirm` | BLOCKED | Unit tests pass; live email delivery missing |
| API `GET /api/users/`, `GET /api/users/{id}`, `PUT /api/users/{id}`, `DELETE /api/users/{id}` | FIXED | Update guard unit tested; complete HTTP flow pending |
| API `POST /api/animals/`, `POST /api/animals/batch` | FIXED | Batch commit and rollback unit tested; live create pending |
| API `GET /api/animals/`, `GET /api/animals/{id}`, `GET /api/animals/uid/{uid}` | FIXED | List and cross-owner denial smoke tested; UID lookup pending |
| API `PUT /api/animals/{id}`, `DELETE /api/animals/{id}` | PENDING | Source inspected; full HTTP flow pending |
| API health records create, paginated list, animal list, update | FIXED | Scope and validation tested; create/update HTTP flow pending |
| API treatments create, paginated list, animal list, update | FIXED | Scope and cross-animal reference tested; create/update HTTP flow pending |
| API vaccinations create, paginated list, animal list, update | FIXED | Scope and pagination tested; create/update HTTP flow pending |
| API movements create, paginated list, animal list, timeline, update | FIXED | Scope and pagination tested; create/update HTTP flow pending |
| API dashboard stats, health overview, recent activity | FIXED | Error handling repaired; scoped response smoke test pending |
| API QR image, regenerate, public trace | FIXED | QR persistence unit tested; live image and public trace pending |
| Mobile login screen | VERIFIED | Widget test covers empty credentials and password visibility |
| Mobile home screen and animal list | FIXED | Pagination/load error changes; device flow pending |
| Mobile scanner screen | FIXED | Static analysis passes; camera device flow pending |
| Mobile animal profile screen | PENDING | Static analysis passes; device flow pending |
| Mobile sync screen and offline queue | FIXED | Unsupported types remain pending; device flow pending |
