import type { ISODate } from "@/types/finance";
import type { BlockStatus, EventKind } from "./types";
import { MOODLE_SUMMARIES } from "./moodle-summaries";

/**
 * Lo que había en el aula virtual (moodle-ati.uns.edu.ar) el 30/11/2026: estado de los
 * cuestionarios, qué bloques están habilitados, horarios de consulta del grupo y fechas.
 * Se aplica con un botón sobre los cursos cargados (no pisa lo que marcaste a mano:
 * solo sube estados y agrega lo que falta).
 */
export interface SnapshotBlock {
  /** Nombre exacto del tema en la plantilla (o del tema nuevo que se agrega). */
  name: string;
  group?: string;
  detail?: string;
  status?: BlockStatus;
  completedOn?: ISODate;
  /** Nivel mínimo (no baja el que tengas). */
  minLevel?: number;
  target?: ISODate;
}

export interface SnapshotEvent {
  uid: string;
  kind: EventKind;
  title: string;
  date: ISODate;
  time?: string;
  place?: string;
  link?: string;
  notes?: string;
}

export interface SnapshotCourse {
  /** Nombre del curso en la app (el de la plantilla). */
  name: string;
  moodleName: string;
  notes: string;
  blocks: SnapshotBlock[];
  events: SnapshotEvent[];
  /** Exámenes de la plantilla cuya nota se actualiza (uid de la plantilla). */
  examUid: string;
  examNotes: string;
  /** Nota fija en el anotador con todo lo del aula (HTML). */
  note: { title: string; html: string };
  /** Resumen de cada tema visible (nombre del tema → HTML). Va como nota "Resumen · {tema}". */
  summaries?: Record<string, string>;
}

export interface MoodleSnapshot {
  takenOn: ISODate;
  /** Cambia cuando se agrega algo, así la tarjeta vuelve a ofrecer "Aplicar". */
  version: string;
  courses: SnapshotCourse[];
}

const M = "https://moodle-ati.uns.edu.ar/moodle";

const consulta = (prefix: string, course: string, group: string, place: string, link: string, dates: ISODate[]): SnapshotEvent[] =>
  dates.map((date) => ({
    uid: `${prefix}-${date}`,
    kind: "consulta" as const,
    title: `Consulta ${course} · ${group}`,
    date,
    time: "18:00",
    place,
    link,
    notes: "De 18 a 20 hs. El profe queda conectado mientras haya alumnos.",
  }));

const acpDetail = (n: number, page: number) => `Guía p. ${page} · Videos + guía del bloque · Test de Seguimiento ${n} (aprobás con 6/10)`;
const ACP_PAGES = [9, 14, 22, 38, 78, 86, 92, 97, 103, 111, 117, 126, 132, 141, 147];
const ACP_NAMES = [
  "Organización del curso",
  "Introducción a ACP",
  "Analizar y comprender el problema",
  "Construcción de la solución (5 estrategias)",
  "Verificación de la solución",
  "Problemas resueltos I",
  "Problemas propuestos I",
  "Problemas resueltos II",
  "Problemas propuestos II",
  "Problemas resueltos III",
  "Problemas propuestos III",
  "Problemas resueltos IV",
  "Problemas propuestos IV",
  "Problemas resueltos V",
  "Problemas propuestos V",
];
/** Tests aprobados en el aula (10/10 los cuatro). */
const ACP_PASSED: Record<number, ISODate> = { 1: "2026-10-08", 2: "2026-10-20", 3: "2026-10-28", 4: "2026-11-19" };

const MAT_QUIZ = "Cuestionarios del aula (aprobás con 8/10)";

export const MOODLE_SNAPSHOT: MoodleSnapshot = {
  takenOn: "2026-11-30",
  version: "2026-11-30.2",
  courses: [
    {
      name: "Matemática",
      moodleName: "MATEMÁTICA - PREPARACIÓN PARA ATI AUTOGESTIONADA",
      notes:
        "Aula: cada bloque se habilita al sacar 8/10 en el cuestionario de seguimiento del anterior. Al 30/11 el primero (Aritmética, 9 ejercicios) no estaba hecho, así que Álgebra, Funciones y Trigonometría seguían bloqueados en Moodle. Grupo de consulta M18, prof. Ftulis.",
      blocks: [
        { name: "Cuestionario 1 · Aritmética", group: MAT_QUIZ, detail: "9 ejercicios del bloque 1 · 8/10 habilita el bloque 2 en Moodle", status: "pendiente", target: "2026-12-03" },
        { name: "Cuestionario 2 · Álgebra", group: MAT_QUIZ, detail: "Se habilita al aprobar el 1 · 8/10 habilita el bloque 3", status: "pendiente", target: "2026-12-07" },
        { name: "Cuestionario 3 · Funciones", group: MAT_QUIZ, detail: "Se habilita al aprobar el 2 · 8/10 habilita el bloque 4", status: "pendiente", target: "2026-12-10" },
        { name: "Cuestionario 4 · Trigonometría", group: MAT_QUIZ, detail: "Se habilita al aprobar el 3 · 8/10 habilita el cierre del curso", status: "pendiente", target: "2026-12-13" },
      ],
      events: consulta(
        "moodle2026-mat-m18",
        "Matemática",
        "M18 (Ftulis)",
        "Zoom o Aula 25",
        `${M}/mod/resource/view.php?id=706`,
        ["2026-12-04", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-16"],
      ),
      summaries: MOODLE_SUMMARIES["Matemática"],
      examUid: "ati2026-examen-mat",
      examNotes: "El aula de Matemática no publica la fecha del examen (al 30/11). Las ATI rinden el 17 y el 18/12: confirmá el día, el horario y el aula en ati.diread.uns.edu.ar.",
      note: {
        title: "Matemática · lo que está en el aula",
        html: [
          "<h2>Cómo avanza el curso</h2>",
          "<p>Cada bloque se habilita cuando sacás <strong>8/10</strong> en el cuestionario de seguimiento del bloque anterior (se toma la nota más alta, podés reintentar).</p>",
          "<ul><li><p><strong>Bloque 1 · Aritmética</strong>: abierto. Videos, material teórico, ejercitación y el cuestionario de 9 ejercicios.</p></li>",
          "<li><p><strong>Bloque 2 · Álgebra</strong>: bloqueado hasta aprobar el cuestionario 1.</p></li>",
          "<li><p><strong>Bloque 3 · Funciones</strong>: bloqueado hasta aprobar el 2.</p></li>",
          "<li><p><strong>Bloque 4 · Trigonometría</strong>: bloqueado hasta aprobar el 3.</p></li>",
          "<li><p><strong>Cierre del curso</strong>: se abre con el 4.</p></li></ul>",
          "<h2>Consultas · grupo M18 (prof. Ftulis)</h2>",
          "<p>De 18 a 20 hs, por Zoom o en el Aula 25: vie 4/12, mié 9/12, jue 10/12, vie 11/12, lun 14/12 y mié 16/12.</p>",
          "<p>Foro de consulta del grupo para preguntas escritas.</p>",
          "<h2>Links</h2>",
          `<ul><li><p><a href="${M}/course/view.php?id=14">Aula de Matemática</a></p></li>`,
          `<li><p><a href="${M}/mod/resource/view.php?id=159">Cuadernillo Matemática 2026</a> (147 pág.)</p></li>`,
          `<li><p><a href="${M}/mod/quiz/view.php?id=164">Cuestionario 1 · Aritmética</a></p></li>`,
          `<li><p><a href="${M}/mod/resource/view.php?id=163">Ejercitación de Aritmética</a></p></li>`,
          `<li><p><a href="${M}/mod/resource/view.php?id=706">Horarios y Zoom de consultas</a></p></li>`,
          `<li><p><a href="${M}/mod/forum/view.php?id=645">Foro de consulta M18</a></p></li></ul>`,
        ].join(""),
      },
    },
    {
      name: "Análisis y Comprensión de Problemas",
      moodleName: "ANÁLISIS Y COMPRENSIÓN DE PROBLEMAS - PREPARACIÓN PARA ATI AUTOGESTIONADA",
      notes:
        "Aula: un bloque está aprobado con su Test de Seguimiento (6/10, nota más alta). Tests 1 a 4 aprobados con 10/10; el 5 sin hacer al 30/11. Los bloques 6 a 15 aparecen en Moodle a medida que avanzás. Grupo de consulta P6, prof. Diego S. Orbe Leiva.",
      blocks: ACP_NAMES.map((name, i) => {
        const n = i + 1;
        const done = ACP_PASSED[n];
        return {
          name: `Bloque ${n} · ${name}`,
          detail: acpDetail(n, ACP_PAGES[i]),
          ...(done ? { status: "aprobado" as const, completedOn: done, minLevel: 3 } : n === 5 ? { status: "en_curso" as const } : {}),
        };
      }),
      events: [
        ...consulta(
          "moodle2026-acp-p6",
          "ACP",
          "P6 (Orbe Leiva)",
          "Zoom",
          `${M}/mod/url/view.php?id=730`,
          ["2026-12-01", "2026-12-03", "2026-12-04", "2026-12-08", "2026-12-10", "2026-12-11"],
        ),
        { uid: "moodle2026-acp-inscripcion", kind: "tramite", title: "Abre la inscripción al examen de ACP", date: "2026-12-15", notes: "Según la distribución docente de ACP (diciembre)." },
      ],
      summaries: MOODLE_SUMMARIES["Análisis y Comprensión de Problemas"],
      examUid: "ati2026-examen-acp",
      examNotes: "Confirmado en el aula: jueves 17/12, presencial. Horario y aula a confirmar.",
      note: {
        title: "ACP · lo que está en el aula",
        html: [
          "<h2>Cómo avanza el curso</h2>",
          "<p>15 bloques. Cada uno tiene una lista de videos, la guía del bloque y un <strong>Test de Seguimiento</strong> (aprobás con 6/10, cuenta la nota más alta). Los bloques siguientes aparecen a medida que avanzás.</p>",
          '<ul data-type="taskList">',
          ...ACP_NAMES.slice(0, 5).map(
            (name, i) =>
              `<li data-type="taskItem" data-checked="${ACP_PASSED[i + 1] ? "true" : "false"}"><p>Test ${i + 1} · ${name}${ACP_PASSED[i + 1] ? ` (10/10, ${ACP_PASSED[i + 1].slice(8, 10)}/${ACP_PASSED[i + 1].slice(5, 7)})` : ""}</p></li>`,
          ),
          "</ul>",
          "<h2>Fechas de diciembre</h2>",
          "<ul><li><p>Consultas: del lun 30/11 al vie 11/12.</p></li>",
          "<li><p>Abre la inscripción al examen: mar 15/12.</p></li>",
          "<li><p><strong>Examen: jue 17/12</strong>, presencial. Horario y aula a confirmar.</p></li></ul>",
          "<h2>Consultas · grupo P6 (prof. Diego S. Orbe Leiva)</h2>",
          "<p>Martes, jueves y viernes de 18 a 20 hs por Zoom. El profe queda conectado mientras haya alumnos. También hay un foro de consultas asincrónicas.</p>",
          "<h2>Links</h2>",
          `<ul><li><p><a href="${M}/course/view.php?id=22">Aula de ACP</a></p></li>`,
          `<li><p><a href="${M}/mod/resource/view.php?id=330">Guía de trabajo completa</a> (162 pág.)</p></li>`,
          `<li><p><a href="${M}/mod/quiz/view.php?id=346">Test de Seguimiento 5</a></p></li>`,
          `<li><p><a href="${M}/mod/url/view.php?id=730">Sala de Zoom de consultas P6</a></p></li>`,
          `<li><p><a href="${M}/mod/forum/view.php?id=545">Foro de consultas P6</a></p></li></ul>`,
        ].join(""),
      },
    },
  ],
};
