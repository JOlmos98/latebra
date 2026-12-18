# Chuleta de comandos LaTeX para Obsidian

## 1. Operaciones básicas y estructura

| Concepto | Código | Resultado |
| :--- | :--- | :--- |
| Fracción | `\frac{a}{b}` | $\frac{a}{b}$ |
| Potencia / Superíndice | `x^{2}` | $x^{2}$ |
| Subíndice | `x_{i}` | $x_{i}$ |
| Raíz cuadrada | `\sqrt{x}` | $\sqrt{x}$ |
| Raíz n-ésima | `\sqrt[n]{x}` | $\sqrt[n]{x}$ |
| Multiplicación (punto) | `a \cdot b` | $a \cdot b$ |
| Multiplicación (cruz) | `a \times b` | $a \times b$ |

---

## 2. Cálculo y Álgebra

| Concepto | Código | Resultado |
| :--- | :--- | :--- |
| Sumatorio | `\sum_{i=1}^{n}` | $\sum_{i=1}^{n}$ |
| Integral | `\int_{a}^{b}` | $\int_{a}^{b}$ |
| Límite | `\lim_{x \to \infty}` | $\lim_{x \to \infty}$ |
| Infinito | `\infty` | $\infty$ |
| Derivada parcial | `\partial` | $\partial$ |
| Vector (flecha arriba) | `\vec{v}` | $\vec{v}$ |

---

## 3. Comparaciones y Lógica

| Concepto | Código | Resultado |
| :--- | :--- | :--- |
| Diferente / Distinto | `\neq` | $\neq$ |
| Aproximado | `\approx` | $\approx$ |
| Menor o igual | `\leq` | $\leq$ |
| Mayor o igual | `\geq` | $\geq$ |
| Implica (flecha) | `\Rightarrow` | $\Rightarrow$ |
| Pertenece a | `\in` | $\in$ |
| Para todo / Existe | `\forall` / `\exists` | $\forall$ / $\exists$ |

---

## 4. Letras griegas (las más comunes)

Pon una barra invertida `\` antes del nombre en inglés (con la primera letra en mayúscula si la quieres en mayúscula):

* **Minúsculas:** `\alpha` ($\alpha$), `\beta` ($\beta$), `\gamma` ($\gamma$), `\theta` ($\theta$), `\lambda` ($\lambda$), `\pi` ($\pi$), `\sigma` ($\sigma$), `\omega` ($\omega$)
* **Mayúsculas:** `\Delta` ($\Delta$), `\Sigma` ($\Sigma$), `\Omega` ($\Omega$)

---

## 5. Trucos clave para Obsidian

* **Texto normal dentro de una fórmula:** Usa `\text{aquí tu texto}` para evitar que las letras salgan en cursiva y sin espacios ($\text{aquí tu texto}$).
* **Llaves visibles:** Como `{ }` se usan para agrupar código en LaTeX, escríbelas escapadas como `\{ \}` para que se rendericen ($\{ \}$).
* **Alinear varias ecuaciones (por el signo `=`):** Usa bloques `$$` con el entorno `aligned` y `\\` para los saltos de línea:

```latex
$$\begin{aligned} x + y &= 10 \\ 2x - y &= 5 \end{aligned}$$
```

Resultado en vista de lectura:

$$
\begin{aligned}
x + y &= 10 \\
2x - y &= 5
\end{aligned}
$$

## 6. Símbolos adicionales, orden y conjuntos

| Concepto                                                   | Código                                             | Resultado                                          |
| :--------------------------------------------------------- | :------------------------------------------------- | :------------------------------------------------- |
| Menor que                                                  | `<` o `\lt`                                        | $\lt$                                              |
| Mayor que                                                  | `>` o `\gt`                                        | $\gt$                                              |
| Mucho menor / Mucho mayor                                  | `\ll` / `\gg`                                      | $\ll$ / $\gg$                                      |
| Equivalente / Idéntico a                                   | `\equiv`                                           | $\equiv$                                           |
| Proporcional a                                             | `\propto`                                          | $\propto$                                          |
| Más menos                                                  | `\pm`                                              | $\pm$                                              |
| Si y solo si (doble implicación)                           | `\Leftrightarrow`                                  | $\Leftrightarrow$                                  |
| Por lo tanto / Porque                                      | `\therefore` / `\because`                          | $\therefore$ / $\because$                          |
| No pertenece a                                             | `\notin`                                           | $\notin$                                           |
| Subconjunto / Subconjunto o igual                          | `\subset` / `\subseteq`                            | $\subset$ / $\subseteq$                            |
| Unión / Intersección                                       | `\cup` / `\cap`                                    | $\cup$ / $\cap$                                    |
| Conjunto vacío                                             | `\emptyset` o `\varnothing`                        | $\emptyset$ / $\varnothing$                        |
| Conjuntos numéricos ($\mathbb{R}, \mathbb{N}, \mathbb{Z}$) | `\mathbb{R}`, `\mathbb{N}`, `\mathbb{Z}`           | $\mathbb{R}$, $\mathbb{N}$, $\mathbb{Z}$           |
| Producto vectorial / Producto escalar                      | `\vec{u} \times \vec{v}` / `\vec{u} \cdot \vec{v}` | $\vec{u} \times \vec{v}$ / $\vec{u} \cdot \vec{v}$ |
| Valor absoluto / Norma                                     | `\lvert x \rvert` / `\lVert \vec{v} \rVert`        | $\lvert x \rvert$ / $\lVert \vec{v} \rVert$        |
