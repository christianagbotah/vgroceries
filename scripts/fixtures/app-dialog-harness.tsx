import { useState } from "react";
import { createRoot } from "react-dom/client";
import { useAppDialog } from "../../src/components/shared/app-dialog";

function Harness(){
 const [scope,setScope]=useState("order-a");
 const [count,setCount]=useState(0);
 const [result,setResult]=useState("");
 const {askConfirmation,showNotice,requestText,dialog}=useAppDialog(scope);
 return <main className="p-4 space-y-3">
  <button type="button" onClick={async()=>{if(await askConfirmation({title:"Resume picking?",description:"Verify the original payment. No new charge will be made.",confirmLabel:"Recheck stock"}))setCount(v=>v+1)}}>Recover</button>
  <button type="button" onClick={async()=>{if(await askConfirmation({title:"Deactivate location?",description:"Active routes must be removed first.",tone:"danger",confirmLabel:"Deactivate location"}))setCount(v=>v+1)}}>Deactivate</button>
  <button type="button" onClick={async()=>{await showNotice({title:"Stock checked",description:"The stock check is complete.",tone:"success"});setResult("notice closed")}}>Notice</button>
  <button type="button" onClick={async()=>{setResult((await requestText({title:"Report shortage",description:"Describe the shortage.",fieldLabel:"Reason",required:true,maxLength:80}))??"cancelled")}}>Prompt</button>
  <button type="button" id="change-scope" onClick={()=>setScope(v=>v==="order-a"?"order-b":"order-a")}>Change order</button>
  <output data-testid="count">{count}</output>
  <output data-testid="result">{result}</output>
  {dialog}
 </main>;
}
createRoot(document.getElementById("harness")!).render(<Harness/>);
