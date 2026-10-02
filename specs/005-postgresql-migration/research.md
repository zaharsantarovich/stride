# Research: Migrate Database from SQLite to PostgreSQL

**Feature**: `005-postgresql-migration` | **Date**: 2026-10-02 | **Plan**: [plan.md](plan.md)

All Technical Context unknowns are resolved below. No `NEEDS CLARIFICATION` items remain.

## Current State (baseline)

| Area | Current implementation |
|------|------------------------|
| Provider | `Microsoft.EntityFrameworkCore.Sqlite` 10.0.12 in `ZSLabs.Stride.Persistence` |
| Runtime registration | `DependencyInjection.AddPersistence` → `UseSqlite(connectionString, ...MigrationsAssembly(...))` |
| Design-time | `StrideDbContextFactory` → `UseSqlite("Data Source=stride.db")` |
| Configuration | `appsettings.json` → `ConnectionStrings:Stride = "Data Source=stride.db"`; `appsettings.Development.json` has no connection string |
| Migrations | Single SQLite migration `20260709134017_InitialCreate` + snapshot (`TEXT`/`INTEGER` column types, `Sqlite:Autoincrement`) |
| Table names | Explicit `ToTable("Users" / "Spaces" / "Tasks" / "Subtasks" / "Comments")` in configurations |
| Check constraint | `CK_Comments_ExactlyOneOwner` with SQL using `[TaskId]`/`[SubtaskId]` (bracket quoting, SQLite/SQL Server only) |
| Date/time | Global `ConfigureConventions` converters: write pass-through, read `SpecifyKind(Utc)` |
| Startup | `Program.cs` → `SeedAdminUserAsync` → `Database.MigrateAsync()` then seed admin if none exists |
| Raw SQL | None |
| Tests | App.Tests + Persistence.Tests build `StrideDbContext` with in-memory `SqliteConnection` + `EnsureCreatedAsync`; SQLite package flows transitively from Persistence |
| Repo artifacts | `src/ZSLabs.Stride.Api/stride.db`, `stride.db-shm`, `stride.db-wal` are **tracked in git** |
| Local server | Windows service `postgresql-x64-18` (PostgreSQL 18) running on `localhost:5432`; `dotnet-ef` 10.0.9 installed globally |

## R1. PostgreSQL EF Core provider

- **Decision**: `Npgsql.EntityFrameworkCore.PostgreSQL` **10.0.3** (latest stable) in `ZSLabs.Stride.Persistence`; remove `Microsoft.EntityFrameworkCore.Sqlite` from it.
- **Rationale**: Official, actively maintained EF Core provider for PostgreSQL with full migrations support; v10 targets EF Core 10 / .NET 10 matching the existing stack (EF Core 10.0.12 via `Microsoft.EntityFrameworkCore.Design`). Mandated by Constitution V.
- **Alternatives considered**: Devart dotConnect (commercial, unnecessary); raw `Npgsql` ADO.NET (violates Constitution V — EF Core must be the single data-access layer).

## R2. snake_case naming

- **Decision**: `EFCore.NamingConventions` **10.0.1** (latest stable), enabled with `UseSnakeCaseNamingConvention()` inside `StrideDbContext.OnConfiguring`. Remove the explicit `ToTable("...")` names from all five configurations so table names derive from the `DbSet` property names (`Users`→`users`, `Spaces`→`spaces`, `Tasks`→`tasks`, `Subtasks`→`subtasks`, `Comments`→`comments`). The Comments configuration keeps a name-less `ToTable(t => t.HasCheckConstraint(...))` overload for the check constraint.
- **Rationale**:
  - Placing the convention in `OnConfiguring` makes it a property of the model itself, so runtime (Npgsql), design-time (migrations), and unit tests (in-memory SQLite) all build the *same* model without each caller remembering to opt in. This keeps test-time column names identical to PostgreSQL, which matters for the raw check-constraint SQL.
  - Explicitly configured names have a higher configuration source than the naming convention and would remain PascalCase; removing them lets the convention apply uniformly (FR-004 "applied automatically ... rather than per-property mapping"). The `DbSet` name `Tasks` already yields `tasks`, preserving the intent of the existing `TaskItem` → `Tasks` mapping.
- **Alternatives considered**: Calling `UseSnakeCaseNamingConvention()` in `AddPersistence` and in every test `CreateContext` (duplicated in 7+ places, easy to drift); manual `HasColumnName`/`ToTable` snake_case (explicitly rejected by FR-004); keeping PascalCase quoted identifiers (rejected in spec clarification).

## R3. Check constraint portability

- **Decision**: Rename to `ck_comments_exactly_one_owner` and rewrite SQL with ANSI double-quoted snake_case identifiers:
  `("task_id" IS NOT NULL AND "subtask_id" IS NULL) OR ("task_id" IS NULL AND "subtask_id" IS NOT NULL)`.
- **Rationale**: Square brackets are invalid in PostgreSQL. Double-quoted identifiers are valid in both PostgreSQL and SQLite, so the same model works in production and in in-memory SQLite unit tests (R2 guarantees identical column names). An explicit snake_case constraint name is stable regardless of whether the naming plugin rewrites constraint names.
- **Alternatives considered**: Unquoted identifiers (also works, but quoting is explicit and safe against reserved words); provider-conditional SQL (`Database.IsNpgsql()`) — unnecessary complexity.

## R4. Date/time mapping and UTC guarantees

- **Decision**: Use Npgsql's default mapping `DateTime` → `timestamp with time zone`. Keep the global converters in `StrideDbContext.ConfigureConventions`, but make the **write** side normalize to UTC: `Unspecified` → `DateTime.SpecifyKind(value, Utc)`; `Local` → `ToUniversalTime()`; `Utc` unchanged. Read side stays `SpecifyKind(Utc)`.
- **Rationale**: Npgsql 6+ throws when writing a `DateTime` whose `Kind` is not `Utc` to `timestamptz`. All service code uses `DateTime.UtcNow`, and the web client sends `toISOString()` (`Z` suffix → `Kind=Utc`), but API clients may post offset-less values (e.g. `"2026-10-05T00:00:00"`) for `DueDate`, which System.Text.Json deserializes as `Unspecified`. SQLite currently stores such values as-is and reads them back as UTC; treating `Unspecified` as UTC preserves that exact behavior (FR-008, FR-009) while preventing PostgreSQL write errors. `timestamptz` stores an absolute instant, matching "stored as UTC".
- **Note**: PostgreSQL timestamps have microsecond precision (vs .NET 100 ns ticks). No feature depends on sub-microsecond precision.
- **Alternatives considered**: `Npgsql.EnableLegacyTimestampBehavior` (deprecated legacy switch, global side effects); `timestamp without time zone` columns (loses instant semantics, contradicts UTC requirement); switching entities to `DateTimeOffset` (entity/contract churn beyond scope, FR-008).

## R5. Database creation and schema application at startup

- **Decision**: Keep `AdminSeeder.SeedAdminUserAsync` unchanged; its `Database.MigrateAsync()` call creates the `stride` database when absent and applies migrations.
- **Rationale**: Npgsql's database creator connects to the `postgres` maintenance database and issues `CREATE DATABASE` when the target does not exist; the `stride` role has `CREATEDB` (spec input). Re-running on an up-to-date database is a no-op (US1-AS2, SC-006). EF Core 10 serializes concurrent migrators via a PostgreSQL advisory lock. Seeding logic is untouched (FR-007).
- **Alternatives considered**: `EnsureCreated()` (bypasses migrations — violates Constitution V/FR-005); a separate SQL bootstrap script (manual step, violates SC-001).

## R6. Migration history re-baseline

- **Decision**: Delete the existing `Migrations/` contents (`20260709134017_InitialCreate*.cs`, `StrideDbContextModelSnapshot.cs`) and generate a fresh `InitialCreate` with `dotnet ef migrations add InitialCreate --project src/ZSLabs.Stride.Persistence` after all model changes (R2–R4) are in place.
- **Rationale**: The SQLite migration contains provider-specific column types and annotations that are invalid on PostgreSQL. No deployed databases or data need upgrading (spec assumptions, FR-006), so a clean baseline is the simplest repeatable path (FR-005). Generating after model changes avoids EF Core 10's `PendingModelChangesWarning` (which fails `MigrateAsync`).
- **Alternatives considered**: Hand-editing the SQLite migration (error-prone); keeping SQLite migrations alongside a second provider-specific assembly (SQLite is no longer a runtime target).

## R7. Design-time factory

- **Decision**: Keep `StrideDbContextFactory`, switching it to `UseNpgsql()` **without** a connection string.
- **Rationale**: `migrations add` only needs the provider to build the model; it never opens a connection. This avoids duplicating the password in code and keeps the factory decoupled from API configuration. (Applying migrations happens at app startup per R5; `dotnet ef database update` is not part of the workflow.)
- **Alternatives considered**: Reading `appsettings.Development.json` from the Api project in the factory (cross-project path coupling); removing the factory and using `--startup-project src/ZSLabs.Stride.Api` (works, but every `dotnet ef` invocation would then build and partially boot the API host).

## R8. Connection string configuration and fail-fast behavior

- **Decision**:
  - `appsettings.Development.json` gains `ConnectionStrings:Stride = "Host=localhost;Port=5432;Database=stride;Username=stride;Password=stride_local_only_password"`.
  - `appsettings.json` drops the `ConnectionStrings` section entirely.
  - `AddPersistence` throws `InvalidOperationException("Connection string 'Stride' is not configured.")` when the value is null/whitespace.
  - Unreachable server / bad credentials surface as the Npgsql exception thrown from `MigrateAsync` during startup (e.g. `NpgsqlException: Failed to connect to 127.0.0.1:5432`, `PostgresException 28P01: password authentication failed for user "stride"`), terminating the process before `app.Run()`.
- **Rationale**: Matches spec clarification and FR-010; Constitution V permits committed passwords for local-development-only connection strings. Npgsql error messages are already specific and actionable (FR-011); no retry or fallback logic is added, so there is no silent fallback to SQLite. A missing connection string otherwise yields a vaguer Npgsql error later, so an explicit guard is added at registration time.
- **Alternatives considered**: User secrets (rejected in spec clarification); `EnableRetryOnFailure` (delays the fail-fast signal locally; not needed for a local single-node server).

## R9. Unit tests remain on in-memory SQLite

- **Decision**: Add `Microsoft.EntityFrameworkCore.Sqlite` **10.0.12** (latest stable, matching EF Core version) as a direct `PackageReference` to `ZSLabs.Stride.Persistence.Tests` and `ZSLabs.Stride.App.Tests` (it previously flowed transitively from Persistence). Test code keeps `UseSqlite(connection)`; snake_case comes from `OnConfiguring` automatically.
- **Updates to existing tests**: `StrideDbContextTests.TaskItemMapping_UsesExistingTasksTable` must assert `"tasks"`. Add tests for: snake_case column naming (e.g. `User.CreatedAt` → `created_at`), check constraint rejecting a comment with both/neither owner, and the UTC write normalization for `Unspecified`/`Local` kinds.
- **Rationale**: Spec clarification and FR-012/FR-013 (SQLite allowed only as a test dependency). Tests must not require a running PostgreSQL server.
- **Alternatives considered**: Testcontainers/real PostgreSQL in tests (rejected by spec); EF InMemory provider (does not enforce constraints).

## R10. String comparison and ordering semantics

- **Decision**: No collation configuration; accept PostgreSQL's default database collation.
- **Rationale**: Equality and unique indexes are case-sensitive in both SQLite (`BINARY`) and PostgreSQL (deterministic default collation), so username/space-key uniqueness and sign-in lookup behave identically. The only observable difference is `ORDER BY` on `users.username` (UserService) and `spaces.name` (SpaceService) for mixed-case values: PostgreSQL sorts linguistically, SQLite by byte value. This affects only list display order, not correctness, and is the more natural order for users. No service uses `LIKE`, `ToLower`, or `StringComparison` inside queries.
- **Alternatives considered**: `modelBuilder.UseCollation("C")` / per-column `"C"` collation to replicate byte ordering (adds provider-specific config for a cosmetic difference).

## R11. Removing SQLite artifacts from the repository

- **Decision**: `git rm` the tracked `src/ZSLabs.Stride.Api/stride.db`, `stride.db-shm`, `stride.db-wal`. Do **not** add SQLite file patterns to `.gitignore` (user instruction). Leave the SQLite references in historical spec documents (`specs/001`–`004`) untouched.
- **Rationale**: FR-013/SC-005 (no SQLite artifacts in application runtime); data is intentionally discarded (FR-006). Historical specs describe past features and are not runtime artifacts.
- **Note**: File deletion is destructive to local data — confirm with the user during implementation before removing.
- **Alternatives considered**: Leaving the file tracked but unused (violates FR-013, confuses future contributors).

## R12. Coverage

- **Decision**: No change to `coverage.runsettings`; it already excludes `**/Migrations/*.cs`, `DependencyInjection`, and `StrideDbContextFactory`.
- **Rationale**: The regenerated migration remains excluded by path; new converter/naming/constraint tests keep `StrideDbContext` covered. Last verified aggregate: 84.73% (≥ 80% target, FR-012).
