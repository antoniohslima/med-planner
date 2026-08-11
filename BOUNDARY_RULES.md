# Boundary Rules — read before any PR

1. `src/engine/` is a PURE ZONE. Zero imports from outside it. No database,
   no HTTP, no clock, no environment variables.

2. `src/modules/` holds all business logic. No module reads another
   module's tables — communicate through interfaces.

3. `src/app/api/` holds ~10-line adapters: validate input with Zod,
   call the module's service, serialize the response.

4. No React component and no route touches the database directly.

5. The engine receives a typed Snapshot and returns a GeneratedPlan.
   If it needs new data, the Snapshot gains a field — never pass
   a repository or accessor function to the engine.

6. Read NAMING_CONVENTIONS.md before creating any type, variable,
   table, or file. No abbreviations for domain concepts.

7. NO COMMENTS IN ANY WAY
