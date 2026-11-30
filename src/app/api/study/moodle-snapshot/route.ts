import { json } from "@/lib/api";
import { requireDb } from "@/lib/api-db";
import { applyMoodleSnapshot } from "@/lib/data/study";
import { saveSettings } from "@/lib/data/repository";
import { MOODLE_SNAPSHOT } from "@/lib/study/moodle-snapshot";
import { STUDY_TEMPLATES } from "@/lib/study/templates";

/** Aplica los datos del aula virtual (estado de los tests, consultas del grupo, links). */
export async function POST() {
  const { db, res } = requireDb();
  if (!db) return res;
  const result = await applyMoodleSnapshot(db, MOODLE_SNAPSHOT, STUDY_TEMPLATES[0]);
  await saveSettings(db, { moodleSnapshotAt: MOODLE_SNAPSHOT.version });
  return json(result);
}
