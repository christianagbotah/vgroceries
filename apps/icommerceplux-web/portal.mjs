import {workspaceUrl} from "./workspace.mjs";
const form=document.getElementById("workspace-form");
const input=document.getElementById("workspace-code");
const status=document.getElementById("workspace-status");
const link=document.getElementById("workspace-link");
function reset(){link.hidden=true;link.removeAttribute("href");status.textContent="";}
input.addEventListener("input",reset);
form.addEventListener("submit",event=>{
 event.preventDefault();reset();
 try{
  const url=workspaceUrl(input.value);
  status.textContent="Prepared destination: "+new URL(url).hostname+". Confirm this matches your assigned workspace before continuing.";
  link.href=url;link.hidden=false;
 }catch(error){status.textContent=error.message;}
});
