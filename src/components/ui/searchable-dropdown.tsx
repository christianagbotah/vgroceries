"use client";
import {Children,isValidElement,useEffect,useId,useMemo,useRef,useState,type ReactNode} from "react";
import {Check,ChevronsUpDown,Search} from "lucide-react";
import {Popover,PopoverTrigger,PopoverContent} from "@/components/ui/popover";
import {Input} from "@/components/ui/input";
import {Button} from "@/components/ui/button";
import {cn} from "@/lib/utils";

export type SearchOption={value:string;label:string;disabled?:boolean;keywords?:string};
type Props={id?:string;name?:string;value?:string|number;defaultValue?:string|number;onValueChange?:(value:string)=>void;children?:ReactNode;options?:SearchOption[];selectedLabel?:string;loadOptions?:(query:string)=>Promise<{options:SearchOption[];more?:boolean}>;placeholder?:string;className?:string;disabled?:boolean;required?:boolean;"aria-label"?:string};
function nodeText(node:ReactNode):string{
 if(typeof node==="string"||typeof node==="number")return String(node);
 if(Array.isArray(node))return node.map(nodeText).join("");
 if(isValidElement<{children?:ReactNode}>(node))return nodeText(node.props.children);
 return "";
}
function collect(nodes:ReactNode):SearchOption[]{
 const result:SearchOption[]=[];
 Children.forEach(nodes,node=>{
  if(!isValidElement<{value?:string|number;disabled?:boolean;children?:ReactNode}>(node))return;
  const p=node.props;
  if(p.value!==undefined){result.push({value:String(p.value),label:nodeText(p.children),disabled:p.disabled});}
  else if(p.children)result.push(...collect(p.children));
 });
 return result;
}
export function SearchableDropdown({id,name,value,defaultValue,onValueChange,children,options,selectedLabel,loadOptions,placeholder="Select an option",className,disabled,required,"aria-label":ariaLabel}:Props){
 const uid=useId(),fieldId=id??uid,searchId=uid+"-search",listId=uid+"-list",trigger=useRef<HTMLButtonElement>(null),searchRef=useRef<HTMLInputElement>(null),listRef=useRef<HTMLDivElement>(null);
 const local=useMemo(()=>options??collect(children),[options,children]);
 const [internal,setInternal]=useState(String(defaultValue??local[0]?.value??""));
 const selected=String(value??internal),[open,setOpen]=useState(false),[query,setQuery]=useState(""),[remote,setRemote]=useState<{options:SearchOption[];more?:boolean}>({options:[]}),[loading,setLoading]=useState(false),[error,setError]=useState(""),[active,setActive]=useState(0),[attempt,setAttempt]=useState(0);
 const [remembered,setRemembered]=useState<SearchOption|null>(null),loader=useRef(loadOptions);
 useEffect(()=>{loader.current=loadOptions;},[loadOptions]);
 const asyncMode=!!loadOptions;
 useEffect(()=>{
  if(!open||!asyncMode)return;
  let cancelled=false;
  const timer=window.setTimeout(async()=>{
   try{const data=await loader.current!(query.trim());if(!cancelled){setRemote(data);setLoading(false);setError("");setActive(0);}}
   catch{if(!cancelled){setRemote({options:[]});setLoading(false);setError("Options could not be loaded. Please retry.");}}
  },250);
  return()=>{cancelled=true;window.clearTimeout(timer);};
 },[open,query,asyncMode,attempt]);
 const optionsToShow=asyncMode?(loading||error?[]:remote.options):local.filter(o=>(o.label+" "+o.value+" "+(o.keywords??"")).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 const enabled=optionsToShow.filter(o=>!o.disabled);
 const current=local.find(o=>o.value===selected)||remote.options.find(o=>o.value===selected)||(remembered?.value===selected?remembered:undefined);
 const label=selectedLabel||current?.label||(!selected?"":selected);
 function toggle(next:boolean){setOpen(next);if(next){setQuery("");setActive(0);setError("");if(asyncMode){setRemote({options:[]});setLoading(true);}}}
 function choose(option:SearchOption){if(option.disabled)return;setRemembered(option);setInternal(option.value);onValueChange?.(option.value);setOpen(false);}
 function changeQuery(next:string){setQuery(next);setActive(0);if(asyncMode){setRemote({options:[]});setError("");setLoading(true);}}
 function retry(){setError("");setLoading(true);setAttempt(v=>v+1);}
 function move(delta:number){const next=Math.max(0,Math.min(enabled.length-1,active+delta));setActive(next);window.requestAnimationFrame(()=>listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({block:"nearest"}));}
 return <div className={cn("relative min-w-0",className?.includes("flex-1")&&"flex-1")}>
 <Popover open={open} onOpenChange={toggle}>
  <PopoverTrigger asChild><button ref={trigger} id={fieldId} type="button" disabled={disabled} aria-label={ariaLabel} className={cn("border-input bg-background flex h-9 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border px-3 text-left text-sm shadow-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50",className,!selected&&"text-muted-foreground")}><span className="min-w-0 truncate" title={label}>{label||placeholder}</span><ChevronsUpDown className="size-4 shrink-0 opacity-60"/></button></PopoverTrigger>
  <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-56 max-w-[calc(100vw-2rem)] p-1" onOpenAutoFocus={e=>{e.preventDefault();searchRef.current?.focus();}}>
   <div className="relative border-b p-1"><Search className="pointer-events-none absolute left-3 top-3.5 size-4 text-muted-foreground"/><Input ref={searchRef} id={searchId} autoComplete="off" role="combobox" aria-label={ariaLabel?"Search "+ariaLabel:"Search options"} aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-activedescendant={enabled[active]?uid+"-option-"+optionsToShow.indexOf(enabled[active]):undefined} className="pl-8" value={query} maxLength={100} placeholder="Type to search…" onChange={e=>changeQuery(e.target.value)} onKeyDown={e=>{if(e.key==="ArrowDown"){e.preventDefault();move(1);}else if(e.key==="ArrowUp"){e.preventDefault();move(-1);}else if(e.key==="Enter"){e.preventDefault();if(enabled[active])choose(enabled[active]);}}}/></div>
   {loading?<p role="status" className="p-3 text-sm text-muted-foreground">Searching…</p>:error?<div className="space-y-2 p-3"><p role="alert" className="text-sm text-destructive">{error}</p><Button type="button" size="sm" variant="outline" onClick={retry}>Retry</Button></div>:<div ref={listRef} id={listId} role="listbox" aria-label={ariaLabel??"Available options"} className="max-h-64 overflow-y-auto p-1">{optionsToShow.length?optionsToShow.map((o,i)=><button type="button" tabIndex={-1} role="option" id={uid+"-option-"+i} key={o.value} aria-selected={o.value===selected} aria-disabled={o.disabled||undefined} disabled={o.disabled} data-active={enabled[active]===o} className={cn("flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-left text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50",enabled[active]===o&&"bg-accent")} onClick={()=>choose(o)}><span className="min-w-0 flex-1 break-words">{o.label||placeholder}</span>{o.value===selected&&<Check className="size-4 shrink-0"/>}</button>):<p className="p-3 text-sm text-muted-foreground">No matching options</p>}</div>}
   {asyncMode&&remote.more&&!loading&&!error&&<p className="border-t px-3 py-2 text-xs text-muted-foreground">Type more characters to narrow the results.</p>}
  </PopoverContent>
 </Popover>
 {(name||required)&&<input type="text" className="sr-only" tabIndex={-1} aria-hidden="true" name={name} value={selected} onChange={()=>{}} disabled={disabled} required={required} onInvalid={e=>{e.preventDefault();trigger.current?.focus();toggle(true);}}/>}
 </div>;
}
