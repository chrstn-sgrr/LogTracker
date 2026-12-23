import type {
  Session,
  SessionExercise,
  TemplateExercise,
  TemplateWorkout,
} from "./types";

/** Replace one session; every other session keeps its identity. */
export function updateSession(
  sessions: Session[],
  sessionId: string,
  fn: (session: Session) => Session,
): Session[] {
  return sessions.map((s) => (s.id === sessionId ? fn(s) : s));
}

/** Replace one exercise entry inside one session. */
export function updateSessionEntry(
  sessions: Session[],
  sessionId: string,
  entryId: string,
  fn: (entry: SessionExercise) => SessionExercise,
): Session[] {
  return updateSession(sessions, sessionId, (session) => ({
    ...session,
    exercises: session.exercises.map((e) => (e.id === entryId ? fn(e) : e)),
  }));
}

/** Replace one routine day. */
export function updateTemplate(
  templates: TemplateWorkout[],
  templateId: string,
  fn: (template: TemplateWorkout) => TemplateWorkout,
): TemplateWorkout[] {
  return templates.map((w) => (w.id === templateId ? fn(w) : w));
}

/** Replace one exercise entry inside one routine day. */
export function updateTemplateEntry(
  templates: TemplateWorkout[],
  templateId: string,
  entryId: string,
  fn: (entry: TemplateExercise) => TemplateExercise,
): TemplateWorkout[] {
  return updateTemplate(templates, templateId, (template) => ({
    ...template,
    exercises: template.exercises.map((e) => (e.id === entryId ? fn(e) : e)),
  }));
}
