"use client";

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PROJECT_JOURNEY_MODES, type ProjectJourneyMode } from '@/lib/rfp-types';
import { PROJECT_ENTRANCE_CONTRACT_VERSION, type ProjectEntranceContext } from '@/lib/project-entrance-contract';
import { MARKETPLACE_PUBLICATION_CONSENT_TEXT, MARKETPLACE_PUBLICATION_CONSENT_VERSION, quickListingReadiness } from '@/lib/publication-policy';
import { REGION_KEYS, REGION_LABELS, SECTOR_KEYS, SECTOR_LABELS } from '@/lib/shortlist-core';
import { buyingPlatformPath, COMPARISON_PROJECT_DRAFT_KEY, PROJECT_DRAFT_KEY, projectTokenKey } from '@/lib/buying-entry';
import DraftRecovery from "./DraftRecovery";
import {readWorkspaceProject,confirmBriefInWorkspace,syncWorkspaceRevision,type BriefFields} from "@/lib/buying-workspace-project";
import SignIn from '@/components/SignIn';
import { fireNetifyEvent } from '@/components/NetifyEvents';
import { coverageExplanation, type CoveragePreview } from '@/lib/coverage-preview';
import PrivateDraftDownload from './PrivateDraftDownload';
import PublicationPreview from './PublicationPreview';
import { PreparedRequirements, PublicationBenefits } from './PublicationBenefits';
import DraftResearchPreview from './DraftResearchPreview';
import { briefDraftMarkdown } from '@/lib/private-draft';

type Fields = BriefFields;
const EMPTY: Fields = { scope: '', sector: '', sites: '', regions: ['uk_ireland'], operatingModel: 'any', outcome: '', timescale: '', company: '', requiredFeatures: [] };
type Project = { project_reference: string; revision: number; envelope_revision?: number };
const inputClass = 'mt-1 block w-full rounded border border-[#cfc8bf] bg-white p-2 text-sm font-normal';

export default function JourneyModeSelector({ children }: { children?: ReactNode }) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [basicAvailable, setBasicAvailable] = useState(false);
  const [engineRequested, setEngineRequested] = useState(false);
  const inlineBrief = basicAvailable && !engineRequested;
  const inlineBriefRef = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const detailsRef = useRef<HTMLSelectElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [selected, setSelected] = useState<ProjectJourneyMode>('quick_list');
  const [originalRequirement, setOriginalRequirement] = useState('');
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [project, setProject] = useState<Project | null>(null);
  const [entrance, setEntrance] = useState<ProjectEntranceContext | null>(null);
  const [review, setReview] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState(false);
  const [prepared, setPrepared] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [supplierIntent, setSupplierIntent] = useState(false);
  const [recoveryId, setRecoveryId] = useState('');
  const [receipt, setReceipt] = useState<{reference:string;published_at:number|null;notice_url:string|null;invitations_prepared:number;supplier_handoffs:number;responses:number}|null>(null);
  useEffect(() => {
    const intent = (event: Event) => setSupplierIntent((event as CustomEvent<string>).detail === 'responses');
    window.addEventListener('netify:buying-intent', intent);
    return () => window.removeEventListener('netify:buying-intent', intent);
  }, []);
  async function recoverProject(id: string) {
    const response = await fetch(`/sase/api/marketplace/projects/${encodeURIComponent(id)}/recover`, {method:'POST'});
    if (response.status === 401) { setRecoveryId(id); throw new Error('Verify your work email below to reopen your saved project on this device.'); }
    if (!response.ok) { setRecoveryId(id); throw new Error('This project could not be reopened. Sign in with the work email that owns it, or contact Netify. Your saved work has not been deleted.'); }
    const data = await response.json();
    localStorage.setItem(projectTokenKey(id), data.project_session_token);
    setRecoveryId('');
    return data.project_session_token as string;
  }
  const [published, setPublished] = useState(false);
  const [workspaceWaiting, setWorkspaceWaiting] = useState(false);
  const [rfpFormat, setRfpFormat] = useState('brief');
  const [coverage, setCoverage] = useState<CoveragePreview | null>(null);
  const inFlight = useRef(false);
  const briefStarted = useRef(false);
  const mode = useRef<ProjectJourneyMode>('quick_list');
  function setField<K extends keyof Fields>(key: K, value: Fields[K]) { if (!briefStarted.current) { briefStarted.current = true; fireNetifyEvent("marketplace_brief_started", { intent: "project" }); } setFields((old) => ({ ...old, [key]: value })); setCoverage(null); }

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const params = new URLSearchParams(location.search);
        const requested = params.get('journey') as ProjectJourneyMode;
        const chosen = params.has('id') || params.has('q') ? 'build_rfp' : PROJECT_JOURNEY_MODES.includes(requested) ? requested : 'quick_list';
        mode.current = chosen; setSelected(chosen); setResuming(params.has('id'));
        const id = params.get('project');
        if (params.get('from') === 'comparison' || params.get('intent') === 'pricing' || (id && params.get('review') === '1')) setPanelOpen(true);
        const fragment = new URLSearchParams(location.hash.slice(1));
        const incoming = fragment.get('project_session');
        if (id && incoming) {
          localStorage.setItem(projectTokenKey(id), incoming);
          history.replaceState(history.state, '', location.pathname + location.search);
        }
        if (id) {
          let token = localStorage.getItem(projectTokenKey(id));
          if (!token) token = await recoverProject(id);
          let response = await fetch(`/sase/api/marketplace/projects/${encodeURIComponent(id)}`, { headers: { authorization: `Bearer ${token}` }, cache: 'no-store' });
          if (response.status === 404) {
            token = await recoverProject(id);
            response = await fetch(`/sase/api/marketplace/projects/${encodeURIComponent(id)}`, {headers:{authorization:`Bearer ${token}`},cache:'no-store'});
          }
          const data = await response.json();
          if (!response.ok) throw new Error('This private project session has expired or is unavailable. Your saved project has not been deleted.');
          if (!active) return;
          const raw = data.entrance_context?.raw_input ?? {}, buyer = data.buyer;
          setFields({ scope: raw.solution_scope ?? (buyer.product_scope === 'sdwan_only' ? 'sdwan' : buyer.product_scope === 'sse_only' ? 'sse' : 'sase'), sector: buyer.sector ?? '', sites: buyer.site_count == null ? '' : String(buyer.site_count), regions: buyer.regions, operatingModel: buyer.operating_model, outcome: buyer.notes, timescale: raw.timescale ?? '', company: buyer.organisation, requiredFeatures: raw.shortlist?.required_features ?? data.entrance_context?.shortlist_input?.required_features ?? [] });
          setEntrance(data.entrance_context ?? null); setProject({ project_reference: id, revision: data.revision, envelope_revision:data.envelope_revision });
          setReceipt(data.publication_receipt ?? null);
          setPrepared(data.prepared); setReview(true); setDetailsOpen(true);
          setPublished(data.marketplace_state?.publication_status === 'published' && data.marketplace_state?.market_unlock_status === 'unlocked');
          mode.current = data.mode === 'find_providers' ? 'find_providers' : 'quick_list'; setSelected(mode.current);
        } else if (!params.has('id') && !params.has('q')) {
          const handoff = params.get('from') === 'comparison' ? sessionStorage.getItem(COMPARISON_PROJECT_DRAFT_KEY) : null;
          if (handoff) {
            const context = JSON.parse(handoff) as ProjectEntranceContext;
            setEntrance(context);
            const buyer = context.buyer_input;
            setFields({ ...EMPTY, outcome: context.requirement_text, sector: context.sector ?? '', regions: Array.isArray(buyer.regions) && buyer.regions.length ? buyer.regions as string[] : EMPTY.regions, operatingModel: String(buyer.operating_model ?? 'any'), requiredFeatures: (context.shortlist_input?.required_features as string[]) ?? [] });
          } else {
            const cached = localStorage.getItem(PROJECT_DRAFT_KEY);
            if (cached) setFields({ ...EMPTY, ...JSON.parse(cached) });
          }
        }
      } catch (reason) { if (active) setError(reason instanceof Error ? reason.message : 'Could not restore the project.'); }
      finally { if (active) setReady(true); }
    }
    void restore();
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!ready || project) return;
    try { localStorage.setItem(PROJECT_DRAFT_KEY, JSON.stringify(fields)); } catch { /* Saving on the server reports storage errors separately. */ }
  }, [fields, ready, project]);
  useEffect(() => {
    const refresh = () => { void fetch('/sase/api/auth/session', { cache: 'no-store' }).then((r) => r.json()).then((s) => setSignedIn(Boolean(s.authenticated && ['buyer', 'netify'].includes(s.role)))).catch(() => {}); };
    refresh(); window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  useEffect(() => {
    const accept = (event: Event) => {
      const detail = (event as CustomEvent<{ text: string; accepted: boolean; error: string }>).detail;
      if (!detail || typeof detail.text !== 'string' || detail.text.length > 4000) return;
      if (!ready || busy || inFlight.current) { detail.error = 'Wait for the current project operation to finish.'; return; }
      if (published || resuming) { detail.error = 'This project is already published or opened in the full engine. Use its existing review and amendment controls.'; return; }
      if (fields.outcome.length + detail.text.length + (fields.outcome.trim() ? 2 : 0) > 4000) { detail.error = 'Your existing brief is too long to append these requirements. Review it in the project first.'; return; }
      setFields(old => ({ ...old, outcome: old.outcome.trim() ? old.outcome.trim() + '\n\n' + detail.text : detail.text }));
      setReview(false); setPrepared(false); setConsent(false); setError('');
      mode.current = 'quick_list'; setSelected('quick_list'); setPanelOpen(true);
      detail.accepted = true;
    };
    window.addEventListener('netify:assistant-brief', accept);
    return () => window.removeEventListener('netify:assistant-brief', accept);
  }, [ready, busy, published, resuming, fields.outcome]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !ready || inlineBrief) return;
    if (panelOpen && !dialog.open) dialog.showModal();
    if (!panelOpen && dialog.open) dialog.close();
    if (!panelOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [panelOpen, ready, inlineBrief]);

  function choose(next: ProjectJourneyMode) {
    const workspace=readWorkspaceProject();
    const source = (workspace?.payload.source_turns as {text?:string}[] | undefined)?.[0]?.text;
    setOriginalRequirement(typeof source === 'string' ? source : '');
    if(workspace?.legacyProject){setPanelOpen(false);window.dispatchEvent(new Event("netify:legacy-project-review"));return;}
    mode.current = next; setSelected(next); setEngineRequested(false);
    if(workspace?.busy){setError('');setWorkspaceWaiting(true);setPanelOpen(true);return;}
    setWorkspaceWaiting(false); setError('');
    if(workspace&&(Array.isArray(workspace.payload.facts)&&workspace.payload.facts.length||Array.isArray(workspace?.payload.source_turns)&&workspace.payload.source_turns.length)){
      setFields(old=>({...old,...workspace.fields,company:workspace.fields.company||old.company,requiredFeatures:old.requiredFeatures}));
      if(!published){setReview(false);setConsent(false);setPrepared(false);}
    }
    const url = new URL(location.href); url.searchParams.set('journey', next);
    history.replaceState(history.state, '', url);
    setPanelOpen(true);
  }
  useEffect(()=>{
    const open=(event:Event)=>{const d=(event as CustomEvent<{mode:string;accepted:boolean}>).detail;if(!ready)return;if(d.mode==='find_providers'){try{const raw=sessionStorage.getItem(COMPARISON_PROJECT_DRAFT_KEY);if(raw){const ctx=JSON.parse(raw) as ProjectEntranceContext;setEntrance(ctx);const current=readWorkspaceProject();const hasProject=Array.isArray(current?.payload.facts)&&current.payload.facts.length>0;setFields(old=>({...old,...(!hasProject?{sector:ctx.sector||old.sector,outcome:ctx.requirement_text||old.outcome,regions:Array.isArray(ctx.buyer_input.regions)&&ctx.buyer_input.regions.length?ctx.buyer_input.regions as string[]:old.regions,operatingModel:String(ctx.buyer_input.operating_model||old.operatingModel)}:{}),requiredFeatures:(ctx.shortlist_input?.required_features as string[])??old.requiredFeatures}));}}catch{}}choose(d.mode==='find_providers'?'find_providers':'quick_list');d.accepted=true;};
    window.addEventListener('netify:open-brief',open);return()=>window.removeEventListener('netify:open-brief',open);
    // Capture the latest form and engine snapshot when the user opens review.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[ready,published]);
  // Review opened during extraction must pick up the completed facts rather
  // than leaving an empty form and a permanent loading message.
  useEffect(() => {
    if (!panelOpen || !workspaceWaiting) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const current = readWorkspaceProject();
      if (current && !current.busy) {
        setFields(old => ({ ...old, ...current.fields, company: current.fields.company || old.company, requiredFeatures: old.requiredFeatures }));
        setWorkspaceWaiting(false); setError(''); setReview(false); setConsent(false); setPrepared(false);
      } else if (Date.now() - started >= 20000) {
        setWorkspaceWaiting(false);
        setError('Your requirements are not ready for review yet. Close this panel and check the workspace for a loading, save or recovery message, then open review again. Your draft has not been deleted.');
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, [panelOpen, workspaceWaiting]);
  useEffect(() => {
    const presentation = (event: Event) => {
      const { basic, available, format } = (event as CustomEvent<{basic: boolean; available: boolean; format: string}>).detail;
      setRfpFormat(format);
      const next = basic && available;
      if (next && !inlineBriefRef.current) {
        const workspace = readWorkspaceProject();
        if (workspace && ((Array.isArray(workspace.payload.facts) && workspace.payload.facts.length) || (Array.isArray(workspace.payload.source_turns) && workspace.payload.source_turns.length))) {
          setFields(old => ({...old, ...workspace.fields, company: workspace.fields.company || old.company, requiredFeatures: old.requiredFeatures}));
        }
      }
      inlineBriefRef.current = next;
      setBasicAvailable(next);
      if (next) setPanelOpen(false);
    };
    window.addEventListener('netify:workspace-presentation', presentation);
    return () => window.removeEventListener('netify:workspace-presentation', presentation);
  }, []);
  useEffect(() => {
    const prepare = (event: Event) => {
      const detail = (event as CustomEvent<{action: string; pending?: Promise<void>}>).detail;
      const proceed = () => { setEngineRequested(detail.action !== 'brief'); setPanelOpen(false); };
      if (!inlineBrief || review || published) { proceed(); return; }
      if (![fields.outcome, fields.scope, fields.sector, fields.sites, fields.timescale, fields.company].some(value => value.trim())) { proceed(); return; }
      detail.pending = confirmBriefInWorkspace(fields).then(workspace => {
        if (!workspace || workspace.busy) throw new Error('Your project is still loading. Please try again.');
        proceed();
      }).catch(reason => { setError(reason instanceof Error ? reason.message : 'Could not preserve your brief. Please try again.'); throw reason; });
    };
    window.addEventListener('netify:prepare-workspace-action', prepare);
    return () => window.removeEventListener('netify:prepare-workspace-action', prepare);
  }, [inlineBrief, fields, review, published]);

  useEffect(() => {
    if (!inlineBrief && !panelOpen) return;
    if (review) headingRef.current?.focus();
    else if (detailsOpen) detailsRef.current?.focus();
  }, [detailsOpen, review, inlineBrief, panelOpen]);

  async function openRequirementEditor() {
    const actionName = rfpFormat === 'brief' ? 'short-rfp' : 'requirements';
    const detail: { action: string; pending?: Promise<void> } = { action: actionName };
    window.dispatchEvent(new CustomEvent('netify:prepare-workspace-action', { detail }));
    try { await detail.pending; } catch { return; }
    setPanelOpen(false);
    window.requestAnimationFrame(() => window.dispatchEvent(new CustomEvent('netify:workspace-action', { detail: actionName })));
  }
  async function request(path: string, body: unknown, method = 'POST', current = project) {
    let token = current ? localStorage.getItem(projectTokenKey(current.project_reference)) : null;
    if (current && !token) token = await recoverProject(current.project_reference);
    if (current && !token) throw new Error('Your private session is unavailable. Reload to recover your project.');
    const send = () => fetch(path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    let response = await send();
    if (current && response.status === 404) { token = await recoverProject(current.project_reference); response = await send(); }
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) setSignedIn(false);
      const stage = path.endsWith('/publish') ? 'publication' : path.endsWith('/prepare-publication') ? 'preparation' : 'save';
      fireNetifyEvent('rfp_request_failed', {stage,http_status:String(response.status)});
      throw new Error(data.message || data.error || 'The request did not complete. Your project is still saved.');
    }
    return data;
  }
  async function action(work: () => Promise<void>) {
    if (inFlight.current) return;
    inFlight.current = true; setBusy(true); setError('');
    try { await work(); } catch (reason) { setError(reason instanceof Error ? reason.message : 'The request did not complete.'); fireNetifyEvent('rfp_operation_failed',{reason:'request'}); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function saveForReview() {
    await action(async () => {
      if(readWorkspaceProject()?.legacyProject){setPanelOpen(false);window.dispatchEvent(new Event("netify:legacy-project-review"));return;}
      const readiness = quickListingReadiness({ solutionScope: fields.scope, sector: fields.sector, siteCount: Number(fields.sites), regions: fields.regions, operatingModel: fields.operatingModel, outcome: fields.outcome, timescale: fields.timescale });
      if (!readiness.allowed || !Number.isSafeInteger(Number(fields.sites))) throw new Error(`Please complete: ${readiness.reasons.join(', ') || 'a whole-number site count'}.`);
      if (fields.company.trim().length < 2) throw new Error('Enter your company name. It stays private.');
      const workspace=await confirmBriefInWorkspace(fields);
      if(!workspace||workspace.busy)throw new Error('Your requirements are still being processed. Try reviewing again shortly.');
      // Fail before creating if this browser cannot retain its private recovery credential.
      localStorage.setItem('netify_storage_check', '1'); localStorage.removeItem('netify_storage_check');
      const buyer = { ...(entrance?.buyer_input ?? {}), organisation: fields.company.trim(), sector: fields.sector, site_count: Number(fields.sites), regions: fields.regions, operating_model: fields.operatingModel, product_scope: fields.scope === 'sdwan' ? 'sdwan_only' : fields.scope === 'sse' ? 'sse_only' : 'full_sase', notes: fields.outcome.trim(), pinned_vendors: Array.isArray((workspace.payload.buyer as {pinned_vendors?:string[]})?.pinned_vendors) ? (workspace.payload.buyer as {pinned_vendors:string[]}).pinned_vendors : (entrance?.buyer_input?.pinned_vendors ?? []) };
      const shortlist = { ...(entrance?.shortlist_input ?? {}), required_features: fields.requiredFeatures };
      const raw = { ...(entrance?.raw_input ?? {}), workspace_payload:{...workspace.payload,base_revision:project?.envelope_revision??0},document_purpose:workspace.documentPurpose, shortlist, solution_scope: fields.scope, outcome: fields.outcome.trim(), timescale: fields.timescale.trim() };
      let saved: Project;
      if (project) saved = await request(`/sase/api/marketplace/projects/${encodeURIComponent(project.project_reference)}`, { base_revision: project.revision, idempotency_key: crypto.randomUUID(), buyer_patch: buyer, raw_input: raw }, 'PATCH');
      else {
        const context = { version: PROJECT_ENTRANCE_CONTRACT_VERSION, source: entrance?.source ?? 'rfp_builder', source_url: entrance?.source_url ?? location.href, captured_at: entrance?.captured_at ?? Date.now(), requirement_text: fields.outcome.trim(), sector: fields.sector, marketplace_slug: null, vendor_slugs: [], buyer_input: buyer, shortlist_input: shortlist, raw_input: raw };
        const data = await request('/sase/api/marketplace/projects', { mode: selected, entrance_context: context });
        localStorage.setItem(projectTokenKey(data.project_reference), data.project_session_token);
        saved = { project_reference: data.project_reference, revision: data.revision, envelope_revision:data.envelope_revision };
      }
      if(saved.envelope_revision!==undefined)syncWorkspaceRevision(saved.envelope_revision,saved.project_reference);
      fireNetifyEvent("rfp_private_review", {status:"ready"});
      setProject(saved); setReview(true); setPrepared(false); setConsent(false); setCoverage(null);
      fireNetifyEvent("marketplace_review_reached", { intent: "project" });
      const url = new URL(location.href); url.searchParams.set('project', saved.project_reference); url.searchParams.delete('from');
      history.replaceState(history.state, '', url);
      localStorage.removeItem(PROJECT_DRAFT_KEY);
    });
  }
  async function publish() {
    if (!project || !consent) return;
    await action(async () => {
      let current = project;
      if (!prepared) {
        const data = await request(`/sase/api/marketplace/projects/${encodeURIComponent(current.project_reference)}/prepare-publication`, { base_revision: current.revision, consent_version: MARKETPLACE_PUBLICATION_CONSENT_VERSION, consent_text: MARKETPLACE_PUBLICATION_CONSENT_TEXT });
        current = { ...current, revision: data.revision }; setProject(current); setPrepared(true);
      }
      if (!signedIn) return;
      const data = await request(`/sase/api/marketplace/projects/${encodeURIComponent(current.project_reference)}/publish`, { base_revision: current.revision, consent_version: MARKETPLACE_PUBLICATION_CONSENT_VERSION, consent_text: MARKETPLACE_PUBLICATION_CONSENT_TEXT }, 'POST', current);
      if (!data.ok || !data.market_unlocked || !data.opportunity_id) throw new Error('The board listing is not complete. Please retry.');
      setPublished(true);
      const latest = await fetch(`/sase/api/marketplace/projects/${encodeURIComponent(current.project_reference)}`, {headers:{authorization:`Bearer ${localStorage.getItem(projectTokenKey(current.project_reference))}`},cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
      setReceipt(latest?.publication_receipt ?? null);
      fireNetifyEvent('marketplace_publication_receipt', {status:'ready'});
    });
  }
  async function previewCoverage() {
    if (!project) return;
    await action(async () => {
      const data = await request(`/sase/api/marketplace/projects/${encodeURIComponent(project.project_reference)}/match-preview`, { base_revision: project.revision, input: { mandatory_capabilities: fields.requiredFeatures, preferred_capabilities: [], required_regions: fields.regions, service_model: fields.operatingModel === 'managed' ? 'fully_managed' : fields.operatingModel === 'any' ? null : fields.operatingModel === 'diy' ? 'self_managed' : fields.operatingModel, sector: fields.sector, provider_scope: 'both' } });
      setProject({ ...project, revision: data.revision }); setCoverage(data.preview);
    });
  }
  const briefContent = (
      <div className="nf-brief-panel-body">
          <ol className="nf-brief-progress" aria-label="Project progress">
            {['Describe your project', 'Review and download', 'Optional: publish or request responses'].map((label, index) => <li key={label} aria-current={index === (prepared || published ? 2 : review ? 1 : 0) ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}
          </ol>
          <h2 ref={headingRef} tabIndex={-1} id="brief-panel-title" className="text-xl font-semibold">{published ? 'Your project is published' : review ? 'Review and download your private brief' : 'Describe your project'}</h2>
          <p className="mt-2 text-sm text-[#66635e]">A short brief is enough to start. You can add supplier questions later.</p>
          {workspaceWaiting && <p role="status" className="mt-4">Finishing your requirements. This review will update automatically.</p>}
          {error && <p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {recoveryId && <SignIn role="buyer" publishRfpId={recoveryId} prompt="Use the work email that owns this saved project. Your work stays private." onAuthed={() => window.location.reload()} />}
          {originalRequirement && <details className="nf-private-source"><summary>Original requirements (private reference)</summary><p>Your original wording is retained in your RFP. The editable summary below uses confirmed details; check it before sharing.</p><p className="whitespace-pre-wrap">{originalRequirement}</p></details>}
          {!ready ? <p className="mt-4" role="status">Loading your project…</p> : published && project ? <div className="mt-5"><p>Your anonymous notice is published. Your company, email and pricing stay private.</p><p><strong>Project reference:</strong> {project.project_reference}</p><p><a className="underline" href={buyingPlatformPath(`project=${encodeURIComponent(project.project_reference)}`)}>Return to this project on any device</a> using the same verified work email.</p>{receipt && <dl className="mt-4"><div><dt>Notice published</dt><dd>{receipt.published_at ? new Date(receipt.published_at).toLocaleString('en-GB') : 'Confirmed'}</dd></div><div><dt>Supplier invitations prepared</dt><dd>{receipt.invitations_prepared}</dd></div><div><dt>Supplier handoffs recorded</dt><dd>{receipt.supplier_handoffs}</dd></div><div><dt>Responses received</dt><dd>{receipt.responses}</dd></div></dl>}<p className="mt-4"><strong>What happens next:</strong> Netify checks your requirement and the appropriate supplier route. Response timing and recipients need confirmation. No response or price is guaranteed. <a className="underline" href="mailto:support@netify.co.uk">Contact Netify about this project</a>.</p><PublicationBenefits afterPublication /><a className="mt-4 inline-block rounded bg-[#b64b16] px-5 py-3 font-semibold text-white" href={buyingPlatformPath(`id=${encodeURIComponent(project.project_reference)}`)}>Open my matches and responses</a></div> : review ? <>
            <PreparedRequirements fields={fields} hasRfp={rfpFormat !== 'brief'} /><button type="button" className="nf-brief-editor-link" disabled={busy || workspaceWaiting} onClick={() => void openRequirementEditor()}>{rfpFormat === 'brief' ? 'Add supplier questions to build a Short RFP (optional)' : 'Open my RFP and supplier questions'}</button><details className="nf-optional-publication" open={supplierIntent || prepared || undefined}><summary>{supplierIntent ? 'Request supplier responses: review and approve' : 'Ready for supplier responses? Review and publish your brief'}</summary><h3 className="mt-6 font-semibold">Your anonymous public notice</h3><dl className="mt-3 grid gap-3 sm:grid-cols-2"><div><dt className="font-semibold">Scope</dt><dd>{fields.scope === 'sdwan' ? 'SD-WAN' : fields.scope.toUpperCase()} · {fields.sites} sites</dd></div><div><dt className="font-semibold">Sector</dt><dd>{SECTOR_LABELS[fields.sector as keyof typeof SECTOR_LABELS] ?? fields.sector}</dd></div><div><dt className="font-semibold">Regions</dt><dd>{fields.regions.map((r) => REGION_LABELS[r as keyof typeof REGION_LABELS] ?? r).join(', ')}</dd></div><div><dt className="font-semibold">Timescale</dt><dd>{fields.timescale}</dd></div><div className="sm:col-span-2"><dt className="font-semibold">Requirement</dt><dd className="whitespace-pre-wrap">{fields.outcome}</dd></div></dl>
            <section className="nf-publication-outcomes" aria-label="What publication means">
              <h3>Before you publish</h3>
              <p>Netify reviews your requirement and helps coordinate responses from appropriate suppliers. Supplier recipients and response timing need confirmation.</p>
              <ul><li><strong>Public:</strong> only the anonymous notice above. Remove identifying details from the requirement.</li><li><strong>Private:</strong> your company, work email and pricing.</li><li>Publication is free and non-binding. You decide whether to speak to a supplier or accept a proposal.</li></ul>
              <p><a href="mailto:support@netify.co.uk">Contact Netify</a> for help or to close a notice. Closure retains its published record.</p>
            </section>
            <button type="button" disabled={busy || workspaceWaiting} onClick={() => { setReview(false); setConsent(false); }} className="mt-3 text-sm underline">Edit project details</button>
            {selected === 'find_providers' && coverage === null && <button type="button" disabled={busy || workspaceWaiting} onClick={previewCoverage} className="ml-4 text-sm underline">Check market coverage</button>}
            {coverage !== null && <p className="mt-3 text-sm">{coverageExplanation(coverage)}</p>}
            <label className="mt-5 flex items-start gap-3 text-sm"><input type="checkbox" checked={consent} disabled={busy || workspaceWaiting} onChange={(e) => setConsent(e.target.checked)} className="mt-1"/><span>{MARKETPLACE_PUBLICATION_CONSENT_TEXT}</span></label>
            {prepared && !signedIn && <section className="nf-publication-verification" aria-label="Verify your work email"><h3>Verify your work email</h3><p>Your requirements are saved. Use the email link or code, then return to this project and select Publish my brief and request supplier responses. Verifying your email does not publish anything.</p><SignIn role="buyer" publicationVerification prompt="Enter your work email to receive a verification link and a 6-digit code." onAuthed={() => setSignedIn(true)} /></section>}
            {prepared && signedIn && <p role="status" className="mt-4">Your work email is verified. Check your notice and confirm publication below.</p>}
            {(!prepared || signedIn) && <button type="button" disabled={busy || workspaceWaiting || !consent} onClick={publish} className="mt-5 rounded-full bg-[#b64b16] px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : signedIn ? 'Publish my brief and request supplier responses' : 'Verify work email to publish'}</button>}
            </details>
            <PrivateDraftDownload title="Private project brief" markdown={briefDraftMarkdown(fields)} enabled={!!fields.outcome.trim()} /><DraftResearchPreview fields={fields}/>
            <p className="mt-3 text-sm">Not ready to publish? Keep your draft private, or <a className="underline" href="tel:+443332021011">call Netify on 0333 202 1011</a> to discuss your requirement. No supplier is contacted by saving or downloading.</p>
          </> : <form className="mt-5" onInvalid={() => fireNetifyEvent("rfp_field_validation",{reason:"validation"})} onSubmit={(e) => { e.preventDefault(); if (!detailsOpen) { setDetailsOpen(true); fireNetifyEvent('marketplace_brief_details_reached', { intent: 'project' }); return; } void saveForReview(); }}>
            <p className="mb-4 text-sm">{detailsOpen ? 'Final details before review: add your sector and private company name. Choose an operating model or leave it as Not sure yet.' : 'Start with what you know. Save or download a private draft before deciding whether to publish.'}</p>
            <fieldset disabled={busy || workspaceWaiting} className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-semibold">Solution<select aria-label="Solution" required className={inputClass} value={fields.scope} onChange={(e) => setField('scope', e.target.value)}><option value="">Choose SASE, SD-WAN or SSE</option><option value="sase">SASE (networking and security)</option><option value="sdwan">SD-WAN</option><option value="sse">SSE</option></select></label>
              <label className="text-sm font-semibold sm:col-span-2">What do you need to achieve?<textarea aria-label="What do you need to achieve?" required minLength={20} aria-describedby="brief-requirement-example" maxLength={4000} rows={4} placeholder="Tell us what needs to change, or paste your existing brief from ChatGPT or another assistant. Leave out your company name and contact details." className={inputClass} value={fields.outcome} onChange={(e) => setField('outcome', e.target.value)}/><span id="brief-requirement-example" className="mt-2 block text-sm font-normal">Example: Replace our ageing network across five UK sites with managed SD-WAN, resilient internet and secure access to Microsoft 365. We need help choosing providers and planning migration.</span></label>
              <label className="text-sm font-semibold">Approximate number of sites<input required={detailsOpen} type="number" min="1" step="1" className={inputClass} value={fields.sites} onChange={(e) => setField('sites', e.target.value)}/><span className="mt-1 block text-xs font-normal">An estimate is fine. A site count is needed before review.</span></label>
              <label className="text-sm font-semibold">Buying timescale<input required={detailsOpen} maxLength={200} placeholder="e.g. within six months, or not decided" className={inputClass} value={fields.timescale} onChange={(e) => setField('timescale', e.target.value)}/><button type="button" className="mt-1 text-xs font-normal underline" onClick={() => setField('timescale', 'Not decided')}>Not decided yet</button></label>
              {detailsOpen && <>
                <label className="text-sm font-semibold">Sector<select ref={detailsRef} aria-label="Sector" required className={inputClass} value={fields.sector} onChange={(e) => setField('sector', e.target.value)}><option value="">Choose sector</option>{SECTOR_KEYS.map((s) => <option key={s} value={s}>{SECTOR_LABELS[s]}</option>)}</select></label>
                <label className="text-sm font-semibold">Operating model<select aria-label="Operating model" className={inputClass} value={fields.operatingModel} onChange={(e) => setField('operatingModel', e.target.value)}><option value="any">Not sure yet</option><option value="managed">Fully managed</option><option value="co_managed">Co-managed</option><option value="diy">Self-managed</option></select></label>
                <label className="text-sm font-semibold">Company name (private)<input required minLength={2} maxLength={200} autoComplete="organization" className={inputClass} value={fields.company} onChange={(e) => setField('company', e.target.value)}/></label>
              </>}
              <fieldset className="sm:col-span-2"><legend className="mb-2 text-sm font-semibold">Regions to cover</legend><div className="flex flex-wrap gap-3">{REGION_KEYS.map((r) => <label key={r} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={fields.regions.includes(r)} onChange={(e) => setField('regions', e.target.checked ? [...fields.regions, r] : fields.regions.filter((v) => v !== r))}/>{REGION_LABELS[r]}</label>)}</div></fieldset>
              <details className="sm:col-span-2"><summary className="cursor-pointer text-sm font-semibold">Required capabilities (optional)</summary><p className="my-2 text-xs">Select only essentials. These filters determine your personalised matches; other details in your brief are for suppliers to confirm.</p><div className="grid gap-2 sm:grid-cols-2">{[
                ['f30_zero_trust_network_access', 'Zero Trust Network Access'], ['f31_secure_web_gateway', 'Secure web gateway'], ['f32_casb_capability', 'CASB'], ['f33_data_loss_prevention', 'Data loss prevention'], ['f16_mpls_coexistence_and_migration', 'MPLS migration'], ['f17_cellular_and_5g_support', 'Cellular and 5G'], ['f25_high_availability_design', 'High availability'], ['f28_full_sase_platform', 'Full SASE platform'],
              ].map(([id, label]) => <label key={id} className="flex gap-2 text-sm"><input type="checkbox" checked={fields.requiredFeatures.includes(id)} onChange={(e) => setField('requiredFeatures', e.target.checked ? [...fields.requiredFeatures, id] : fields.requiredFeatures.filter((v) => v !== id))}/>{label}</label>)}</div></details>
            </fieldset>
            <button disabled={busy || workspaceWaiting} className="mt-5 rounded-full bg-[#b64b16] px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Saving…' : detailsOpen ? 'Review and save my brief' : 'Continue to project details'}</button>
            <p className="mt-3 text-xs text-[#66635e]">Nothing is published until you verify your work email and approve the notice.</p>
            <DraftResearchPreview fields={fields}/><details className="nf-optional-publication"><summary>Optional: preview a public notice</summary><PublicationPreview fields={fields} /></details>
            {!!fields.outcome.trim() && <PrivateDraftDownload title="Private project brief" markdown={briefDraftMarkdown(fields)} enabled /> }
          </form>}
      </div>
  );
  return <>
    {ready && <DraftRecovery>
      <div className="nf-brief-engine" hidden={inlineBrief}>{children}</div>
      {inlineBrief && <section className="nf-inline-brief" aria-label="Project brief">

        {briefContent}
      </section>}
    </DraftRecovery>}
    {!inlineBrief && <dialog ref={dialogRef} className="nf-brief-dialog" aria-labelledby="brief-panel-title" onCancel={() => setPanelOpen(false)} onClose={() => setPanelOpen(false)}>
      <header className="nf-brief-panel-header"><span>Netify · Project review</span><button type="button" onClick={() => setPanelOpen(false)} aria-label="Close project brief">Close <span aria-hidden="true">×</span></button></header>
      {briefContent}
    </dialog>}
  </>;
}
