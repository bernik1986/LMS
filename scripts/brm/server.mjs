import * as catalog from "./catalog.mjs";
import { nextStep } from "./progress.mjs";
import { createPlayer } from "../learning-player.mjs";
export { integrated, COURSE_ID, steps } from "./catalog.mjs";
export { authorized, nextStep, record, view } from "./progress.mjs";
export const label="BRM";
export const {report,assessment,serve,paper}=createPlayer(catalog,nextStep,label,new URL("../../data/brm/",import.meta.url));

export function panel(assignment) {
  const count=nextStep(assignment);
  return `<article class="panel stack">
    <span class="eyebrow">C08 · Bridge operations · English</span>
    <h2>Bridge Team and Resource Management</h2>
    <p>10 modules · 3 h 40 min · 24 videos with English captions · 10 exercises · 10 knowledge checks</p>
    <p class="muted">${count} of 44 required activities complete. Watch at least 90% of each video to unlock the next activity. Progress is saved to your account.</p>
    <div><a class="button" href="/dashboard/courses/${encodeURIComponent(assignment.id)}/learn/">${count===44?"Review modules":assignment.startedAt?"Continue learning":"Start learning"}</a></div>
  </article>`;
}
