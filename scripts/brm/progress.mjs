import { steps, integrated } from "./catalog.mjs";
import { createProgress } from "../learning-progress.mjs";

export const {nextStep,authorized,record,view}=createProgress(steps,integrated,"brm");
