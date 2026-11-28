import {createRoot} from "react-dom/client";
import Careers from "../../src/app/(storefront)/careers/page";
import RecruitmentInvitations from "../../src/app/admin/recruitment/invitations/page";

// Mount actual screens without a live account or application layout.
// The browser test intercepts every API call. No API credentials are used.
const Screen=window.location.search.includes("screen=invitations")?RecruitmentInvitations:Careers;
createRoot(document.getElementById("harness")!).render(<Screen/>);
