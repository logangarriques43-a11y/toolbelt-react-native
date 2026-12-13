/**
 * Every area of the app a business can open, with the permission that gates
 * it. The phone dashboard lists these under "Workspace"; the desktop sidebar
 * (components/desktop-shell.web.tsx) shows the same list, so the two can't
 * drift apart.
 *
 * `feature` names the cell feature the area needs (cell-routing.ts): areas
 * the account's cell doesn't run are left out, as tattoo is when it's off.
 */

import type { Href } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';

import type { CellFeature } from '@/lib/cell-routing';
import type { Permission } from '@/models/permission';

export interface WorkspaceItem {
  icon: SFSymbol;
  title: string;
  route: Href;
  permission?: Permission;
  feature?: CellFeature;
}

/** Every destination the old tile grid and Quick Actions list had. */
export const WORKSPACE: WorkspaceItem[] = [
  { icon: 'calendar', title: 'Calendar', route: '/appointments', permission: 'viewAppointments' },
  // Invoices ship in v1. Give them a direct tile so they aren't only reachable
  // via Finances, which is gated behind viewReports (off for this build).
  { icon: 'doc.text.magnifyingglass', title: 'Invoices', route: '/accounting/invoices', permission: 'viewInvoices', feature: 'payments' },
  { icon: 'creditcard.fill', title: 'Payments', route: '/payments', permission: 'viewPayments', feature: 'payments' },
  { icon: 'dollarsign.circle.fill', title: 'Finances', route: '/accounting', permission: 'viewReports', feature: 'plaid' },
  { icon: 'shippingbox.fill', title: 'Inventory', route: '/inventory', permission: 'viewInventory', feature: 'inventory' },
  { icon: 'storefront.fill', title: 'Vendor marketplace', route: '/vending', permission: 'viewVendors', feature: 'marketplace' },
  { icon: 'megaphone.fill', title: 'Marketing', route: '/marketing', permission: 'viewMarketing', feature: 'emailCampaigns' },
  { icon: 'sparkles', title: 'Special features', route: '/special-features' },
  { icon: 'paintbrush.fill', title: 'Custom website design', route: '/custom-website' },
  { icon: 'chart.bar.fill', title: 'Analytics', route: '/analytics', permission: 'viewAnalytics' },
  { icon: 'questionmark.circle.fill', title: 'Help', route: '/help' },
  { icon: 'gearshape.fill', title: 'Settings', route: '/settings', permission: 'manageSettings' },
];

/** The Research area (health cell only); shown when GET /research/access allows it. */
export const RESEARCH_ITEM: WorkspaceItem = { icon: 'cross.case.fill', title: 'Research', route: '/research' };

/**
 * A research site (health cell with Research) only gets the tools the health
 * cell serves besides Research: the rest (special features, website design,
 * analytics…) would open screens whose requests the health cell refuses.
 */
export const RESEARCH_SITE_ROUTES: ReadonlySet<string> = new Set(['/appointments', '/help', '/settings']);
