"use client";
import {SearchableDropdown} from "@/components/ui/searchable-dropdown";
import { useAppDialog } from "@/components/shared/app-dialog";


import { useEffect, useMemo, useState } from "react";
import { apiOps, ApiError } from "@/services/client";
import type { DeliveryWorkflowVersionView, DeliveryWorkflowView, WorkflowEventKind, WorkflowStageDefinitionView } from "@/services/contracts";
import { useApiData } from "@/features/staff/admin-data";
import { LoadingState, ErrorState, EmptyState } from "@/components/shared/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ArrowDown, ArrowUp, Copy, Eye, Plus, Save, Send, Trash2, Workflow } from "lucide-react";

const EVENTS: {value:WorkflowEventKind;label:string}[] = [
  ["order_placed","Order placed"],["order_confirmed","Order confirmed"],["picking_started","Picking started"],["packed","Packed"],
  ["fulfilment_handed_over","Fulfilment handed over"],["shipment_departed","Shipment departed"],["shipment_arrived","Shipment arrived"],
  ["shipment_handover","Shipment handover"],["shipment_rerouted","Shipment rerouted"],["shipment_delayed","Shipment delayed"],
  ["ready_for_pickup","Ready for pickup"],["customer_collected","Customer collected"],["rider_assigned","Rider assigned"],
  ["rider_accepted","Rider accepted"],["rider_picked_up","Rider picked up"],["out_for_delivery","Out for delivery"],
  ["delivery_failed","Delivery failed"],["delivery_rescheduled","Delivery rescheduled"],["delivered","Delivered"],
  ["returned_toward_store","Returned toward store"],["custom_checkpoint","Custom checkpoint"],
].map(([value,label])=>({value:value as WorkflowEventKind,label}));

type Stage = Omit<WorkflowStageDefinitionView,"id"> & { id?: string };
function cloneVersion(version: DeliveryWorkflowVersionView): DeliveryWorkflowVersionView { return structuredClone(version); }
function normalizeStages(stages: Stage[]): Stage[] { return stages.map((stage,index)=>({...stage,sortOrder:index+1})); }

export function WorkflowsPanel(){
  const state=useApiData(()=>apiOps.logisticsWorkflows(),[]);
  const [selectedId,setSelectedId]=useState<string>("");
  const [viewVersionId,setViewVersionId]=useState<string>("");
  const [draft,setDraft]=useState<DeliveryWorkflowVersionView|null>(null);
  const [draftError,setDraftError]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [creating,setCreating]=useState(false);
  const [newName,setNewName]=useState("");
  const [newDescription,setNewDescription]=useState("");
  const {askConfirmation,dialog}=useAppDialog(selectedId+":"+viewVersionId+":"+(draft?.revision??"")+":"+state.loading+":"+state.error);

  useEffect(()=>{if(!selectedId&&state.data?.length)setSelectedId(state.data[0]!.id)},[selectedId,state.data]);
  const workflow=useMemo(()=>state.data?.find(row=>row.id===selectedId)??null,[state.data,selectedId]);
  useEffect(()=>{if(workflow&&!viewVersionId){const v=workflow.versions.find(x=>x.id===workflow.currentPublishedVersionId)??workflow.versions.at(-1);if(v)setViewVersionId(v.id)}},[workflow,viewVersionId]);
  const viewed=workflow?.versions.find(version=>version.id===viewVersionId)??null;

  const refresh=async()=>{await state.reload()};
  const createTemplate=async()=>{if(!newName.trim())return;setBusy(true);try{const created=await apiOps.logisticsWorkflowCreate({name:newName.trim(),description:newDescription.trim()||null,active:true},crypto.randomUUID());await refresh();setSelectedId(created.id);setViewVersionId(created.versions[0]?.id??"");setDraft(created.versions[0]?cloneVersion(created.versions[0]):null);setCreating(false);setNewName("");setNewDescription("")}catch(e){setDraftError(e instanceof ApiError?e.message:"Could not create workflow template.")}finally{setBusy(false)}};
  const editDraft=(version:DeliveryWorkflowVersionView)=>{setDraft(cloneVersion(version));setViewVersionId(version.id);setDraftError(null)};
  const cloneDraft=async()=>{if(!workflow)return;setBusy(true);setDraftError(null);try{const version=await apiOps.logisticsWorkflowDraft(workflow.id,crypto.randomUUID());setDraft(cloneVersion(version));setViewVersionId(version.id);await refresh()}catch(e){setDraftError(e instanceof ApiError?e.message:"Could not create a new workflow draft.")}finally{setBusy(false)}};
  const reloadDraft=async()=>{setDraftError(null);await refresh();setDraft(null)};
  const updateStage=(index:number,patch:Partial<Stage>)=>{if(!draft)return;const stages=draft.stages.map((stage,i)=>i===index?{...stage,...patch}:stage);setDraft({...draft,stages:normalizeStages(stages)})};
  const moveStage=(index:number,direction:-1|1)=>{if(!draft)return;const target=index+direction;if(target<0||target>=draft.stages.length)return;const stages=[...draft.stages];[stages[index],stages[target]]=[stages[target]!,stages[index]!];setDraft({...draft,stages:normalizeStages(stages)})};
  const removeStage=(index:number)=>{if(!draft)return;setDraft({...draft,stages:normalizeStages(draft.stages.filter((_,i)=>i!==index))})};
  const addStage=()=>{if(!draft)return;const index=draft.stages.length;const stage:Stage={stageKey:`checkpoint_${index+1}_${Date.now().toString(36)}`,eventKind:"custom_checkpoint",customerTitleTemplate:"New checkpoint",customerDetailTemplate:null,adminLabel:"New checkpoint",adminHelpText:null,customerVisible:true,showPlannedWhenPending:true,slaMinutes:null,sortOrder:index+1,displayGroup:null,exceptionSeverity:"info",notificationsAllowed:false};setDraft({...draft,stages:[...draft.stages,stage]})};
  const saveDraft=async()=>{if(!workflow||!draft||draft.status!=="draft")return;setBusy(true);setDraftError(null);try{const saved=await apiOps.logisticsWorkflowSave(workflow.id,draft.id,{expectedRevision:draft.revision,defaultSlaMinutes:draft.defaultSlaMinutes??null,stages:draft.stages.map(({id:_id,...stage})=>stage)},crypto.randomUUID());setDraft(cloneVersion(saved));await refresh()}catch(e){if(e instanceof ApiError&&["CONFLICT","IDEMPOTENCY_CONFLICT"].includes(e.code))setDraftError("This workflow changed elsewhere. Your unsaved local content is still here; reload the server version before retrying.");else setDraftError(e instanceof ApiError?e.message:"Could not save the workflow draft.")}finally{setBusy(false)}};
  const publish=async()=>{if(!workflow||!draft||draft.status!=="draft")return;if(busy||!await askConfirmation({title:"Publish workflow version?",description:"Published configuration becomes read-only. The server will verify the current draft revision before publishing.",tone:"warning",confirmLabel:"Publish workflow"}))return;setBusy(true);setDraftError(null);try{const updated=await apiOps.logisticsWorkflowPublish(workflow.id,{versionId:draft.id,expectedRevision:draft.revision},crypto.randomUUID());setDraft(null);setViewVersionId(updated.currentPublishedVersionId??draft.id);await refresh()}catch(e){if(e instanceof ApiError&&e.code==="CONFLICT")setDraftError("This workflow changed elsewhere. Your unsaved local content is still here; reload the server version before publishing.");else setDraftError(e instanceof ApiError?e.message:"Could not publish workflow.")}finally{setBusy(false)}};

  if(state.loading)return <LoadingState rows={6} label="Loading delivery workflows"/>;
  if(state.error)return <ErrorState message={state.error} onRetry={state.reload}/>;
  const workflows=state.data??[];
  return <div className="min-w-0 space-y-4 pt-3">{dialog}
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-serif text-lg font-bold">Delivery workflows</h2><p className="text-sm text-muted-foreground">Publish versioned customer-facing journey configuration without changing physical shipment authority.</p></div><Button onClick={()=>setCreating(true)}><Plus className="size-4"/> Create workflow template</Button></div>
    {creating?<div className="rounded-xl border bg-card p-4"><div className="grid gap-3 md:grid-cols-2"><div><Label htmlFor="workflow-name">Workflow name</Label><Input id="workflow-name" className="mt-1" value={newName} onChange={e=>setNewName(e.target.value)} placeholder="e.g. Nationwide doorstep"/></div><div><Label htmlFor="workflow-description">Description</Label><Input id="workflow-description" className="mt-1" value={newDescription} onChange={e=>setNewDescription(e.target.value)} placeholder="Internal configuration description"/></div></div><div className="mt-3 flex gap-2"><Button onClick={createTemplate} disabled={busy||!newName.trim()}>Create draft</Button><Button variant="outline" onClick={()=>setCreating(false)}>Cancel</Button></div></div>:null}
    {!workflows.length?<EmptyState icon={Workflow} title="No delivery workflows yet" description="Create a template, add protected system-event stages, then publish a version before route rules can use it."/>:<div className="grid min-w-0 gap-4 xl:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="min-w-0 rounded-xl border bg-card p-3"><Label htmlFor="workflow-select">Workflow template</Label><SearchableDropdown value={selectedId} onValueChange={v=>{setSelectedId(v);setViewVersionId("");setDraft(null);setDraftError(null)}} id="workflow-select" className="mt-1 w-full">{workflows.map(row=><SelectItem key={row.id} value={row.id}>{row.name}</SelectItem>)}</SearchableDropdown>
      {workflow?<div className="mt-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Version history</h3>{workflow.currentPublishedVersionId?<Badge>Current published</Badge>:<Badge variant="outline">Not published</Badge>}</div><div className="mt-2 space-y-2">{[...workflow.versions].sort((a,b)=>b.versionNumber-a.versionNumber).map(version=><button key={version.id} type="button" onClick={()=>{setViewVersionId(version.id);if(version.status==="draft")editDraft(version);else setDraft(null)}} className="w-full rounded-lg border p-3 text-left text-sm hover:bg-muted/50"><span className="flex items-center justify-between gap-2"><strong>Version {version.versionNumber}</strong><Badge variant={version.status==="draft"?"secondary":"outline"}>{version.id===workflow.currentPublishedVersionId?"Current published":version.status}</Badge></span><span className="mt-1 block text-xs text-muted-foreground">Revision {version.revision} · {version.stages.length} stages</span></button>)}</div>
      {workflow.currentPublishedVersionId&&!workflow.versions.some(v=>v.status==="draft")?<Button variant="outline" className="mt-3 w-full" onClick={cloneDraft} disabled={busy}><Copy className="size-4"/> Clone as new draft</Button>:null}</div>:null}</aside>
      <div className="min-w-0 space-y-4">
        {draftError?<div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm"><p className="text-destructive">{draftError}</p>{draftError.includes("This workflow changed elsewhere")?<Button variant="outline" size="sm" className="mt-2" onClick={reloadDraft}>Reload server version</Button>:null}</div>:null}
        {draft&&draft.status === "draft"?<DraftEditor draft={draft} setDraft={setDraft} updateStage={updateStage} moveStage={moveStage} removeStage={removeStage} addStage={addStage} saveDraft={saveDraft} publish={publish} busy={busy}/>:viewed?<ReadOnlyVersion version={viewed} onClone={cloneDraft} canClone={!!workflow?.currentPublishedVersionId&&!workflow?.versions.some(v=>v.status==="draft")} busy={busy}/>:<EmptyState title="Choose a workflow version"/>}
      </div>
    </div>}
  </div>;
}

function DraftEditor({draft,setDraft,updateStage,moveStage,removeStage,addStage,saveDraft,publish,busy}:{draft:DeliveryWorkflowVersionView;setDraft:(v:DeliveryWorkflowVersionView)=>void;updateStage:(i:number,p:Partial<Stage>)=>void;moveStage:(i:number,d:-1|1)=>void;removeStage:(i:number)=>void;addStage:()=>void;saveDraft:()=>void;publish:()=>void;busy:boolean}){
  return <><section className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-serif text-lg font-bold">Draft version {draft.versionNumber}</h3><p className="text-sm text-muted-foreground">Only drafts are editable. System event is protected authority; Display label is presentation.</p></div><div className="flex gap-2"><Button variant="outline" onClick={saveDraft} disabled={busy}><Save className="size-4"/> Save draft</Button><Button onClick={publish} disabled={busy||!draft.stages.length}><Send className="size-4"/> Publish workflow</Button></div></div><div className="mt-4 max-w-xs"><Label htmlFor="default-sla">Default SLA minutes</Label><Input id="default-sla" type="number" min={1} className="mt-1" value={draft.defaultSlaMinutes??""} onChange={e=>setDraft({...draft,defaultSlaMinutes:e.target.value?Number(e.target.value):null})}/></div></section>
  <section className="space-y-3">{draft.stages.map((stage,index)=><StageEditor key={`${stage.stageKey}-${index}`} stage={stage as Stage} index={index} count={draft.stages.length} updateStage={updateStage} moveStage={moveStage} removeStage={removeStage}/>)}<Button variant="outline" className="w-full" onClick={addStage}><Plus className="size-4"/> Add workflow stage</Button></section>
  <Preview stages={draft.stages as Stage[]}/></>;
}

function StageEditor({stage,index,count,updateStage,moveStage,removeStage}:{stage:Stage;index:number;count:number;updateStage:(i:number,p:Partial<Stage>)=>void;moveStage:(i:number,d:-1|1)=>void;removeStage:(i:number)=>void}){
  return <article className="rounded-xl border bg-card p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Stage {index+1}</p><h4 className="font-semibold">{stage.adminLabel||stage.customerTitleTemplate}</h4></div><div className="flex gap-1"><Button variant="outline" size="sm" onClick={()=>moveStage(index,-1)} disabled={index===0}><ArrowUp className="size-3.5"/> Move up</Button><Button variant="outline" size="sm" onClick={()=>moveStage(index,1)} disabled={index===count-1}><ArrowDown className="size-3.5"/> Move down</Button><Button variant="ghost" size="sm" className="text-destructive" onClick={()=>removeStage(index)}><Trash2 className="size-3.5"/> Remove</Button></div></div>
  <div className="mt-4 grid gap-4 md:grid-cols-2"><div><Label htmlFor={`event-${index}`}>System event</Label><Select value={stage.eventKind} onValueChange={v=>updateStage(index,{eventKind:v as WorkflowEventKind})}><SelectTrigger id={`event-${index}`} className="mt-1"><SelectValue/></SelectTrigger><SelectContent>{EVENTS.map(event=><SelectItem key={event.value} value={event.value}>{event.label}</SelectItem>)}</SelectContent></Select>{stage.eventKind==="custom_checkpoint"?<p className="mt-1 text-xs text-amber-700 dark:text-amber-400">Custom checkpoint is informational only. It cannot create payment, delivery, inventory or custody authority.</p>:null}</div><Field label="Stage key" id={`key-${index}`}><Input id={`key-${index}`} value={stage.stageKey} onChange={e=>updateStage(index,{stageKey:e.target.value})}/></Field>
  <Field label="Display label" id={`title-${index}`}><Input id={`title-${index}`} value={stage.customerTitleTemplate} onChange={e=>updateStage(index,{customerTitleTemplate:e.target.value})}/></Field><div><Label htmlFor={`detail-${index}`}>Customer detail</Label><Textarea id={`detail-${index}`} className="mt-1" value={stage.customerDetailTemplate??""} onChange={e=>updateStage(index,{customerDetailTemplate:e.target.value||null})}/></div>
  <Field label="Admin label" id={`admin-${index}`}><Input id={`admin-${index}`} value={stage.adminLabel} onChange={e=>updateStage(index,{adminLabel:e.target.value})}/></Field><Field label="Admin help" id={`help-${index}`}><Input id={`help-${index}`} value={stage.adminHelpText??""} onChange={e=>updateStage(index,{adminHelpText:e.target.value||null})}/></Field>
  <Field label="SLA minutes" id={`sla-${index}`}><Input id={`sla-${index}`} type="number" min={1} value={stage.slaMinutes??""} onChange={e=>updateStage(index,{slaMinutes:e.target.value?Number(e.target.value):null})}/></Field><Field label="Display group" id={`group-${index}`}><Input id={`group-${index}`} value={stage.displayGroup??""} onChange={e=>updateStage(index,{displayGroup:e.target.value||null})}/></Field>
  <div><Label htmlFor={`severity-${index}`}>Exception severity</Label><Select value={stage.exceptionSeverity} onValueChange={v=>updateStage(index,{exceptionSeverity:v as Stage["exceptionSeverity"]})}><SelectTrigger id={`severity-${index}`} className="mt-1"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="info">Info</SelectItem><SelectItem value="warning">Warning</SelectItem><SelectItem value="critical">Critical</SelectItem></SelectContent></Select></div>
  <Toggle label="Customer-visible" checked={stage.customerVisible} onCheckedChange={v=>updateStage(index,{customerVisible:v})}/><Toggle label="Show while pending" checked={stage.showPlannedWhenPending} onCheckedChange={v=>updateStage(index,{showPlannedWhenPending:v})}/><Toggle label="Notification-eligible" checked={stage.notificationsAllowed} onCheckedChange={v=>updateStage(index,{notificationsAllowed:v})}/></div></article>;
}

function Preview({stages}:{stages:Stage[]}){const planned=stages.filter(stage=>stage.customerVisible&&stage.showPlannedWhenPending);return <section className="rounded-xl border border-dashed bg-muted/20 p-4"><h3 className="flex items-center gap-2 font-semibold"><Eye className="size-4"/> Preview</h3><p className="mt-1 text-xs text-muted-foreground">Presentation preview only. No stage below is an actual order event.</p>{!planned.length?<p className="mt-3 text-sm text-muted-foreground">No customer-visible pending stages are enabled.</p>:<ol className="mt-3 space-y-2">{planned.map(stage=><li key={stage.stageKey} className="rounded-lg border bg-card p-3"><p className="font-medium">{stage.customerTitleTemplate}</p>{stage.customerDetailTemplate?<p className="text-sm text-muted-foreground">{stage.customerDetailTemplate}</p>:null}<p className="mt-1 text-xs font-medium text-muted-foreground">Planned — not completed</p></li>)}</ol>}</section>}
function ReadOnlyVersion({version,onClone,canClone,busy}:{version:DeliveryWorkflowVersionView;onClone:()=>void;canClone:boolean;busy:boolean}){return <section className="rounded-xl border bg-card p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-serif text-lg font-bold">Version {version.versionNumber}</h3><p className="text-sm text-muted-foreground">Read-only published version · immutable history</p></div>{canClone?<Button variant="outline" onClick={onClone} disabled={busy}><Copy className="size-4"/> Clone as new draft</Button>:null}</div><div className="mt-4 space-y-2">{version.stages.map(stage=><div key={stage.id??stage.stageKey} className="rounded-lg border p-3"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">System event: {stage.eventKind}</Badge><strong>Display label: {stage.customerTitleTemplate}</strong></div><p className="mt-1 text-xs text-muted-foreground">{stage.adminLabel} · order {stage.sortOrder}</p></div>)}</div></section>}
function Toggle({label,checked,onCheckedChange}:{label:string;checked:boolean;onCheckedChange:(v:boolean)=>void}){return <div className="flex items-center justify-between rounded-lg border p-3"><span className="text-sm font-medium">{label}</span><Switch checked={checked} onCheckedChange={onCheckedChange}/></div>}
function Field({label,id,children}:{label:string;id:string;children:React.ReactNode}){return <div><Label htmlFor={id}>{label}</Label><div className="mt-1">{children}</div></div>}
