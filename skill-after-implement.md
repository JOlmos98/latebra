Critically review the changes and diffs above, taking into account the plan and the decisions we previously agreed on. Do not limit the review to checking whether the steps were followed: also look for errors, logical gaps, inconsistencies, regressions, uncovered edge cases, unexpected behaviors, and problems between the different layers of the system.

Create a numbered list of findings, ordered by severity:

- 🔴 **Severe:** it may break the feature, cause significant errors, vulnerabilities, data loss or corruption, or serious regressions.
- 🟡 **Medium:** it may fail in certain scenarios, introduce fragility, or create significant technical debt.
- 🔵 **Minor:** a real clarity, consistency, or maintainability issue without significant immediate functional impact.

For each finding:

- Briefly explain the problem and its impact.
- Propose two specific solutions: **A** and **B**.
- In EVERY option A and B, append a brief parenthetical estimate in Spanish of the amount of code and the scope of the change, so the programmer can assess the implementation effort before deciding. For example: `(Conlleva unas pocas líneas de código en una función)`, `(Conlleva cambios moderados en varios archivos)` or `(Conlleva mucho código y un sistema entero nuevo)`. Base the estimate on the inspected code; if the scope is uncertain, say so inside the parentheses instead of inventing an exact line count.
- Recommend one and briefly justify it.
- Mention the affected file or function when possible.

Keep every finding minimal and direct. Do not use tables, long introductions, extensive explanations, or overly detailed analysis.

Example:

"

## 1. 🔴 Duplicate payment processing

Problem: `processPayment` creates the order before checking whether the payment event was already processed. A retried webhook could therefore create duplicate orders.

A: Check and store the event identifier inside the same database transaction. (Conlleva modificar la transacción y posiblemente la persistencia del identificador; volumen de código pendiente de verificar)
B: Check the identifier before starting the transaction. (Conlleva añadir una comprobación previa; pocas líneas si ya existe la consulta del identificador)

Recommendation: A, because it prevents race conditions and guarantees that the validation and order creation are atomic.
"

Do not invent problems just to fill the review, do not list purely stylistic preferences, and do not repeat the same defect as multiple findings. If a deviation from the plan is justified and improves the solution, point it out instead of automatically treating it as an error. If you do not find any relevant problems, state that clearly.

Do it in Spanish.
