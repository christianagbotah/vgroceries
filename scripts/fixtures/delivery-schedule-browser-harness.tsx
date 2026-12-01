import {createRoot} from "react-dom/client";
import {DeliverySchedulePanel} from "../../src/app/admin/logistics/delivery-schedule";
createRoot(document.getElementById("harness")!).render(<main className="mx-auto max-w-6xl p-3"><DeliverySchedulePanel/></main>);
