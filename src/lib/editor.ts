import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import {
  closeSearchPanel,
  findNext,
  findPrevious,
  openSearchPanel,
  search,
} from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { editorSearchPhrases, type Lang } from "./i18n";
import {
  katexCompletionExtension,
  setKatexPickHandler,
  setKatexSuggest,
} from "./katex-complete";
import { moveLinesDown, moveLinesUp } from "./move-lines";
import type { LatexSuggest } from "./settings";

/** The notebook from the product sketch. Opening it is not an edit. */
const sampleNotes: Record<Lang, string> = {
  en: `# My notebook

A place to organize my ideas.

## Tasks

- [x] Create Latebra
- [ ] Learn Rust
- [ ] Read 20 pages

Text in **bold**, *italic*, ~~strikethrough~~, and ==underline==.

Inline code: \`Ctrl+S\`.

\`\`\`js
console.log("hello");
\`\`\`

| Day | Pages |
| --- | ---: |
| Monday | 12 |
| Tuesday | 19 |

[Markdown](https://commonmark.org/)

The formula $E = mc^2$.

\`\`\`chart
{
  "type": "bar",
  "data": {
    "labels": ["Monday", "Tuesday", "Wednesday"],
    "datasets": [{ "label": "Pages", "data": [12, 19, 8] }]
  }
}
\`\`\`

## Reflections

> Life is what we make of it.
`,
  es: `# Mi cuaderno

Un lugar donde organizar mis ideas.

## Tareas

- [x] Crear Latebra
- [ ] Aprender Rust
- [ ] Leer 20 páginas

Texto en **negrita**, *cursiva*, ~~tachado~~ y ==subrayado==.

Código en línea: \`Ctrl+S\`.

\`\`\`js
console.log("hola");
\`\`\`

| Día | Páginas |
| --- | ---: |
| Lunes | 12 |
| Martes | 19 |

[Markdown](https://commonmark.org/)

La fórmula $E = mc^2$.

\`\`\`chart
{
  "type": "bar",
  "data": {
    "labels": ["Lunes", "Martes", "Miércoles"],
    "datasets": [{ "label": "Páginas", "data": [12, 19, 8] }]
  }
}
\`\`\`

## Reflexiones

> La vida es aquello que hacemos de ella.
`,
  fr: `# Mon carnet

Un endroit pour organiser mes idées.

## Tâches

- [x] Créer Latebra
- [ ] Apprendre Rust
- [ ] Lire 20 pages

Texte en **gras**, *italique*, ~~barré~~ et ==souligné==.

Code en ligne : \`Ctrl+S\`.

\`\`\`js
console.log("bonjour");
\`\`\`

| Jour | Pages |
| --- | ---: |
| Lundi | 12 |
| Mardi | 19 |

[Markdown](https://commonmark.org/)

La formule $E = mc^2$.

\`\`\`chart
{
  "type": "bar",
  "data": {
    "labels": ["Lundi", "Mardi", "Mercredi"],
    "datasets": [{ "label": "Pages", "data": [12, 19, 8] }]
  }
}
\`\`\`

## Réflexions

> La vie est ce que nous en faisons.
`,
};

/** Sample note in the interface language. */
export function sampleNote(lang: Lang): string {
  return sampleNotes[lang];
}

/**
KaTeX cheat sheet for Latebra.
Inline math is \`$...$\` with no space after the dollar. Display math is \`$$...$$\`.
A fenced block stays code, so the copy-paste examples do not render.
*/
const katexGuides: Record<Lang, string> = {
  en: `# KaTeX guide

Latebra renders formulas with KaTeX. Inline math sits between single dollars, with no space after the opening \`$\`: \`$E = mc^2$\`. Display math uses \`$$\` on its own lines, or one line such as \`$$E = mc^2$$\`.

- 1. Basic operations and structure
- 2. Calculus and algebra
- 3. Comparisons and logic
- 4. Greek letters
- 5. Latebra and KaTeX tips
- 6. Extra symbols, order, and sets
- 7. Matrices

## 1. Basic operations and structure

| Concept | Code | Result |
| --- | --- | --- |
| Fraction | \`\\frac{a}{b}\` | $\\frac{a}{b}$ |
| Power / superscript | \`x^{2}\` | $x^{2}$ |
| Subscript | \`x_{i}\` | $x_{i}$ |
| Square root | \`\\sqrt{x}\` | $\\sqrt{x}$ |
| n-th root | \`\\sqrt[n]{x}\` | $\\sqrt[n]{x}$ |
| Multiplication (dot) | \`a \\cdot b\` | $a \\cdot b$ |
| Multiplication (cross) | \`a \\times b\` | $a \\times b$ |

- \`frac\`: *fraction*
- \`sqrt\`: *square root*
- \`cdot\`: *centered dot*
- \`times\`: *times*

## 2. Calculus and algebra

| Concept | Code | Result |
| --- | --- | --- |
| Sum | \`\\sum_{i=1}^{n}\` | $\\sum_{i=1}^{n}$ |
| Integral | \`\\int_{a}^{b}\` | $\\int_{a}^{b}$ |
| Limit | \`\\lim_{x \\to \\infty}\` | $\\lim_{x \\to \\infty}$ |
| Infinity | \`\\infty\` | $\\infty$ |
| Partial derivative | \`\\partial\` | $\\partial$ |
| Vector | \`\\vec{v}\` | $\\vec{v}$ |

- \`sum\`: *sum*
- \`int\`: *integral*
- \`lim\`: *limit*
- \`to\`: *to*
- \`infty\`: *infinity*
- \`partial\`: *partial*
- \`vec\`: *vector*

## 3. Comparisons and logic

| Concept | Code | Result |
| --- | --- | --- |
| Not equal | \`\\neq\` | $\\neq$ |
| Approximately | \`\\approx\` | $\\approx$ |
| Less than or equal | \`\\leq\` | $\\leq$ |
| Greater than or equal | \`\\geq\` | $\\geq$ |
| Implies | \`\\Rightarrow\` | $\\Rightarrow$ |
| Belongs to | \`\\in\` | $\\in$ |
| For all / Exists | \`\\forall\` / \`\\exists\` | $\\forall$ / $\\exists$ |
| Logical and | \`\\land\` | $\\land$ |
| Logical or | \`\\lor\` | $\\lor$ |

- \`neq\`: *not equal*
- \`approx\`: *approximately*
- \`leq\`: *less than or equal*
- \`geq\`: *greater than or equal*
- \`Rightarrow\`: *right arrow*
- \`in\`: *in*
- \`forall\`: *for all*
- \`exists\`: *exists*
- \`land\`: *logical and*
- \`lor\`: *logical or*

## 4. Greek letters

Put a backslash \`\\\` before the English name. Capitalize the first letter for a capital Greek letter.

- Lowercase: \`\\alpha\` ($\\alpha$), \`\\beta\` ($\\beta$), \`\\gamma\` ($\\gamma$), \`\\theta\` ($\\theta$), \`\\lambda\` ($\\lambda$), \`\\pi\` ($\\pi$), \`\\sigma\` ($\\sigma$), \`\\omega\` ($\\omega$)
- Uppercase: \`\\Delta\` ($\\Delta$), \`\\Sigma\` ($\\Sigma$), \`\\Omega\` ($\\Omega$)

## 5. Latebra and KaTeX tips

- A space after the opening \`$\` leaves the dollars as text: \`$ x$\` is not a formula. Write \`$x$\`.
- Latebra reads \`$...$\` and \`$$...$$\`. It does not treat \`\\(\` or \`\\[\` as math.
- Upright text inside a formula: \`\\text{here is your text}\` ($\\text{here is your text}$).
- Visible braces: \`\\{\` and \`\\}\` ($\\{ \\}$).
- Align several equations on \`=\` with \`aligned\` and \`\\\\\` for line breaks:

\`\`\`latex
$$
\\begin{aligned}
x + y &= 10 \\\\
2x - y &= 5
\\end{aligned}
$$
\`\`\`

$$
\\begin{aligned}
x + y &= 10 \\\\
2x - y &= 5
\\end{aligned}
$$

## 6. Extra symbols, order, and sets

| Concept | Code | Result |
| --- | --- | --- |
| Less than | \`\\lt\` | $\\lt$ |
| Greater than | \`\\gt\` | $\\gt$ |
| Much less / much greater | \`\\ll\` / \`\\gg\` | $\\ll$ / $\\gg$ |
| Equivalent | \`\\equiv\` | $\\equiv$ |
| Proportional to | \`\\propto\` | $\\propto$ |
| Plus or minus | \`\\pm\` | $\\pm$ |
| If and only if | \`\\Leftrightarrow\` | $\\Leftrightarrow$ |
| Therefore / because | \`\\therefore\` / \`\\because\` | $\\therefore$ / $\\because$ |
| Does not belong to | \`\\notin\` | $\\notin$ |
| Subset / subset or equal | \`\\subset\` / \`\\subseteq\` | $\\subset$ / $\\subseteq$ |
| Union / intersection | \`\\cup\` / \`\\cap\` | $\\cup$ / $\\cap$ |
| Empty set | \`\\emptyset\` or \`\\varnothing\` | $\\emptyset$ / $\\varnothing$ |
| Number sets | \`\\mathbb{R}\`, \`\\mathbb{N}\`, \`\\mathbb{Z}\` | $\\mathbb{R}$, $\\mathbb{N}$, $\\mathbb{Z}$ |
| Cross product / dot product | \`\\vec{u} \\times \\vec{v}\` / \`\\vec{u} \\cdot \\vec{v}\` | $\\vec{u} \\times \\vec{v}$ / $\\vec{u} \\cdot \\vec{v}$ |
| Absolute value / norm | \`\\lvert x \\rvert\` / \`\\lVert \\vec{v} \\rVert\` | $\\lvert x \\rvert$ / $\\lVert \\vec{v} \\rVert$ |

## 7. Matrices

| Environment | Delimiters | Typical use |
| --- | --- | --- |
| \`pmatrix\` | parentheses | Linear algebra |
| \`bmatrix\` | square brackets | Common in programming |
| \`Bmatrix\` | braces | Braces |
| \`vmatrix\` | single bars | Determinant |
| \`Vmatrix\` | double bars | Matrix norm |
| \`smallmatrix\` | compact | Inline formulas |

### Ready to copy

1. **$2 \\times 2$ matrix with brackets:**

\`\`\`latex
$$\\begin{bmatrix} 2 & -1 \\\\ 0 & 3 \\end{bmatrix}$$
\`\`\`

$$\\begin{bmatrix} 2 & -1 \\\\ 0 & 3 \\end{bmatrix}$$

2. **$3 \\times 3$ identity:**

\`\`\`latex
$$I_3 = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$$
\`\`\`

$$I_3 = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$$

3. **General $m \\times n$ matrix:**

\`\`\`latex
$$A = \\begin{pmatrix}
a_{11} & a_{12} & \\cdots & a_{1n} \\\\
a_{21} & a_{22} & \\cdots & a_{2n} \\\\
\\vdots & \\vdots & \\ddots & \\vdots \\\\
a_{m1} & a_{m2} & \\cdots & a_{mn}
\\end{pmatrix}$$
\`\`\`

$$A = \\begin{pmatrix} a_{11} & a_{12} & \\cdots & a_{1n} \\\\ a_{21} & a_{22} & \\cdots & a_{2n} \\\\ \\vdots & \\vdots & \\ddots & \\vdots \\\\ a_{m1} & a_{m2} & \\cdots & a_{mn} \\end{pmatrix}$$

4. **Augmented matrix:**

\`\`\`latex
$$\\left[\\begin{array}{cc|c}
2 & 1 & 100 \\\\
1 & 1 & 80
\\end{array}\\right]$$
\`\`\`

$$\\left[\\begin{array}{cc|c} 2 & 1 & 100 \\\\ 1 & 1 & 80 \\end{array}\\right]$$

5. **Determinant:**

\`\`\`latex
$$\\det(A) = \\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2$$
\`\`\`

$$\\det(A) = \\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2$$

6. **Diagonal / block matrix:**

\`\`\`latex
$$D = \\operatorname{diag}(d_1, d_2, \\dots, d_n), \\quad
M = \\begin{pmatrix} A & B \\\\ 0 & C \\end{pmatrix}$$
\`\`\`

$$D = \\operatorname{diag}(d_1, d_2, \\dots, d_n), \\quad M = \\begin{pmatrix} A & B \\\\ 0 & C \\end{pmatrix}$$

7. **Small inline matrix (\`smallmatrix\`):**

\`\`\`latex
The basis vector is $\\bigl(\\begin{smallmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{smallmatrix}\\bigr)$.
\`\`\`

The basis vector is $\\bigl(\\begin{smallmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{smallmatrix}\\bigr)$.
`,
  es: `# Guía KaTeX

Latebra renderiza las fórmulas con KaTeX. Una fórmula en línea va entre dólares simples, sin espacio tras el \`$\` de apertura: \`$E = mc^2$\`. Un bloque usa \`$$\` en líneas propias, o una sola línea como \`$$E = mc^2$$\`.

- 1. Operaciones básicas y estructura
- 2. Cálculo y álgebra
- 3. Comparaciones y lógica
- 4. Letras griegas
- 5. Trucos de Latebra y KaTeX
- 6. Símbolos extra, orden y conjuntos
- 7. Matrices

## 1. Operaciones básicas y estructura

| Concepto | Código | Resultado |
| --- | --- | --- |
| Fracción | \`\\frac{a}{b}\` | $\\frac{a}{b}$ |
| Potencia / Superíndice | \`x^{2}\` | $x^{2}$ |
| Subíndice | \`x_{i}\` | $x_{i}$ |
| Raíz cuadrada | \`\\sqrt{x}\` | $\\sqrt{x}$ |
| Raíz n-ésima | \`\\sqrt[n]{x}\` | $\\sqrt[n]{x}$ |
| Multiplicación (punto) | \`a \\cdot b\` | $a \\cdot b$ |
| Multiplicación (cruz) | \`a \\times b\` | $a \\times b$ |

- \`frac\`: *fraction* (fracción)
- \`sqrt\`: *square root* (raíz cuadrada)
- \`cdot\`: *centered dot* (punto centrado)
- \`times\`: *times* (por / multiplicación)

## 2. Cálculo y álgebra

| Concepto | Código | Resultado |
| --- | --- | --- |
| Sumatorio | \`\\sum_{i=1}^{n}\` | $\\sum_{i=1}^{n}$ |
| Integral | \`\\int_{a}^{b}\` | $\\int_{a}^{b}$ |
| Límite | \`\\lim_{x \\to \\infty}\` | $\\lim_{x \\to \\infty}$ |
| Infinito | \`\\infty\` | $\\infty$ |
| Derivada parcial | \`\\partial\` | $\\partial$ |
| Vector (flecha arriba) | \`\\vec{v}\` | $\\vec{v}$ |

- \`sum\`: *sum* (suma / sumatorio)
- \`int\`: *integral* (integral)
- \`lim\`: *limit* (límite)
- \`to\`: *to* (tiende a)
- \`infty\`: *infinity* (infinito)
- \`partial\`: *partial* (parcial)
- \`vec\`: *vector* (vector)

## 3. Comparaciones y lógica

| Concepto | Código | Resultado |
| --- | --- | --- |
| Diferente / Distinto | \`\\neq\` | $\\neq$ |
| Aproximado | \`\\approx\` | $\\approx$ |
| Menor o igual | \`\\leq\` | $\\leq$ |
| Mayor o igual | \`\\geq\` | $\\geq$ |
| Implica (flecha) | \`\\Rightarrow\` | $\\Rightarrow$ |
| Pertenece a | \`\\in\` | $\\in$ |
| Para todo / Existe | \`\\forall\` / \`\\exists\` | $\\forall$ / $\\exists$ |
| And lógico | \`\\land\` | $\\land$ |
| Or lógico | \`\\lor\` | $\\lor$ |

- \`neq\`: *not equal* (no igual)
- \`approx\`: *approximately* (aproximadamente)
- \`leq\`: *less than or equal* (menor o igual)
- \`geq\`: *greater than or equal* (mayor o igual)
- \`Rightarrow\`: *right arrow* (flecha a la derecha)
- \`in\`: *in* (en / pertenece)
- \`forall\`: *for all* (para todo)
- \`exists\`: *exists* (existe)
- \`land\`: *logical and* (y lógico)
- \`lor\`: *logical or* (o lógico)

## 4. Letras griegas

Pon una barra invertida \`\\\` antes del nombre en inglés. La primera letra en mayúscula da la letra griega mayúscula.

- Minúsculas: \`\\alpha\` ($\\alpha$), \`\\beta\` ($\\beta$), \`\\gamma\` ($\\gamma$), \`\\theta\` ($\\theta$), \`\\lambda\` ($\\lambda$), \`\\pi\` ($\\pi$), \`\\sigma\` ($\\sigma$), \`\\omega\` ($\\omega$)
- Mayúsculas: \`\\Delta\` ($\\Delta$), \`\\Sigma\` ($\\Sigma$), \`\\Omega\` ($\\Omega$)

## 5. Trucos de Latebra y KaTeX

- Un espacio tras el \`$\` de apertura deja los dólares como texto: \`$ x$\` no es una fórmula. Escribe \`$x$\`.
- Latebra lee \`$...$\` y \`$$...$$\`. No trata \`\\(\` ni \`\\[\` como matemáticas.
- Texto normal dentro de una fórmula: \`\\text{aquí tu texto}\` ($\\text{aquí tu texto}$).
- Llaves visibles: \`\\{\` y \`\\}\` ($\\{ \\}$).
- Alinear varias ecuaciones por el signo \`=\`: usa \`aligned\` y \`\\\\\` para los saltos de línea:

\`\`\`latex
$$
\\begin{aligned}
x + y &= 10 \\\\
2x - y &= 5
\\end{aligned}
$$
\`\`\`

$$
\\begin{aligned}
x + y &= 10 \\\\
2x - y &= 5
\\end{aligned}
$$

## 6. Símbolos extra, orden y conjuntos

| Concepto | Código | Resultado |
| --- | --- | --- |
| Menor que | \`\\lt\` | $\\lt$ |
| Mayor que | \`\\gt\` | $\\gt$ |
| Mucho menor / Mucho mayor | \`\\ll\` / \`\\gg\` | $\\ll$ / $\\gg$ |
| Equivalente | \`\\equiv\` | $\\equiv$ |
| Proporcional a | \`\\propto\` | $\\propto$ |
| Más menos | \`\\pm\` | $\\pm$ |
| Si y solo si | \`\\Leftrightarrow\` | $\\Leftrightarrow$ |
| Por lo tanto / Porque | \`\\therefore\` / \`\\because\` | $\\therefore$ / $\\because$ |
| No pertenece a | \`\\notin\` | $\\notin$ |
| Subconjunto / Subconjunto o igual | \`\\subset\` / \`\\subseteq\` | $\\subset$ / $\\subseteq$ |
| Unión / Intersección | \`\\cup\` / \`\\cap\` | $\\cup$ / $\\cap$ |
| Conjunto vacío | \`\\emptyset\` o \`\\varnothing\` | $\\emptyset$ / $\\varnothing$ |
| Conjuntos numéricos | \`\\mathbb{R}\`, \`\\mathbb{N}\`, \`\\mathbb{Z}\` | $\\mathbb{R}$, $\\mathbb{N}$, $\\mathbb{Z}$ |
| Producto vectorial / Producto escalar | \`\\vec{u} \\times \\vec{v}\` / \`\\vec{u} \\cdot \\vec{v}\` | $\\vec{u} \\times \\vec{v}$ / $\\vec{u} \\cdot \\vec{v}$ |
| Valor absoluto / Norma | \`\\lvert x \\rvert\` / \`\\lVert \\vec{v} \\rVert\` | $\\lvert x \\rvert$ / $\\lVert \\vec{v} \\rVert$ |

## 7. Matrices

| Entorno | Delimitadores | Uso típico |
| --- | --- | --- |
| \`pmatrix\` | paréntesis | Álgebra lineal |
| \`bmatrix\` | corchetes | Habitual en programación |
| \`Bmatrix\` | llaves | Llaves |
| \`vmatrix\` | barras simples | Determinante |
| \`Vmatrix\` | barras dobles | Norma matricial |
| \`smallmatrix\` | compacta | Fórmulas en línea |

### Listos para copiar

1. **Matriz $2 \\times 2$ con corchetes:**

\`\`\`latex
$$\\begin{bmatrix} 2 & -1 \\\\ 0 & 3 \\end{bmatrix}$$
\`\`\`

$$\\begin{bmatrix} 2 & -1 \\\\ 0 & 3 \\end{bmatrix}$$

2. **Matriz identidad $3 \\times 3$:**

\`\`\`latex
$$I_3 = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$$
\`\`\`

$$I_3 = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$$

3. **Matriz general $m \\times n$:**

\`\`\`latex
$$A = \\begin{pmatrix}
a_{11} & a_{12} & \\cdots & a_{1n} \\\\
a_{21} & a_{22} & \\cdots & a_{2n} \\\\
\\vdots & \\vdots & \\ddots & \\vdots \\\\
a_{m1} & a_{m2} & \\cdots & a_{mn}
\\end{pmatrix}$$
\`\`\`

$$A = \\begin{pmatrix} a_{11} & a_{12} & \\cdots & a_{1n} \\\\ a_{21} & a_{22} & \\cdots & a_{2n} \\\\ \\vdots & \\vdots & \\ddots & \\vdots \\\\ a_{m1} & a_{m2} & \\cdots & a_{mn} \\end{pmatrix}$$

4. **Matriz aumentada:**

\`\`\`latex
$$\\left[\\begin{array}{cc|c}
2 & 1 & 100 \\\\
1 & 1 & 80
\\end{array}\\right]$$
\`\`\`

$$\\left[\\begin{array}{cc|c} 2 & 1 & 100 \\\\ 1 & 1 & 80 \\end{array}\\right]$$

5. **Determinante:**

\`\`\`latex
$$\\det(A) = \\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2$$
\`\`\`

$$\\det(A) = \\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2$$

6. **Matriz diagonal / por bloques:**

\`\`\`latex
$$D = \\operatorname{diag}(d_1, d_2, \\dots, d_n), \\quad
M = \\begin{pmatrix} A & B \\\\ 0 & C \\end{pmatrix}$$
\`\`\`

$$D = \\operatorname{diag}(d_1, d_2, \\dots, d_n), \\quad M = \\begin{pmatrix} A & B \\\\ 0 & C \\end{pmatrix}$$

7. **Matriz pequeña en línea (\`smallmatrix\`):**

\`\`\`latex
El vector base es $\\bigl(\\begin{smallmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{smallmatrix}\\bigr)$.
\`\`\`

El vector base es $\\bigl(\\begin{smallmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{smallmatrix}\\bigr)$.
`,
  fr: `# Guide KaTeX

Latebra affiche les formules avec KaTeX. Une formule en ligne se place entre dollars simples, sans espace après le \`$\` d'ouverture : \`$E = mc^2$\`. Un bloc utilise \`$$\` sur ses propres lignes, ou une seule ligne comme \`$$E = mc^2$$\`.

- 1. Opérations de base et structure
- 2. Calcul et algèbre
- 3. Comparaisons et logique
- 4. Lettres grecques
- 5. Astuces Latebra et KaTeX
- 6. Symboles extra, ordre et ensembles
- 7. Matrices

## 1. Opérations de base et structure

| Concept | Code | Résultat |
| --- | --- | --- |
| Fraction | \`\\frac{a}{b}\` | $\\frac{a}{b}$ |
| Puissance / Exposant | \`x^{2}\` | $x^{2}$ |
| Indice | \`x_{i}\` | $x_{i}$ |
| Racine carrée | \`\\sqrt{x}\` | $\\sqrt{x}$ |
| Racine n-ième | \`\\sqrt[n]{x}\` | $\\sqrt[n]{x}$ |
| Multiplication (point) | \`a \\cdot b\` | $a \\cdot b$ |
| Multiplication (croix) | \`a \\times b\` | $a \\times b$ |

- \`frac\` : *fraction*
- \`sqrt\` : *square root* (racine carrée)
- \`cdot\` : *centered dot* (point centré)
- \`times\` : *times* (fois)

## 2. Calcul et algèbre

| Concept | Code | Résultat |
| --- | --- | --- |
| Somme | \`\\sum_{i=1}^{n}\` | $\\sum_{i=1}^{n}$ |
| Intégrale | \`\\int_{a}^{b}\` | $\\int_{a}^{b}$ |
| Limite | \`\\lim_{x \\to \\infty}\` | $\\lim_{x \\to \\infty}$ |
| Infini | \`\\infty\` | $\\infty$ |
| Dérivée partielle | \`\\partial\` | $\\partial$ |
| Vecteur | \`\\vec{v}\` | $\\vec{v}$ |

- \`sum\` : *sum* (somme)
- \`int\` : *integral* (intégrale)
- \`lim\` : *limit* (limite)
- \`to\` : *to* (tend vers)
- \`infty\` : *infinity* (infini)
- \`partial\` : *partial* (partielle)
- \`vec\` : *vector* (vecteur)

## 3. Comparaisons et logique

| Concept | Code | Résultat |
| --- | --- | --- |
| Différent | \`\\neq\` | $\\neq$ |
| Environ | \`\\approx\` | $\\approx$ |
| Inférieur ou égal | \`\\leq\` | $\\leq$ |
| Supérieur ou égal | \`\\geq\` | $\\geq$ |
| Implique | \`\\Rightarrow\` | $\\Rightarrow$ |
| Appartient à | \`\\in\` | $\\in$ |
| Pour tout / Il existe | \`\\forall\` / \`\\exists\` | $\\forall$ / $\\exists$ |
| Et logique | \`\\land\` | $\\land$ |
| Ou logique | \`\\lor\` | $\\lor$ |

- \`neq\` : *not equal* (différent)
- \`approx\` : *approximately* (environ)
- \`leq\` : *less than or equal* (inférieur ou égal)
- \`geq\` : *greater than or equal* (supérieur ou égal)
- \`Rightarrow\` : *right arrow* (flèche vers la droite)
- \`in\` : *in* (appartient)
- \`forall\` : *for all* (pour tout)
- \`exists\` : *exists* (il existe)
- \`land\` : *logical and* (et logique)
- \`lor\` : *logical or* (ou logique)

## 4. Lettres grecques

Placez une barre inverse \`\\\` avant le nom anglais. La première lettre en majuscule donne la lettre grecque majuscule.

- Minuscules : \`\\alpha\` ($\\alpha$), \`\\beta\` ($\\beta$), \`\\gamma\` ($\\gamma$), \`\\theta\` ($\\theta$), \`\\lambda\` ($\\lambda$), \`\\pi\` ($\\pi$), \`\\sigma\` ($\\sigma$), \`\\omega\` ($\\omega$)
- Majuscules : \`\\Delta\` ($\\Delta$), \`\\Sigma\` ($\\Sigma$), \`\\Omega\` ($\\Omega$)

## 5. Astuces Latebra et KaTeX

- Un espace après le \`$\` d'ouverture laisse les dollars comme texte : \`$ x$\` n'est pas une formule. Écrivez \`$x$\`.
- Latebra lit \`$...$\` et \`$$...$$\`. Elle ne traite pas \`\\(\` ni \`\\[\` comme des mathématiques.
- Texte droit dans une formule : \`\\text{votre texte ici}\` ($\\text{votre texte ici}$).
- Accolades visibles : \`\\{\` et \`\\}\` ($\\{ \\}$).
- Aligner plusieurs équations sur \`=\` : utilisez \`aligned\` et \`\\\\\` pour les sauts de ligne :

\`\`\`latex
$$
\\begin{aligned}
x + y &= 10 \\\\
2x - y &= 5
\\end{aligned}
$$
\`\`\`

$$
\\begin{aligned}
x + y &= 10 \\\\
2x - y &= 5
\\end{aligned}
$$

## 6. Symboles extra, ordre et ensembles

| Concept | Code | Résultat |
| --- | --- | --- |
| Inférieur à | \`\\lt\` | $\\lt$ |
| Supérieur à | \`\\gt\` | $\\gt$ |
| Beaucoup plus petit / plus grand | \`\\ll\` / \`\\gg\` | $\\ll$ / $\\gg$ |
| Équivalent | \`\\equiv\` | $\\equiv$ |
| Proportionnel à | \`\\propto\` | $\\propto$ |
| Plus ou moins | \`\\pm\` | $\\pm$ |
| Si et seulement si | \`\\Leftrightarrow\` | $\\Leftrightarrow$ |
| Donc / Parce que | \`\\therefore\` / \`\\because\` | $\\therefore$ / $\\because$ |
| N'appartient pas à | \`\\notin\` | $\\notin$ |
| Sous-ensemble / Sous-ensemble ou égal | \`\\subset\` / \`\\subseteq\` | $\\subset$ / $\\subseteq$ |
| Union / Intersection | \`\\cup\` / \`\\cap\` | $\\cup$ / $\\cap$ |
| Ensemble vide | \`\\emptyset\` ou \`\\varnothing\` | $\\emptyset$ / $\\varnothing$ |
| Ensembles de nombres | \`\\mathbb{R}\`, \`\\mathbb{N}\`, \`\\mathbb{Z}\` | $\\mathbb{R}$, $\\mathbb{N}$, $\\mathbb{Z}$ |
| Produit vectoriel / Produit scalaire | \`\\vec{u} \\times \\vec{v}\` / \`\\vec{u} \\cdot \\vec{v}\` | $\\vec{u} \\times \\vec{v}$ / $\\vec{u} \\cdot \\vec{v}$ |
| Valeur absolue / Norme | \`\\lvert x \\rvert\` / \`\\lVert \\vec{v} \\rVert\` | $\\lvert x \\rvert$ / $\\lVert \\vec{v} \\rVert$ |

## 7. Matrices

| Environnement | Délimiteurs | Usage typique |
| --- | --- | --- |
| \`pmatrix\` | parenthèses | Algèbre linéaire |
| \`bmatrix\` | crochets | Courant en programmation |
| \`Bmatrix\` | accolades | Accolades |
| \`vmatrix\` | barres simples | Déterminant |
| \`Vmatrix\` | barres doubles | Norme matricielle |
| \`smallmatrix\` | compacte | Formules en ligne |

### Prêts à copier

1. **Matrice $2 \\times 2$ avec crochets :**

\`\`\`latex
$$\\begin{bmatrix} 2 & -1 \\\\ 0 & 3 \\end{bmatrix}$$
\`\`\`

$$\\begin{bmatrix} 2 & -1 \\\\ 0 & 3 \\end{bmatrix}$$

2. **Matrice identité $3 \\times 3$ :**

\`\`\`latex
$$I_3 = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$$
\`\`\`

$$I_3 = \\begin{pmatrix} 1 & 0 & 0 \\\\ 0 & 1 & 0 \\\\ 0 & 0 & 1 \\end{pmatrix}$$

3. **Matrice générale $m \\times n$ :**

\`\`\`latex
$$A = \\begin{pmatrix}
a_{11} & a_{12} & \\cdots & a_{1n} \\\\
a_{21} & a_{22} & \\cdots & a_{2n} \\\\
\\vdots & \\vdots & \\ddots & \\vdots \\\\
a_{m1} & a_{m2} & \\cdots & a_{mn}
\\end{pmatrix}$$
\`\`\`

$$A = \\begin{pmatrix} a_{11} & a_{12} & \\cdots & a_{1n} \\\\ a_{21} & a_{22} & \\cdots & a_{2n} \\\\ \\vdots & \\vdots & \\ddots & \\vdots \\\\ a_{m1} & a_{m2} & \\cdots & a_{mn} \\end{pmatrix}$$

4. **Matrice augmentée :**

\`\`\`latex
$$\\left[\\begin{array}{cc|c}
2 & 1 & 100 \\\\
1 & 1 & 80
\\end{array}\\right]$$
\`\`\`

$$\\left[\\begin{array}{cc|c} 2 & 1 & 100 \\\\ 1 & 1 & 80 \\end{array}\\right]$$

5. **Déterminant :**

\`\`\`latex
$$\\det(A) = \\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2$$
\`\`\`

$$\\det(A) = \\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix} = -2$$

6. **Matrice diagonale / par blocs :**

\`\`\`latex
$$D = \\operatorname{diag}(d_1, d_2, \\dots, d_n), \\quad
M = \\begin{pmatrix} A & B \\\\ 0 & C \\end{pmatrix}$$
\`\`\`

$$D = \\operatorname{diag}(d_1, d_2, \\dots, d_n), \\quad M = \\begin{pmatrix} A & B \\\\ 0 & C \\end{pmatrix}$$

7. **Petite matrice en ligne (\`smallmatrix\`) :**

\`\`\`latex
Le vecteur de base est $\\bigl(\\begin{smallmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{smallmatrix}\\bigr)$.
\`\`\`

Le vecteur de base est $\\bigl(\\begin{smallmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{smallmatrix}\\bigr)$.
`,
};

/** KaTeX guide in the interface language. */
export function katexGuide(lang: Lang): string {
  return katexGuides[lang];
}

/**
Classes only. Colors live in app.css so a theme change does not rebuild the editor.
*/
const markdownHighlight = HighlightStyle.define([
  { tag: tags.heading1, class: "cm-heading cm-h1" },
  { tag: tags.heading2, class: "cm-heading cm-h2" },
  { tag: tags.heading3, class: "cm-heading" },
  { tag: tags.heading4, class: "cm-heading" },
  { tag: tags.heading5, class: "cm-heading" },
  { tag: tags.heading6, class: "cm-heading" },
  { tag: tags.emphasis, class: "cm-emphasis" },
  { tag: tags.strong, class: "cm-strong" },
  { tag: tags.quote, class: "cm-quote" },
  { tag: tags.monospace, class: "cm-code" },
  { tag: tags.link, class: "cm-link" },
  { tag: tags.url, class: "cm-link" },
  { tag: tags.processingInstruction, class: "cm-mark" },
]);

/** Shift-Alt copies a line in the default keymap. Swallow that chord. */
function leaveLine(): boolean {
  return true;
}

/** Line wrap can change without rebuilding the rest of the editor. */
const wrapCompartment = new Compartment();

/** Whether new editor states wrap long lines. Settings start this on. */
let lineWrapOn = true;

/** Whether new editor states ask the system to check spelling. Settings start this off. */
let spellcheckOn = false;

/** Interface language the spell checker should use. */
let spellLang: Lang = "en";

/** Spell check can change without rebuilding the rest of the editor. */
const spellCompartment = new Compartment();

/** Spell check and its language for the content element. */
function spellExtension(): Extension {
  return EditorView.contentAttributes.of({
    spellcheck: spellcheckOn ? "true" : "false",
    lang: spellLang,
  });
}

/** Remember spell check for the next editor state. */
export function setSpellcheck(on: boolean, lang: Lang): void {
  spellcheckOn = on;
  spellLang = lang;
}

/** Turn spell check on or off in a live editor. */
export function applySpellcheck(view: EditorView, on: boolean, lang: Lang): void {
  setSpellcheck(on, lang);
  view.dispatch({
    effects: spellCompartment.reconfigure(spellExtension()),
  });
}

/** Turn spell check on or off in a saved tab state. */
export function applySpellcheckToState(state: EditorState, on: boolean, lang: Lang): EditorState {
  setSpellcheck(on, lang);
  return state.update({
    effects: spellCompartment.reconfigure(spellExtension()),
  }).state;
}

/** The wrap extension for the current setting. Empty means long lines stay long. */
function wrapExtension(): Extension {
  if (lineWrapOn) {
    return EditorView.lineWrapping;
  }
  return [];
}

/** Remember wrap for the next editor state. */
export function setLineWrap(on: boolean): void {
  lineWrapOn = on;
}

/** Turn wrap on or off in a live editor. */
export function applyLineWrap(view: EditorView, on: boolean): void {
  lineWrapOn = on;
  view.dispatch({
    effects: wrapCompartment.reconfigure(wrapExtension()),
  });
}

/** Turn wrap on or off in a saved tab state. */
export function applyLineWrapToState(state: EditorState, on: boolean): EditorState {
  lineWrapOn = on;
  return state.update({
    effects: wrapCompartment.reconfigure(wrapExtension()),
  }).state;
}

/** KaTeX completion can change without rebuilding the rest of the editor. */
const completeCompartment = new Compartment();

/** Remember the KaTeX menu mode for the next editor state. */
export function setKatexComplete(mode: LatexSuggest, recents: string[]): void {
  setKatexSuggest(mode, recents);
}

/** Remember who stores a command picked from the KaTeX menu. */
export function setKatexCompletePickHandler(handler: ((command: string) => void) | null): void {
  setKatexPickHandler(handler);
}

/** Apply the KaTeX menu mode to a live editor. */
export function applyKatexComplete(view: EditorView, mode: LatexSuggest, recents: string[]): void {
  setKatexSuggest(mode, recents);
  view.dispatch({
    effects: completeCompartment.reconfigure(katexCompletionExtension()),
  });
}

/** Apply the KaTeX menu mode to a saved tab state. */
export function applyKatexCompleteToState(
  state: EditorState,
  mode: LatexSuggest,
  recents: string[],
): EditorState {
  setKatexSuggest(mode, recents);
  return state.update({
    effects: completeCompartment.reconfigure(katexCompletionExtension()),
  }).state;
}

/** Search panel phrases can change without rebuilding the rest of the editor. */
const phrasesCompartment = new Compartment();

/** Language of the search panel. New editor states read this. */
let searchLang: Lang = "en";

/** Phrases for the current interface language. */
function phrasesExtension(): Extension {
  return EditorState.phrases.of(editorSearchPhrases(searchLang));
}

/** Remember the search panel language for the next editor state. */
export function setSearchLang(lang: Lang): void {
  searchLang = lang;
}

/** Put the search panel in this language on a live editor. */
export function applySearchPhrases(view: EditorView, lang: Lang): void {
  searchLang = lang;
  view.dispatch({
    effects: phrasesCompartment.reconfigure(phrasesExtension()),
  });
}

/** Put the search panel in this language on a saved tab state. */
export function applySearchPhrasesToState(state: EditorState, lang: Lang): EditorState {
  searchLang = lang;
  return state.update({
    effects: phrasesCompartment.reconfigure(phrasesExtension()),
  }).state;
}

/** Open the find panel and focus the query field. */
export function openFind(view: EditorView): void {
  openSearchPanel(view);
}

/** Open the find panel and focus the replace field. */
export function openReplace(view: EditorView): void {
  openSearchPanel(view);
  const field = view.dom.querySelector(".cm-panel.cm-search input[name=replace]");
  if (field instanceof HTMLInputElement) {
    field.focus();
    field.select();
  }
}

/** Ctrl+H opens replace. The official search keymap has no Mod-h binding. */
function openReplaceKey(view: EditorView): boolean {
  openReplace(view);
  return true;
}

/** Extensions shared by a fresh editor and a replaced document. */
function editorExtensions(onChange: (text: string) => void): Extension[] {
  return [
    wrapCompartment.of(wrapExtension()),
    spellCompartment.of(spellExtension()),
    completeCompartment.of(katexCompletionExtension()),
    phrasesCompartment.of(phrasesExtension()),
    search({ top: true }),
    drawSelection(),
    history(),
    keymap.of([
      { key: "Alt-ArrowUp", run: moveLinesUp, preventDefault: true },
      { key: "Alt-ArrowDown", run: moveLinesDown, preventDefault: true },
      { key: "Shift-Alt-ArrowUp", run: leaveLine, preventDefault: true },
      { key: "Shift-Alt-ArrowDown", run: leaveLine, preventDefault: true },
      { key: "Mod-f", run: openSearchPanel, scope: "editor search-panel" },
      { key: "Mod-h", run: openReplaceKey, scope: "editor search-panel", preventDefault: true },
      { key: "F3", run: findNext, shift: findPrevious, scope: "editor search-panel", preventDefault: true },
      { key: "Mod-g", run: findNext, shift: findPrevious, scope: "editor search-panel", preventDefault: true },
      { key: "Escape", run: closeSearchPanel, scope: "editor search-panel" },
      ...defaultKeymap,
      ...historyKeymap,
      indentWithTab,
    ]),
    markdown({ base: markdownLanguage }),
    syntaxHighlighting(markdownHighlight),
    EditorView.contentAttributes.of({ "aria-label": "Markdown" }),
    EditorView.updateListener.of((update) => {
      if (!update.docChanged) {
        return;
      }
      onChange(update.state.doc.toString());
    }),
  ];
}

/**
Open a Markdown editor in parent.
onChange receives the whole document after each edit.
*/
export function mountEditor(
  parent: HTMLElement,
  text: string,
  onChange: (text: string) => void,
): EditorView {
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: text,
      extensions: editorExtensions(onChange),
    }),
  });

  return view;
}

/** Fresh editor state for a tab that has not been shown yet. */
export function createEditorState(text: string, onChange: (text: string) => void): EditorState {
  return EditorState.create({
    doc: text,
    extensions: editorExtensions(onChange),
  });
}

/** Put a saved tab state back in the editor. Undo and the cursor come with it. */
export function showEditorState(view: EditorView, state: EditorState): void {
  view.setState(state);
}

/**
Replace the open note.
Undo starts over, so the previous file cannot be undone into this one.
*/
export function replaceDocument(
  view: EditorView,
  text: string,
  onChange: (text: string) => void,
): void {
  view.setState(createEditorState(text, onChange));
}
