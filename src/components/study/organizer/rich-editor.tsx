"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import TextAlign from "@tiptap/extension-text-align";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extensions";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Highlighter,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Subscript as SubIcon,
  Superscript as SupIcon,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toEditorHtml } from "@/lib/study/rich-text";

type Btn = { icon: LucideIcon; label: string; key?: string; run: (e: Editor) => void; active?: (e: Editor) => boolean; can?: (e: Editor) => boolean };

const HIGHLIGHTS = [
  { color: "#fef08a", label: "Amarillo" },
  { color: "#bbf7d0", label: "Verde" },
  { color: "#bfdbfe", label: "Celeste" },
  { color: "#fecaca", label: "Rosa" },
];

const GROUPS: Btn[][] = [
  [
    { icon: Undo2, label: "Deshacer", key: "Ctrl+Z", run: (e) => e.chain().focus().undo().run(), can: (e) => e.can().undo() },
    { icon: Redo2, label: "Rehacer", key: "Ctrl+Y", run: (e) => e.chain().focus().redo().run(), can: (e) => e.can().redo() },
  ],
  [
    { icon: Bold, label: "Negrita", key: "Ctrl+B", run: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
    { icon: Italic, label: "Cursiva", key: "Ctrl+I", run: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
    { icon: Underline, label: "Subrayado", key: "Ctrl+U", run: (e) => e.chain().focus().toggleUnderline().run(), active: (e) => e.isActive("underline") },
    { icon: Strikethrough, label: "Tachado", run: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive("strike") },
    { icon: SupIcon, label: "Superíndice (x²)", key: "Ctrl+.", run: (e) => e.chain().focus().toggleSuperscript().run(), active: (e) => e.isActive("superscript") },
    { icon: SubIcon, label: "Subíndice (x₁)", key: "Ctrl+,", run: (e) => e.chain().focus().toggleSubscript().run(), active: (e) => e.isActive("subscript") },
  ],
  [
    { icon: List, label: "Viñetas", run: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
    { icon: ListOrdered, label: "Lista numerada", run: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
    { icon: ListChecks, label: "Lista con casillas", run: (e) => e.chain().focus().toggleTaskList().run(), active: (e) => e.isActive("taskList") },
    { icon: Quote, label: "Cita / recuadro", run: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote") },
    { icon: Minus, label: "Línea divisoria", run: (e) => e.chain().focus().setHorizontalRule().run() },
  ],
  [
    { icon: AlignLeft, label: "Alinear a la izquierda", run: (e) => e.chain().focus().setTextAlign("left").run(), active: (e) => e.isActive({ textAlign: "left" }) },
    { icon: AlignCenter, label: "Centrar", run: (e) => e.chain().focus().setTextAlign("center").run(), active: (e) => e.isActive({ textAlign: "center" }) },
    { icon: AlignRight, label: "Alinear a la derecha", run: (e) => e.chain().focus().setTextAlign("right").run(), active: (e) => e.isActive({ textAlign: "right" }) },
    { icon: RemoveFormatting, label: "Quitar formato", run: (e) => e.chain().focus().unsetAllMarks().clearNodes().run() },
  ],
];

const STYLES = [
  { v: "p", label: "Texto normal" },
  { v: "h1", label: "Título 1" },
  { v: "h2", label: "Título 2" },
  { v: "h3", label: "Título 3" },
] as const;

/**
 * Editor con formato para el anotador (estilo Word): estilos de título, negrita, cursiva,
 * subrayado, resaltador, súper/subíndice para fórmulas, listas, casillas, alineación.
 * Devuelve HTML. Atajos: Ctrl+B/I/U, "- " o "1. " al empezar una línea arma la lista, "# " un título.
 */
export function RichEditor({ value, onChange, readOnly, placeholder }: { value: string; onChange: (html: string) => void; readOnly?: boolean; placeholder?: string }) {
  const editor = useEditor({
    immediatelyRender: false,
    editable: !readOnly,
    content: toEditorHtml(value),
    extensions: [
      StarterKit.configure({ link: { openOnClick: true, autolink: true, defaultProtocol: "https" } }),
      Highlight.configure({ multicolor: true }),
      Subscript,
      Superscript,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({ placeholder: placeholder ?? "Escribí acá. Se guarda solo." }),
    ],
    editorProps: { attributes: { class: "rich-note min-h-[320px] px-4 py-3 text-sm leading-relaxed focus:outline-none", "aria-label": "Texto de la nota" } },
    onUpdate: ({ editor }) => onChange(editor.isEmpty ? "" : editor.getHTML()),
  });

  const read = (e: Editor | null) =>
    e
        ? {
            active: GROUPS.flat().map((b) => b.active?.(e) ?? false),
            can: GROUPS.flat().map((b) => b.can?.(e) ?? true),
            style: e.isActive("heading", { level: 1 }) ? "h1" : e.isActive("heading", { level: 2 }) ? "h2" : e.isActive("heading", { level: 3 }) ? "h3" : "p",
            highlight: (e.getAttributes("highlight").color as string | undefined) ?? null,
          }
        : null;
  // useEditorState solo avisa cuando el editor cambia: al montarse, se lee directo.
  const state = useEditorState({ editor, selector: ({ editor: e }) => read(e) }) ?? read(editor);

  let i = 0;
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
      {!readOnly && editor && state && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-border bg-surface-muted/60 p-1 backdrop-blur" role="toolbar" aria-label="Formato">
          <select
            aria-label="Estilo de párrafo"
            value={state.style}
            onChange={(ev) => {
              const v = ev.target.value;
              const c = editor.chain().focus();
              if (v === "p") c.setParagraph().run();
              else c.toggleHeading({ level: Number(v[1]) as 1 | 2 | 3 }).run();
            }}
            className="mr-1 h-8 rounded-lg border border-border bg-surface px-1.5 text-xs"
          >
            {STYLES.map((s) => (
              <option key={s.v} value={s.v}>
                {s.label}
              </option>
            ))}
          </select>
          {GROUPS.map((group, gi) => (
            <div key={gi} className="flex items-center gap-0.5 border-r border-border pr-0.5 last:border-r-0">
              {group.map((b) => {
                const idx = i++;
                const Icon = b.icon;
                return (
                  <ToolButton key={b.label} label={b.key ? `${b.label} (${b.key})` : b.label} active={state.active[idx]} disabled={!state.can[idx]} onClick={() => b.run(editor)}>
                    <Icon className="h-4 w-4" />
                  </ToolButton>
                );
              })}
              {gi === 1 && <HighlightPicker editor={editor} current={state.highlight} />}
            </div>
          ))}
        </div>
      )}
      <EditorContent editor={editor} />
      {!editor && <div className="min-h-[320px]" />}
    </div>
  );
}

function ToolButton({ label, active, disabled, onClick, children }: { label: string; active?: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("flex h-8 w-8 items-center justify-center rounded-lg text-ink-2 hover:bg-surface disabled:opacity-30", active && "bg-ink text-paper hover:bg-ink")}
    >
      {children}
    </button>
  );
}

/** Resaltador con cuatro colores (y uno para sacarlo). */
function HighlightPicker({ editor, current }: { editor: Editor; current: string | null }) {
  return (
    <details className="relative">
      <summary
        title="Resaltar"
        aria-label="Resaltar"
        className={cn("flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-lg text-ink-2 hover:bg-surface [&::-webkit-details-marker]:hidden", current && "bg-surface")}
      >
        <Highlighter className="h-4 w-4" style={current ? { color: "#a16207" } : undefined} />
      </summary>
      <div className="absolute left-0 top-9 z-20 flex gap-1 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
        {HIGHLIGHTS.map((h) => (
          <button
            key={h.color}
            type="button"
            title={h.label}
            aria-label={`Resaltar en ${h.label.toLowerCase()}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              editor.chain().focus().toggleHighlight({ color: h.color }).run();
              (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
            }}
            className={cn("h-6 w-6 rounded-md border border-border", current === h.color && "ring-2 ring-accent")}
            style={{ background: h.color }}
          />
        ))}
        <button
          type="button"
          title="Sin resaltado"
          aria-label="Quitar resaltado"
          onMouseDown={(e) => e.preventDefault()}
          onClick={(e) => {
            editor.chain().focus().unsetHighlight().run();
            (e.currentTarget.closest("details") as HTMLDetailsElement).open = false;
          }}
          className="flex h-6 w-6 items-center justify-center rounded-md border border-border text-[10px] text-ink-3"
        >
          ✕
        </button>
      </div>
    </details>
  );
}
