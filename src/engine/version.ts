// Identifies the plan-composition engine that produced a GeneratedPlan.
// Persisted as day_plan.engine_version so historical plans stay reproducible
// when the algorithm evolves. Bump on any behavioral change to composePlan.
export const ENGINE_VERSION = "1.1.0";
