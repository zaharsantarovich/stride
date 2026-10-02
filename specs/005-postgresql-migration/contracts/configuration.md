# Contract: Persistence Configuration & Startup Behavior

**Feature**: `005-postgresql-migration`

The REST API contract is **unchanged** — see [specs/004-task-comments-ui/contracts/openapi.yaml](../../004-task-comments-ui/contracts/openapi.yaml). The only externally visible interface that changes is the application's database configuration and startup behavior, defined here. The physical schema is defined in [data-model.md](../data-model.md).

## Configuration keys

| Key | Required | Location | Value / Format |
|-----|----------|----------|----------------|
| `ConnectionStrings:Stride` | Yes | `src/ZSLabs.Stride.Api/appsettings.Development.json` (Development only) | Npgsql connection string |
| `ConnectionStrings:Stride` | — | `src/ZSLabs.Stride.Api/appsettings.json` | **MUST NOT be present** |
| `Admin:Username` / `Admin:Password` / `Admin:Email` | Yes (unchanged) | `appsettings.json` | Seeded admin credentials |

Development value (local-only credentials, committed per Constitution V and spec clarification):

```text
Host=localhost;Port=5432;Database=stride;Username=stride;Password=stride_local_only_password
```

Non-Development environments MUST supply `ConnectionStrings:Stride` via environment variable (`ConnectionStrings__Stride`) or another non-committed configuration source.

## Prerequisites on the PostgreSQL server

- Reachable at `localhost:5432`.
- Login role `stride` exists with `LOGIN` and `CREATEDB`.
- Database `stride` MAY be absent (it is created on startup) or present (empty or up-to-date).

## Startup behavior

| Condition | Result |
|-----------|--------|
| `ConnectionStrings:Stride` missing or blank | Process exits before serving requests; `InvalidOperationException: Connection string 'Stride' is not configured.` |
| Server unreachable | Process exits; Npgsql connection error naming host/port |
| Wrong password / unknown role | Process exits; `PostgresException 28P01: password authentication failed for user "stride"` |
| `stride` database absent | Database created, all migrations applied, admin seeded |
| `stride` database exists, empty | All migrations applied, admin seeded |
| `stride` database up-to-date | No schema changes; admin not duplicated |
| Leftover `stride.db` present | Ignored; never opened |

No fallback to SQLite exists in any case.
