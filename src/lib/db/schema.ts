import {
  bigint,
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Esquema de base de datos (PostgreSQL / Neon) con Drizzle.
 *
 * - Montos: SIEMPRE `bigint` en centavos (`*_cents`). Nada de float/decimal para plata.
 * - Índices (ICL/IPC) y tasas: `numeric` para no perder precisión.
 * - Fechas de negocio: `date` (sin hora). Auditoría: `timestamptz`.
 * - App personal de un solo usuario: no hay tabla de usuarios todavía.
 */

const cents = (name: string) => bigint(name, { mode: "number" });
const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
};

// ─── Enums ──────────────────────────────────────────────────────────────────
export const currencyEnum = pgEnum("currency", ["ARS", "USD"]);
export const accountKindEnum = pgEnum("account_kind", ["efectivo", "banco", "billetera", "tarjeta", "reserva", "plazo_fijo"]);
export const billProviderEnum = pgEnum("bill_provider", ["EDES", "CAMUZZI", "BVC", "PERSONAL", "OTRO"]);
export const billStatusEnum = pgEnum("bill_status", ["pending", "paid", "overdue"]);
export const paymentMethodEnum = pgEnum("payment_method", ["contado", "debito", "tarjeta", "cuotas", "transferencia"]);
export const indexTypeEnum = pgEnum("index_type", ["ICL", "IPC", "FIXED"]);
export const documentKindEnum = pgEnum("document_kind", ["bill", "payslip", "ticket"]);
export const documentStatusEnum = pgEnum("document_status", ["uploaded", "parsed", "confirmed", "failed"]);

// ─── Cuentas y categorías ───────────────────────────────────────────────────
export const accounts = pgTable("accounts", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  kind: accountKindEnum("kind").notNull(),
  currency: currencyEnum("currency").notNull().default("ARS"),
  openingBalanceCents: cents("opening_balance_cents").notNull().default(0),
  /** Momento en que se fijó el saldo inicial: cuentan los movimientos cargados después. */
  balanceSetAt: timestamp("balance_set_at", { withTimezone: true }).defaultNow().notNull(),
  /** Tarjetas: día de cierre y de vencimiento del resumen. */
  closingDay: integer("closing_day"),
  dueDay: integer("due_day"),
  /** Tasa nominal anual en puntos básicos (32,5 % = 3250): plazo fijo o cuenta remunerada. */
  annualRateBps: integer("annual_rate_bps"),
  /** Plazo fijo: fecha de constitución y plazo en días. */
  startDate: date("start_date"),
  termDays: integer("term_days"),
  archived: boolean("archived").notNull().default(false),
  ...timestamps,
});

export const categories = pgTable("categories", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  icon: text("icon"),
  color: text("color"),
  /** Presupuesto mensual opcional. */
  monthlyBudgetCents: cents("monthly_budget_cents"),
});

// ─── Movimientos, cuotas y gastos compartidos ───────────────────────────────
export const transactions = pgTable(
  "transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date").notNull(),
    /** Positivo = gasto. Los ingresos van como `isIncome = true`. */
    amountCents: cents("amount_cents").notNull(),
    currency: currencyEnum("currency").notNull().default("ARS"),
    isIncome: boolean("is_income").notNull().default(false),
    categoryId: uuid("category_id").references(() => categories.id),
    /** Categoría como texto (carga rápida). */
    category: text("category"),
    accountId: uuid("account_id").references(() => accounts.id),
    paymentMethod: paymentMethodEnum("payment_method").notNull().default("contado"),
    installmentsCount: integer("installments_count").notNull().default(1),
    /** Descripción libre / ítem (para historial de precios). */
    description: text("description"),
    item: text("item"),
    quantity: numeric("quantity", { precision: 12, scale: 3 }),
    notes: text("notes"),
    /** Gastos compartidos / a recuperar. */
    myShareCents: cents("my_share_cents"),
    owedByName: text("owed_by_name"),
    owedCents: cents("owed_cents").notNull().default(0),
    reimbursedCents: cents("reimbursed_cents").notNull().default(0),
    /** Pago de una boleta o vencimiento (no cuenta como gasto variable). */
    billId: uuid("bill_id").references(() => bills.id, { onDelete: "set null" }),
    /** Cobro de sueldo: mes trabajado (YYYY-MM). Arma el historial de sueldos. */
    salaryPeriod: text("salary_period"),
    /** Foto o PDF del ticket de la compra. */
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    /** Para la cola offline: id generado en el cliente, evita duplicados al sincronizar. */
    clientId: text("client_id").unique(),
    ...timestamps,
  },
  (t) => [index("transactions_date_idx").on(t.date), index("transactions_category_idx").on(t.categoryId)],
);

/** Transferencias entre cuentas propias (banco → billetera, retiro de efectivo, pago de tarjeta). No son gasto ni ingreso. */
export const transfers = pgTable(
  "transfers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date").notNull(),
    fromAccountId: uuid("from_account_id")
      .notNull()
      .references(() => accounts.id),
    toAccountId: uuid("to_account_id")
      .notNull()
      .references(() => accounts.id),
    amountCents: cents("amount_cents").notNull(),
    /** Lo que entra en la cuenta destino si es otra moneda (compra/venta de dólares). */
    toAmountCents: cents("to_amount_cents"),
    note: text("note"),
    ...timestamps,
  },
  (t) => [index("transfers_date_idx").on(t.date)],
);

/** Cuotas futuras generadas automáticamente desde un gasto en cuotas. */
export const installments = pgTable(
  "installments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    transactionId: uuid("transaction_id")
      .notNull()
      .references(() => transactions.id, { onDelete: "cascade" }),
    number: integer("number").notNull(),
    total: integer("total").notNull(),
    dueDate: date("due_date").notNull(),
    amountCents: cents("amount_cents").notNull(),
    paid: boolean("paid").notNull().default(false),
    /** Transferencia con la que se pagó el resumen (al borrarla la cuota vuelve a quedar impaga). */
    paidTransferId: uuid("paid_transfer_id").references(() => transfers.id, { onDelete: "set null" }),
  },
  (t) => [index("installments_due_idx").on(t.dueDate), uniqueIndex("installments_tx_num_idx").on(t.transactionId, t.number)],
);

// ─── Servicios (boletas) ────────────────────────────────────────────────────
export const bills = pgTable(
  "bills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: billProviderEnum("provider").notNull(),
    providerLabel: text("provider_label"),
    accountNumber: text("account_number"),
    billingPeriod: text("billing_period").notNull(), // YYYY-MM
    issueDate: date("issue_date"),
    dueDate: date("due_date").notNull(),
    secondDueDate: date("second_due_date"),
    amountCents: cents("amount_cents").notNull(),
    status: billStatusEnum("status").notNull().default("pending"),
    paidAt: date("paid_at"),
    /** Gasto fijo que se repite todos los meses (gimnasio, cuota, etc.): al pagarlo se crea el del mes siguiente. */
    recurring: boolean("recurring").notNull().default(false),
    /** Cada cuántos meses se repite (1 mensual, 12 anual). */
    recurrenceMonths: integer("recurrence_months").notNull().default(1),
    /** Categoría del gasto (para el presupuesto). Si falta, "Servicios". */
    category: text("category"),
    sourceDocumentId: uuid("source_document_id").references(() => documents.id),
    rawExtractedJson: jsonb("raw_extracted_json"),
    ...timestamps,
  },
  (t) => [index("bills_due_idx").on(t.dueDate), index("bills_provider_period_idx").on(t.provider, t.billingPeriod)],
);

// ─── Sueldo: escalas y recibos ──────────────────────────────────────────────
export const payrollScales = pgTable(
  "payroll_scales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agreement: text("agreement").notNull().default("CCT 130/75"),
    category: text("category").notNull(), // ej. AUXILIAR_C
    validFrom: date("valid_from").notNull(),
    validTo: date("valid_to"),
    basicCents: cents("basic_cents").notNull(),
    nonRemunerativeCents: cents("non_remunerative_cents").notNull().default(0),
    /** Suma no remunerativa "por única vez": no lleva antigüedad ni presentismo. */
    oneTimeNonRemunerativeCents: cents("one_time_non_remunerative_cents").notNull().default(0),
    source: text("source"),
  },
  (t) => [uniqueIndex("payroll_scales_cat_from_idx").on(t.agreement, t.category, t.validFrom)],
);

/** Datos del empleado para el estimador (una fila). */
export const payrollProfile = pgTable("payroll_profile", {
  id: uuid("id").primaryKey().defaultRandom(),
  category: text("category").notNull().default("AUXILIAR_C"),
  hireDate: date("hire_date").notNull(),
  weeklyHours: integer("weekly_hours").notNull().default(48),
  /** Overrides de CommerceUnionConfig (antigüedad, presentismo, descuentos). */
  configOverrides: jsonb("config_overrides"),
  ...timestamps,
});

export const payslips = pgTable("payslips", {
  id: uuid("id").primaryKey().defaultRandom(),
  period: text("period").notNull().unique(), // YYYY-MM
  employer: text("employer"),
  paymentDate: date("payment_date"),
  remunerativeCents: cents("remunerative_cents").notNull(),
  nonRemunerativeCents: cents("non_remunerative_cents").notNull().default(0),
  deductionsCents: cents("deductions_cents").notNull(),
  netCents: cents("net_cents").notNull(),
  /** Detalle línea por línea: [{code,label,type,amountCents}] */
  lines: jsonb("lines"),
  sourceDocumentId: uuid("source_document_id").references(() => documents.id),
  rawExtractedJson: jsonb("raw_extracted_json"),
  ...timestamps,
});

// ─── Alquiler e índices ─────────────────────────────────────────────────────
export const rentContracts = pgTable("rent_contracts", {
  id: uuid("id").primaryKey().defaultRandom(),
  label: text("label").notNull().default("Alquiler"),
  startDate: date("start_date").notNull(),
  durationMonths: integer("duration_months"),
  baseRentCents: cents("base_rent_cents").notNull(),
  adjustmentIntervalMonths: integer("adjustment_interval_months").notNull(),
  indexType: indexTypeEnum("index_type").notNull(),
  fixedRate: numeric("fixed_rate", { precision: 10, scale: 6 }),
  lagMonths: integer("lag_months").notNull().default(1),
  dueDay: integer("due_day").notNull().default(10),
  active: boolean("active").notNull().default(true),
  ...timestamps,
});

/** Valores de índices: ICL diario (date) e IPC mensual (date = primer día del mes, value = variación). */
export const indexValues = pgTable(
  "index_values",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    indexType: indexTypeEnum("index_type").notNull(),
    date: date("date").notNull(),
    value: numeric("value", { precision: 18, scale: 8 }).notNull(),
    source: text("source"),
  },
  (t) => [uniqueIndex("index_values_type_date_idx").on(t.indexType, t.date)],
);

// ─── Objetivos ──────────────────────────────────────────────────────────────
export const goals = pgTable("goals", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  targetCents: cents("target_cents").notNull(),
  currency: currencyEnum("currency").notNull().default("ARS"),
  targetDate: date("target_date"),
  monthlyContributionCents: cents("monthly_contribution_cents"),
  accountId: uuid("account_id").references(() => accounts.id),
  /**
   * Cómo quedó el aporte de cada mes ("YYYY-MM"): "done" = ya aporté (aunque no lo haya cargado),
   * "skip" = este mes no aporto. Sin marca = lo voy a aportar (cuenta como pendiente).
   */
  monthMarks: jsonb("month_marks").$type<Record<string, "done" | "skip">>().notNull().default({}),
  archived: boolean("archived").notNull().default(false),
  ...timestamps,
});

export const goalContributions = pgTable("goal_contributions", {
  id: uuid("id").primaryKey().defaultRandom(),
  goalId: uuid("goal_id")
    .notNull()
    .references(() => goals.id, { onDelete: "cascade" }),
  date: date("date").notNull(),
  /** En la moneda del objetivo. */
  amountCents: cents("amount_cents").notNull(),
  /** Cuenta de la que sale la plata (se descuenta de su saldo). Null = ya estaba aparte. */
  fromAccountId: uuid("from_account_id").references(() => accounts.id),
  /** Lo que sale de la cuenta origen si es de otra moneda que el objetivo. */
  fromAmountCents: cents("from_amount_cents"),
  /** Cuenta propia a la que va (suma a su saldo), si va a una. */
  toAccountId: uuid("to_account_id").references(() => accounts.id),
  /** Adónde fue a parar si no es una cuenta: plazo fijo, FCI, efectivo guardado... */
  destination: text("destination"),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// ─── Documentos (PDF/fotos) ─────────────────────────────────────────────────
export const documents = pgTable("documents", {
  id: uuid("id").primaryKey().defaultRandom(),
  kind: documentKindEnum("kind").notNull(),
  fileUrl: text("file_url"),
  mimeType: text("mime_type"),
  fileName: text("file_name"),
  sizeBytes: integer("size_bytes"),
  /** Archivo original en base64 (PDF o foto comprimida, hasta ~4 MB). */
  contentBase64: text("content_base64"),
  /** Cómo se leyó: "ia", "texto" o "manual". */
  method: text("method"),
  status: documentStatusEnum("status").notNull().default("uploaded"),
  extractedJson: jsonb("extracted_json"),
  error: text("error"),
  ...timestamps,
});

// ─── Mercado y configuración ────────────────────────────────────────────────
/** Caché de cotizaciones del dólar (una fila por casa y momento). */
export const marketQuotes = pgTable(
  "market_quotes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    house: text("house").notNull(), // oficial, blue, bolsa (MEP), contadoconliqui, cripto, tarjeta
    buyCents: cents("buy_cents"),
    sellCents: cents("sell_cents"),
    quotedAt: timestamp("quoted_at", { withTimezone: true }).notNull(),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("market_quotes_house_time_idx").on(t.house, t.fetchedAt)],
);

/** Preferencias: inflación mensual estimada, colchón, tasa alternativa, etc. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/**
 * Conexiones con servicios externos (por ahora, Google Drive para los backups automáticos).
 * Guarda tokens: no entra en el backup ni se borra al restaurar.
 */
export const integrations = pgTable("integrations", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

/** Suscripciones Web Push (un registro por navegador/dispositivo). */
export const pushSubscriptions = pgTable("push_subscriptions", {
  endpoint: text("endpoint").primaryKey(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent"),
  ...timestamps,
});

// ─── Estudio (cursos ATI de la UNS y, más adelante, materias) ───────────────
/** Un curso: un ATI (bloques + autoevaluaciones + examen) o una materia. */
export const studyCourses = pgTable("study_courses", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  /** "ati" o "materia". */
  kind: text("kind").notNull().default("ati"),
  /** "cursando", "aprobado" o "pausado". */
  status: text("status").notNull().default("cursando"),
  /** Cómo aparece el curso en el calendario de Moodle (para asociar las fechas que se importan). */
  moodleName: text("moodle_name"),
  /** Días antes del examen que se reservan para repasar (no se planifican bloques). */
  reviewDays: integer("review_days").notNull().default(3),
  notes: text("notes"),
  archived: boolean("archived").notNull().default(false),
  ...timestamps,
});

/** Bloques temáticos de un curso; cada uno cierra con su autoevaluación. */
export const studyBlocks = pgTable(
  "study_blocks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id")
      .notNull()
      .references(() => studyCourses.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    /** Agrupa temas dentro de un bloque grande ("Bloque 1 · Aritmética"). */
    groupName: text("group_name"),
    /** Detalle corto: páginas, test asociado, qué hay que poder hacer. */
    detail: text("detail"),
    /** Nivel de dominio: 0 sin empezar, 1 leído, 2 con el material, 3 a ciegas, 4 explicado en voz alta. */
    level: integer("level").notNull().default(0),
    /** "pendiente", "en_curso" o "aprobado" (autoevaluación o test aprobado). */
    status: text("status").notNull().default("pendiente"),
    /** Fecha en la que te proponés tenerlo aprobado. */
    targetDate: date("target_date"),
    completedOn: date("completed_on"),
    ...timestamps,
  },
  (t) => [index("study_blocks_course_idx").on(t.courseId, t.position)],
);

/** Fechas: examen presencial, consultas, autoevaluaciones, entregas. Manuales o importadas de Moodle. */
export const studyEvents = pgTable(
  "study_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id").references(() => studyCourses.id, { onDelete: "set null" }),
    /** "examen", "consulta", "autoevaluacion", "entrega" u "otro". */
    kind: text("kind").notNull().default("otro"),
    title: text("title").notNull(),
    date: date("date").notNull(),
    /** Último día, si dura varios días (inclusive). */
    endDate: date("end_date"),
    /** Hora local "HH:MM" (opcional). */
    time: text("time"),
    place: text("place"),
    link: text("link"),
    notes: text("notes"),
    /**
     * Si vas a ir (exámenes y consultas). Por defecto no: solo los que tildás aparecen en el
     * tablero, en los avisos y en el ritmo. Trámites, entregas y otros se muestran siempre.
     */
    attending: boolean("attending").notNull().default(false),
    /** Exámenes: "aprobado", "desaprobado" o "ausente". */
    result: text("result"),
    /** "manual" o "moodle". */
    source: text("source").notNull().default("manual"),
    /** UID del evento en el calendario de Moodle (para no duplicar al sincronizar). */
    externalUid: text("external_uid"),
    /** Nombre del curso tal como vino de Moodle. */
    externalCourse: text("external_course"),
    ...timestamps,
  },
  (t) => [uniqueIndex("study_events_external_uid_idx").on(t.externalUid), index("study_events_date_idx").on(t.date)],
);

/** Tiempo de estudio (pomodoros o cargado a mano). */
export const studySessions = pgTable(
  "study_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id").references(() => studyCourses.id, { onDelete: "set null" }),
    date: date("date").notNull(),
    minutes: integer("minutes").notNull(),
    /** "pomodoro" o "manual". */
    source: text("source").notNull().default("pomodoro"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("study_sessions_date_idx").on(t.date)],
);

/** Planilla de errores: cada ejercicio que salió mal y por qué. Se marca cuando se rehízo a ciegas. */
export const studyMistakes = pgTable("study_mistakes", {
  id: uuid("id").primaryKey().defaultRandom(),
  courseId: uuid("course_id").references(() => studyCourses.id, { onDelete: "cascade" }),
  blockId: uuid("block_id").references(() => studyBlocks.id, { onDelete: "set null" }),
  date: date("date").notNull(),
  description: text("description").notNull(),
  fixed: boolean("fixed").notNull().default(false),
  ...timestamps,
});

/** Anotador: apuntes, resúmenes, fórmulas y dudas para la consulta, por materia (y tema, si querés). */
export const studyNotes = pgTable(
  "study_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Sin materia = "General". Si se borra la materia, la nota queda como general. */
    courseId: uuid("course_id").references(() => studyCourses.id, { onDelete: "set null" }),
    blockId: uuid("block_id").references(() => studyBlocks.id, { onDelete: "set null" }),
    /** "apunte", "resumen", "formula" o "duda". */
    kind: text("kind").notNull().default("apunte"),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    pinned: boolean("pinned").notNull().default(false),
    /** Dudas: ya la preguntaste / la resolviste. */
    resolved: boolean("resolved").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("study_notes_course_idx").on(t.courseId)],
);

/** Tareas de estudio: qué hacer, para cuándo (límite) y qué día lo pensás hacer (plan de la semana). */
export const studyTasks = pgTable(
  "study_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    courseId: uuid("course_id").references(() => studyCourses.id, { onDelete: "set null" }),
    blockId: uuid("block_id").references(() => studyBlocks.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** Fecha límite (opcional). */
    dueDate: date("due_date"),
    /** Día en que la pensás hacer (opcional). */
    plannedDate: date("planned_date"),
    important: boolean("important").notNull().default(false),
    done: boolean("done").notNull().default(false),
    doneOn: date("done_on"),
    ...timestamps,
  },
  (t) => [index("study_tasks_planned_idx").on(t.plannedDate), index("study_tasks_due_idx").on(t.dueDate)],
);

/** Estado de cada materia del plan de la carrera (código del plan → estado). */
export const studySubjects = pgTable("study_subjects", {
  code: text("code").primaryKey(),
  /** pendiente · cursando · cursada · aprobada */
  status: text("status").notNull().default("pendiente"),
  /** Cuándo la cursás o cursaste, p. ej. "2027-1C". */
  term: text("term"),
  /** Nota del final (1 a 10). */
  grade: integer("grade"),
  notes: text("notes"),
  ...timestamps,
});

/** Clases semanales de cursada (se repiten el mismo día y horario dentro del cuatrimestre). */
export const studyClasses = pgTable(
  "study_classes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Código de la materia en el plan (si es del plan). */
    subjectCode: text("subject_code"),
    title: text("title").notNull(),
    /** teoria · practica · teorico_practica · laboratorio · consulta */
    kind: text("kind").notNull().default("teorico_practica"),
    /** Lunes = 1 … domingo = 7. */
    weekday: integer("weekday").notNull(),
    startTime: text("start_time").notNull(),
    endTime: text("end_time").notNull(),
    place: text("place"),
    startsOn: date("starts_on"),
    endsOn: date("ends_on"),
    notes: text("notes"),
    ...timestamps,
  },
  (t) => [index("study_classes_weekday_idx").on(t.weekday)],
);

// ─── Hogar: compras del mes, mudanza y precios ──────────────────────────────
/** Catálogo de productos de la casa (lo que comprás seguido y lo que necesitás para la mudanza). */
export const homeProducts = pgTable(
  "home_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** Rubro: alimentos, bebidas, limpieza, higiene, bazar, mascotas, otros. */
    area: text("area").notNull().default("alimentos"),
    /** Cantidad que comprás por mes (para la lista automática). */
    usualQty: numeric("usual_qty", { precision: 10, scale: 2 }).notNull().default("1"),
    /** Entra solo en la lista de cada mes. */
    monthly: boolean("monthly").notNull().default(false),
    /** Código de barras (une el mismo producto en los distintos súper). */
    ean: text("ean"),
    /** Código interno de La Coope en Casa. */
    coopeCode: text("coope_code"),
    /** Vital (ya no se usa: Vital cerró su tienda al público en dic. 2026). Se deja la columna para no perder datos. */
    vitalSku: text("vital_sku"),
    /** Unidades por bulto en Vital (lo informa la tienda). */
    vitalPackUnits: integer("vital_pack_units"),
    /** En Vital lo comprás por bulto (si no, por unidad). */
    vitalByPack: boolean("vital_by_pack").notNull().default(false),
    /** Foto del producto (link a la imagen del súper; no se guarda la imagen). */
    imageUrl: text("image_url"),
    /** Último precio que pagaste (por unidad). */
    lastPaidCents: cents("last_paid_cents"),
    notes: text("notes"),
    /** Lo que pediste en la lista ("Yerba 1 kg"), para buscar alternativas más baratas. */
    wanted: text("wanted"),
    archived: boolean("archived").notNull().default(false),
    ...timestamps,
  },
  (t) => [index("home_products_ean_idx").on(t.ean)],
);

/** Precio por unidad de un producto en un súper, por día (historial). */
export const homePrices = pgTable(
  "home_prices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => homeProducts.id, { onDelete: "cascade" }),
    /** coope · mas · carrefour · pagado (los "vital" viejos quedan guardados pero no se muestran) */
    store: text("store").notNull(),
    date: date("date").notNull(),
    priceCents: cents("price_cents").notNull(),
    /** Precio con la promo del día (por unidad), si hay. */
    promoCents: cents("promo_cents"),
    promoLabel: text("promo_label"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex("home_prices_unique").on(t.productId, t.store, t.date)],
);

/** Lista del súper de cada mes y la lista de la mudanza. */
export const homeLists = pgTable(
  "home_lists",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** mes · mudanza */
    kind: text("kind").notNull(),
    /** Mes de la lista (YYYY-MM), solo para las del mes. */
    month: text("month"),
    name: text("name").notNull(),
    /** Cuánto pensás gastar en esta lista. */
    budgetCents: cents("budget_cents"),
    /** Mudanza: objetivo de ahorro que la paga. */
    goalId: uuid("goal_id").references(() => goals.id, { onDelete: "set null" }),
    /** Súper del mes: cómo elegir productos y dónde comprar cada rubro (ver lib/hogar/shop-plan). */
    shopPlan: jsonb("shop_plan"),
    ...timestamps,
  },
  (t) => [uniqueIndex("home_lists_month_unique").on(t.kind, t.month)],
);

/** Renglón de una lista: un producto del catálogo o algo suelto (sobre todo en la mudanza). */
export const homeListItems = pgTable(
  "home_list_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    listId: uuid("list_id")
      .notNull()
      .references(() => homeLists.id, { onDelete: "cascade" }),
    productId: uuid("product_id").references(() => homeProducts.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    qty: numeric("qty", { precision: 10, scale: 2 }).notNull().default("1"),
    /** Precio estimado por unidad. */
    estimateCents: cents("estimate_cents"),
    /** pendiente · carrito · comprado (mudanza: idea · elegido · comprado) */
    status: text("status").notNull().default("pendiente"),
    /** Mudanza: ambiente (cocina, dormitorio, baño, living, lavadero, otros). */
    room: text("room"),
    /** Mudanza: antes · despues de mudarte. */
    priority: text("priority"),
    link: text("link"),
    notes: text("notes"),
    /** Lo que pagaste en total por este renglón. */
    paidCents: cents("paid_cents"),
    store: text("store"),
    purchasedOn: date("purchased_on"),
    /** Movimiento que se creó al comprarlo. */
    transactionId: uuid("transaction_id").references(() => transactions.id, { onDelete: "set null" }),
    position: integer("position").notNull().default(0),
    ...timestamps,
  },
  (t) => [index("home_list_items_list_idx").on(t.listId)],
);

/** Lo que ya tenés en casa (para que la mudanza no te pida lo que ya está). */
export const homeOwned = pgTable("home_owned", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  room: text("room"),
  acquiredOn: date("acquired_on"),
  /** Renglón de la mudanza del que salió, si lo compraste desde ahí. */
  itemId: uuid("item_id").references(() => homeListItems.id, { onDelete: "set null" }),
  notes: text("notes"),
  ...timestamps,
});

/** Precios del día de un súper sacados de la base oficial SEPA (hoy: Carrefour Bahía Blanca). Se reemplaza cada día. */
export const homeStoreCatalog = pgTable(
  "home_store_catalog",
  {
    store: text("store").notNull(),
    ean: text("ean").notNull(),
    name: text("name").notNull(),
    brand: text("brand"),
    date: date("date").notNull(),
    priceCents: cents("price_cents").notNull(),
    promoCents: cents("promo_cents"),
    promoLabel: text("promo_label"),
  },
  (t) => [uniqueIndex("home_store_catalog_pk").on(t.store, t.ean)],
);
