import {useState} from "react";
import {createRoot} from "react-dom/client";
import {MediaAltTextEditor} from "../../src/features/catalog/media-alt-text-editor";
import {CatalogueWithdrawal} from "../../src/app/admin/products/[id]/catalogue-withdrawal";
import type {ProductMediaView,AdminProductDetail} from "../../src/services/contracts";
const media={id:"synthetic-media",productId:"synthetic-product",altText:"Old description"} as ProductMediaView;
const product={id:"synthetic-product",name:"Synthetic catalogue pack",variants:[{id:"variant-b"},{id:"variant-a"}]} as AdminProductDetail;
function Harness(){
 const [fail,setFail]=useState(true);
 const [refreshes,setRefreshes]=useState(0);
 async function reload(){setRefreshes(v=>v+1);if(fail)throw Error("Synthetic refresh failure");}
 return <main className="mx-auto max-w-4xl space-y-4 p-4"><label><input type="checkbox" checked={fail} onChange={e=>setFail(e.target.checked)}/> Simulate refresh failure</label><output aria-label="Refresh count">{refreshes}</output><section aria-label="Media"><MediaAltTextEditor item={media} disabled={false} onSaved={reload}/></section><section aria-label="Product"><CatalogueWithdrawal product={product} reload={reload}/></section></main>
}
createRoot(document.getElementById("harness")!).render(<Harness/>);
