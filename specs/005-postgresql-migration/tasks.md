---

description: "Task list for migrating the database from SQLite to PostgreSQL"
---

# Tasks: Migrate Database from SQLite to PostgreSQL

**Input**: Design documents from `/specs/005-postgresql-migration/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md), [data-model.md](data-model.md), [contracts/configuration.md](contracts/configuration.md), [quickstart.md](quickstart.md)

**Tests**: Included. Constitution II (Test Discipline) requires unit tests with every feature, and plan.md/research.md R9 define the specific Persistence tests to update and add. Unit tests MUST keep using in-memory SQLite and MUST NOT require PostgreSQL (FR-012).

**Organization**: Tasks are grouped by user story so each story can be implemented and validated independently.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1, US2, US3)
- Exact file paths are included in every description

## Path Conventions

- Backend source: `src/ZSLabs.Stride.<Project>/`
- Unit tests: `tests/ZSLabs.Stride.<Project>.Tests/`
- No changes in `src/ZSLabs.Stride.App/`, `src/ZSLabs.Stride.Domain/`, `src/ZSLabs.Stride.Web/`, or `src/ZSLabs.Stride.Api/Program.cs`

---

## Phase 1: Setup (Package References)

**Purpose**: Swap the EF Core provider and keep SQLite available to test projects only (research R1, R2, R9)

> Note: After T001 the solution does not compile until T004 and T005 are done (both call `UseSqlite`). Complete Phase 1 and Phase 2 together.

- [ ] T001 In src/ZSLabs.Stride.Persistence/ZSLabs.Stride.Persistence.csproj remove the `Microsoft.EntityFrameworkCore.Sqlite` `PackageReference` and add `Npgsql.EntityFrameworkCore.PostgreSQL` `10.0.3` and `EFCore.NamingConventions` `10.0.1` (re-check each is still the latest stable version on NuGet before adding; keep the existing `Microsoft.EntityFrameworkCore.Design` reference unchanged)
- [ ] T002 [P] Add a direct `PackageReference` to `Microsoft.EntityFrameworkCore.Sqlite` `10.0.12` (match the EF Core version used by the solution; confirm latest stable 10.0.x) in tests/ZSLabs.Stride.Persistence.Tests/ZSLabs.Stride.Persistence.Tests.csproj
- [ ] T003 [P] Add a direct `PackageReference` to `Microsoft.EntityFrameworkCore.Sqlite` `10.0.12` (same version as T002) in tests/ZSLabs.Stride.App.Tests/ZSLabs.Stride.App.Tests.csproj; test code in this project stays unchanged

---

## Phase 2: Foundational (Provider Registration & Final Model Shape)

**Purpose**: Make the solution compile on Npgsql and finalize the EF Core model (snake_case, table names, portable check constraint). The new `InitialCreate` migration (US1) MUST be generated only after this phase, to avoid EF Core 10's `PendingModelChangesWarning` at `MigrateAsync`.

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [ ] T004 Update `AddPersistence` in src/ZSLabs.Stride.Persistence/DependencyInjection.cs: read `configuration.GetConnectionString("Stride")`; if it is null or whitespace throw `new InvalidOperationException("Connection string 'Stride' is not configured.")`; replace `UseSqlite(...)` with `options.UseNpgsql(connectionString, npgsql => npgsql.MigrationsAssembly(typeof(StrideDbContext).Assembly.FullName))`. Do not add retry/fallback logic (research R8)
- [ ] T005 [P] Replace `optionsBuilder.UseSqlite("Data Source=stride.db")` with `optionsBuilder.UseNpgsql()` (no connection string — design-time model building only, research R7) in src/ZSLabs.Stride.Persistence/StrideDbContextFactory.cs
- [ ] T006 Override `OnConfiguring(DbContextOptionsBuilder optionsBuilder)` in src/ZSLabs.Stride.Persistence/StrideDbContext.cs and call `optionsBuilder.UseSnakeCaseNamingConvention()` so runtime, design-time, and in-memory SQLite tests all build the same snake_case model (research R2)
- [ ] T007 [P] Remove the explicit `builder.ToTable("Users")` call in src/ZSLabs.Stride.Persistence/Configurations/UserConfiguration.cs so the table name derives from the `DbSet` (`users`); keep all other mappings (unique index on `Username`, required fields) unchanged
- [ ] T008 [P] Remove the explicit `builder.ToTable("Spaces")` call in src/ZSLabs.Stride.Persistence/Configurations/SpaceConfiguration.cs (table becomes `spaces`); keep the unique `Key` index and `AuthorId` Restrict FK unchanged
- [ ] T009 [P] Remove the explicit `builder.ToTable("Tasks")` call in src/ZSLabs.Stride.Persistence/Configurations/TaskItemConfiguration.cs (table becomes `tasks` from `DbSet<TaskItem> Tasks`); keep relationships/delete behaviors unchanged
- [ ] T010 [P] Remove the explicit `builder.ToTable("Subtasks")` call in src/ZSLabs.Stride.Persistence/Configurations/SubtaskConfiguration.cs (table becomes `subtasks`); keep relationships/delete behaviors unchanged
- [ ] T011 [P] In src/ZSLabs.Stride.Persistence/Configurations/CommentConfiguration.cs replace `builder.ToTable("Comments", tableBuilder => ...)` with the name-less overload `builder.ToTable(tableBuilder => tableBuilder.HasCheckConstraint("ck_comments_exactly_one_owner", "(\"task_id\" IS NOT NULL AND \"subtask_id\" IS NULL) OR (\"task_id\" IS NULL AND \"subtask_id\" IS NOT NULL)"))` — i.e. SQL exactly `("task_id" IS NOT NULL AND "subtask_id" IS NULL) OR ("task_id" IS NULL AND "subtask_id" IS NOT NULL)` (research R3)
- [ ] T012 Update `TaskItemMapping_UsesExistingTasksTable` in tests/ZSLabs.Stride.Persistence.Tests/StrideDbContextTests.cs to assert `Assert.Equal("tasks", tableName)` (keep the `NotEqual` checks, adjusted to `"task_item"`/`"task_items"`), and rename the test to reflect the snake_case table (e.g. `TaskItemMapping_UsesSnakeCaseTasksTable`)
- [ ] T013 Build `Stride.slnx` and run all unit tests (`dotnet test Stride.slnx`); all existing tests in tests/ZSLabs.Stride.App.Tests and tests/ZSLabs.Stride.Persistence.Tests must pass on in-memory SQLite with the snake_case model

**Checkpoint**: Solution compiles on Npgsql, model is final, all existing unit tests green

---

## Phase 3: User Story 1 - Application runs on PostgreSQL with a fresh schema (Priority: P1) 🎯 MVP

**Goal**: On startup the API connects to local PostgreSQL as role `stride`, creates database `stride` if absent, and applies a re-baselined PostgreSQL `InitialCreate` migration producing snake_case tables `users`, `spaces`, `tasks`, `subtasks`, `comments` with the same keys, relationships, uniqueness rules, and delete behaviors as before. No SQLite file is used.

**Independent Test**: Run quickstart.md steps 3, 5, and 6 — with no `stride` database, start the API (`https` profile) and confirm via `psql` that all tables, snake_case columns, `timestamp with time zone` types, cascades, and `ck_comments_exactly_one_owner` exist; restart succeeds; fail-fast scenarios exit with clear errors.

### Tests for User Story 1

- [ ] T014 [US1] Add test `SnakeCaseNaming_EntityProperties_MapsToSnakeCaseColumns` in tests/ZSLabs.Stride.Persistence.Tests/StrideDbContextTests.cs asserting via `context.Model` that table names are `users`, `spaces`, `tasks`, `subtasks`, `comments` and that representative columns map to snake_case (e.g. `User.CreatedAt` → `created_at`, `User.PasswordHash` → `password_hash`, `TaskItem.SpaceId` → `space_id`, `Comment.SubtaskId` → `subtask_id`) using `StoreObjectIdentifier.Table(...)` + `GetColumnName(...)`
- [ ] T015 [US1] Add test `CommentCheckConstraint_BothOrNeitherOwner_RejectsInsert` in tests/ZSLabs.Stride.Persistence.Tests/StrideDbContextTests.cs: with `EnsureCreatedAsync` on in-memory SQLite, seed a user/space/task/subtask, then assert `DbUpdateException` when saving a `Comment` with both `TaskId` and `SubtaskId` set, and again (after `ChangeTracker.Clear()`) with neither set; also assert the model's check constraint on `Comment` is named `ck_comments_exactly_one_owner`

### Implementation for User Story 1

- [ ] T016 [US1] Add `"ConnectionStrings": { "Stride": "Host=localhost;Port=5432;Database=stride;Username=stride;Password=stride_local_only_password" }` to src/ZSLabs.Stride.Api/appsettings.Development.json (this is the ONLY committed location of the connection string — contracts/configuration.md)
- [ ] T017 [P] [US1] Remove the entire `ConnectionStrings` section (`"Stride": "Data Source=stride.db"`) from src/ZSLabs.Stride.Api/appsettings.json; leave the `Admin` section and all other settings unchanged
- [ ] T018 [US1] Delete the SQLite migration history: src/ZSLabs.Stride.Persistence/Migrations/20260709134017_InitialCreate.cs, src/ZSLabs.Stride.Persistence/Migrations/20260709134017_InitialCreate.Designer.cs, and src/ZSLabs.Stride.Persistence/Migrations/StrideDbContextModelSnapshot.cs (research R6)
- [ ] T019 [US1] Generate the PostgreSQL baseline by running `dotnet ef migrations add InitialCreate --project src/ZSLabs.Stride.Persistence` from the repo root, producing src/ZSLabs.Stride.Persistence/Migrations/<timestamp>_InitialCreate.cs, <timestamp>_InitialCreate.Designer.cs, and a regenerated StrideDbContextModelSnapshot.cs
- [ ] T020 [US1] Review the generated src/ZSLabs.Stride.Persistence/Migrations/<timestamp>_InitialCreate.cs against data-model.md: tables `users`, `spaces`, `tasks`, `subtasks`, `comments`; PKs `integer` with `NpgsqlValueGenerationStrategy.IdentityByDefaultColumn` named `pk_<table>`; enums as `integer`; strings as `text`; `is_public` as `boolean`; all `DateTime` columns `timestamp with time zone`; unique indexes `ix_users_username` and `ix_spaces_key`; FK delete behaviors — `spaces.author_id`, `tasks.author_id`, `tasks.assignee_id`, `subtasks.author_id`, `subtasks.assignee_id`, `comments.author_id` **Restrict**; `tasks.space_id`, `subtasks.task_id`, `comments.task_id`, `comments.subtask_id` **Cascade**; NOT NULL exactly as listed in data-model.md; check constraint `ck_comments_exactly_one_owner`; no `Sqlite:` annotations
- [ ] T021 [US1] Run tests (`dotnet test Stride.slnx`) to confirm T014/T015 pass and nothing regressed
- [ ] T022 [US1] Execute quickstart.md step 3 (drop `stride` DB, start `src/ZSLabs.Stride.Api` with `--launch-profile https` on https://localhost:7080, verify `\dt` and `\d comments` output), step 4 schema part (restart; `SELECT count(*) FROM "__EFMigrationsHistory";` returns `1`), step 5 (empty existing database), and step 6 (wrong password → `28P01`, port `5499` → connection error, Production with no connection string → `Connection string 'Stride' is not configured.`); confirm no `stride.db` file is created under src/ZSLabs.Stride.Api/

**Checkpoint**: API boots on PostgreSQL, creates database and schema from scratch, fails fast on bad configuration — MVP delivered

---

## Phase 4: User Story 2 - Admin user is seeded automatically (Priority: P1)

**Goal**: The unchanged `AdminSeeder` (`MigrateAsync` → seed admin if no `role = 0` user exists) creates exactly one admin from `Admin:Username`/`Admin:Password`/`Admin:Email`, and the admin can sign in.

**Independent Test**: Against a freshly created `stride` database, start the API, confirm exactly one admin row, sign in as `admin` / `ChangeMe123!`, restart and confirm no duplicate admin.

### Implementation for User Story 2

- [ ] T023 [US2] Confirm src/ZSLabs.Stride.Persistence/AdminSeeder.cs and src/ZSLabs.Stride.Api/Program.cs require no changes (FR-007): no provider-specific calls, admin lookup uses `UserRole.Admin`, `CreatedAt` set from `DateTime.UtcNow` (`Kind=Utc`, valid for `timestamptz`), `Admin` section still read from src/ZSLabs.Stride.Api/appsettings.json
- [ ] T024 [US2] Execute quickstart.md step 3 user check (`SELECT id, username, role FROM users;` → exactly one row `admin`, role `0`) and step 4 (restart API; `SELECT count(*) FROM users WHERE role = 0;` returns `1`)
- [ ] T025 [US2] Sign in as `admin` / `ChangeMe123!` against https://localhost:7080 (via the login request in src/ZSLabs.Stride.Api/ZSLabs.Stride.Api.http or the web UI) within 1 minute of first startup on a fresh database and confirm success and access to admin user management (SC-002, US2-AS3)

**Checkpoint**: Fresh PostgreSQL database is usable — admin seeded once and can sign in

---

## Phase 5: User Story 3 - All existing features work unchanged on PostgreSQL (Priority: P2)

**Goal**: Every existing flow (sign-in, user management, spaces, tasks, subtasks, comments) behaves identically, including uniqueness rules, cascading deletes, and UTC date/time round-tripping. Write-side UTC normalization prevents Npgsql `timestamptz` errors for non-UTC `DateTime` kinds (research R4).

**Independent Test**: Run quickstart.md step 7 — on a fresh database, sign in as admin, create user `a`, reject duplicate `a`, sign in as `a`, create/edit/delete space, task (with due date), subtask, and comments; verify dates display in local time; delete the space and confirm cascade via `psql`; check mobile (~390 px) and desktop (~1440 px) widths.

### Tests for User Story 3

- [ ] T026 [US3] Add test `DateTimeConversion_UnspecifiedAndLocalKinds_PersistsAsUtc` in tests/ZSLabs.Stride.Persistence.Tests/StrideDbContextTests.cs: write a `TaskItem` (with seeded user/space) whose `CreatedAt` is `DateTimeKind.Unspecified` and `DueDate` (nullable) is `DateTimeKind.Local`; read back in a new context and assert both are `DateTimeKind.Utc`, `CreatedAt` has the same ticks as the original unspecified value, and `DueDate` equals `original.ToUniversalTime()`; include a `null` `DueDate` case for the nullable converter

### Implementation for User Story 3

- [ ] T027 [US3] In src/ZSLabs.Stride.Persistence/StrideDbContext.cs change the **write** expression of `UtcDateTimeConverter` and `UtcNullableDateTimeConverter` to normalize to UTC: `Kind=Utc` unchanged, `Kind=Unspecified` → `DateTime.SpecifyKind(value, DateTimeKind.Utc)`, `Kind=Local` → `value.ToUniversalTime()` (nullable: `null` stays `null`); keep the read side `DateTime.SpecifyKind(value, DateTimeKind.Utc)` (data-model.md "Validation rules")
- [ ] T028 [US3] Run all unit tests (`dotnet test Stride.slnx`) — T026 plus the service tests in tests/ZSLabs.Stride.App.Tests/Services/ (uniqueness, cascades, CRUD) must pass on in-memory SQLite; if `dotnet ef migrations has-pending-model-changes --project src/ZSLabs.Stride.Persistence` reports changes after T027, regenerate the baseline per T018–T019 instead of adding a second migration
- [ ] T029 [US3] Execute quickstart.md step 7 end-to-end in the browser: start the API (`https` profile, https://localhost:7080) and the Vite dev server (`npm run dev` in src/ZSLabs.Stride.Web), sign in as `admin` / `ChangeMe123!`, create regular user `a` / `a`, attempt duplicate `a` (rejected), sign in as `a`, create/edit/delete a space, task with due date, subtask, and comments on both task and subtask; verify created/updated/due dates show the expected local time; delete the space and confirm via `psql` that its `tasks`, `subtasks`, `comments` rows are gone; check board and dialogs at ~390 px and ~1440 px widths

**Checkpoint**: All user stories functional — feature parity on PostgreSQL confirmed

---

## Phase 6: Polish & Cross-Cutting Concerns

**Purpose**: Remove SQLite artifacts, clean up, and run final validation

- [ ] T030 Ask the user for confirmation, then `git rm` the tracked SQLite files src/ZSLabs.Stride.Api/stride.db, src/ZSLabs.Stride.Api/stride.db-shm, and src/ZSLabs.Stride.Api/stride.db-wal (research R11); do NOT modify `.gitignore`
- [ ] T031 [P] Remove unused `using` directives and verify no unused package references remain in src/ZSLabs.Stride.Persistence/ (DependencyInjection.cs, StrideDbContext.cs, StrideDbContextFactory.cs, Configurations/*.cs, ZSLabs.Stride.Persistence.csproj) and in tests/ZSLabs.Stride.Persistence.Tests/StrideDbContextTests.cs
- [ ] T032 Run quickstart.md step 1 static checks — no `Sqlite`/`stride.db` matches in `src/**/*.csproj|*.cs|*.json` (excluding bin/obj/node_modules) and `git ls-files | Select-String 'stride\.db'` returns nothing (SC-005, FR-013)
- [ ] T033 Run quickstart.md step 2: `dotnet test Stride.slnx --settings coverage.runsettings --collect:"XPlat Code Coverage" --results-directory .coverage-results`; all tests pass without PostgreSQL and aggregate line coverage is ≥ 80% (SC-003, FR-012); `coverage.runsettings` stays unchanged (research R12)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies. Leaves the solution non-compiling until T004/T005.
- **Foundational (Phase 2)**: Depends on Phase 1 — BLOCKS all user stories (model must be final before migration generation).
- **US1 (Phase 3)**: Depends on Phase 2. Delivers the MVP.
- **US2 (Phase 4)**: Depends on US1 (seeding runs after `MigrateAsync`, which requires the connection string and the PostgreSQL migration). No code changes — validation only.
- **US3 (Phase 5)**: T026–T028 depend only on Phase 2 and can run in parallel with US1; T029 (E2E) depends on US1 and US2.
- **Polish (Phase 6)**: Depends on all user stories. T030 requires explicit user confirmation.

### User Story Dependencies

```mermaid
flowchart LR
    P1[Phase 1 Setup] --> P2[Phase 2 Foundational]
    P2 --> US1[US1 PostgreSQL schema - MVP]
    P2 --> US3a[US3 T026-T028 UTC normalization]
    US1 --> US2[US2 Admin seeding validation]
    US2 --> US3b[US3 T029 E2E parity]
    US3a --> US3b
    US3b --> Polish[Phase 6 Polish]
```

### Within Each Phase

- T001 before T004/T005 (packages before API usage)
- T006–T011 before T019 (final model before migration generation)
- T014/T015 and T026 share tests/ZSLabs.Stride.Persistence.Tests/StrideDbContextTests.cs with T012 — run sequentially
- T026 (test) before T027 (implementation); T006 and T027 both edit src/ZSLabs.Stride.Persistence/StrideDbContext.cs — sequential
- T016/T017 and T018–T020 before T022
- T018 → T019 → T020 strictly sequential

### Parallel Opportunities

- Phase 1: T002 ‖ T003 (after or alongside T001)
- Phase 2: T005 ‖ T007 ‖ T008 ‖ T009 ‖ T010 ‖ T011 (different files); T004 and T006 also touch distinct files
- Phase 3: T017 ‖ T016 (different appsettings files); T018 can proceed while T014/T015 are written
- Phase 5: T026–T028 can be done in parallel with Phase 3 implementation by a second developer (only conflict: StrideDbContextTests.cs — coordinate edits)
- Phase 6: T031 ‖ T030

---

## Parallel Example: Phase 2 (Foundational)

```text
Task: "Replace UseSqlite with UseNpgsql() in src/ZSLabs.Stride.Persistence/StrideDbContextFactory.cs"
Task: "Remove ToTable(\"Users\") in src/ZSLabs.Stride.Persistence/Configurations/UserConfiguration.cs"
Task: "Remove ToTable(\"Spaces\") in src/ZSLabs.Stride.Persistence/Configurations/SpaceConfiguration.cs"
Task: "Remove ToTable(\"Tasks\") in src/ZSLabs.Stride.Persistence/Configurations/TaskItemConfiguration.cs"
Task: "Remove ToTable(\"Subtasks\") in src/ZSLabs.Stride.Persistence/Configurations/SubtaskConfiguration.cs"
Task: "Rewrite check constraint in src/ZSLabs.Stride.Persistence/Configurations/CommentConfiguration.cs"
```

## Parallel Example: User Story 1

```text
Task: "Add ConnectionStrings:Stride to src/ZSLabs.Stride.Api/appsettings.Development.json"
Task: "Remove ConnectionStrings section from src/ZSLabs.Stride.Api/appsettings.json"
Task: "Delete SQLite migrations in src/ZSLabs.Stride.Persistence/Migrations/"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1 + Phase 2 together (solution compiles, model final, existing tests green)
2. Complete Phase 3 (US1): configuration, re-baselined migration, schema verified in PostgreSQL
3. **STOP and VALIDATE**: quickstart.md steps 3, 5, 6

### Incremental Delivery

1. Setup + Foundational → compiles on Npgsql
2. US1 → API boots on PostgreSQL with fresh schema (MVP)
3. US2 → admin seeded and can sign in (application usable)
4. US3 → UTC normalization + full E2E parity
5. Polish → SQLite artifacts removed, static checks, coverage ≥ 80%

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- No data migration (FR-006); the regular user `a` must be recreated manually (T029)
- Never add a SQLite fallback; startup failures must surface Npgsql errors directly (FR-011)
- The password-bearing connection string is committed only in appsettings.Development.json (Constitution V)
- Commit after each phase checkpoint
