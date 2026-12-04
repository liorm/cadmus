import { useSession } from "@/context/SessionContext";
import { usePrototypeUi } from "@/lib/prototype-state";

export function useDisplayRole(): "account-admin" | "user" {
	const { principal } = useSession();
	const { devRoleOverride } = usePrototypeUi();
	if (import.meta.env.DEV && devRoleOverride) return devRoleOverride;
	const role = principal?.role ?? "user";
	return role === "account-admin" ? "account-admin" : "user";
}
