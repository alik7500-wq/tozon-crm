import { hasFeatureAccess, hasReadPermission } from './permissions';

export const PROJECT_CUSTOMER_VIEW = { view: 'project-customers' };

function isProjectSalesManager(user) {
  return ['SALES_MANAGER', 'MANAGER'].includes(user?.role);
}

export function canReadPaymentCalendar(user) {
  if (isProjectSalesManager(user)) {
    return hasReadPermission(user, 'deals.view')
      && (hasReadPermission(user, 'finance.debtors') || hasReadPermission(user, 'finance.payment_calendar'));
  }
  return hasReadPermission(user, 'finance.view') && hasFeatureAccess(user, '/finance/calendar');
}

export function customerProjectOptions(user, projects) {
  if (!isProjectSalesManager(user)) return projects;
  const ids = Array.isArray(user.allowed_project_ids) ? user.allowed_project_ids : [];
  const allowed = new Set(ids.map(String));
  return projects.filter(project => allowed.has(String(project.id)));
}
