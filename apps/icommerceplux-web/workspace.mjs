// This module only prepares a URL from a user-supplied code. It does not look
// up, register or authenticate a tenant, and never collects credentials.
const reserved=new Set("www api admin demo billing support mail auth login app apps status portal assets static cdn plans localhost root postgres system test staging origin saas ci dist lightworld isusupro".split(" "));
export function workspaceUrl(value){
 if(typeof value!=="string")throw new Error("Enter a valid workspace code.");
 const slug=value.trim().toLowerCase();
 if(!/^[a-z][a-z0-9-]{1,21}[a-z0-9]$/.test(slug)||slug.includes("--")||reserved.has(slug))
  throw new Error("Use your assigned code: 3–23 letters, digits or single hyphens.");
 return "https://"+slug+"-commerce.lightworldtech.com/staff/login";
}
