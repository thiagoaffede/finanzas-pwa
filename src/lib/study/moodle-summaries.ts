/**
 * Resúmenes de los bloques que estaban visibles en el aula virtual el 30/11/2026, armados a partir
 * del material del aula (cuadernillo de Matemática, bloque 1, y guía de trabajo de ACP, bloques 1 a 5).
 * Cada uno se carga como nota "resumen" del tema, con el título "Resumen · {tema}".
 * HTML pensado para el editor del anotador (títulos, listas, casillas, resaltado, súper/subíndice).
 */

const h = (parts: string[]) => parts.join("");
const ul = (items: string[]) => `<ul>${items.map((i) => `<li><p>${i}</p></li>`).join("")}</ul>`;
const ol = (items: string[]) => `<ol>${items.map((i) => `<li><p>${i}</p></li>`).join("")}</ol>`;
const check = (items: string[]) => `<ul data-type="taskList">${items.map((i) => `<li data-type="taskItem" data-checked="false"><p>${i}</p></li>`).join("")}</ul>`;
const box = (text: string) => `<blockquote><p>${text}</p></blockquote>`;
const mark = (text: string) => `<mark>${text}</mark>`;

/** Por materia (nombre en la app) y tema (nombre exacto del bloque): HTML del resumen. */
export const MOODLE_SUMMARIES: Record<string, Record<string, string>> = {
  Matemática: {
    "1.1 Conjuntos numéricos": h([
      box("🎯 <strong>En una línea:</strong> cada conjunto nace porque el anterior no alcanza para resolver alguna ecuación. ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ, y ℝ = ℚ ∪ 𝕀."),
      "<h2>🧠 Los conjuntos</h2>",
      ul([
        "<strong>ℕ = {1, 2, 3, …}</strong> para ordenar. <strong>ℕ<sub>0</sub> = {0, 1, 2, …}</strong> para contar (incluye el cero).",
        "<strong>ℤ</strong>: naturales, el 0 y los negativos. Aparece porque <em>x + 5 = 2</em> no tiene solución en ℕ.",
        "<strong>ℚ</strong>: cocientes m/n con m, n enteros y n ≠ 0. Aparece porque <em>2x = 5</em> no tiene solución en ℤ. Suma, resta, producto y división (por ≠ 0) no te sacan de ℚ.",
        "<strong>𝕀 (irracionales)</strong>: decimales <strong>infinitos y no periódicos</strong>. No se pueden escribir como fracción: √5, π, ∛3, ln 3, log 12, 2 + 3π.",
        "<strong>ℝ</strong>: racionales + irracionales. Todo número real está en ℚ o en 𝕀, nunca en los dos.",
      ]),
      "<h2>🔢 Las expresiones decimales de un racional</h2>",
      ul([
        "Entera: 12/(−6) = −2 (es racional <em>y</em> entero).",
        "Finita: 3/4 = 0,75 · −11/8 = −1,375.",
        "Periódica pura: 7/3 = 2,333… · 23/11 = 2,0909…",
        "Periódica mixta: 7/6 = 1,1666… · 35/36 = 1,02777…",
      ]),
      "<h2>⚠️ Trampas típicas</h2>",
      ul([
        `Un número puede estar en ${mark("varios conjuntos a la vez")}: 6 ∈ ℕ, ℤ, ℚ y ℝ. Cuando te piden "a qué conjuntos pertenece", nombralos todos.`,
        "Que tenga raíz no lo hace irracional: √9 = 3 ∈ ℕ y ∛(−8) = −2 ∈ ℤ.",
        "2,25111 (con un final) es decimal finito, o sea racional. Solo es irracional si los decimales siguen para siempre sin patrón.",
        "El 0 está en ℕ<sub>0</sub>, ℤ, ℚ y ℝ, pero <strong>no</strong> en ℕ.",
        "Calculadora: si muestra todos los dígitos posibles sin patrón (√5 → 2,2360679775), en este curso es irracional.",
      ]),
      "<h2>✅ Antes del cuestionario</h2>",
      check(["Sé decir a qué conjuntos pertenece 6, −6, π/2, 0, 2,25 y −√(9/81)", "Distingo decimal finito, periódico puro y periódico mixto", "Puedo dar un ejemplo de irracional que no sea π ni una raíz"]),
    ]),
    "1.2 Recta numérica y valor absoluto": h([
      box("🎯 <strong>En una línea:</strong> a cada real le toca un punto de la recta y viceversa; |a| es la <strong>distancia de a al 0</strong>, así que nunca es negativa."),
      "<h2>🧠 Orden e intervalos</h2>",
      ul([
        "Para dos reales siempre pasa <strong>una sola</strong> de estas: a = b, a &lt; b o a &gt; b.",
        "ℝ<sup>+</sup> = {a ∈ ℝ : a &gt; 0} y ℝ<sup>−</sup> = {a ∈ ℝ : a &lt; 0}. El 0 no está en ninguno.",
        `${mark("Corchete [ ]")}: el extremo <strong>está</strong>. ${mark("Paréntesis ( )")}: el extremo <strong>no está</strong>. Con ∞ siempre va paréntesis.`,
      ]),
      "<h2>✍️ Ejemplos resueltos</h2>",
      ul([
        "Enteros mayores que −5 y menores o iguales que −1 → {−4, −3, −2, −1}.",
        "Reales menores que 4/3 → (−∞, 4/3).",
        "Negativos mayores o iguales que −3 → [−3, 0). El 0 queda afuera porque pedían negativos.",
        "Mayores que −5/2 y menores o iguales que 1 → (−5/2, 1].",
      ]),
      "<h2>📏 Valor absoluto</h2>",
      ul([
        "|a| = a si a ≥ 0, y |a| = −a si a &lt; 0.",
        "|2,7| = |−2,7| = 2,7 · |π| = π · |−√3| = −(−√3) = √3.",
        "|a| = 0 ⟺ a = 0 (el único con distancia cero al 0 es el 0).",
      ]),
      "<h2>⚠️ Trampas típicas</h2>",
      ul([
        "El signo de afuera no se va: −|−2| = −2 y −|3| = −3. Primero resolvés las barras, después aplicás el menos.",
        "Ojo con \"mayor o igual\" vs \"mayor\": cambia corchete por paréntesis y es un error clásico de cuestionario.",
        "Para ubicar fracciones en la recta, pasalas a decimal: −21/44 ≈ −0,48 y 23/11 ≈ 2,09 &lt; π.",
      ]),
      "<h2>✅ Antes del cuestionario</h2>",
      check(["Paso de palabras a conjunto, a intervalo y a dibujo en la recta", "Calculo |x| de positivos, negativos y raíces sin dudar", "Sé por qué [−3, 0) no incluye al 0"]),
    ]),
    "1.3 Operaciones con reales": h([
      box("🎯 <strong>En una línea:</strong> todo sale de suma y producto con sus propiedades. <strong>Restar es sumar el opuesto</strong> y <strong>dividir es multiplicar por el inverso</strong>."),
      "<h2>🧠 Propiedades (las que más se usan)</h2>",
      ul([
        "Asociativa, conmutativa y <strong>distributiva</strong>: (a + b)·c = a·c + b·c.",
        "Neutros: a + 0 = a y a·1 = a. Opuesto: a + (−a) = 0. Inverso (a ≠ 0): a·a<sup>−1</sup> = 1.",
        "(a·b)<sup>−1</sup> = a<sup>−1</sup>·b<sup>−1</sup> y (a : b)<sup>−1</sup> = b : a.",
        `${mark("a·b = 0 ⟺ a = 0 o b = 0")}. Esto lo vas a usar mucho para resolver ecuaciones.`,
        "Simplificar es dividir arriba y abajo por el mismo número: (a·c)/(b·c) = a/b, con b, c ≠ 0. 14/21 = (2·7)/(3·7) = 2/3.",
      ]),
      "<h2>➕✖️ Reglas de signo</h2>",
      ul([
        "Producto y división: (+)(+) = + · (−)(−) = + · (+)(−) = −.",
        "Para la suma <strong>no hay</strong> regla de signo: 3 + (−1) = 2 es positivo y 3 + (−9) = −6 es negativo. Alcanza un contraejemplo para mostrar que una afirmación es falsa.",
      ]),
      "<h2>✍️ Fracciones paso a paso</h2>",
      ul([
        "Sumar: denominador común. 2/5 + 3/2 = 4/10 + 15/10 = 19/10.",
        "Multiplicar: numerador por numerador y denominador por denominador, simplificando antes si se puede. 5/6 · 3 = 5/2.",
        "Dividir: por el inverso. 15/8 : 9/2 = 15/8 · 2/9 = 5/12.",
        "Combinado: 1 + (−1 + 3<sup>−1</sup>)/(2 + 3<sup>−1</sup>) = 1 + (−2/3)/(7/3) = 1 − 2/7 = <strong>5/7</strong>.",
      ]),
      "<h2>⚠️ Trampas típicas</h2>",
      ul([
        "Solo se simplifican <strong>factores</strong>, nunca términos de una suma. En (15/4)/(40/3) primero pasás a 15/4 · 3/40 y recién ahí simplificás: da 9/32.",
        "Respetá el orden: potencias y raíces, después productos y divisiones, al final sumas y restas. Los corchetes mandan.",
        "3<sup>−1</sup> es 1/3, no −3.",
      ]),
      "<h2>✅ Antes del cuestionario</h2>",
      check(["Resuelvo un combinado con fracciones e inversos sin calculadora", "Digo a qué conjuntos pertenece el resultado", "Sé dar un contraejemplo"]),
    ]),
    "1.4 Potenciación y radicación": h([
      box("🎯 <strong>En una línea:</strong> la raíz es la potencia de exponente fraccionario, ⁿ√(a<sup>m</sup>) = a<sup>m/n</sup>, y casi todo se resuelve con 4 propiedades de potencias."),
      "<h2>🧠 Potencias</h2>",
      ul([
        "<strong>P1</strong> a<sup>m+n</sup> = a<sup>m</sup>·a<sup>n</sup> · <strong>P2</strong> a<sup>m·n</sup> = (a<sup>m</sup>)<sup>n</sup> · <strong>P3</strong> (a·b)<sup>n</sup> = a<sup>n</sup>·b<sup>n</sup> · <strong>P4</strong> (a : b)<sup>n</sup> = a<sup>n</sup> : b<sup>n</sup>.",
        "a<sup>0</sup> = 1 y a<sup>−n</sup> = 1/a<sup>n</sup> (con a ≠ 0).",
        "Signo: base positiva da positivo. Base negativa con exponente <strong>par</strong> da positivo, con exponente <strong>impar</strong> da negativo. (−1)<sup>6</sup> = 1 y (−3)<sup>3</sup> = −27.",
        "Ejemplo: 2<sup>4</sup>·2<sup>−3</sup>·5·(2<sup>4</sup>)<sup>4</sup> = 5·2<sup>1+16</sup> = 5·2<sup>17</sup>.",
      ]),
      "<h2>√ Raíces</h2>",
      ul([
        "Índice <strong>impar</strong>: siempre existe y tiene el signo de a. ∛27 = 3 y ⁵√(−32) = −2.",
        `Índice <strong>par</strong>: si a &lt; 0 ${mark("no existe en ℝ")} (⁴√(−16) no tiene solución real). Si a &gt; 0 es positiva: √9 = 3.`,
        "Si n es par, ⁿ√(a<sup>n</sup>) = |a|. Por eso √((−3)<sup>2</sup>) = 3.",
        "Con a, b &gt; 0: <strong>R1</strong> ⁿ√(a·b) = ⁿ√a·ⁿ√b · <strong>R2</strong> ⁿ√(a<sup>m</sup>) = (ⁿ√a)<sup>m</sup> · <strong>R3</strong> raíz de raíz multiplica índices · <strong>R4</strong> podés simplificar índice y exponente por el mismo número.",
        "Si alguna base es negativa, las propiedades valen solo con índices impares.",
      ]),
      "<h2>⚠️ Trampas típicas</h2>",
      ul([
        "−3<sup>2</sup> = −9 pero (−3)<sup>2</sup> = 9: el exponente se pega solo al 3 si no hay paréntesis.",
        "(a + b)<sup>2</sup> ≠ a<sup>2</sup> + b<sup>2</sup> y √(a + b) ≠ √a + √b. Las potencias y raíces se distribuyen en productos, no en sumas.",
        "Antes de responder, fijate si algún paso pide una raíz par de un negativo: entonces \"no tiene solución en ℝ\" es la respuesta.",
      ]),
      "<h2>✅ Antes del cuestionario</h2>",
      check(["Simplifico expresiones con exponentes negativos y fraccionarios", "Sé cuándo una raíz no existe en ℝ", "Paso de raíz a potencia fraccionaria y vuelta"]),
    ]),
    "1.5 Radicales y racionalización": h([
      box("🎯 <strong>En una línea:</strong> se suman solo radicales iguales (como \"términos semejantes\") y racionalizar es multiplicar arriba y abajo por lo que haga desaparecer la raíz del denominador."),
      "<h2>🧠 Operar con radicales</h2>",
      ul([
        "√2 + √3 queda así, no se junta. √2 + 3√2 = 4√2.",
        "Factorizá para sacar factores: √32 + √200 = √(2<sup>4</sup>·2) + √(10<sup>2</sup>·2) = 4√2 + 10√2 = <strong>14√2</strong>.",
        "Productos y cocientes van adentro de una sola raíz: √18·√2 = √36 = 6 y √18 : √2 = √9 = 3.",
      ]),
      "<h2>🪄 Racionalizar</h2>",
      ol([
        "<strong>Una raíz cuadrada abajo</strong>: multiplicás arriba y abajo por esa raíz. 6/√5 = 6√5/5.",
        "Si se puede, primero extraé factores: (3 + √2)/√18 = (3 + √2)/(3√2) → multiplicás por √2.",
        "<strong>Una suma o resta con raíces abajo</strong>: multiplicás por el <strong>conjugado</strong> para armar una diferencia de cuadrados, (a + b)(a − b) = a<sup>2</sup> − b<sup>2</sup>. 2/(√8 − 1) = 2(√8 + 1)/7 = (4√2 + 2)/7.",
        "Ejemplo completo: (√3 − √2)/(√3 + √2) = (√3 − √2)<sup>2</sup>/(3 − 2) = <strong>5 − 2√6</strong>.",
        "Raíz cúbica (solo para saber): multiplicás por la raíz cúbica al cuadrado, ∛2 · ∛(2<sup>2</sup>) = 2.",
      ]),
      "<h2>⚠️ Trampas típicas</h2>",
      ul([
        "Multiplicar solo el denominador cambia el número. Siempre arriba <strong>y</strong> abajo por lo mismo.",
        "(√3 − √2)<sup>2</sup> = 3 − 2√6 + 2: no te olvides del doble producto del cuadrado de un binomio.",
        "En el cuestionario se racionalizan solo raíces cuadradas.",
      ]),
      "<h2>✅ Antes del cuestionario</h2>",
      check(["Simplifico √50, √72 y √200 sacando factores", "Racionalizo con una raíz y con conjugado", "Termino agrupando términos semejantes"]),
    ]),
    "1.6 Logaritmos y notación científica": h([
      box("🎯 <strong>En una línea:</strong> el logaritmo responde \"¿a qué potencia elevo a para obtener b?\": log<sub>a</sub> b = c ⟺ a<sup>c</sup> = b."),
      "<h2>🧠 Logaritmos</h2>",
      ul([
        "Condiciones: a &gt; 0, a ≠ 1 y b &gt; 0.",
        "log<sub>2</sub> 8 = 3 porque 2<sup>3</sup> = 8 · log 100 = 2 (log sin base es base 10) · ln √e = 1/2 (ln es base e).",
        "Sirven cuando la incógnita está en el exponente: decibeles, pH, escala Richter, interés compuesto.",
        "Ejemplo decibeles: B = 10·log(I/I<sub>0</sub>) con I<sub>0</sub> = 10<sup>−12</sup> W/m² e I = 0,0002 W/m² → B ≈ 83,01 → <strong>83 dB</strong>.",
        "Ejemplo pH: pH = −log[H<sup>+</sup>] = −log(2,5 × 10<sup>−4</sup>) ≈ <strong>3,6</strong>.",
      ]),
      "<h2>🎯 Aproximar: truncar vs redondear</h2>",
      ul([
        "147 : 64 = 2,296875. A los centésimos: truncado <strong>2,29</strong> (borrás) y redondeado <strong>2,30</strong> (el que sigue es ≥ 5, sumás 1).",
        "ln 3 = 1,098612… redondeado a milésimos es 1,099. log 12 = 1,079181… da 1,079 de las dos formas.",
        "Usá ≈ cuando aproximás, no =. Y redondeá según el contexto: 40,656 g de proteína → \"unos 41 g\".",
      ]),
      "<h2>🔬 Notación científica</h2>",
      ul([
        "Forma a × 10<sup>b</sup> con 1 ≤ |a| &lt; 10 y b entero. Corrés la coma hasta después del primer dígito que no es cero.",
        "331.000 = 3,31 × 10<sup>5</sup> · 0,00007628 = 7,628 × 10<sup>−5</sup> · −0,001002 = −1,002 × 10<sup>−3</sup>.",
        "Exponente positivo: la coma va a la derecha (número grande). Negativo: a la izquierda (número chico).",
        "Para operar, multiplicás las a y sumás los exponentes: 3,27 × 10<sup>−22</sup> · 10<sup>15</sup> = 3,27 × 10<sup>−7</sup>.",
      ]),
      "<h2>⚠️ Trampas típicas</h2>",
      ul([
        `En el ejemplo del oro el resultado sale en gramos (3,27 × 10<sup>−7</sup> g), pero la pregunta pedía ${mark("miligramos")}: 3,27 × 10<sup>−4</sup> mg. Mirá siempre la unidad que te piden.`,
        "Conocé tu calculadora: teclas log, ln, e<sup>x</sup> y cómo cargar ×10<sup>x</sup>. Es la que vas a usar en el examen. Probá: log 7 ≈ 0,84509804 y ln 7 ≈ 1,9459101.",
        "log de 0 o de un negativo no existe.",
      ]),
      "<h2>✅ Antes del cuestionario</h2>",
      check(["Calculo log<sub>6</sub> 36, log<sub>49</sub> 7 y ln e por definición", "Trunco y redondeo a centésimos sin dudar", "Paso de decimal a notación científica y al revés"]),
    ]),
  },

  "Análisis y Comprensión de Problemas": {
    "Bloque 1 · Organización del curso": h([
      box("🎯 <strong>En una línea:</strong> curso virtual, asincrónico y autogestionado. Vos marcás el ritmo, pero los bloques van <strong>en orden</strong>."),
      "<h2>🧭 Cómo funciona</h2>",
      ul([
        "Cada bloque trae una <strong>lista de videos cortos</strong> (canal de YouTube del curso), su parte de la <strong>guía de trabajo</strong> (PDF) y un <strong>Test de Seguimiento</strong>.",
        `El test tiene 10 preguntas de opción múltiple. ${mark("Se aprueba con 6/10")} y cuenta la nota más alta, así que podés reintentar.`,
        "Los bloques siguientes aparecen en el aula a medida que avanzás.",
        "Fundamentos (bloques 1 a 5): el método. Práctica guiada (6 a 15): problemas resueltos y propuestos.",
      ]),
      "<h2>📅 Lo que tenés que tener presente</h2>",
      ul([
        "Consultas del grupo P6 (prof. Diego S. Orbe Leiva): martes, jueves y viernes de 18 a 20 por Zoom, hasta el 11/12. También hay un foro asincrónico.",
        "La inscripción al examen abre el 15/12. <strong>Examen: jueves 17/12, presencial.</strong>",
        "Las condiciones del curso se publican en el Aula Virtual: revisalas ahí si algo cambia.",
      ]),
      "<h2>💡 Cómo sacarle jugo</h2>",
      ul(["Mirá el video con la guía abierta y frená para intentar el problema antes de ver la resolución.", "Anotá en un cuaderno cada problema con la estrategia que usaste: es lo que más sirve para repasar antes del examen.", "Si te trabás, llevá la duda a la consulta del martes, jueves o viernes."]),
    ]),
    "Bloque 2 · Introducción a ACP": h([
      box("🎯 <strong>En una línea:</strong> ACP no enseña contenidos nuevos, entrena <strong>cómo pensar</strong> un problema: comprenderlo, resolverlo y verificarlo."),
      "<h2>🧠 Ideas clave</h2>",
      ul([
        "<strong>Problema ≠ ejercicio.</strong> En un ejercicio ya sabés qué procedimiento aplicar. En un problema no hay un camino evidente y tenés que buscarlo.",
        "Resolver es <strong>buscar en un espacio de soluciones potenciales</strong> la que cumple todo lo que pide el enunciado.",
        "Objetivos del curso: comprender enunciados, usar estrategias, reflexionar sobre lo que hiciste, usar un lenguaje preciso, tener una actitud positiva frente al error y perseverar cuando te bloqueás.",
      ]),
      "<h2>🔁 Las 3 etapas</h2>",
      ol(["<strong>Analizar y comprender</strong> el problema (bloque 3).", "<strong>Construir</strong> la solución con alguna estrategia (bloque 4).", "<strong>Verificar</strong> la solución (bloque 5)."]),
      `<p>${mark("No son lineales:")} es normal volver de la 2 a la 1 porque al intentar resolver descubrís algo que no habías entendido.</p>`,
      "<h2>✍️ El ejemplo de la carrera</h2>",
      "<p>Si en una carrera pasás al que va <strong>segundo</strong>, ¿en qué puesto quedás? La respuesta rápida es \"primero\", pero quedás <strong>segundo</strong>: ocupás su lugar. Es el ejemplo de por qué hay que comprender antes de responder.</p>",
      "<h2>✅ Para el test</h2>",
      check(["Sé explicar la diferencia entre problema y ejercicio", "Nombro las 3 etapas y sé que son dinámicas", "Entiendo el error como parte del proceso, no como fracaso"]),
    ]),
    "Bloque 3 · Analizar y comprender el problema": h([
      box("🎯 <strong>En una línea:</strong> la mayoría de los errores no son de cálculo sino de lectura. Primero <strong>la incógnita</strong>, después los datos."),
      "<h2>🪜 El paso a paso</h2>",
      ol([
        "<strong>Leé el enunciado completo</strong>, atento a la puntuación.",
        "<strong>Entendé cada palabra</strong> en su contexto.",
        `<strong>Identificá la incógnita</strong>: qué te piden exactamente. ${mark("Siempre antes de juzgar qué datos sirven")}, porque un dato es relevante o no según la incógnita.`,
        "<strong>Identificá restricciones y datos explícitos</strong>, y decidí cuáles son relevantes.",
        "<strong>Buscá los datos implícitos</strong>: lo que no está escrito pero se deduce (lectura inferencial).",
      ]),
      "<h2>🔑 Palabras que cambian todo</h2>",
      ul([
        "<strong>y</strong> (se cumplen las dos) · <strong>o</strong> (al menos una) · <strong>no</strong>.",
        "<strong>todos, ninguno, algunos, exactamente, al menos, a lo sumo</strong>: \"al menos 3\" es 3 o más y \"a lo sumo 3\" es 3 o menos.",
        "Una doble negación afirma: \"no es cierto que no sea bajo\" quiere decir que es bajo.",
      ]),
      "<h2>✍️ Lo que enseñan los ejemplos de la guía</h2>",
      ul([
        "<strong>Artesano:</strong> \"52 juegos\" y \"52 euros\" se parecen, pero cambian el problema. Leé las unidades.",
        "<strong>Puertas del hotel:</strong> \"consecutivos\" se modela como N, N+1, N+2, N+3.",
        "<strong>Agentes:</strong> con fechas, el día siguiente no siempre es N+1 (cambia el mes).",
        "<strong>Frascos:</strong> la incógnita puede estar en cualquier parte del enunciado, no solo al final.",
        "<strong>Natatorio:</strong> una pregunta que aparece dentro de un diálogo no tiene por qué ser la incógnita.",
        "<strong>Canteros:</strong> armar una tabla de incógnita y datos ordena la lectura.",
      ]),
      "<h2>❓ Para decidir si un dato es relevante</h2>",
      ul(["¿Se relaciona con la incógnita?", "¿Lo necesito para llegar a la respuesta?", "¿Qué pasa si lo saco: cambia la solución?"]),
      "<h2>✅ Checklist con cada enunciado</h2>",
      check(["Subrayé la incógnita con mis palabras", "Listé datos y restricciones", "Marqué los datos que sobran", "Busqué lo que el enunciado da por sobreentendido"]),
    ]),
    "Bloque 4 · Construcción de la solución (5 estrategias)": h([
      box("🎯 <strong>En una línea:</strong> una estrategia es una <strong>idea que guía</strong>, no una receta. Se pueden combinar."),
      "<h2>1️⃣ Cambiar la representación</h2>",
      ul([
        "Pasar el texto a un dibujo, tabla, diagrama, línea o ecuación.",
        "Sirve cuando la información está desparramada, hay muchas relaciones, posiciones u órdenes.",
        "<strong>Voces:</strong> ordenar en una línea deja ver A &lt; R &lt; C.",
        "<strong>Encuestas:</strong> si 16 personas son 2/9 del total, el total es 72. Con un diagrama de conjuntos: 6 solo agua, 8 solo gas, 42 las dos y 16 ninguna.",
      ]),
      "<h2>2️⃣ Dividir para conquistar</h2>",
      ul([
        "Partir el problema en subproblemas más chicos y resolverlos en orden.",
        "Preguntas guía: ¿qué necesito saber antes de poder responder? ¿qué puedo calcular ya con lo que tengo?",
        "<strong>Club (temporada 2):</strong> primero cuántos socios (520), después cuántos fueron el domingo (468), y recién ahí la recaudación (468 × $2.000 = $936.000).",
      ]),
      "<h2>3️⃣ Elaborar una hipótesis</h2>",
      ul([
        "Suponer un valor o situación y seguir las consecuencias. Si choca con un dato, la descartás y probás otra.",
        `Elegí la hipótesis ${mark("más prometedora")}: la que deja menos casos por revisar.`,
        "Descartar una hipótesis no es fracasar: achica la búsqueda.",
        "<strong>Del 1 al 9:</strong> como 91 = 7 × 13, la casilla tiene que ser 7, y desde ahí se completa el resto.",
      ]),
      "<h2>4️⃣ Razonar hacia atrás</h2>",
      ul([
        "Arrancar desde el final conocido y deshacer los pasos.",
        "<strong>Relojes de arena de 7 y 11 para medir 15:</strong> largás los dos; cuando termina el de 7, ponés el huevo (al de 11 le quedan 4); cuando termina el de 11, lo das vuelta. 4 + 11 = 15.",
        "<strong>Colección de llaveros:</strong> terminan 16, 16 y 16. Deshaciendo el jueves, el martes y el lunes se llega a Jaime 26, Nicolás 14 y Tomás 8.",
      ]),
      "<h2>5️⃣ Reducir el espacio de búsqueda</h2>",
      ul([
        "Cuando hay demasiadas posibilidades, primero descartá las imposibles.",
        `Empezá por ${mark("la restricción más estricta")}, la que más casos elimina.`,
        "Las soluciones \"en espejo\" (leer de izquierda a derecha o al revés) son la misma si el enunciado no da un sentido.",
        "<strong>Cuatro pueblos:</strong> Rojos al lado de Verdes, Rojos no al lado de Grises y Azules no al lado de Grises. Queda Grises · Verdes · Rojos · Azules, así que el único vecino de los Grises son <strong>los Verdes</strong>.",
      ]),
      "<h2>📝 Justificar el procedimiento</h2>",
      "<p>Muchos problemas piden \"escriba el procedimiento\". No alcanza con la cuenta: hay que explicar las decisiones y relaciones para que otro pueda seguirte.</p>",
      ul([
        "<strong>La Terraza:</strong> dos rectángulos iguales de lados x e y, contorno 66 m y baranda de 9 m.",
        "Del contorno sale 3x + 3y = 57. Del dibujo, x = y + 9.",
        "Resolviendo, y = 5 m y x = 14 m. Superficie del granito: 14 × 5 = <strong>70 m²</strong>.",
      ]),
      "<h2>✅ Para el test</h2>",
      check(["Reconozco qué estrategia conviene según el problema", "Puedo explicar cada ejemplo de la guía con mis palabras", "Escribo el procedimiento, no solo el resultado"]),
    ]),
    "Bloque 5 · Verificación de la solución": h([
      box("🎯 <strong>En una línea:</strong> el problema no termina cuando tenés un número. Termina cuando comprobaste que <strong>responde lo que se pregunta</strong> y <strong>cumple todos los datos</strong>."),
      "<h2>1️⃣ ¿Responde la incógnita?</h2>",
      ul([
        "<strong>Contraseña:</strong> 4 dígitos distintos, número par y múltiplo de 5 (termina en 0), y los dígitos suman 8. La lista de las 12 contraseñas cumple todo, pero preguntaban <strong>cuántas</strong>: la respuesta es <strong>12</strong>, no la lista.",
        "Te piden cantidad, combinación, persona, orden o justificación: respondé eso. Si piden la edad, el año de nacimiento no alcanza.",
        `Poné ${mark("unidades")}: 15 no es lo mismo que 15 km, 15 litros o 15 personas.`,
        "Si es de opción múltiple, decí explícitamente qué opción elegís.",
      ]),
      "<h2>2️⃣ ¿Es consistente con los datos y restricciones?</h2>",
      ul([
        "<strong>Soldados:</strong> Pedro 40, Luis 20 y Sebastián 25. Suman 85, Luis es la mitad de Pedro y Pedro le lleva 15 a Sebastián: todo cierra.",
        "Preguntas: ¿esta condición se cumple? ¿ignoré alguna restricción? ¿la respuesta contradice algo?",
        "Si algo no cierra, es una alarma útil: volvé a revisar el proceso o empezá de nuevo.",
      ]),
      "<h2>💡 Por qué importa</h2>",
      ul(["La gente con experiencia siempre se toma unos minutos para revisar.", "Verificar también enseña: a veces encontrás un camino más corto.", "En el examen es la diferencia entre un problema bien resuelto y uno que responde otra cosa."]),
      "<h2>✅ Al final de cada problema</h2>",
      check(["Releí la incógnita y mi respuesta contesta eso", "Probé la respuesta contra cada dato y restricción", "Puse unidades y tiene sentido en el contexto", "Si piden procedimiento, está escrito"]),
    ]),
  },
};
