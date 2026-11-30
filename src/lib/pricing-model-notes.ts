/**
 * Pricing model notes taken from commercial_records (verified 22 July 2026).
 * The table has no amount column. These sentences describe the charging
 * model only. Published amounts stay in the workbook price lines.
 */
export const PRICING_MODEL_CHECKED = "22 July 2026";

const DISCLOSED: Record<string, string> = {
  aryaka:
    "Per site, on a named bandwidth commitment. Bandwidth bursting is billed separately at month end. The managed service is the default, and the edge appliance is included in the service.",
  "barracuda-secureedge": "Managed SaaS is sold in bandwidth steps.",
  cisco: "Secure Access packages state a minimum user count.",
  "cloudflare-one":
    "Per user, with free, pay-as-you-go and contract tiers. The published Zero Trust plans do not add a bandwidth charge.",
  colt: "Blue Wireless has a monthly data allowance. Speed is reduced after that allowance.",
  expereo: "Satellite connectivity is an option, not a default part of the service.",
  "fortinet-fortisase":
    "A dedicated public IP address requires a minimum of 500 users on the stated subscription tiers.",
  lumen: "Per device and per site. On-site installation and maintenance is an optional extra.",
  "sonicwall-cse": "Four named licence tiers cover private access and internet access.",
};

export function pricingModelNote(workbookId: string): { disclosed: boolean; text: string } {
  const text = DISCLOSED[workbookId];
  if (text) return { disclosed: true, text };
  return { disclosed: false, text: "Pricing model not publicly disclosed." };
}
