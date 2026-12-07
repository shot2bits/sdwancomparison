import type { ReactNode } from "react";

/**
 * Body-copy link from a buyer page back to the main-site SASE reseller hub
 * (cluster C3, https://netify.co.uk/resell/sase/).
 *
 * A plain anchor, not next/link. This app's basePath is /sase, and next/link
 * would emit /sase/resell/sase/. The root-relative path resolves on
 * netify.co.uk, which is where the public site serves this app under /sase/.
 */
export const SASE_RESELL_HUB_HREF = "/resell/sase/";

const NOTES = {
  alternatives: {
    before: "If you would rather resell SASE and SD-WAN than buy it, see Netify's ",
    anchor: "SASE and SD-WAN reseller programme",
    after: ".",
  },
  best: {
    before: "These shortlists are written for a buyer choosing a provider. A business that sells connectivity to its own customers can read about ",
    anchor: "reselling SASE and SD-WAN",
    after: ".",
  },
  "best-index": {
    before: "The lists below help a buyer narrow the field. A company that wants to offer the same services can look at the ",
    anchor: "SASE reseller programme",
    after: ".",
  },
  compare: {
    before: "The grades are for a buyer weighing two providers. If you sell these services to customers, see how to ",
    anchor: "resell SASE and SD-WAN with Netify",
    after: ".",
  },
  "compare-index": {
    before: "Each pairing is a buyer's comparison. A company that would rather sell than buy can read the ",
    anchor: "Netify reseller programme for SASE",
    after: ".",
  },
  demand: {
    before: "The index shows what buyers are asking for. A business that wants to supply that demand can read about ",
    anchor: "selling SASE and SD-WAN as a reseller",
    after: ".",
  },
  opportunities: {
    before: "This page is for a buyer publishing a requirement. If your business resells connectivity instead, start with the ",
    anchor: "programme for SASE and SD-WAN resellers",
    after: ".",
  },
  "opportunities-board": {
    before: "Notices on this board come from buyers. A business that resells the technology, rather than answering a tender, can read the ",
    anchor: "reseller programme for SASE and SD-WAN",
    after: ".",
  },
  "opportunity-sample": {
    before: "This sample is a buyer's notice. A company that sells SASE and SD-WAN to its own customers should read the ",
    anchor: "page for businesses that resell SASE and SD-WAN",
    after: ".",
  },
  pricing: {
    before: "The figures on this page are list prices for a buyer. A business that sells SASE and SD-WAN to its customers can read the ",
    anchor: "programme for companies reselling SASE and SD-WAN",
    after: ".",
  },
  research: {
    before: "This record is compiled for buyers comparing providers. A partner taking the same evidence to their own customers can start from ",
    anchor: "Netify's programme for partners who resell SASE",
    after: ".",
  },
  "research-provider": {
    before: "These notes are buyer evidence. A company that resells, rather than buys, can read the ",
    anchor: "programme for resellers of SASE and SD-WAN",
    after: ".",
  },
  "research-sector": {
    before: "The cases are for a buyer shortlisting providers in this sector. A reseller working the same customers can read ",
    anchor: "Netify's programme for SASE resellers",
    after: ".",
  },
  "research-cases": {
    before: "Each case is published so a buyer can see what was delivered. A reseller preparing a customer conversation can also read about ",
    anchor: "becoming a reseller of SASE and SD-WAN",
    after: ".",
  },
  "research-prices": {
    before: "Every line is a published list price for a buyer to compare. A business that sells these services to its own customers can read the ",
    anchor: "SASE and SD-WAN programme for resellers",
    after: ".",
  },
  "rfp-questions": {
    before: "The bank is written for a buyer running a tender. A partner shaping work for their own customers can also read about ",
    anchor: "offering SASE and SD-WAN as a reseller",
    after: ".",
  },
  "sample-rfp": {
    before: "This sample is a buyer's document. If your company sells SASE and SD-WAN to customers, read the ",
    anchor: "programme for businesses that resell SASE",
    after: ".",
  },
  "rfp-bundle": {
    before: "The bundle is for a team about to buy. A business that would rather resell the service can read ",
    anchor: "Netify's SASE reseller programme",
    after: ".",
  },
} as const;

export type SaseResellerNoteKind = keyof typeof NOTES;

export function SaseResellerNote({
  kind,
  className = "mt-4 max-w-3xl leading-7 text-[var(--ink-700)]",
}: {
  kind: SaseResellerNoteKind;
  className?: string;
}): ReactNode {
  const note = NOTES[kind];
  return (
    <p className={className} data-reseller-hub="c3">
      {note.before}
      <a href={SASE_RESELL_HUB_HREF} className="underline">{note.anchor}</a>
      {note.after}
    </p>
  );
}
