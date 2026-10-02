# Implementation Plan: Migrate Database from SQLite to PostgreSQL

**Branch**: `005-postgresql-migration` | **Date**: 2026-10-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/005-postgresql-migration/spec.md`

## Summary

Replace SQLite with PostgreSQL as the application's only runtime data store, re-baselining the schema (no data migration). The Persistence project swaps `Microsoft.EntityFrameworkCore.Sqlite` for `Npgsql.EntityFrameworkCore.PostgreSQL` and adds `EFCore.NamingConventions`, enabled in `StrideDbContext.OnConfiguring` so every consumer (runtime, design-time, unit tests) builds the same snake_case model. Explicit PascalCase table names are removed, the comment check constraint is rewritten in portable double-quoted snake_case SQL, and the UTC converter normalizes non-UTC `DateTime` kinds on write to satisfy Npgsql's `timestamptz` rules. The SQLite migration history is deleted and a fresh PostgreSQL `InitialCreate` is generated. The existing startup path (`AdminSeeder` → `MigrateAsync` → seed admin) is unchanged and creates the `stride` database on first run. The Development connection string (role `stride`, password `stride_local_only_password`) lives only in `appsettings.Development.json`; `appsettings.json` loses its connection string and `AddPersistence` fails fast if none is configured. Unit tests keep in-memory SQLite via a direct test-only package reference. Tracked `stride.db*` files are removed from the repository.

## Technical Context

**Language/Version**: C# on .NET 10 (nullable enabled); frontend unchanged (TypeScript/React)

**Primary Dependencies**: EF Core 10.0.12; **new** `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.3, `EFCore.NamingConventions` 10.0.1 (both latest stable); **removed from Persistence** `Microsoft.EntityFrameworkCore.Sqlite`; **added to test projects** `Microsoft.EntityFrameworkCore.Sqlite` 10.0.12

**Storage**: PostgreSQL 18 (local Windows service `postgresql-x64-18`, `localhost:5432`), database `stride`, role `stride`

**Testing**: xUnit v3 + NSubstitute; in-memory SQLite for DB-backed unit tests (no PostgreSQL required); coverage via `coverage.runsettings` (≥ 80% aggregate); manual end-to-end per [quickstart.md](quickstart.md)

**Target Platform**: ASP.NET Core API on Windows dev machine (`https://localhost:7080`); browsers unchanged

**Project Type**: Web application (React SPA + ASP.NET Core REST API, layered App/Domain/Persistence projects)

**Performance Goals**: Admin sign-in possible within 1 minute of first startup on a fresh database (SC-002); otherwise parity with current behavior

**Constraints**: No data migration; seeding logic unchanged; no frontend changes; no SQLite in application projects/runtime config; tests must not need PostgreSQL; committed password only in Development settings

**Scale/Scope**: 5 tables; ~10 backend files modified, migration files replaced, 2 test csproj + 1 test file updated, 3 tracked db files removed

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Principle | Status | Notes |
|---|-----------|--------|-------|
| I | Type-Safe Full-Stack Architecture | PASS | .NET 10, nullable enabled; no contract or frontend changes. |
| II | Test Discipline (NON-NEGOTIABLE) | PASS | Existing suites re-run; new tests for snake_case mapping, portable check constraint, and UTC write normalization; updated table-name assertion. Coverage target ≥ 80% retained (not a merge gate). |
| III | Responsive, Cross-Device Experience | PASS | No UI changes; quickstart step 7 re-verifies mobile and desktop widths. |
| IV | Modern Browser Baseline | PASS | No frontend changes. |
| V | Reliable Relational Persistence | PASS | PostgreSQL becomes the system of record via EF Core only; schema via versioned EF Core migrations (re-baselined `InitialCreate`); no raw SQL beyond the declarative check-constraint expression (static, no user input); password-bearing connection string committed **only** in `appsettings.Development.json` for local development. |
| VI | Light-Theme User Interface | PASS | No UI changes. |

Technology Stack: the Database entry (PostgreSQL via EF Core) becomes satisfied. The two new NuGet packages are a provider and a model-convention plugin for the already-mandated stack — not a new runtime, datastore, or major framework. In-memory SQLite in test projects only is explicitly allowed by the spec clarification and is not a system datastore.

**Post-Phase-1 re-check**: PASS — design ([research.md](research.md), [data-model.md](data-model.md), [contracts/configuration.md](contracts/configuration.md)) introduces no violations.

## Project Structure

### Documentation (this feature)

```text
specs/005-postgresql-migration/
├── plan.md                  # This file (/speckit-plan command output)
├── research.md              # Phase 0 output (/speckit-plan command)
├── data-model.md            # Phase 1 output (/speckit-plan command)
├── quickstart.md            # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── configuration.md     # Phase 1 output: config keys + startup behavior (REST API unchanged)
├── checklists/
│   └── requirements.md      # From /speckit-specify
└── tasks.md                 # Phase 2 output (/speckit-tasks command - NOT created by /speckit-plan)
```

### Source Code (repository root)

```text
src/ZSLabs.Stride.Api/
├── appsettings.json                         # MODIFIED: remove ConnectionStrings section
├── appsettings.Development.json             # MODIFIED: add ConnectionStrings:Stride (Npgsql, local password)
├── stride.db, stride.db-shm, stride.db-wal  # DELETED (git rm; confirm with user first)
└── Program.cs                               # No changes

src/ZSLabs.Stride.Persistence/
├── ZSLabs.Stride.Persistence.csproj         # MODIFIED: -Sqlite, +Npgsql.EntityFrameworkCore.PostgreSQL, +EFCore.NamingConventions
├── DependencyInjection.cs                   # MODIFIED: UseNpgsql + fail-fast on missing connection string
├── StrideDbContext.cs                       # MODIFIED: OnConfiguring → UseSnakeCaseNamingConvention; UTC write normalization
├── StrideDbContextFactory.cs                # MODIFIED: UseNpgsql() without connection string
├── AdminSeeder.cs                           # No changes
├── Configurations/
│   ├── CommentConfiguration.cs              # MODIFIED: drop table name; ck_comments_exactly_one_owner with portable SQL
│   ├── SpaceConfiguration.cs                # MODIFIED: drop ToTable("Spaces")
│   ├── SubtaskConfiguration.cs              # MODIFIED: drop ToTable("Subtasks")
│   ├── TaskItemConfiguration.cs             # MODIFIED: drop ToTable("Tasks")
│   └── UserConfiguration.cs                 # MODIFIED: drop ToTable("Users")
└── Migrations/
    ├── 20260709134017_InitialCreate*.cs     # DELETED
    ├── StrideDbContextModelSnapshot.cs      # REGENERATED
    └── <timestamp>_InitialCreate*.cs        # NEW (dotnet ef migrations add InitialCreate)

src/ZSLabs.Stride.App/                       # No changes
src/ZSLabs.Stride.Domain/                    # No changes
src/ZSLabs.Stride.Web/                       # No changes

tests/ZSLabs.Stride.Persistence.Tests/
├── ZSLabs.Stride.Persistence.Tests.csproj   # MODIFIED: +Microsoft.EntityFrameworkCore.Sqlite 10.0.12
└── StrideDbContextTests.cs                  # MODIFIED: "tasks" assertion; NEW snake_case, check-constraint, UTC-normalization tests

tests/ZSLabs.Stride.App.Tests/
└── ZSLabs.Stride.App.Tests.csproj           # MODIFIED: +Microsoft.EntityFrameworkCore.Sqlite 10.0.12 (test code unchanged)
```

**Structure Decision**: Existing layered layout retained. All changes are confined to `ZSLabs.Stride.Persistence`, API configuration files, two test projects, and removal of the tracked SQLite db files. `.gitignore` is not changed. App, Domain, Api code, and Web are untouched.

## Implementation Approach (ordered)

1. **Packages** — Persistence: remove Sqlite, add Npgsql 10.0.3 + EFCore.NamingConventions 10.0.1. Tests (Persistence, App): add Sqlite 10.0.12.
2. **Model** — `StrideDbContext.OnConfiguring` → `optionsBuilder.UseSnakeCaseNamingConvention()`; write-side UTC normalization in both converters ([R4](research.md#r4-datetime-mapping-and-utc-guarantees)); remove explicit table names; portable check constraint ([R2](research.md#r2-snake_case-naming), [R3](research.md#r3-check-constraint-portability)).
3. **Registration** — `AddPersistence`: guard missing connection string, `UseNpgsql(connectionString, npgsql => npgsql.MigrationsAssembly(...))`. Factory: `UseNpgsql()`.
4. **Configuration** — move the connection string to `appsettings.Development.json` per [contracts/configuration.md](contracts/configuration.md).
5. **Migrations** — delete old files; `dotnet ef migrations add InitialCreate --project src/ZSLabs.Stride.Persistence`; review generated types/names against [data-model.md](data-model.md).
6. **Tests** — update/add Persistence tests; run all unit tests with coverage.
7. **Cleanup** — `git rm` tracked `stride.db*` (after user confirmation; no `.gitignore` changes), verify no unused usings/packages.
8. **Validate** — execute [quickstart.md](quickstart.md) steps 1–7, including browser checks.

## Complexity Tracking

No constitutional violations; section intentionally empty.
