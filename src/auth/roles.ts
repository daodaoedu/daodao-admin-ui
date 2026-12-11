/**
 * 管理員角色判斷：與 daodao-server `src/constants/roles.ts` 的 normalizeRoleName 一致
 * （不分大小寫、忽略底線／連字號／空白），DB 的 "SuperAdmin" 與常數 "super_admin" 視為同一角色。
 * 前端只做畫面守門，真正的權限仍由 server 的 requireAdmin／requireSuperAdmin 判斷。
 */

const normalizeRoleName = (name: string | null | undefined): string =>
  (name ?? '').toLowerCase().replace(/[\s_-]/g, '')

const SUPER_ADMIN = 'superadmin'
const ADMIN = 'admin'

export function isSuperAdminRole(roles: readonly string[] | null | undefined): boolean {
  return (roles ?? []).some((role) => normalizeRoleName(role) === SUPER_ADMIN)
}

export function isAdminRole(roles: readonly string[] | null | undefined): boolean {
  return isSuperAdminRole(roles) || (roles ?? []).some((role) => normalizeRoleName(role) === ADMIN)
}

/** 頁面需要的最低角色；未列出的頁面只需一般管理員 */
export type RouteRole = 'admin' | 'superadmin'

/**
 * 只有超級管理員能操作的頁面。依據：server admin.routes.ts 中這些頁面的寫入 API 全部掛 requireSuperAdmin。
 * 新增項目前先確認對應 API 的 server middleware。
 */
export const SUPER_ADMIN_ROUTES: readonly string[] = ['/roles-permissions']

export function requiredRoleForPath(pathname: string): RouteRole {
  return SUPER_ADMIN_ROUTES.includes(pathname) ? 'superadmin' : 'admin'
}

export function canAccessPath(roles: readonly string[] | null | undefined, pathname: string) {
  return requiredRoleForPath(pathname) === 'superadmin'
    ? isSuperAdminRole(roles)
    : isAdminRole(roles)
}

/** 側欄只列出目前角色能進入的頁面；整組都看不到時連組標題一起隱藏 */
export function filterNavGroupsByRole<G extends { items: readonly { to: string }[] }>(
  groups: readonly G[],
  roles: readonly string[] | null | undefined,
): G[] {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessPath(roles, item.to)),
    }))
    .filter((group) => group.items.length > 0)
}
