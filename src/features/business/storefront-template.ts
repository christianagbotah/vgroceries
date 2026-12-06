/** Deployment-owned template mode. Never select another installation by request.
 * New independently provisioned SaaS merchants start with neutral retail content.
 * Legacy Variety Groceries retains its existing editorial template.
 */
export function isGeneralCommerceStorefront(env:NodeJS.ProcessEnv=process.env):boolean{
 return env.ICOMMERCEPLUX_TENANT_HOSTNAME!==undefined;
}
