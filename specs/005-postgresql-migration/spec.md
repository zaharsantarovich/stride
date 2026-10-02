# Feature Specification: Migrate Database from SQLite to PostgreSQL

**Feature Branch**: `005-postgresql-migration`

**Created**: 2026-09-30

**Status**: Draft

**Input**: User description: "The project currently uses SQLite as its database. I want to migrate to PostgreSQL. There is no need to migrate the existing data. I only want to migrate the database schema and tables. The admin user should still be seeded as it is currently. No changes are required to the seeding process. The PostgreSQL engine is already installed locally. The "stride" role has been created and has permission to log in and create databases."

## Clarifications

### Session 2026-09-30

- Q: Which database should the automated unit tests use after the migration to PostgreSQL? → A: Keep in-memory SQLite for unit tests only; SQLite is removed from the application runtime.
- Q: Where should the local PostgreSQL connection string (including the `stride` role password) be stored? → A: Committed in `appsettings.Development.json`; base `appsettings.json` contains no connection string.
- Q: Should PostgreSQL table and column names keep the current PascalCase naming or switch to snake_case? → A: snake_case in the database (e.g., `users`, `created_at`) while C# code keeps PascalCase, applied automatically via the EFCore.NamingConventions package.
- Q: What exact name should the application use for the PostgreSQL database it creates? → A: Lowercase `stride` for both the database name and the login role.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Application runs on PostgreSQL with a fresh schema (Priority: P1)

A developer starts the Stride application locally. On startup, the application connects to the locally installed PostgreSQL server using the `stride` role, creates the `stride` database if it does not yet exist, and brings the schema up to date with all tables required by the application (users, spaces, tasks, subtasks, comments, and any related tables). The previous file-based SQLite database is no longer used.

**Why this priority**: This is the core of the feature. Without the application running against PostgreSQL, no other outcome is possible, and PostgreSQL is now the mandated system of record per the project constitution.

**Independent Test**: With an empty local PostgreSQL server (no `stride` database), start the application and confirm that the database and all expected tables are created and that the application reaches a healthy running state without errors.

**Acceptance Scenarios**:

1. **Given** a local PostgreSQL server where the `stride` role exists but no `stride` database exists, **When** the application starts, **Then** the `stride` database is created and all application tables are present with the same structure, keys, relationships, uniqueness rules, and delete behaviors as before, using snake_case table and column names.
2. **Given** the `stride` database already exists with an up-to-date schema, **When** the application starts again, **Then** startup succeeds without re-creating or altering existing tables and without errors.
3. **Given** the application is running on PostgreSQL, **When** the application is inspected for its data store, **Then** no SQLite database file is created or read.

---

### User Story 2 - Admin user is seeded automatically (Priority: P1)

After the schema is created on PostgreSQL, the existing seeding process runs exactly as it does today: if no admin user exists, a single admin user is created from the configured admin credentials. The administrator can then sign in with those credentials.

**Why this priority**: Because existing data is not migrated, the seeded admin account is the only way to access and administer a newly created database. Without it, the application is unusable.

**Independent Test**: Start the application against a fresh PostgreSQL database, then sign in with Username "admin" and Password "ChangeMe123!" and confirm access to admin functionality.

**Acceptance Scenarios**:

1. **Given** a freshly created PostgreSQL database with no users, **When** the application starts, **Then** exactly one admin user is created using the configured admin username, password, and email.
2. **Given** an admin user already exists in the database, **When** the application restarts, **Then** no additional admin user is created.
3. **Given** the admin user has been seeded, **When** the administrator signs in with the configured credentials, **Then** sign-in succeeds.

---

### User Story 3 - All existing features work unchanged on PostgreSQL (Priority: P2)

Users continue to use every existing capability — signing in, managing users (admin), creating and managing spaces, tasks, subtasks, and comments — with identical behavior, validation, and results as when the application ran on SQLite.

**Why this priority**: The migration must be invisible to end users. Any behavioral regression (e.g., broken uniqueness rules, broken cascading deletes, incorrect date/time values) would reduce trust and usability.

**Independent Test**: On a fresh PostgreSQL database, sign in as admin, create a regular user, sign in as that user, create a space, task, subtask, and comments, edit and delete them, and confirm all operations behave as they did before the migration.

**Acceptance Scenarios**:

1. **Given** the application runs on PostgreSQL, **When** a user creates, edits, and deletes spaces, tasks, subtasks, and comments, **Then** all operations succeed and data is persisted and retrieved correctly.
2. **Given** a space with tasks, subtasks, and comments, **When** the space is deleted, **Then** all related tasks, subtasks, and comments are removed, as before.
3. **Given** a user with a given username already exists, **When** another user is created with the same username, **Then** the operation is rejected, as before.
4. **Given** a record is saved with a date/time value, **When** it is read back and displayed, **Then** the value represents the same moment in time (stored as UTC, displayed in local time) as before.

---

### Edge Cases

- What happens when the PostgreSQL server is not running or unreachable at startup? The application fails to start with a clear error indicating the database could not be reached; it does not silently fall back to SQLite.
- What happens when the `stride` role credentials are incorrect? The application fails to start with a clear authentication-related error.
- What happens when the application starts outside the Development environment with no connection string configured? The application fails to start with a clear error that the connection string is missing.
- What happens when the `stride` database already exists but is empty (no tables)? The schema is created in it and the admin user is seeded.
- What happens when a leftover SQLite database file (e.g., `stride.db`) exists in the project? It is ignored; its data is not imported.
- How are date/time values handled given PostgreSQL's stricter date/time typing? All date/time values continue to be stored as UTC and returned as UTC without errors on save or read.
- How are case-sensitive comparisons (e.g., username uniqueness, sign-in lookup) handled? Behavior remains the same as it is today for existing features.
- How are lists sorted by text (e.g., users by username, spaces by name) when values differ only in letter case? PostgreSQL's default collation orders them linguistically instead of by byte value as SQLite did; this change in display order is accepted and is not considered a regression.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The system MUST use PostgreSQL as its only data store; SQLite MUST no longer be used by the running application.
- **FR-002**: The system MUST connect to the locally installed PostgreSQL server using the existing `stride` role (lowercase).
- **FR-003**: The system MUST create the database named `stride` (lowercase) on startup if it does not already exist, relying on the `stride` role's permission to create databases.
- **FR-004**: The system MUST create all application tables on PostgreSQL with the same entities, columns, keys, relationships, uniqueness constraints, required/optional fields, and delete behaviors as the current schema. All database identifiers (tables, columns, keys, indexes, constraints) MUST use snake_case naming (e.g., `users`, `created_at`), applied automatically by a naming convention (EFCore.NamingConventions) rather than per-property mapping; C# entity and property names remain PascalCase and unchanged.
- **FR-005**: Schema creation and all future schema changes MUST be applied through versioned, repeatable schema migrations; the schema migration history MUST be re-baselined for PostgreSQL so a new database can be built from scratch.
- **FR-006**: The system MUST NOT migrate or import any existing data from the SQLite database.
- **FR-007**: The system MUST seed the admin user using the existing seeding process and existing admin configuration, without changes to seeding behavior (seed only if no admin exists).
- **FR-008**: All existing user-facing features (authentication, user management, spaces, tasks, subtasks, comments) MUST behave identically after the migration, except for the accepted ordering of text-sorted lists described in Edge Cases.
- **FR-009**: Date/time values MUST continue to be stored and returned as UTC.
- **FR-010**: The database connection string MUST be supplied through application configuration. The local PostgreSQL connection string (including the `stride` role password) MUST be committed only in the Development-environment settings (`appsettings.Development.json`); the base settings (`appsettings.json`) MUST NOT contain a connection string.
- **FR-011**: The system MUST fail fast with a clear error message at startup if the database cannot be reached or authentication fails.
- **FR-012**: All automated tests MUST pass after the migration, and aggregate unit-test line coverage MUST remain at or above 80%. Unit tests MUST continue to use in-memory SQLite and MUST NOT require a running PostgreSQL server.
- **FR-013**: SQLite-specific artifacts that are no longer needed by the application (dependencies of application projects, configuration, schema history, database file references) MUST be removed; SQLite MAY remain only as a test-project dependency for in-memory unit tests.

### Key Entities *(include if feature involves data)*

- **User**: An account that can sign in; has a unique username, password hash, optional email, role (Admin or Regular), and creation timestamp. The admin user is seeded on startup.
- **Space**: A named container for tasks with a unique key, owned by a user; deleting a space removes its tasks, subtasks, and comments.
- **Task**: A work item within a space with title, description, status, priority, assignee, dates, and audit timestamps.
- **Subtask**: A child work item of a task with its own title, description, status, assignee, and dates.
- **Comment**: A text note attached to either a task or a subtask, authored by a user.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Starting the application against a local PostgreSQL server with no `stride` database results in a fully created schema and a seeded admin user in 100% of attempts, with no manual database setup steps beyond the pre-existing `stride` role.
- **SC-002**: The administrator can sign in with the configured admin credentials within 1 minute of first application startup on a fresh database.
- **SC-003**: 100% of existing automated tests pass after the migration, and aggregate unit-test line coverage remains at or above 80%.
- **SC-004**: 100% of existing user-facing flows (sign-in, user management, spaces, tasks, subtasks, comments) complete successfully in manual end-to-end verification with no behavioral differences from before, other than the accepted text sort order described in Edge Cases.
- **SC-005**: Zero references to SQLite remain in the application's runtime configuration and application-project dependencies (test projects excluded).
- **SC-006**: Restarting the application against an already-initialized database produces no duplicate admin users and no schema errors.

## Assumptions

- The PostgreSQL server runs locally on the default host (`localhost`) and default port (5432).
- The database name is `stride` (lowercase, matching the lowercase `stride` login role), created by the application on first run.
- The password for the `stride` role is known to the developer and is committed in the Development-environment settings only; this is acceptable because it is used solely for local development (per the constitution).
- The existing SQLite database file and its data (including the locally created regular user "a") are discarded; the regular user "a" must be re-created manually (e.g., by the admin) if needed, since only the admin user is seeded.
- The current SQLite-based schema migration history can be replaced by a new initial migration for PostgreSQL, since no existing data or deployed databases need to be upgraded.
- Automated unit tests that exercise the database continue to use in-memory SQLite, validating the same behaviors (uniqueness, cascading deletes, mappings); PostgreSQL-specific behavior is verified through manual end-to-end checks (SC-004).
- No production or shared environments exist yet that require a coordinated cutover.
- No changes to the frontend are required.
