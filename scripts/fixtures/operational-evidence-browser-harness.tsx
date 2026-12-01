import {createRoot} from "react-dom/client";
import {OperationalEvidencePanel} from "../../src/app/admin/reports/operational-evidence-panel";
createRoot(document.getElementById("harness")!).render(<main className="mx-auto max-w-6xl p-3"><OperationalEvidencePanel/></main>);
