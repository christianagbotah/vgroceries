import {createRoot} from "react-dom/client";
import {PickupAttendancePanel} from "../../src/features/logistics/pickup-attendance-panel";
createRoot(document.getElementById("harness")!).render(<main className="mx-auto max-w-4xl p-3"><PickupAttendancePanel orderId="synthetic-order"/></main>);
