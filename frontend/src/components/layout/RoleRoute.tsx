import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { roleHome, useAuthUser } from "../../lib/session";
import type { StaffFunction, UserRole } from "../../lib/types";
import { EmptyState } from "../ui/feedback";

export function RoleRoute({ roles, responsibility, children }: { roles: UserRole[]; responsibility?: StaffFunction; children: ReactNode }) {
  const user = useAuthUser();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ next: location.pathname }}/>;
  if (!roles.includes(user.role)) return <Navigate to={roleHome(user)} replace/>;
  if (responsibility && user.role !== 3 && user.staffFunction !== responsibility)
    return <EmptyState title="Access restricted" message="Your staff responsibility does not include this workflow." link="/staff" linkText="Dashboard"/>;
  return <>{children}</>;
}
