import { parseProject } from "../utils/codeParser";
const files = {
  "main.py":
    "from orders import checkout\nfrom auth import authorized\n\ndef submit(user, total):\n    if authorized(user):\n        return checkout(total)\n    return False",
  "auth.py": "def authorized(user):\n    return bool(user)",
  "orders.py":
    "from db import save_payment\n\ndef checkout(total):\n    if total > 0:\n        return charge_card(total)\n    return False\n\ndef charge_card(amount):\n    return save_payment(amount)",
  "db.py":
    'def save_payment(amount):\n    previous_amount = amount\n    requests.post("/payments")\n    return db.execute("INSERT INTO payments VALUES (?)", amount)',
};

const samples = {
  "e-commerce-api": files,
  "payment-service": {
    "api.ts":
      "import { charge } from './billing';\nexport function pay(amount:number){\n if(amount>0){\n return charge(amount);\n }\n return false;\n}",
    "billing.ts":
      "export function charge(amount:number){\n return fetch('/payments', {method:'POST',body:String(amount)});\n}",
  },
  "legacy-ledger": {
    "ledger.cbl":
      "       IDENTIFICATION DIVISION.\n       PROGRAM-ID. LEDGER.\n       PROCEDURE DIVISION.\n       RUN-BATCH.\n           PERFORM LOAD-ENTRY\n           IF VALID-ENTRY\n              PERFORM POST-ENTRY\n           END-IF.\n       LOAD-ENTRY.\n           READ LEDGER-FILE.\n       POST-ENTRY.\n           WRITE AUDIT-RECORD.\n           CALL 'AUDIT'.",
    "audit.cbl":
      "       IDENTIFICATION DIVISION.\n       PROGRAM-ID. AUDIT.\n       PROCEDURE DIVISION.\n       SAVE-AUDIT.\n           WRITE AUDIT-FILE.",
  },
};
export const sampleProjects = Object.fromEntries(
  Object.entries(samples).map(([id, files]) => [id, parseProject(id, files)]),
);
export const sampleGraph = sampleProjects["e-commerce-api"];
