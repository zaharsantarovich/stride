# Quickstart: Validate the PostgreSQL Migration

**Feature**: `005-postgresql-migration` | **Contracts**: [contracts/configuration.md](contracts/configuration.md) | **Schema**: [data-model.md](data-model.md)

## Prerequisites

- PostgreSQL 18 service `postgresql-x64-18` running on `localhost:5432`.
- Role `stride` with `LOGIN` + `CREATEDB`, password `stride_local_only_password`.
- .NET 10 SDK; `dotnet-ef` 10.x (global tool).
- `psql` is not on `PATH`; use `"C:\Program Files\PostgreSQL\18\bin\psql.exe"` (adjust if installed elsewhere).

```powershell
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
$env:PGPASSWORD = "stride_local_only_password"
```

## 1. Static checks (SC-005, FR-013)

```powershell
# No SQLite in application projects/config (tests excluded)
Get-ChildItem src -Recurse -Include *.csproj,*.cs,*.json -Exclude *.Designer.cs |
  Where-Object FullName -notmatch '\\(bin|obj|node_modules)\\' |
  Select-String -Pattern 'Sqlite|stride\.db'
git ls-files | Select-String 'stride\.db'
```

Expected: no output from either command.

## 2. Unit tests + coverage (SC-003, FR-012)

```powershell
dotnet test Stride.slnx -p:IsTestingPlatformApplication=false -p:TestingPlatformDotnetTestSupport=false --settings coverage.runsettings --collect:"XPlat Code Coverage" --results-directory .coverage-results
```

Expected: all tests pass without PostgreSQL being involved; aggregate line coverage ≥ 80%.

The command-line MSBuild properties retain the projects' existing VSTest runner on .NET SDK 10 with Microsoft.Testing.Platform 2.4.0; they do not change project configuration.

## 3. Fresh database bootstrap (US1-AS1, US2-AS1, SC-001)

```powershell
& $psql -h localhost -U stride -d postgres -c "DROP DATABASE IF EXISTS stride;"
dotnet run --project src/ZSLabs.Stride.Api --launch-profile https
```

Expected: API listens on `https://localhost:7080` with no errors. Then, in another terminal:

```powershell
& $psql -P pager=off -h localhost -U stride -d stride -c "\dt"
& $psql -P pager=off -h localhost -U stride -d stride -c "\d comments"
& $psql -P pager=off -h localhost -U stride -d stride -c "SELECT id, username, role FROM users;"
```

Expected:
- Tables `users`, `spaces`, `tasks`, `subtasks`, `comments`, `__EFMigrationsHistory`.
- `comments` shows snake_case columns, `timestamp with time zone` for `created_at`/`updated_at`, FKs with `ON DELETE CASCADE` to `tasks`/`subtasks`, and check constraint `ck_comments_exactly_one_owner`.
- Exactly one row: `admin`, role `0`.

## 4. Restart idempotency (US1-AS2, US2-AS2, SC-006)

Stop and restart the API. Expected: clean startup; `SELECT count(*) FROM users WHERE role = 0;` returns `1`; `SELECT count(*) FROM "__EFMigrationsHistory";` returns `1`.

## 5. Empty existing database (edge case)

```powershell
& $psql -h localhost -U stride -d postgres -c "DROP DATABASE IF EXISTS stride;" -c "CREATE DATABASE stride;"
```

Start the API. Expected: schema created and admin seeded (same results as step 3).

## 6. Fail-fast scenarios (FR-011, edge cases)

| Scenario | How | Expected |
|----------|-----|----------|
| Wrong password | `$env:ConnectionStrings__Stride = "Host=localhost;Database=stride;Username=stride;Password=wrong"`, run API | Exits with `28P01: password authentication failed for user "stride"` |
| Server unreachable | Same variable with `Port=5499` | Exits with a connection error naming the host/port |
| Missing connection string | `dotnet run --project src/ZSLabs.Stride.Api --no-launch-profile -- --environment Production` (no env var) | Exits with `Connection string 'Stride' is not configured.` |

Run `Remove-Item Env:ConnectionStrings__Stride` after each scenario.

## 7. End-to-end feature parity (US3, SC-002, SC-004)

Start the API (https profile) and the web app (`npm run dev` in `src/ZSLabs.Stride.Web`), then in the browser at `https://localhost:5173`:

1. Sign in as `admin` / `ChangeMe123!` (within 1 minute of first startup — SC-002).
2. Create regular user `a` / `a` (only the admin is seeded; prior SQLite users are not migrated). Attempt to create `a` again → rejected (US3-AS3).
3. Sign in as `a`; create a space, a task with a due date, a subtask, and comments on both the task and the subtask; edit and delete each.
4. Confirm displayed created/updated/due dates show the expected local time (US3-AS4).
5. Delete the space; verify via `psql` that its `tasks`, `subtasks`, and `comments` rows are gone (US3-AS2).
6. Check the board and dialogs at a mobile width (~390 px) and a desktop width (~1440 px) for unchanged behavior.
